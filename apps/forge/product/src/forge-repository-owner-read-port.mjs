// Forge-native, per-repository READ port. It does not call the OrdaX MCP,
// choose a device/path, mint a grant, or create another Store or file broker.
// The trusted Owner/Runtime adapter must supply a fresh approved binding.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {FORGE_INTEGRATION_MAX_PATHS} from './forge-contract.mjs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {ForgeProjectFiles} from './forge-project-files.mjs';
import {forgeExternalProcessEnvironment} from './forge-external-process-environment.mjs';
import {forgeCatalogUnavailableError} from './forge-edition-repository-catalog.mjs';
import {FORGE_NATIVE_OAUTH_CLIENT_ID} from './forge-product-session.mjs';
import {canonicalForgeGitHubRepository,canonicalForgeGitHubRemote} from './forge-github-repository-identity.mjs';
import {normalizeForgeWindowsPath,sameForgePhysicalPath} from './forge-path-identity.mjs';

const execFileAsync=promisify(execFile);
const defaultGit=async (binary,args,options)=>(await execFileAsync(binary,args,options)).stdout;
const PROJECT=/^project_[A-Za-z0-9-]{1,100}$/;
const TASK=/^task_[A-Za-z0-9-]{1,120}$/;
const SHA=/^[0-9a-f]{40}$/;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ATTESTATION='ordax.forge.owner-repository-read-attestation/1';
const WRITE_ATTESTATION='ordax.forge.owner-repository-write-attestation/1';
const PROCESS_ATTESTATION='ordax.forge.owner-repository-process-attestation/1';
const MAX_ATTESTATION_AGE_MS=120_000;
const MAX_GRANT_FUTURE_MS=5*60_000;
const physicalIdentity=folder=>{const stat=fs.statSync(folder,{bigint:true});
  return stat.dev.toString()+':'+stat.ino.toString();};
// Internal binding fingerprint; never expose a physical path.
export const forgeRepositoryRootDigest=root=>createHash('sha256').update(JSON.stringify([process.platform==='win32'?normalizeForgeWindowsPath(root):path.resolve(root),physicalIdentity(root)])).digest('hex');
const same=sameForgePhysicalPath;

export class ForgeRepositoryOwnerReadPort {
  constructor({store,repositoryCatalog,resolveOwnerBinding,git=defaultGit,clock=Date.now}={}){
    if(!store?.db||typeof store.getWorkspaceSession!=='function'||
       typeof repositoryCatalog?.read!=='function'||
       typeof resolveOwnerBinding!=='function'||
       typeof git!=='function'||typeof clock!=='function')
      throw Error('forge_repository_owner_ports_required');
    this.store=store;
    this.catalog=repositoryCatalog;
    this.resolveOwnerBinding=resolveOwnerBinding;
    this.git=git;
    this.clock=clock;
  }
  async authorize({projectId,taskId,repository}={},access='read'){
    if(!['read','write','process'].includes(access))throw Error('forge_repository_access_invalid');
    if(!PROJECT.test(projectId)||!TASK.test(taskId)||canonicalForgeGitHubRepository(repository)!==repository)
      throw Error('forge_repository_read_scope_invalid');
    const session=this.store.getWorkspaceSession();
    if(session?.status!=='active')throw Error('forge_repository_session_unavailable');
    const binding=this.store.db.prepare(`SELECT 1 FROM lab_task_bindings b
      JOIN tasks t ON t.id=b.task_id
      JOIN forge_work_repository_scope r ON r.project_id=b.project_id AND r.task_id=b.task_id
      WHERE b.project_id=? AND b.task_id=? AND b.kind='work'
        AND t.workspace_session_id=? AND r.repository=?`)
      .get(projectId,taskId,session.id,repository);
    if(!binding)throw Error('forge_task_repository_scope_not_assigned');
    const catalog=await (this.catalog.readAsync?.()??this.catalog.read());
    if(catalog?.available!==true||catalog.checkedOrigin!==true||
      !catalog.repositories?.some(row=>row.repo===repository))
      throw forgeCatalogUnavailableError(catalog,'forge_repository_ownership_contract_unavailable');
    // This is a trusted local Owner port, NOT an MCP argument or manifest field.
    // A local Windows Owner adapter rechecks its SID-bound repository grant
    // and physical Git identity for EACH call. A remote Runtime adapter uses
    // its signed device binding instead. Neither permission is inferred from
    // an MCP argument or a project manifest.
    const grant=await this.resolveOwnerBinding({projectId,taskId,repository,access});
    const now=this.clock(),proof=grant?.attestation;
    // Independent local Owner approval is a physical Windows/Node authority,
    // not a claimed Runtime device attestation. Remote Runtime proof remains
    // a distinct, stricter branch; neither can impersonate the other.
    const localIdentity=typeof proof?.ownerIdentity==='string'&&
      (UUID.test(proof.ownerIdentity)||/^windows:S-\d-(?:\d+-){1,14}\d+$/i.test(proof.ownerIdentity));
    const localOwner=(proof?.source==='forge_native_local_owner'&&
      proof.localHostVerified===true&&proof.deviceBindingAttested===false&&
      proof.ownerIdentityBound===true&&localIdentity);
    const runtimeOwner=(proof?.source==='forge_platform_runtime'&&
      proof.deviceBindingAttested===true&&
      typeof proof.deviceId==='string'&&UUID.test(proof.deviceId));
    const issuedAt=Date.parse(proof?.verifiedAt||'');
    const expiry=Date.parse(grant?.validUntil||'');
    if(!grant||grant.projectId!==projectId||grant.taskId!==taskId||
       grant.repository!==repository||grant.ownerApproved!==true||
       (access==='write'?grant.writeAuthorized!==true:
         access==='process'?grant.processAuthorized!==true:grant.readAuthorized!==true)||
       grant.authority!=='forge_native_owner'||
       !Number.isFinite(expiry)||expiry<=now||expiry>now+MAX_GRANT_FUTURE_MS||
       typeof grant.root!=='string'||!path.isAbsolute(grant.root)||
       typeof grant.rootIdentity!=='string'||!/^\d+:\d+$/.test(grant.rootIdentity)||
       proof?.schema!==(access==='write'?WRITE_ATTESTATION:
         access==='process'?PROCESS_ATTESTATION:ATTESTATION)||
       (!localOwner&&!runtimeOwner)||
       proof.forgeClientId!==FORGE_NATIVE_OAUTH_CLIENT_ID||
       proof.projectId!==projectId||proof.taskId!==taskId||
       proof.repository!==repository||proof.ownerConfirmed!==true||
       (access==='write'?proof.repositoryWriteGranted!==true:
         access==='process'?proof.repositoryProcessGranted!==true:
           proof.repositoryReadGranted!==true)||
       !Number.isFinite(issuedAt)||issuedAt>now||
       now-issuedAt>MAX_ATTESTATION_AGE_MS)
      throw Error('forge_repository_owner_port_and_grant_required');
    const root=path.resolve(grant.root);
    const stat=fs.lstatSync(root);
    if(!stat.isDirectory()||stat.isSymbolicLink()||
       !same(fs.realpathSync.native(root),root)||
       physicalIdentity(root)!==grant.rootIdentity)
      throw Error('forge_repository_root_reparse_denied');
    const cmd=async args=>String(await this.git('git',['-C',root,...args],{
      encoding:'utf8',timeout:12000,maxBuffer:2048,windowsHide:true,
      env:{...forgeExternalProcessEnvironment(),GIT_OPTIONAL_LOCKS:'0',
        GIT_TERMINAL_PROMPT:'0'}
    })).trim();
    const top=await cmd(['rev-parse','--show-toplevel']);
    if(!path.isAbsolute(top)||!same(top,root))
      throw Error('forge_repository_root_identity_mismatch');
    if(canonicalForgeGitHubRemote(await cmd(['remote','get-url','origin']))!==repository)
      throw Error('forge_repository_origin_mismatch');
    const head=await cmd(['rev-parse','--verify','HEAD']);
    if(!SHA.test(head))throw Error('forge_repository_head_invalid');
    // The async child may outlive the scope/attestation captured before Git.
    const finalSession=this.store.getWorkspaceSession();
    if(finalSession?.status!=='active'||finalSession.id!==session.id||expiry<=this.clock())
      throw Error('forge_repository_session_unavailable');
    if(!same(fs.realpathSync.native(root),root)||physicalIdentity(root)!==grant.rootIdentity)
      throw Error('forge_repository_root_reparse_denied');
    return {projectId,taskId,repository,root,head};
  }
  // Reuse the same exact owner-verified Git root. No arbitrary command
  // execution, shell or second repository authority is introduced.
  async gitOutput(scope,args){
    let output;
    try {
      output=String(await this.git('git',['-C',scope.root,'-c','core.fsmonitor=false',...args],{
        encoding:'utf8',timeout:10000,maxBuffer:256*1024,windowsHide:true,
        env:{...forgeExternalProcessEnvironment(),GIT_OPTIONAL_LOCKS:'0',
        GIT_TERMINAL_PROMPT:'0'}
      }));
    } catch(error) {
      if(error?.code==='ENOBUFS')throw Error('forge_repository_git_output_too_large');
      throw Error('forge_repository_git_read_failed');
    }
    if(Buffer.byteLength(output,'utf8')>192*1024)
      throw Error('forge_repository_git_output_too_large');
    return output;
  }
  async gitStatus(input={}, {strict=false}={}){
    const scope=await this.authorize(input);
    const rootDigest=strict?forgeRepositoryRootDigest(scope.root):null;
    const porcelain=await this.gitOutput(scope,['status','--porcelain=v1',
      strict?'--untracked-files=all':'--untracked-files=normal',strict?'--ignore-submodules=none':'--ignore-submodules=all']);
    const branch=(await this.gitOutput(scope,['branch','--show-current'])).trim();
    const entries=porcelain.split(/\r?\n/u).filter(Boolean);
    const after=await this.authorize(input);
    if(!same(after.root,scope.root)||after.head!==scope.head||
      (strict&&forgeRepositoryRootDigest(after.root)!==rootDigest))
      throw Error('forge_repository_read_scope_changed');
    return {schema:'ordax.forge.repository-git-status/1',
      ...(strict?{rootIdentitySha256:rootDigest}:{}),
      repository:scope.repository,taskId:scope.taskId,gitHeadSha:scope.head,
      branch:branch||null,clean:entries.length===0,
      entries:entries.slice(0,80),totalEntries:entries.length,
      returned:Math.min(entries.length,80),truncated:entries.length>80,
      ownerGrantVerified:true,rootPathExposed:false,
      source:'forge_native_owner_read_port'};
  }
  async gitDiff(input={}){
    const relative=input.path??'';
    if(typeof relative!=='string'||relative.length>240||
       relative.includes('\u0000')||relative.includes('\\')||
       relative.startsWith('/')||relative.includes(':')||
       (relative&&relative.split('/').some(part=>
         !part||part==='.'||part==='..'||part==='.git')))
      throw Error('forge_repository_git_path_invalid');
    if(input.staged!==undefined&&typeof input.staged!=='boolean')
      throw Error('forge_repository_git_stage_invalid');
    const scope=await this.authorize(input);
    const cmd=['diff','--no-ext-diff','--no-textconv','--no-color',
      '--ignore-submodules=all','--unified=3'];
    if(input.staged===true)cmd.push('--cached');
    cmd.push('--');
    if(relative)cmd.push(':(top,literal)'+relative);
    const output=await this.gitOutput(scope,cmd);
    const bytes=Buffer.from(output,'utf8');
    const after=await this.authorize(input);
    if(!same(after.root,scope.root)||after.head!==scope.head)
      throw Error('forge_repository_read_scope_changed');
    const max=32*1024;
    return {schema:'ordax.forge.repository-git-diff/1',
      repository:scope.repository,taskId:scope.taskId,gitHeadSha:scope.head,
      path:relative,staged:input.staged===true,
      patch:bytes.subarray(0,max).toString('utf8'),
      bytes:bytes.length,truncated:bytes.length>max,
      ownerGrantVerified:true,rootPathExposed:false,
      source:'forge_native_owner_read_port'};
  }
  async gitLog(input={}){
    const scope=await this.authorize(input);
    // Read only the current, already-verified HEAD. No input-supplied ref,
    // revspec, Git flags or path can expand this authority.
    const output=await this.gitOutput(scope,['-c','log.showSignature=false',
      'log','--no-color','--max-count=21',
      '--format=%H%x09%ct%x09%s','HEAD','--']);
    const rows=output.split(/\r?\n/u).filter(Boolean);
    const commits=rows.slice(0,20).map(line=>{
      const [sha,unixTime,...subjectParts]=line.split('\t');
      if(!SHA.test(sha)||!/^\d{1,12}$/.test(unixTime))
        throw Error('forge_repository_git_log_invalid');
      return {sha,committedAtUnix:Number(unixTime),
        subject:subjectParts.join('\t').slice(0,180)};
    });
    const after=await this.authorize(input);
    if(!same(after.root,scope.root)||after.head!==scope.head)
      throw Error('forge_repository_read_scope_changed');
    return {schema:'ordax.forge.repository-git-log/1',
      repository:scope.repository,taskId:scope.taskId,gitHeadSha:scope.head,
      commits,returned:commits.length,truncated:rows.length>20,
      ownerGrantVerified:true,rootPathExposed:false,
      source:'forge_native_owner_read_port'};
  }
  async gitBranches(input={}){
    const scope=await this.authorize(input);
    const output=await this.gitOutput(scope,['for-each-ref','--count=41',
      '--sort=-committerdate','--format=%(refname:short)%09%(objectname)',
      'refs/heads']);
    const rows=output.split(/\r?\n/u).filter(Boolean);
    const branches=rows.slice(0,40).map(line=>{
      const separator=line.lastIndexOf('\t');
      if(separator<1||!SHA.test(line.slice(separator+1)))
        throw Error('forge_repository_git_branches_invalid');
      return {name:line.slice(0,separator),sha:line.slice(separator+1)};
    });
    const after=await this.authorize(input);
    if(!same(after.root,scope.root)||after.head!==scope.head)
      throw Error('forge_repository_read_scope_changed');
    return {schema:'ordax.forge.repository-git-branches/1',
      repository:scope.repository,taskId:scope.taskId,gitHeadSha:scope.head,
      branches,returned:branches.length,truncated:rows.length>40,
      ownerGrantVerified:true,rootPathExposed:false,
      source:'forge_native_owner_read_port'};
  }
  async inspect(args){
    const verified=await this.authorize(args);
    return {schema:'ordax.forge.repository-read-proof/1',
      projectId:verified.projectId,taskId:verified.taskId,
      repository:verified.repository,headSha:verified.head,
      originVerified:true,ownerGrantVerified:true,
      readAvailable:true,writeAuthorized:false,rootPathExposed:false,
      source:'forge_native_owner_read_port'};
  }
  // Shared bounded file read, used by the single-file tool and integration.
  // One approved scope and a final recheck, not one Git roundtrip per file.
  async readFiles(args,paths,{absentPaths=[]}={}){
    if(!Array.isArray(paths)||paths.length<1||paths.length>FORGE_INTEGRATION_MAX_PATHS||
      new Set(paths).size!==paths.length)throw Error('forge_repository_read_scope_invalid');
    const scope=await this.authorize(args);
    const rootIdentitySha256=forgeRepositoryRootDigest(scope.root);
    const broker=new ForgeProjectFiles({root:scope.root,
      workspaceLookup:()=>scope.root,requireOwnerBinding:true});
    if(!Array.isArray(absentPaths)||new Set(absentPaths).size!==absentPaths.length||absentPaths.some(p=>!paths.includes(p)))
      throw Error('forge_repository_read_scope_invalid');
    const absent=new Set(absentPaths);
    const files=paths.map(relative=>absent.has(relative)
      ?{path:relative,absent:broker.assertAbsent(scope.projectId,relative,scope.taskId)}
      :broker.read(scope.projectId,relative,scope.taskId));
    const after=await this.authorize(args);
    if(!same(after.root,scope.root)||after.head!==scope.head||
       forgeRepositoryRootDigest(after.root)!==rootIdentitySha256)
      throw Error('forge_repository_read_scope_changed');
    return {files,rootIdentitySha256,gitHeadSha:scope.head,taskId:scope.taskId,repository:scope.repository};
  }
  async read(args){
    const proof=await this.readFiles(args,[args.path]),result=proof.files[0];
    return {schema:'ordax.forge.repository-file-read/1',
      repository:proof.repository,taskId:proof.taskId,
      path:result.path,content:result.content,bytes:result.bytes,
      sha256:result.sha256,gitHeadSha:proof.gitHeadSha,
      source:'forge_native_owner_read_port',ownerGrantVerified:true,
      externalEffectVerified:false,rootPathExposed:false};
  }
  async list({...args}){
    const scope=await this.authorize(args);
    const broker=new ForgeProjectFiles({root:scope.root,
      workspaceLookup:()=>scope.root,requireOwnerBinding:true});
    const result=broker.list(scope.projectId,args.directory||'',scope.taskId);
    const after=await this.authorize(args);
    if(!same(after.root,scope.root)||after.head!==scope.head)
      throw Error('forge_repository_read_scope_changed');
    return {schema:'ordax.forge.repository-file-list/1',
      repository:scope.repository,taskId:scope.taskId,
      directory:result.directory,exists:result.exists,
      entries:result.entries,truncated:result.truncated,
      gitHeadSha:scope.head,ownerGrantVerified:true,
      rootPathExposed:false,source:'forge_native_owner_read_port'};
  }
}

/**
 * Forge-native write capability. Never advertised unless a trusted Owner
 * process injects a separately approved WRITE port. The read-only local
 * binding cannot mint or satisfy this permission.
 */
export class ForgeRepositoryOwnerWritePort extends ForgeRepositoryOwnerReadPort {
  async write(input={}) {
    const scope=await this.authorize(input,'write');
    if(input.expectedHeadSha!==scope.head)
      throw Error('forge_repository_head_version_conflict');
    const broker=new ForgeProjectFiles({root:scope.root,
      workspaceLookup:()=>scope.root,requireOwnerBinding:true});
    // No filesystem mutation has been attempted before this last preflight.
    const rootIdentitySha256=forgeRepositoryRootDigest(scope.root);
    const before=await this.authorize(input,'write');
    if(!same(before.root,scope.root)||before.head!==scope.head||forgeRepositoryRootDigest(before.root)!==rootIdentitySha256)
      throw Error('forge_repository_write_scope_changed');
    let attempted=false;
    try {
      attempted=true;
      const result=input.destination!==undefined
        ?broker.move(scope.projectId,input.path,input.destination,input.expectedSha256,scope.taskId)
        :input.remove===true
        ?broker.remove(scope.projectId,input.path,input.expectedSha256,scope.taskId)
        :broker.write(scope.projectId,input.path,input.content,input.expectedSha256??null,scope.taskId);
      // A revoked grant, changed root or Git HEAD after the write produces an
      // UNCERTAIN receipt, not a false failure or permission to repeat effects.
      const after=await this.authorize(input,'write');
      if(!same(after.root,scope.root)||after.head!==scope.head||forgeRepositoryRootDigest(after.root)!==rootIdentitySha256)
        throw Error('forge_repository_write_scope_changed');
      return {schema:input.destination!==undefined?'ordax.forge.repository-file-move/1':input.remove===true?'ordax.forge.repository-file-remove/1':'ordax.forge.repository-file-write/1',
        projectId:scope.projectId,taskId:scope.taskId,
        repository:scope.repository,path:result.path,
        ...(input.destination!==undefined?{destination:result.destination,previousSha256:result.previousSha256,absent:result.absent,sha256:result.sha256,bytes:result.bytes}:input.remove===true?{previousSha256:result.previousSha256,absent:result.absent}:
          {bytes:result.bytes,sha256:result.sha256,created:result.created}),
        gitHeadSha:scope.head,rootIdentitySha256,verified:result.verified,
        verification:result.verification,externalEffectVerified:result.verified===true,
        ownerGrantVerified:true,rootPathExposed:false,
        source:'forge_native_owner_write_port'};
    } catch(error) {
      if(attempted)error.repositoryEffectUncertain=true;
      throw error;
    }
  }
}
