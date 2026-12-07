// Forge-native process supervision uses the existing Store and Task authority.
// Local process output is evidence from a child, never attested task completion.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {forgeCanvasPreviewLaunchArgv,isForgeCanvasParentOrigin} from './forge-canvas-preview-launch.mjs';
import {FORGE_INTEGRATION_MAX_PATHS} from './forge-contract.mjs';
import {forgeValidationCommandDigest,NATIVE_VALIDATION_SCOPE,NATIVE_INTEGRATION_SCOPE,isNativeAcceptanceScope} from './forge-work-acceptance-evidence.mjs';
import {ForgeRepositoryOwnerReadPort,forgeRepositoryRootDigest} from './forge-repository-owner-read-port.mjs';
import {forgeExternalProcessEnvironment} from './forge-external-process-environment.mjs';

const MAX_RUNNING=2,MAX_LOG=48*1024,MAX_TIMEOUT=21_600_000;
// Fail closed with a specific, non-sensitive reason rather than treating
// every Windows Git timeout as a deliberate Owner grant revocation.
export function ownerCheckStopReason(error){
  const message=String(error?.message||'');
  if(error?.code==='ETIMEDOUT'||/ETIMEDOUT|timed out/iu.test(message))
    return 'owner_identity_check_timeout';
  if(['forge_repository_owner_port_and_grant_required',
      'forge_local_repository_process_approval_required'].includes(message))
    return 'owner_process_grant_revoked';
  if(message==='forge_task_repository_scope_not_assigned')
    return 'repository_task_scope_revoked';
  if(message==='forge_local_repository_owner_oauth_required')return 'owner_oauth_session_unavailable';
  if(message==='forge_local_repository_catalog_unverified')return 'repository_catalog_unverified';
  if(message==='forge_local_repository_project_scope_denied')return 'repository_project_scope_revoked';
  return 'owner_or_repository_revoked';
}
const PROCESS=/^process_[a-f0-9-]{36}$/;
const execFileAsync=promisify(execFile);
// One direct child, exact IPv4 loopback, no other listener on that port.
// Child logs and model-supplied addresses cannot establish socket ownership.
export function forgePreviewListenerMatches(rows,port,pid){
  return Number.isSafeInteger(port)&&port>=1024&&port<=65535&&
    Number.isSafeInteger(pid)&&pid>0&&Array.isArray(rows)&&rows.length===1&&
    rows[0]?.LocalAddress==='127.0.0.1'&&rows[0].LocalPort===port&&
    rows[0].OwningProcess===pid;
}
export function forgePreviewListenerRowsFromNetstat(output,port){
  if(!Number.isSafeInteger(port)||port<1024||port>65535)return [];
  const rows=[];
  for(const line of String(output??'').split(/\r?\n/u)){
    const match=line.match(/^\s*TCP\s+127\.0\.0\.1:(\d+)\s+\S+\s+(?:LISTENING|OUVINDO|ESCUTANDO)\s+(\d+)\s*$/iu);
    if(!match||Number(match[1])!==port)continue;
    rows.push({LocalAddress:'127.0.0.1',LocalPort:Number(match[1]),OwningProcess:Number(match[2])});
  }
  return rows;
}
async function inspectWindowsPreviewListener(port){
  if(process.platform!=='win32')throw Error('forge_preview_listener_platform_unavailable');
  if(!Number.isSafeInteger(port)||port<1024||port>65535)throw Error('forge_preview_port_invalid');
  const systemRoot=process.env.SystemRoot||process.env.SYSTEMROOT||'C:/Windows';
  const env=forgeExternalProcessEnvironment();
  const powershell=path.join(systemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
  const script="@ (Get-NetTCPConnection -State Listen -LocalPort "+port+" -ErrorAction Stop | Select-Object LocalAddress,LocalPort,OwningProcess) | ConvertTo-Json -Compress".replace("@ (","@(");
  try{
    const {stdout}=await execFileAsync(powershell,['-NoProfile','-NonInteractive','-Command',script],{
      windowsHide:true,timeout:12000,maxBuffer:32768,env});
    const parsed=JSON.parse(stdout.trim()||'[]');
    const rows=Array.isArray(parsed)?parsed:(parsed?[parsed]:[]);
    if(rows.length>0)return rows;
  }catch{
    // Some Windows images omit or restrict the NetTCPIP cmdlet. Fall back to
    // netstat, but retain the exact IPv4 loopback/port/PID match below.
  }
  const netstat=path.join(systemRoot,'System32','netstat.exe');
  const {stdout}=await execFileAsync(netstat,['-ano','-p','tcp'],{
    windowsHide:true,timeout:12000,maxBuffer:65536,env});
  return forgePreviewListenerRowsFromNetstat(stdout,port);
}
const iso=()=>new Date().toISOString();
const same=(a,b)=>process.platform==='win32'
  ?path.resolve(a).toLowerCase()===path.resolve(b).toLowerCase()
  :path.resolve(a)===path.resolve(b);
function checkedInput(input){
  const argv=input.argv,relative=input.workingDirectory??'';
  const timeoutMs=input.timeoutMs??1_800_000;
  if(!Array.isArray(argv)||argv.length<1||argv.length>24||
    argv.some(v=>typeof v!=='string'||!v||v.length>2048||v.includes('\0'))||
    argv.reduce((n,v)=>n+v.length,0)>8192)
    throw Error('forge_repository_process_argv_invalid');
  // A Windows .cmd/.bat requires a shell. Keep the Forge native executor
  // shell-free and fail deterministically before reserving a child process.
  if(process.platform==='win32'&&/\.(?:cmd|bat)$/i.test(path.basename(argv[0])))
    throw Error('forge_repository_process_windows_shell_unsupported');
  if(typeof relative!=='string'||relative.length>400||
     relative.includes('\0')||relative.includes('\\')||
     relative.startsWith('/')||relative.includes(':')||
     relative.split('/').some(v=>v==='.'||v==='..'))
    throw Error('forge_repository_process_directory_invalid');
  if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1000||timeoutMs>MAX_TIMEOUT)
    throw Error('forge_repository_process_timeout_invalid');
  const previewPort=input.previewPort??null;
  if(previewPort!==null&&(!Number.isSafeInteger(previewPort)||previewPort<1024||previewPort>65535))
    throw Error('forge_preview_port_invalid');
  return {argv,relative,timeoutMs,previewPort};
}
function safeCwd(root,relative){
  let cwd=root;
  for(const part of relative.split('/').filter(Boolean)){
    cwd=path.join(cwd,part);
    const stat=fs.lstatSync(cwd);
    if(!stat.isDirectory()||stat.isSymbolicLink()||
       !same(fs.realpathSync.native(cwd),cwd))
      throw Error('forge_repository_process_directory_invalid');
  }
  return cwd;
}
function boundedAppend(text,chunk){
  const remaining=MAX_LOG-Buffer.byteLength(text,'utf8');
  if(remaining<=0)return {text,truncated:true};
  const bytes=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);
  return {text:text+bytes.subarray(0,remaining).toString('utf8'),
    truncated:bytes.length>remaining};
}
function checkpoint(stdout){
  const lines=stdout.split(/\r?\n/u);
  for(let i=lines.length-2;i>=0;i--){
    const s=lines[i].trim(),marker='FORGE_PROCESS_CHECKPOINT|';
    if(!s.startsWith(marker)||s.length>2200)continue;
    try{
      const o=JSON.parse(s.slice(marker.length));
      if(!Number.isInteger(o.step)||o.step<0||
        !Number.isInteger(o.total)||o.total<1||o.total>100000||
        o.step>o.total||typeof o.stage!=='string'||
        !/^[a-z0-9_-]{1,45}$/.test(o.stage))continue;
      return {step:o.step,total:o.total,stage:o.stage,
        summary:typeof o.summary==='string'?o.summary.slice(0,200):null,
        source:'unverified_child_stdout'};
    }catch{}
  }
  return null;
}

export class ForgeRepositoryOwnerProcessPort extends ForgeRepositoryOwnerReadPort {
  constructor(options={}){
    super(options);
    this.canvasParentOrigin=null;
    this.db=this.store.db;
    this.live=new Map();
    // Process receipts are a projection in the EXISTING Forge SQLite, linked
    // to the canonical Task and command receipt. They are not another Task DB.
    this.db.exec(`CREATE TABLE IF NOT EXISTS forge_repository_process_runs (
      id TEXT PRIMARY KEY,workspace_session_id TEXT NOT NULL,
      project_id TEXT NOT NULL,task_id TEXT NOT NULL,
      repository TEXT NOT NULL,command_id TEXT NOT NULL UNIQUE,
      state TEXT NOT NULL,pid INTEGER,
      stdout TEXT NOT NULL DEFAULT '',stderr TEXT NOT NULL DEFAULT '',
      stdout_truncated INTEGER NOT NULL DEFAULT 0,
      stderr_truncated INTEGER NOT NULL DEFAULT 0,
      checkpoint TEXT,exit_code INTEGER,reason TEXT,
      started_at TEXT NOT NULL,ended_at TEXT)`);
    this.db.exec('CREATE INDEX IF NOT EXISTS forge_repo_process_task_idx ON forge_repository_process_runs(workspace_session_id,project_id,task_id,repository,started_at)');
  }
  row(input){
    if(!PROCESS.test(input.processId??''))
      throw Error('forge_repository_process_id_invalid');
    const session=this.store.getWorkspaceSession();
    const row=this.db.prepare(`SELECT * FROM forge_repository_process_runs
      WHERE id=? AND workspace_session_id=? AND project_id=?
        AND task_id=? AND repository=?`)
      .get(input.processId,session?.id,input.projectId,input.taskId,input.repository);
    if(!row)throw Error('forge_repository_process_not_found');
    return row;
  }
  view(row,includeLogs=false){
    const live=this.live.get(row.id);
    const state=!live&&['starting','running'].includes(row.state)
      ?'uncertain':row.state;
    let cp=null;try{cp=row.checkpoint?JSON.parse(row.checkpoint):null;}catch{}
    return {schema:'ordax.forge.repository-process/1',processId:row.id,
      projectId:row.project_id,taskId:row.task_id,repository:row.repository,
      commandId:row.command_id,state,exitCode:row.exit_code,
      reason:state==='uncertain'?'forge_process_unverified_after_restart':row.reason,
      startedAt:row.started_at,endedAt:row.ended_at,
      checkpoint:cp,checkpointVerified:false,
      stdoutTruncated:row.stdout_truncated===1,
      stderrTruncated:row.stderr_truncated===1,
      ...(includeLogs?{stdout:row.stdout,stderr:row.stderr}:{}),
      rootPathExposed:false,externalEffectsVerified:false,
      source:'forge_native_owner_process_port'};
  }
  flush(live){
    if(!live?.dirty)return;
    live.dirty=false;
    const cp=checkpoint(live.stdout);
    try{
      this.db.prepare(`UPDATE forge_repository_process_runs SET stdout=?,
        stderr=?,stdout_truncated=?,stderr_truncated=?,checkpoint=? WHERE id=?`)
        .run(live.stdout,live.stderr,Number(live.outTruncated),
          Number(live.errTruncated),cp?JSON.stringify(cp):null,live.id);
    }catch{ /* SQLite may be closed: outcome is uncertain, never success. */ }
  }
  terminate(live,reason,force=false){
    if(live.stopReason&&!force)return;
    live.stopReason ||= reason;
    if(process.platform==='win32'&&Number.isInteger(live.child.pid)){
      try{
        const killer=spawn('taskkill.exe',
          ['/PID',String(live.child.pid),'/T','/F'],
          {stdio:'ignore',windowsHide:true,env:forgeExternalProcessEnvironment()});
        killer.on('error',()=>{try{live.child.kill();}catch{}});
        killer.unref();
      }catch{try{live.child.kill();}catch{}}
    }else{try{live.child.kill(force?'SIGKILL':'SIGTERM');}catch{}}
  }
  async close({timeoutMs=10000,forceTimeoutMs=5000}={}){
    if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1000||timeoutMs>30000||
       !Number.isSafeInteger(forceTimeoutMs)||forceTimeoutMs<1000||forceTimeoutMs>15000)
      throw Error('forge_repository_process_close_timeout_invalid');
    const live=[...this.live.values()];
    if(live.length===0)return {requested:0,stopped:0,unconfirmed:0};
    const waitForClose=(item,timeout)=>new Promise(resolve=>{
      let settled=false,timer;
      const finish=closed=>{
        if(settled)return;
        settled=true;clearTimeout(timer);item.child.off('close',onClose);resolve(closed);
      };
      const onClose=()=>finish(true);
      timer=setTimeout(()=>finish(false),timeout);
      item.child.once('close',onClose);
      if(item.finished)finish(true);
    });
    const firstWait=live.map(item=>waitForClose(item,timeoutMs));
    for(const item of live)this.terminate(item,'host_shutdown');
    const first=await Promise.all(firstWait);
    const retry=live.filter((item,index)=>!first[index]&&!item.finished);
    const secondWait=retry.map(item=>waitForClose(item,forceTimeoutMs));
    for(const item of retry)this.terminate(item,'host_shutdown',true);
    await Promise.all(secondWait);
    const stopped=live.filter(item=>item.finished).length;
    return {requested:live.length,stopped,unconfirmed:live.length-stopped};
  }
  finalize(live,code,error=null){
    if(live.finished)return;
    live.finished=true;
    clearTimeout(live.timer);clearInterval(live.monitor);
    this.flush(live);
    const state=live.stopReason==='timeout'?'timed_out':
      live.stopReason?'stopped':error?'failed':'exited';
    try{
      this.db.prepare(`UPDATE forge_repository_process_runs SET
        state=?,exit_code=?,reason=?,ended_at=? WHERE id=?`)
        .run(state,Number.isInteger(code)?code:null,
          live.stopReason||error,iso(),live.id);
    }catch{}
    this.live.delete(live.id);
  }
  setCanvasParentOrigin(origin){
    if(!isForgeCanvasParentOrigin(origin))throw Error('forge_canvas_host_origin_invalid');
    this.canvasParentOrigin=origin;
    return {configured:true};
  }
  async start(input,commandId,assertLease=()=>{},validationContract=null){
    const {argv,relative,timeoutMs,previewPort}=checkedInput(input);
    if(!/^command_[a-f0-9-]{36}$/.test(commandId??''))
      throw Error('forge_repository_process_command_invalid');
    if(this.live.size>=MAX_RUNNING)
      throw Error('forge_repository_process_limit_reached');
    assertLease();
    const first=await this.authorize(input,'process');
    if(input.expectedHeadSha!==first.head)
      throw Error('forge_repository_head_version_conflict');
    const cwd=safeCwd(first.root,relative);
    const runnerPath=fileURLToPath(new URL('../scripts/start-canvas-preview.mjs',import.meta.url));
    const launchArgv=previewPort===null?argv:forgeCanvasPreviewLaunchArgv({
      argv,cwd,projectId:input.projectId,previewPort,
      parentOrigin:this.canvasParentOrigin,runnerPath
    });
    let validation=null;
    if(validationContract){
      const integrated=validationContract.scope===NATIVE_INTEGRATION_SCOPE;
      if(!isNativeAcceptanceScope(validationContract.scope)||
        validationContract.repository!==input.repository||
        (!integrated&&validationContract.headSha!==first.head)||previewPort!==null||
        validationContract.commandSha256!==forgeValidationCommandDigest(argv,relative))
        throw Error('forge_validation_contract_mismatch');
      const clean=await this.gitStatus(input,{strict:true});
      if(clean.gitHeadSha!==first.head||clean.rootIdentitySha256!==forgeRepositoryRootDigest(first.root)||clean.clean!==true)
        throw Error('forge_validation_checkout_dirty');
      if(integrated)await this.verifyLocalIntegration(input,first,validationContract,clean.rootIdentitySha256);
      validation={scope:validationContract.scope,creationReceiptId:validationContract.creationReceiptId,
        ...(integrated?{baseSha:validationContract.baseSha,writes:validationContract.writes}:{}),
        commandSha256:validationContract.commandSha256,cleanBeforeStart:true,rootIdentitySha256:clean.rootIdentitySha256,
        claimGeneration:input.claimGeneration};
    }
    const second=await this.authorize(input,'process');
    assertLease();
    if(!same(second.root,first.root)||second.head!==first.head||
      (validation&&forgeRepositoryRootDigest(second.root)!==validation.rootIdentitySha256))
      throw Error('forge_repository_process_scope_changed');
    // Check after the last await: simultaneous starts cannot create two
    // verification processes for the same immutable Task.
    if(validation&&this.db.prepare(`SELECT 1 FROM forge_repository_process_runs
      WHERE workspace_session_id=? AND project_id=? AND task_id=?
      AND state IN ('starting','running','uncertain') LIMIT 1`)
      .get(this.store.getWorkspaceSession().id,input.projectId,input.taskId))
      throw Error('forge_validation_process_active');
    // A different Task may have started while the Owner grants were checked.
    if(this.live.size>=MAX_RUNNING)
      throw Error('forge_repository_process_limit_reached');
    if(previewPort!==null&&[...this.live.values()].some(p=>p.projectId===input.projectId&&p.previewPort!==null&&!p.finished))
      throw Error('forge_preview_process_already_exists');
    const id='process_'+randomUUID(),session=this.store.getWorkspaceSession();
    this.db.prepare(`INSERT INTO forge_repository_process_runs
      (id,workspace_session_id,project_id,task_id,repository,command_id,state,started_at)
      VALUES(?,?,?,?,?,?,'starting',?)`)
      .run(id,session.id,input.projectId,input.taskId,input.repository,commandId,iso());
    let child;
    try{
      child=spawn(launchArgv[0],launchArgv.slice(1),{
        cwd,env:forgeExternalProcessEnvironment(),
        shell:false,windowsHide:true,stdio:['ignore','pipe','pipe']});
    }catch(error){
      this.db.prepare(`UPDATE forge_repository_process_runs
        SET state='failed',reason=?,ended_at=? WHERE id=?`)
        .run('forge_process_spawn_failed',iso(),id);
      // A synchronous spawn error proves no process started. Preserve a
      // deterministic failed receipt instead of an unresolvable uncertain one.
      throw Error('forge_repository_process_spawn_failed');
    }
    const live={id,child,projectId:input.projectId,repository:input.repository,
      root:first.root,head:first.head,taskId:input.taskId,previewPort,
      stdout:'',stderr:'',outTruncated:false,
      errTruncated:false,dirty:false,finished:false,stopReason:null,
      timer:null,monitor:null,checking:false};
    this.live.set(id,live);
    this.db.prepare(`UPDATE forge_repository_process_runs SET
      state='running',pid=? WHERE id=?`)
      .run(Number.isInteger(child.pid)?child.pid:null,id);
    const capture=(key,flag,chunk)=>{
      const result=boundedAppend(live[key],chunk);
      live[key]=result.text;live[flag] ||= result.truncated;live.dirty=true;
    };
    child.stdout?.on('data',data=>capture('stdout','outTruncated',data));
    child.stderr?.on('data',data=>capture('stderr','errTruncated',data));
    child.once('error',()=>this.finalize(live,null,'forge_process_spawn_failed'));
    child.once('close',code=>this.finalize(live,code));
    // Node spawn() can return before an ENOENT/error event; do not issue a
    // successful start receipt until the OS reports an actual spawn.
    await new Promise((resolve,reject)=>{
      const launched=()=>{child.off('error',failed);resolve();};
      const failed=()=>{child.off('spawn',launched);
        reject(Error('forge_repository_process_spawn_failed'));};
      child.once('spawn',launched);child.once('error',failed);
    });
    live.timer=setTimeout(()=>this.terminate(live,'timeout'),timeoutMs);
    live.timer.unref?.();
    live.monitor=setInterval(async()=>{
      if(live.finished||live.checking)return;
      live.checking=true;
      try{
        // The Task claim authorizes launch and later control; its expiry
        // must NOT kill a legitimate long-running process between chats.
        // Owner approval, project scope and physical Git identity remain live gates.
        const grant=await this.authorize(input,'process');
        if(!same(grant.root,first.root))
          throw Error('forge_repository_process_scope_changed');
        this.flush(live);
      }catch(error){this.terminate(live,ownerCheckStopReason(error));}
      finally{live.checking=false;}
    },5000);
    live.monitor.unref?.();
    return {schema:'ordax.forge.repository-process-start/1',
      processId:id,commandId,taskId:input.taskId,repository:input.repository,
      state:'running',gitHeadSha:first.head,
      ...(previewPort!==null?{previewPort,previewRequested:true}:{}),
      ...(validation?{validation}:{}),
      ownerProcessGrantVerified:true,processExecutionAccepted:true,
      commandOutcomeVerified:false,rootPathExposed:false,
      externalEffectsVerified:false};
  }
  // Fixed Git reads only; the existing process port is still the only
  // native executor. A local main milestone is NOT a GitHub publication.
  async verifyLocalIntegration(input,scope,contract,expectedRootDigest){
    if(!/^[a-f0-9]{40}$/.test(contract.baseSha)||scope.head===contract.baseSha||
      !Array.isArray(contract.writes)||!contract.writes.length||contract.writes.length>FORGE_INTEGRATION_MAX_PATHS||
      contract.writes.some(w=>w.rootIdentitySha256!==expectedRootDigest))
      throw Error('forge_integration_evidence_unavailable');
    try{await this.gitOutput(scope,['merge-base','--is-ancestor',contract.baseSha,scope.head]);}
    catch{throw Error('forge_integration_base_not_ancestor');}
    const branch=(await this.gitOutput(scope,['branch','--show-current'])).trim();
    if(branch!=='main')throw Error('forge_integration_main_required');
    const actual=(await this.gitOutput(scope,['diff','--name-only','--no-renames','-z',contract.baseSha,scope.head,'--'])).split('\0').filter(Boolean).sort();
    const expected=contract.writes.map(w=>w.path).sort();
    if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error('forge_integration_paths_changed');
    const tree=(await this.gitOutput(scope,['ls-tree','-r','-z',scope.head,'--',...expected.map(p=>':(top,literal)'+p)])).split('\0').filter(Boolean);
    const blobs=new Map();
    for(const entry of tree){
      const match=/^100(?:644|755) blob ([a-f0-9]{40})\t(.+)$/u.exec(entry);
      if(!match||blobs.has(match[2]))throw Error('forge_integration_blob_unverified');
      blobs.set(match[2],match[1]);
    }
    const writes=new Map(contract.writes.map(w=>[w.path,w]));
    const absentPaths=expected.filter(p=>writes.get(p)?.absent===true);
    const present=expected.filter(p=>writes.get(p)?.absent!==true);
    if(blobs.size!==present.length||present.some(p=>!blobs.has(p))||absentPaths.some(p=>blobs.has(p)))
      throw Error('forge_integration_blob_unverified');
    const proof=await this.readFiles(input,expected,{absentPaths});
    if(proof.gitHeadSha!==scope.head||proof.rootIdentitySha256!==expectedRootDigest)
      throw Error('forge_integration_blob_unverified');
    const raw=present.length?(await this.gitOutput(scope,['hash-object','--no-filters','--',...present])).trim().split(/\r?\n/u):[];
    const rawByPath=new Map(present.map((p,i)=>[p,raw[i]]));
    if(raw.length!==present.length||proof.files.length!==expected.length||proof.files.some((file,i)=>
      file.path!==expected[i]||(writes.get(file.path)?.absent===true?file.absent!==true:
        file.sha256!==writes.get(file.path)?.sha256||rawByPath.get(file.path)!==blobs.get(file.path))))
      throw Error('forge_integration_blob_unverified');
    const fresh=await this.authorize(input,'process');
    if(!same(fresh.root,scope.root)||fresh.head!==scope.head||
       forgeRepositoryRootDigest(fresh.root)!==expectedRootDigest)
      throw Error('forge_validation_checkout_changed');
  }
  // Only a live ref read through the existing Owner Git port. No fetch,
  // push, checkout, remote tracking ref or caller-provided output.
  async observeRemoteMain(input,proof){
    const before=await this.authorize(input,'process');
    const readable=await this.authorize(input,'read');
    if(!same(before.root,readable.root)||before.head!==proof.headSha||readable.head!==proof.headSha||
       forgeRepositoryRootDigest(before.root)!==proof.rootIdentitySha256)
      throw Error('forge_validation_checkout_changed');
    let result;
    try{
      result=await this.gitOutput(before,[
        '-c','protocol.allow=never','-c','protocol.https.allow=always','-c','protocol.ssh.allow=always',
        '-c','http.followRedirects=false','-c','http.sslVerify=true',
        'ls-remote','--exit-code','--refs','origin','refs/heads/main']);
    }catch{throw Error('forge_remote_main_unavailable');}
    const row=/^([a-f0-9]{40})\trefs\/heads\/main\r?\n?$/u.exec(result);
    if(!row||row[1]!==proof.headSha)throw Error('forge_remote_main_head_mismatch');
    const observedAt=iso();
    const afterRead=await this.authorize(input,'read');
    const afterProcess=await this.authorize(input,'process');
    if(!same(before.root,afterRead.root)||!same(before.root,afterProcess.root)||
       before.head!==afterRead.head||before.head!==afterProcess.head||
       forgeRepositoryRootDigest(afterProcess.root)!==proof.rootIdentitySha256)
      throw Error('forge_validation_checkout_changed');
    return {schema:'ordax.forge.remote-main-observation/1',repository:proof.repository,
      ref:'refs/heads/main',headSha:row[1],observedAt,source:'forge_native_owner_git_ls_remote',
      ownerReadAndProcessGrantsVerified:true};
  }
  async validationCheckout(input,expectedRootDigest,integration=null){
    const before=await this.authorize(input,'process');
    const status=await this.gitStatus(input,{strict:true});
    if(integration)await this.verifyLocalIntegration(input,before,integration,expectedRootDigest);
    const after=await this.authorize(input,'process');
    if(!same(before.root,after.root)||before.head!==after.head||
       status.gitHeadSha!==after.head||status.rootIdentitySha256!==expectedRootDigest||
       forgeRepositoryRootDigest(after.root)!==expectedRootDigest)
      throw Error('forge_validation_checkout_changed');
    return status;
  }
  stopForRepository(projectId,repository){
    let stopped=0;
    for(const live of this.live.values()){
      if(live.projectId!==projectId||live.repository!==repository)continue;
      this.terminate(live,'owner_process_revoked');stopped++;
    }
    return stopped;
  }
  async status(input){
    const grant=await this.authorize(input,'process');
    const row=this.row(input),live=this.live.get(row.id);
    this.flush(live);
    if(input.previewPort===undefined){
      const result=this.view(this.row(input));
      await this.authorize(input,'process');return result;
    }
    const port=input.previewPort;
    const validLive=()=>row.state==='running'&&live&&this.live.get(row.id)===live&&!live.finished&&!live.stopReason&&
      live.child.exitCode===null&&live.child.signalCode===null&&
      Number.isSafeInteger(live.child.pid)&&live.child.pid===row.pid;
    let verified=false,reason='forge_preview_process_not_live';
    if(validLive()&&same(grant.root,live.root)&&grant.head===live.head){
      reason='forge_preview_listener_not_owned';
      try{verified=forgePreviewListenerMatches(await inspectWindowsPreviewListener(port),port,row.pid);}
      catch{reason='forge_preview_listener_unavailable';}
    }
    const fresh=await this.authorize(input,'process');
    if(!validLive()||!same(fresh.root,live.root)||fresh.head!==live.head){verified=false;reason='forge_preview_process_scope_changed';}
    // Observation only. The consumer must revalidate before displaying and
    // while visible; no socket grant or browser navigation is issued here.
    return {...this.view(this.row(input)),previewListener:{schema:'forge.preview-listener/1',
      verified,port,reason:verified?null:reason,observedAt:iso(),
      ...(verified?{origin:'http://127.0.0.1:'+port,gitHeadSha:fresh.head}:{}),
      browserNavigationAuthorized:false,source:'native_owner_socket_observation'}};
  }
  // Host UI only observes the declared preview of the same native process.
  // Its ephemeral binding cannot survive a Host restart.
  async livePreview(projectId){
    const unavailable={schema:'forge.live-preview/1',projectId,verified:false};
    const candidates=[...this.live.values()].filter(p=>p.projectId===projectId&&p.previewPort!==null&&!p.finished&&!p.stopReason);
    if(candidates.length!==1)return {...unavailable,reason:candidates.length===0?'forge_preview_no_live_process':'forge_preview_multiple_live_processes'};
    const p=candidates[0];
    try{
      const proof=await this.status({projectId,taskId:p.taskId,repository:p.repository,processId:p.id,previewPort:p.previewPort});
      if(!proof.previewListener?.verified||proof.state!=='running')return {...unavailable,reason:proof.previewListener?.reason??'forge_preview_process_not_live'};
      return {...unavailable,verified:true,processId:p.id,taskId:p.taskId,repository:p.repository,port:p.previewPort,origin:proof.previewListener.origin};
    }catch{return {...unavailable,reason:'forge_preview_verification_failed'};}
  }
  async logs(input){
    await this.authorize(input,'process');
    const row=this.row(input);
    this.flush(this.live.get(row.id));
    const result=this.view(this.row(input),true);
    await this.authorize(input,'process');
    return result;
  }
  async list(input){
    await this.authorize(input,'process');
    const session=this.store.getWorkspaceSession();
    const rows=this.db.prepare(`SELECT * FROM forge_repository_process_runs
      WHERE workspace_session_id=? AND project_id=? AND task_id=?
        AND repository=? ORDER BY started_at DESC LIMIT 21`)
      .all(session.id,input.projectId,input.taskId,input.repository);
    const processes=rows.slice(0,20).map(row=>{
      this.flush(this.live.get(row.id));return this.view(this.row({...input,processId:row.id}));
    });
    await this.authorize(input,'process');
    return {schema:'ordax.forge.repository-process-list/1',taskId:input.taskId,
      repository:input.repository,processes,truncated:rows.length>20,
      rootPathExposed:false};
  }
  async stop(input){
    await this.authorize(input,'process');
    const row=this.row(input),live=this.live.get(row.id);
    if(!live){
      if(['starting','running'].includes(row.state))
        throw Error('forge_repository_process_unowned_uncertain');
      return {processId:row.id,state:row.state,stopRequested:false,
        externalEffectsVerified:false};
    }
    this.terminate(live,'owner_requested_stop');
    return {processId:row.id,state:'stop_requested',stopRequested:true,
      externalEffectsVerified:false};
  }
}
