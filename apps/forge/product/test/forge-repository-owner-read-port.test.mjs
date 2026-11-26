import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {Store} from '../src/store.mjs';
import {createOrchestratorKernel} from '../src/orchestrator-kernel.mjs';
import {activateDedicatedForgeProject} from '../src/forge-dedicated-project.mjs';
import {ForgeRepositoryOwnerProcessPort} from '../src/forge-repository-owner-process-port.mjs';
import {ForgeRepositoryOwnerReadPort,ForgeRepositoryOwnerWritePort} from '../src/forge-repository-owner-read-port.mjs';
import {createOrchestratorMcp} from '../src/orchestrator-mcp.mjs';
import {dedicatedForgeMcpOperations} from '../src/forge-dedicated-project.mjs';
import {FORGE_APP_MCP_OPERATIONS} from '../src/forge-loopback-mcp.mjs';
import {FORGE_NATIVE_OAUTH_CLIENT_ID} from '../src/forge-product-session.mjs';
import {forgeExternalProcessEnvironment} from '../src/forge-external-process-environment.mjs';

const REPO='ordaxsystems/ordax-apps';
const run=(cwd,...argv)=>execFileSync('git',argv,{cwd,encoding:'utf8',timeout:10000,windowsHide:true}).trim();
async function fixture(t,{validation=false,integration=false,remote=false,paths=['README.md']}={}){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-repository-read-'));
  const root=path.join(dir,'repository');fs.mkdirSync(root);
  run(root,'init','-q');run(root,'config','user.email','forge-test@example.invalid');
  run(root,'config','user.name','Forge Test');
  if(integration)run(root,'config','core.autocrlf','false');
  run(root,'remote','add','origin','https://github.com/ordaxsystems/ordax-apps.git');
  fs.writeFileSync(path.join(root,'README.md'),'read-only contract\n');
  run(root,'add','README.md');run(root,'commit','-qm','fixture');
  if(integration)run(root,'branch','-M','main');
  const store=new Store(path.join(dir,'app.sqlite'));
  t.after(()=>{store.close();fs.rmSync(dir,{recursive:true,force:true})});
  let kernel;
  kernel=createOrchestratorKernel({store,
    authorize:({context})=>context===kernel?.context});
  const svc=kernel.service,ctx=kernel.context;
  const scope=activateDedicatedForgeProject(svc);
  const catalog={read:()=>({available:true,checkedOrigin:true,
    repositories:[{repo:REPO},{repo:'ordaxsystems/ordax-os'}]})};
  svc.repositoryCatalogPort=catalog;
  const orchestrators=await svc.invoke(ctx,'orchestrators_list',{projectId:scope.projectId});
  const work=await svc.invoke(ctx,'work_create',{
    projectId:scope.projectId,
    orchestratorId:orchestrators.orchestrators[0].id,
    title:'Review repository',requestId:'read_port_create',
    ...(validation?{validationRepository:REPO,validationHeadSha:run(root,'rev-parse','HEAD'),validationArgv:[process.execPath,'--version']}: {}),
    ...(integration?{validationRepository:REPO,integrationBaseSha:run(root,'rev-parse','HEAD'),integrationPaths:paths,...(remote?{integrationRequireRemoteMain:true}:{}),validationArgv:[process.execPath,'--version']}: {})});
  const taskId=work.result.taskId;
  const claim=await svc.invoke(ctx,'work_claim',{projectId:scope.projectId,taskId,
    action:'acquire',chatLabel:'fixture',requestId:'read_port_claim'});
  await svc.invoke(ctx,'work_repositories_set',{projectId:scope.projectId,taskId,
    claimToken:claim.result.claimToken,claimGeneration:claim.result.claim.generation,
    repositories:[REPO],requestId:'read_port_assign'});
  const stat=fs.statSync(root,{bigint:true});
  const identity=stat.dev.toString()+':'+stat.ino.toString();
  const binding={projectId:scope.projectId,taskId,repository:REPO,
    root,rootIdentity:identity,ownerApproved:true,readAuthorized:true,
    authority:'forge_native_owner',
    validUntil:new Date(Date.now()+120000).toISOString(),
    attestation:{
      schema:'ordax.forge.owner-repository-read-attestation/1',
      source:'forge_platform_runtime',forgeClientId:FORGE_NATIVE_OAUTH_CLIENT_ID,
      deviceId:'33333333-3333-4333-8333-333333333333',
      projectId:scope.projectId,taskId,repository:REPO,
      ownerConfirmed:true,deviceBindingAttested:true,
      repositoryReadGranted:true,verifiedAt:new Date().toISOString()
    }};
  const grant=()=>binding;
  const port=new ForgeRepositoryOwnerReadPort({
    store,repositoryCatalog:catalog,resolveOwnerBinding:grant});
  return {store,root,scope,taskId,binding,port,dir,catalog,service:svc,context:ctx,claim:claim.result};
}

test('Forge-native read port verifies exact Task, owner grant, Git origin/HEAD and reuses existing safe file broker',async t=>{
  const f=await fixture(t),args={projectId:f.scope.projectId,taskId:f.taskId,repository:REPO};
  const inspection=f.port.inspect(args);
  const first=await Promise.race([inspection.then(()=> 'inspection'),new Promise(resolve=>setImmediate(()=>resolve('event_loop')))]);
  assert.equal(first,'event_loop','native Git verification must not block the Host event loop');
  const proof=await inspection;
  assert.equal(proof.originVerified,true);
  assert.equal(proof.ownerGrantVerified,true);
  assert.equal(proof.rootPathExposed,false);
  assert.match(proof.headSha,/^[a-f0-9]{40}$/);
  const file=await f.port.read({...args,path:'README.md'});
  assert.equal(file.content,'read-only contract\n');
  assert.equal(file.sha256,'e42a6beff992cb7c7934a00d2431525575034e299ffa008031ee3b67906f8f6a');
  assert.equal(file.gitHeadSha,proof.headSha);
  assert.equal(file.rootPathExposed,false);
  const list=await f.port.list({...args,directory:''});
  assert.equal(list.entries.some(entry=>entry.name==='README.md'),true);
  assert.equal(list.entries.find(entry=>entry.name==='.git')?.kind,'directory');
  await assert.rejects(f.port.read({...args,path:'../README.md'}),/forge_file_path_invalid/);
  await assert.rejects(f.port.read({...args,path:'.git/config'}),/forge_file_path_invalid/);
});

test('R2 Git log and branch discovery use only scoped Owner read and exact HEAD',async t=>{
  const f=await fixture(t);
  const args={projectId:f.scope.projectId,taskId:f.taskId,repository:REPO};
  fs.writeFileSync(path.join(f.root,'README.md'),'new git history proof\n');
  run(f.root,'add','README.md');
  run(f.root,'commit','-qm','Second verified commit');
  run(f.root,'branch','review-audit');
  const expectedHead=run(f.root,'rev-parse','HEAD');
  const log=await f.port.gitLog(args);
  assert.equal(log.gitHeadSha,expectedHead);
  assert.equal(log.commits[0].sha,expectedHead);
  assert.equal(log.commits[0].subject,'Second verified commit');
  assert.equal(log.commits.length,2);
  assert.equal(log.truncated,false);
  assert.equal(log.rootPathExposed,false);
  const branches=await f.port.gitBranches(args);
  assert.equal(branches.gitHeadSha,expectedHead);
  assert.ok(branches.branches.some(b=>b.name==='review-audit'&&b.sha===expectedHead));
  assert.equal(branches.rootPathExposed,false);
  f.service.repositoryReadPort=f.port;
  const claimArgs={...args,claimToken:f.claim.claimToken,
    claimGeneration:f.claim.claim.generation};
  assert.equal((await f.service.invoke(f.context,'repository_git_log',claimArgs))
    .commits[0].sha,expectedHead);
  assert.ok((await f.service.invoke(f.context,'repository_git_branches',claimArgs))
    .branches.some(b=>b.name==='review-audit'));
  const catalog=dedicatedForgeMcpOperations(f.store,FORGE_APP_MCP_OPERATIONS,
    {repositoryReadPortAvailable:true});
  assert.ok(catalog.includes('repository_git_log'));
  assert.ok(catalog.includes('repository_git_branches'));
  const mcp=createOrchestratorMcp({service:f.service,
    getContext:()=>f.context,allowedOperations:catalog});
  const initialized=await mcp.handle({jsonrpc:'2.0',id:1,method:'initialize',
    params:{protocolVersion:'2025-06-18',capabilities:{},
      clientInfo:{name:'r2-history',version:'1'}}});
  assert.ok(initialized.result);
  await mcp.handle({jsonrpc:'2.0',method:'notifications/initialized'});
  const tools=await mcp.handle({jsonrpc:'2.0',id:2,method:'tools/list'});
  assert.ok(tools.result.tools.some(x=>x.name==='forge_repository_git_log'));
  assert.ok(tools.result.tools.some(x=>x.name==='forge_repository_git_branches'));
  assert.equal(run(f.root,'rev-parse','HEAD'),expectedHead);
});
test('R2 Git history fails closed when grant expires or Task claim is released',async t=>{
  const f=await fixture(t);
  const args={projectId:f.scope.projectId,taskId:f.taskId,repository:REPO};
  const revoked=new ForgeRepositoryOwnerReadPort({store:f.store,
    repositoryCatalog:f.catalog,resolveOwnerBinding:()=>null});
  await assert.rejects(revoked.gitLog(args),/forge_repository_owner_port_and_grant_required/);
  await assert.rejects(revoked.gitBranches(args),/forge_repository_owner_port_and_grant_required/);
  f.service.repositoryReadPort=f.port;
  await f.service.invoke(f.context,'work_claim',{
    action:'release',projectId:f.scope.projectId,taskId:f.taskId,
    requestId:'r2_history_release',claimToken:f.claim.claimToken,
    generation:f.claim.claim.generation});
  const claimArgs={...args,claimToken:f.claim.claimToken,
    claimGeneration:f.claim.claim.generation};
  await assert.rejects(f.service.invoke(f.context,'repository_git_log',claimArgs),
    /forge_work_claim_not_owned/);
  await assert.rejects(f.service.invoke(f.context,'repository_git_branches',claimArgs),
    /forge_work_claim_not_owned/);
});

test('R2 Git status and diff stay Owner/Task scoped, bounded and read-only',async t=>{
  const f=await fixture(t);
  const args={projectId:f.scope.projectId,taskId:f.taskId,repository:REPO};
  fs.writeFileSync(path.join(f.root,'README.md'),'changed by R2 git read proof\n');
  fs.writeFileSync(path.join(f.root,'NEWFILE.md'),'untracked\n');
  const before=run(f.root,'rev-parse','HEAD');
  const status=await f.port.gitStatus(args);
  assert.equal(status.clean,false);
  assert.equal(status.rootPathExposed,false);
  assert.equal(status.gitHeadSha,before);
  assert.equal(status.branch!==null,true);
  f.service.repositoryReadPort=f.port;
  const serviceStatus=await f.service.invoke(f.context,'repository_git_status',{
    ...args,claimToken:f.claim.claimToken,
    claimGeneration:f.claim.claim.generation});
  assert.equal(serviceStatus.clean,false);
  assert.equal(serviceStatus.rootPathExposed,false);
  assert.ok(status.entries.some(entry=>entry.includes('README.md')));
  assert.ok(status.entries.some(entry=>entry.includes('NEWFILE.md')));
  const diff=await f.port.gitDiff({...args,path:'README.md'});
  assert.equal(diff.gitHeadSha,before);
  assert.equal(diff.staged,false);
  assert.equal(diff.truncated,false);
  assert.match(diff.patch,/changed by R2 git read proof/);
  assert.equal(diff.rootPathExposed,false);
  assert.equal((await f.port.gitDiff({...args,path:'README.md',staged:true})).patch,'');
  for(const badPath of ['../README.md','.git/config','src/../README.md',':(top)README.md',
    '/etc/passwd','dir\\file.md']){
    await assert.rejects(f.port.gitDiff({...args,path:badPath}),
      /forge_repository_git_path_invalid/);
  }
  await assert.rejects(f.port.gitDiff({...args,staged:'yes'}),
    /forge_repository_git_stage_invalid/);
  assert.equal(run(f.root,'rev-parse','HEAD'),before);
  assert.equal(fs.readFileSync(path.join(f.root,'README.md'),'utf8'),
    'changed by R2 git read proof\n');
});
test('R2 Git reads reject revoked Owner grant and stale Task claim',async t=>{
  const f=await fixture(t),args={projectId:f.scope.projectId,taskId:f.taskId,repository:REPO};
  const port=new ForgeRepositoryOwnerReadPort({
    store:f.store,repositoryCatalog:f.catalog,resolveOwnerBinding:()=>null});
  await assert.rejects(port.gitStatus(args),/forge_repository_owner_port_and_grant_required/);
  await assert.rejects(port.gitDiff(args),/forge_repository_owner_port_and_grant_required/);
  f.service.repositoryReadPort=f.port;
  await f.service.invoke(f.context,'work_claim',{projectId:f.scope.projectId,taskId:f.taskId,
    action:'release',claimToken:f.claim.claimToken,
    generation:f.claim.claim.generation,requestId:'r2_git_read_release'});
  await assert.rejects(f.service.invoke(f.context,'repository_git_status',{
    ...args,claimToken:f.claim.claimToken,claimGeneration:f.claim.claim.generation}),
    /forge_work_claim/);
});

test('Forge native external child environment strips privileged bridge and provider tokens',()=>{
  const env=forgeExternalProcessEnvironment({PATH:'C:/Windows',HOME:'C:/profile',
    ORDAX_BRIDGE_TOKEN:'secret',FORGE_MCP_OAUTH:'secret',
    NODE_OPTIONS:'--require secret.js',ELECTRON_RUN_AS_NODE:'1'});
  assert.deepEqual(env,{PATH:'C:/Windows',HOME:'C:/profile'});
});
test('Forge-native per-repository reader fails closed without exact owner grant, manifest scope or verified root',async t=>{
  const f=await fixture(t),args={projectId:f.scope.projectId,taskId:f.taskId,repository:REPO};
  const port=grant=>new ForgeRepositoryOwnerReadPort({store:f.store,
    repositoryCatalog:f.catalog,resolveOwnerBinding:()=>grant});
  await assert.rejects(port(null).inspect(args),/forge_repository_owner_port_and_grant_required/);
  await assert.rejects(port({...f.binding,ownerApproved:false}).inspect(args),/forge_repository_owner_port_and_grant_required/);
  await assert.rejects(port({...f.binding,readAuthorized:false}).inspect(args),/forge_repository_owner_port_and_grant_required/);
  await assert.rejects(port({...f.binding,validUntil:'2000-01-01T00:00:00Z'}).inspect(args),/forge_repository_owner_port_and_grant_required/);
  await assert.rejects(port({...f.binding,taskId:'task_other'}).inspect(args),/forge_repository_owner_port_and_grant_required/);
  await assert.rejects(f.port.inspect({...args,repository:'ordaxsystems/ordax-os'}),/forge_task_repository_scope_not_assigned/);
  run(f.root,'remote','set-url','origin','https://github.com/unknown/other.git');
  await assert.rejects(f.port.inspect(args),/forge_repository_origin_mismatch/);
});

test('Forge-native reader rechecks authorization after I/O and does not reveal file after revocation',async t=>{
  const f=await fixture(t),args={projectId:f.scope.projectId,taskId:f.taskId,repository:REPO};
  let calls=0;
  const port=new ForgeRepositoryOwnerReadPort({store:f.store,
    repositoryCatalog:f.catalog,resolveOwnerBinding:()=>{
      calls++;
      return calls===1?f.binding:null;
    }});
  await assert.rejects(port.read({...args,path:'README.md'}),
    /forge_repository_owner_port_and_grant_required/);
});

test('dedicated MCP hides native reads without Owner port and serves only scoped read with one',async t=>{
  const f=await fixture(t);
  const missing=dedicatedForgeMcpOperations(f.store,FORGE_APP_MCP_OPERATIONS);
  assert.equal(missing.includes('repository_file_read'),false);
  assert.equal(missing.includes('repository_git_status'),false);
  assert.equal(missing.includes('repository_git_diff'),false);
  assert.equal(missing.includes('repository_inspect'),false);
  assert.equal(missing.includes('repository_files_list'),false);
  const present=dedicatedForgeMcpOperations(f.store,FORGE_APP_MCP_OPERATIONS,
    {repositoryReadPortAvailable:true});
  assert.equal(present.includes('repository_file_read'),true);
  assert.equal(present.includes('repository_git_status'),true);
  assert.equal(present.includes('repository_git_diff'),true);
  assert.equal(present.includes('repository_inspect'),true);
  assert.equal(present.includes('repository_files_list'),true);
  await assert.rejects(f.service.invoke(f.context,'repository_file_read',{
    projectId:f.scope.projectId,taskId:f.taskId,repository:REPO,
    claimToken:f.claim.claimToken,claimGeneration:f.claim.claim.generation,
    path:'README.md'
  }),/forge_repository_owner_port_and_grant_required/);
  f.service.repositoryReadPort=f.port;
  const mcp=createOrchestratorMcp({
    service:f.service,getContext:()=>f.context,allowedOperations:present
  });
  const hello=await mcp.handle({jsonrpc:'2.0',id:1,method:'initialize',
    params:{protocolVersion:'2025-06-18',capabilities:{},
      clientInfo:{name:'read-port-test',version:'1'}}});
  assert.ok(hello.result);
  await mcp.handle({jsonrpc:'2.0',method:'notifications/initialized'});
  const tools=await mcp.handle({jsonrpc:'2.0',id:2,method:'tools/list'});
  assert.equal(tools.result.tools.some(x=>x.name==='forge_repository_file_read'),true);
  assert.equal(tools.result.tools.some(x=>x.name==='forge_repository_inspect'),true);
  assert.equal(tools.result.tools.some(x=>x.name==='forge_repository_git_status'),true);
  assert.equal(tools.result.tools.some(x=>x.name==='forge_repository_git_diff'),true);
  const output=await mcp.handle({jsonrpc:'2.0',id:3,method:'tools/call',
    params:{name:'forge_repository_file_read',arguments:{
      projectId:f.scope.projectId,taskId:f.taskId,repository:REPO,
    claimToken:f.claim.claimToken,claimGeneration:f.claim.claim.generation,
    path:'README.md'
    }}});
  assert.equal(output.result.structuredContent.content,'read-only contract\n');
  assert.equal(output.result.structuredContent.rootPathExposed,false);
  const inspected=await mcp.handle({jsonrpc:'2.0',id:4,method:'tools/call',
    params:{name:'forge_repository_inspect',arguments:{
      projectId:f.scope.projectId,taskId:f.taskId,repository:REPO,
      claimToken:f.claim.claimToken,claimGeneration:f.claim.claim.generation
    }}});
  assert.equal(inspected.result.structuredContent.originVerified,true);
  assert.equal(inspected.result.structuredContent.ownerGrantVerified,true);
  assert.equal(inspected.result.structuredContent.rootPathExposed,false);
  assert.match(inspected.result.structuredContent.headSha,/^[a-f0-9]{40}$/);
  assert.equal(f.store.db.prepare('SELECT COUNT(*) AS n FROM lab_command_receipts').get().n>0,true);
});


test('native repository read rejects forged or stale Forge OAuth/Runtime claims',async t=>{
  const f=await fixture(t);
  const args={projectId:f.scope.projectId,taskId:f.taskId,repository:REPO};
  const cases=[
    {...f.binding,attestation:{...f.binding.attestation,forgeClientId:'22222222-2222-4222-8222-222222222222'}},
    {...f.binding,attestation:{...f.binding.attestation,deviceBindingAttested:false}},
    {...f.binding,attestation:{...f.binding.attestation,repositoryReadGranted:false}},
    {...f.binding,attestation:{...f.binding.attestation,ownerConfirmed:false}},
    {...f.binding,attestation:{...f.binding.attestation,taskId:'task_other'}},
    {...f.binding,attestation:{...f.binding.attestation,source:'forge_prompt_not_authority'}},
    {...f.binding,attestation:{...f.binding.attestation,verifiedAt:'2020-01-01T00:00:00Z'}},
    {...f.binding,validUntil:'2099-01-01T00:00:00Z'},
    {...f.binding,rootIdentity:'0:0'}
  ];
  for(let i=0;i<cases.length;i++){
    const port=new ForgeRepositoryOwnerReadPort({store:f.store,
      repositoryCatalog:f.catalog,resolveOwnerBinding:async()=>cases[i]});
    await assert.rejects(port.inspect(args),
      /forge_repository_owner_port_and_grant_required|forge_repository_root_reparse_denied/,
      'forged grant case '+i);
  }
});

test('released Task claim cannot read files even while a valid Owner binding remains',async t=>{
  const f=await fixture(t);
  const input={projectId:f.scope.projectId,taskId:f.taskId,repository:REPO,
    claimToken:f.claim.claimToken,claimGeneration:f.claim.claim.generation,
    path:'README.md'};
  f.service.repositoryReadPort=f.port;
  const result=await f.service.invoke(f.context,'repository_file_read',input);
  assert.equal(result.content,'read-only contract\n');
  await f.service.invoke(f.context,'work_claim',{
    action:'release',projectId:f.scope.projectId,taskId:f.taskId,
    requestId:'read_port_release_claim',
    claimToken:f.claim.claimToken,generation:f.claim.claim.generation
  });
  await assert.rejects(f.service.invoke(f.context,'repository_file_read',input),
    /forge_work_claim_not_owned/);
  await assert.rejects(f.service.invoke(f.context,'repository_inspect',{
    projectId:input.projectId,taskId:input.taskId,repository:input.repository,
    claimToken:input.claimToken,claimGeneration:input.claimGeneration
  }),/forge_work_claim_not_owned/);
});

test('claim revoked during asynchronous Owner verification never reveals physical file bytes',async t=>{
  const f=await fixture(t);
  let resume=()=>{},started=()=>{};
  const entered=new Promise(resolve=>{started=resolve});
  const paused=new Promise(resolve=>{resume=resolve});
  let count=0;
  f.service.repositoryReadPort=new ForgeRepositoryOwnerReadPort({
    store:f.store,repositoryCatalog:f.catalog,
    resolveOwnerBinding:async()=>{
      if(++count===1){started();await paused}
      return f.binding;
    }
  });
  const input={projectId:f.scope.projectId,taskId:f.taskId,repository:REPO,
    claimToken:f.claim.claimToken,claimGeneration:f.claim.claim.generation,
    path:'README.md'};
  const pending=f.service.invoke(f.context,'repository_file_read',input);
  await entered;
  await f.service.invoke(f.context,'work_claim',{
    action:'release',projectId:f.scope.projectId,taskId:f.taskId,
    requestId:'read_port_revoke_inflight',
    claimToken:f.claim.claimToken,generation:f.claim.claim.generation
  });
  resume();
  await assert.rejects(pending,/forge_work_claim_not_owned/);
});

const writableGrant=f=>({
  ...f.binding,writeAuthorized:true,
  attestation:{...f.binding.attestation,
    schema:'ordax.forge.owner-repository-write-attestation/1',
    repositoryWriteGranted:true}
});
const newWriteInput=f=>({
  projectId:f.scope.projectId,taskId:f.taskId,repository:REPO,
  claimToken:f.claim.claimToken,claimGeneration:f.claim.claim.generation,
  requestId:'r1_owner_write_first',path:'NEWFILE.md',content:'Forge CAS proof\n',
  expectedHeadSha:run(f.root,'rev-parse','HEAD')
});
const makeWritePort=(f,resolver)=>new ForgeRepositoryOwnerWritePort({
  store:f.store,repositoryCatalog:f.catalog,resolveOwnerBinding:resolver
});

test('R1 write port stays hidden without Owner WRITE authority and never upgrades a read grant',async t=>{
  const f=await fixture(t);
  assert.equal(dedicatedForgeMcpOperations(f.store,FORGE_APP_MCP_OPERATIONS)
    .includes('repository_file_write'),false);
  assert.equal(dedicatedForgeMcpOperations(f.store,FORGE_APP_MCP_OPERATIONS,
    {repositoryReadPortAvailable:true}).includes('repository_file_write'),false);
  const input=newWriteInput(f);
  f.service.repositoryWritePort=makeWritePort(f,()=>f.binding);
  await assert.rejects(f.service.invoke(f.context,'repository_file_write',input),
    /forge_repository_owner_port_and_grant_required/);
  assert.equal(fs.existsSync(path.join(f.root,input.path)),false);
});

test('R1 native repository write is CAS, HEAD-fenced, idempotent and receipt-backed',async t=>{
  const f=await fixture(t),grant=writableGrant(f);
  f.service.repositoryWritePort=makeWritePort(f,()=>grant);
  const input=newWriteInput(f);
  const enabled=dedicatedForgeMcpOperations(f.store,FORGE_APP_MCP_OPERATIONS,
    {repositoryWritePortAvailable:true});
  assert.equal(enabled.includes('repository_file_write'),true);
  const first=await f.service.invoke(f.context,'repository_file_write',input);
  assert.equal(first.status,'succeeded');
  assert.equal(first.result.verified,true);
  assert.equal(first.result.rootPathExposed,false);
  assert.equal(first.result.gitHeadSha,input.expectedHeadSha);
  assert.equal(fs.readFileSync(path.join(f.root,input.path),'utf8'),input.content);
  const replay=await f.service.invoke(f.context,'repository_file_write',input);
  assert.equal(replay.commandId,first.commandId);
  assert.equal(replay.status,'succeeded');
  assert.equal(fs.readFileSync(path.join(f.root,input.path),'utf8'),input.content);
  await assert.rejects(f.service.invoke(f.context,'repository_file_write',{
    ...input,requestId:'r1_write_stale_head',expectedHeadSha:'a'.repeat(40)
  }),/forge_repository_head_version_conflict/);
  const stale=await f.service.invoke(f.context,'repository_file_write',{
    ...input,requestId:'r1_write_bad_cas',content:'change without SHA\n'
  }).catch(error=>error);
  assert.match(String(stale?.message||''),/forge_file_version_conflict/);
  assert.equal(fs.readFileSync(path.join(f.root,input.path),'utf8'),input.content);
  const second=await f.service.invoke(f.context,'repository_file_write',{
    ...input,requestId:'r1_write_compare_swap',content:'second revision\n',
    expectedSha256:first.result.sha256
  });
  assert.equal(second.status,'succeeded');
  assert.equal(second.result.created,false);
  assert.equal(fs.readFileSync(path.join(f.root,input.path),'utf8'),'second revision\n');
  await assert.rejects(f.service.invoke(f.context,'repository_file_write',{
    ...input,requestId:'r1_write_traversal',path:'../escape.md'
  }),/orchestrator_invalid_input|forge_file_path_invalid/);
});

test('R1 uncertain write is recorded and never replayed after grant revocation',async t=>{
  const f=await fixture(t),grant=writableGrant(f);
  let checks=0;
  f.service.repositoryWritePort=makeWritePort(f,()=>{
    checks++;
    return checks<=2?grant:null;
  });
  const input=newWriteInput(f);
  await assert.rejects(f.service.invoke(f.context,'repository_file_write',input),
    /forge_repository_owner_port_and_grant_required/);
  const saved=f.store.db.prepare('SELECT id,status FROM lab_command_receipts WHERE request_id=?')
    .get(input.requestId);
  assert.equal(saved.status,'uncertain');
  assert.equal(fs.readFileSync(path.join(f.root,input.path),'utf8'),input.content);
  const replay=await f.service.invoke(f.context,'repository_file_write',input);
  assert.equal(replay.commandId,saved.id);
  assert.equal(replay.status,'uncertain');
  assert.equal(checks,3,'same requestId must never attempt a second physical write');
});

test('R1 released claim cannot perform an Owner-approved write',async t=>{
  const f=await fixture(t),grant=writableGrant(f);
  f.service.repositoryWritePort=makeWritePort(f,()=>grant);
  await f.service.invoke(f.context,'work_claim',{
    action:'release',projectId:f.scope.projectId,taskId:f.taskId,
    requestId:'r1_release_before_write',
    claimToken:f.claim.claimToken,generation:f.claim.claim.generation
  });
  const input=newWriteInput(f);
  await assert.rejects(f.service.invoke(f.context,'repository_file_write',input),
    /forge_work_claim_not_owned/);
  assert.equal(fs.existsSync(path.join(f.root,input.path)),false);
});

test('R1 status and live MCP tools reflect native Owner ports and revoke without reconnect',async t=>{
  const f=await fixture(t);
  const mcp=createOrchestratorMcp({
    service:f.service,getContext:()=>f.context,
    allowedOperations:()=>dedicatedForgeMcpOperations(
      f.store,FORGE_APP_MCP_OPERATIONS,{
        repositoryReadPortAvailable:Boolean(f.service.repositoryReadPort),
        repositoryWritePortAvailable:Boolean(f.service.repositoryWritePort)
      })
  });
  const init=await mcp.handle({jsonrpc:'2.0',id:1,method:'initialize',
    params:{protocolVersion:'2025-11-25',capabilities:{},
      clientInfo:{name:'owner-port-discovery-test',version:'1'}}});
  assert.ok(init.result);
  await mcp.handle({jsonrpc:'2.0',method:'notifications/initialized'});
  const listed=async id=>(await mcp.handle({
    jsonrpc:'2.0',id,method:'tools/list',params:{}
  })).result.tools.map(tool=>tool.name);
  const status=()=>f.service.invoke(f.context,'status',{});

  const before=await status();
  assert.equal(before.repositoryReadPortAvailable,false);
  assert.equal(before.repositoryWritePortAvailable,false);
  assert.equal(before.tools.includes('forge_repository_file_read'),false);
  assert.equal((await listed(2)).includes('forge_repository_file_read'),false);

  f.service.repositoryReadPort=f.port;
  const read=await status();
  assert.equal(read.repositoryReadPortAvailable,true);
  assert.equal(read.repositoryWritePortAvailable,false);
  assert.equal(read.repositoryPortAvailable,true);
  assert.equal(read.tools.includes('forge_repository_file_read'),true);
  assert.equal(read.tools.includes('forge_repository_file_write'),false);
  assert.equal((await listed(3)).includes('forge_repository_inspect'),true);
  assert.equal((await listed(4)).includes('forge_repository_file_read'),true);
  assert.equal((await listed(5)).includes('forge_repository_file_write'),false);

  f.service.repositoryWritePort=makeWritePort(f,()=>writableGrant(f));
  const full=await status();
  assert.equal(full.repositoryReadPortAvailable,true);
  assert.equal(full.repositoryWritePortAvailable,true);
  assert.equal(full.tools.includes('forge_repository_file_write'),true);
  assert.equal((await listed(6)).includes('forge_repository_file_write'),true);

  f.service.repositoryWritePort=null;
  assert.equal((await listed(7)).includes('forge_repository_file_write'),false);
  f.service.repositoryReadPort=null;
  const revoked=await status();
  assert.equal(revoked.repositoryReadPortAvailable,false);
  assert.equal(revoked.repositoryPortAvailable,false);
  assert.equal(revoked.tools.includes('forge_repository_file_read'),false);
  const hidden=await listed(8);
  assert.equal(hidden.includes('forge_repository_file_read'),false);
  assert.equal(hidden.includes('forge_repository_inspect'),false);
  const noAccess=await mcp.handle({jsonrpc:'2.0',id:9,method:'tools/call',
    params:{name:'forge_repository_inspect',arguments:{
      projectId:f.scope.projectId,taskId:f.taskId,repository:REPO,
      claimToken:f.claim.claimToken,
      claimGeneration:f.claim.claim.generation
    }}});
  assert.equal(noAccess.error?.message,'Unknown tool',
    'same open MCP connection must stop dispatching revoked Owner reads');
});


test('MCP-first validation acceptance is restricted to declared native process evidence and persists without a Run',async t=>{
  const f=await fixture(t,{validation:true});
  const projectId=f.scope.projectId,taskId=f.taskId,repository=REPO;
  const head=run(f.root,'rev-parse','HEAD');
  const args={projectId,taskId,repository,claimToken:f.claim.claimToken,claimGeneration:f.claim.claim.generation};
  const grant=({access})=>({...f.binding,processAuthorized:true,
    attestation:{...f.binding.attestation,verifiedAt:new Date().toISOString(),
      ...(access==='process'?{schema:'ordax.forge.owner-repository-process-attestation/1',repositoryProcessGranted:true}: {})}});
  const port=new ForgeRepositoryOwnerProcessPort({store:f.store,repositoryCatalog:f.catalog,resolveOwnerBinding:grant});
  f.service.repositoryReadPort=f.port;f.service.repositoryProcessPort=port;
  const invoke=(op,extra={})=>f.service.invoke(f.context,op,extra);
  const task=await invoke('work_get',{projectId,taskId});
  assert.equal(task.validationContract.scope,'verified_repository_validation_milestone');
  assert.equal(task.validationContract.headSha,head);
  const coordinator=(await invoke('orchestrators_list',{projectId})).orchestrators[0].id;
  const successor=(await invoke('work_create',{projectId,orchestratorId:coordinator,title:'Dependent work',requestId:'validation_dependent'})).result.taskId;
  await invoke('work_dependency_set',{projectId,taskId:successor,dependsOn:[taskId],requestId:'validation_depends'});
  assert.ok((await invoke('work_plan',{projectId})).plan.waiting.includes(successor));
  await assert.rejects(invoke('work_accept',{projectId,taskId:successor,processId:'process_00000000-0000-4000-8000-000000000000',claimToken:args.claimToken,claimGeneration:args.claimGeneration,requestId:'validation_foreign_task'}),/forge_work_claim_not_owned/);
  const available=dedicatedForgeMcpOperations(f.store,FORGE_APP_MCP_OPERATIONS,{repositoryReadPortAvailable:true,repositoryProcessPortAvailable:true});
  assert.ok(available.includes('work_accept'));
  assert.ok(!dedicatedForgeMcpOperations(f.store,FORGE_APP_MCP_OPERATIONS,{repositoryReadPortAvailable:true}).includes('work_accept'));
  const start=(requestId,argv=[process.execPath,'--version'])=>invoke('repository_process_start',{...args,requestId,expectedHeadSha:head,argv});
  await assert.rejects(start('validation_wrong_command',[process.execPath,'-v']),/forge_validation_contract_mismatch/);
  fs.writeFileSync(path.join(f.root,'README.md'),'dirty');
  await assert.rejects(start('validation_dirty'),/forge_validation_checkout_dirty/);
  run(f.root,'checkout','--','README.md');
  const started=await start('validation_exact');
  const processId=started.result.processId;
  assert.equal(started.result.validation.cleanBeforeStart,true);
  assert.match(started.result.validation.rootIdentitySha256,/^[a-f0-9]{64}$/);
  const accept=(requestId,overrides={})=>invoke('work_accept',{projectId,taskId,claimToken:args.claimToken,claimGeneration:args.claimGeneration,processId,requestId,...overrides});
  let state;
  for(let i=0;i<80;i++){
    state=await port.status({...args,processId});
    if(state.state==='exited')break;
    await new Promise(r=>setTimeout(r,50));
  }
  assert.equal(state.state,'exited');assert.equal(state.exitCode,0);
  await assert.rejects(accept('validation_fake',{processId:'process_00000000-0000-4000-8000-000000000000'}),/forge_validation_evidence_unavailable/);
  fs.writeFileSync(path.join(f.root,'README.md'),'changed after check');
  await assert.rejects(accept('validation_changed'),/forge_validation_checkout_changed/);
  run(f.root,'checkout','--','README.md');
  const receipt=await accept('validation_accept');
  assert.equal(receipt.status,'succeeded');assert.equal(receipt.result.accepted,true);
  assert.equal(receipt.result.acceptanceScope,'verified_repository_validation_milestone');
  assert.equal(receipt.result.productCriteriaCertified,false);assert.equal(receipt.result.websitePublished,false);
  assert.deepEqual(await accept('validation_accept'),receipt);
  const handoff=await invoke('project_handoff',{projectId,taskId});
  assert.equal(handoff.tasks.find(t=>t.taskId===taskId).completionVerified,true);
  assert.equal(handoff.workPlan.workers.find(t=>t.taskId===taskId).state,'succeeded');
  assert.equal(handoff.workPlan.workers.find(t=>t.taskId===taskId).acceptanceScope,'verified_repository_validation_milestone');
  assert.ok(handoff.workPlan.claimCandidates.includes(successor));
  assert.equal((await invoke('work_get',{projectId,taskId})).runs.length,0);
  await invoke('work_claim',{projectId,taskId,action:'release',requestId:'validation_release',claimToken:args.claimToken,generation:args.claimGeneration});
  const acquire=await invoke('work_claim',{projectId,taskId,action:'acquire',chatLabel:'another',requestId:'validation_reacquire'});
  assert.equal(acquire.result.status,'already_accepted');assert.equal(acquire.result.acquired,false);
  const reopened=new Store(path.join(f.dir,'app.sqlite'));
  try{
    const {forgeVerifiedWorkAcceptances}=await import('../src/forge-work-acceptance-evidence.mjs');
    const proof=forgeVerifiedWorkAcceptances(reopened.db,projectId,reopened.getWorkspaceSession().id).get(taskId);
    assert.equal(proof.receiptId,receipt.commandId);
    assert.equal(proof.currentGitHeadVerified,false);
    assert.equal(proof.productCriteriaCertified,false);
  }finally{reopened.close();}
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});


test('native integrated milestone proves exact Task writes in local main and test without certifying publication',async t=>{
  const f=await fixture(t,{integration:true});
  const projectId=f.scope.projectId,taskId=f.taskId,repository=REPO;
  const base=run(f.root,'rev-parse','HEAD');
  const args={projectId,taskId,repository,claimToken:f.claim.claimToken,claimGeneration:f.claim.claim.generation};
  const grant=({access})=>({...f.binding,processAuthorized:true,writeAuthorized:true,
    attestation:{...f.binding.attestation,verifiedAt:new Date().toISOString(),
      ...(access==='process'?{schema:'ordax.forge.owner-repository-process-attestation/1',repositoryProcessGranted:true}: {}),
      ...(access==='write'?{schema:'ordax.forge.owner-repository-write-attestation/1',repositoryWriteGranted:true}: {})}});
  const owner={store:f.store,repositoryCatalog:f.catalog,resolveOwnerBinding:grant};
  const port=new ForgeRepositoryOwnerProcessPort(owner);
  f.service.repositoryReadPort=f.port;f.service.repositoryProcessPort=port;f.service.repositoryWritePort=new ForgeRepositoryOwnerWritePort(owner);
  const invoke=(op,extra={})=>f.service.invoke(f.context,op,extra);
  const task=await invoke('work_get',{projectId,taskId});
  assert.equal(task.validationContract.scope,'verified_local_integrated_repository_milestone');
  assert.equal(task.validationContract.baseSha,base);
  const start=(requestId,head)=>invoke('repository_process_start',{...args,requestId,expectedHeadSha:head,argv:[process.execPath,'--version']});
  await assert.rejects(start('integration_no_write',base),/forge_integration_evidence_unavailable/);
  const prior=await f.port.read({...args,path:'README.md'});
  const write=await invoke('repository_file_write',{...args,requestId:'integration_write',path:'README.md',content:'implemented fixture\n',expectedHeadSha:base,expectedSha256:prior.sha256});
  assert.equal(write.status,'succeeded');assert.match(write.result.rootIdentitySha256,/^[a-f0-9]{64}$/);
  await assert.rejects(start('integration_dirty',base),/forge_validation_checkout_dirty/);
  run(f.root,'add','README.md');run(f.root,'commit','-qm','Implement declared change');
  const head=run(f.root,'rev-parse','HEAD');
  run(f.root,'checkout','-qb','not-main');
  await assert.rejects(start('integration_wrong_branch',head),/forge_integration_main_required/);
  run(f.root,'checkout','main');
  fs.writeFileSync(path.join(f.root,'OTHER.md'),'unrelated\n');
  run(f.root,'add','OTHER.md');run(f.root,'commit','-qm','Unrelated change');
  await assert.rejects(start('integration_extra_path',run(f.root,'rev-parse','HEAD')),/forge_integration_paths_changed/);
  run(f.root,'reset','--hard',head);
  const started=await start('integration_test',head),processId=started.result.processId;
  assert.equal(started.result.validation.baseSha,base);
  assert.deepEqual(started.result.validation.writes.map(w=>w.receiptId),[write.commandId]);
  let state;
  for(let i=0;i<80;i++){
    state=await port.status({...args,processId});
    if(state.state==='exited')break;
    await new Promise(r=>setTimeout(r,50));
  }
  assert.equal(state.state,'exited');assert.equal(state.exitCode,0);
  const accept=requestId=>invoke('work_accept',{projectId,taskId,claimToken:args.claimToken,claimGeneration:args.claimGeneration,processId,requestId});
  fs.writeFileSync(path.join(f.root,'README.md'),'modified after test\n');
  await assert.rejects(accept('integration_dirty_accept'),/forge_integration_blob_unverified|forge_validation_checkout_changed/);
  run(f.root,'checkout','--','README.md');
  assert.equal(fs.readFileSync(path.join(f.root,'README.md'),'utf8'),'implemented fixture\n');
  const receipt=await accept('integration_accept');
  assert.equal(receipt.status,'succeeded');assert.equal(receipt.result.acceptanceScope,'verified_local_integrated_repository_milestone');
  assert.equal(receipt.result.remotePublicationVerified,false);
  assert.equal(receipt.result.productCriteriaCertified,false);assert.equal(receipt.result.headSha,head);
  assert.deepEqual(receipt.result.writes.map(w=>w.receiptId),[write.commandId]);
  const handoff=await invoke('project_handoff',{projectId,taskId});
  assert.equal(handoff.tasks.find(t=>t.taskId===taskId).completionVerified,true);
  assert.equal(handoff.workPlan.workers.find(t=>t.taskId===taskId).acceptanceScope,'verified_local_integrated_repository_milestone');
  assert.equal((await invoke('work_get',{projectId,taskId})).runs.length,0);
  await invoke('work_claim',{projectId,taskId,action:'release',requestId:'integration_release',claimToken:args.claimToken,generation:args.claimGeneration});
  const again=await invoke('work_claim',{projectId,taskId,action:'acquire',chatLabel:'other',requestId:'integration_reacquire'});
  assert.equal(again.result.status,'already_accepted');
  const reopened=new Store(path.join(f.dir,'app.sqlite'));
  try{
    const {forgeVerifiedWorkAcceptances}=await import('../src/forge-work-acceptance-evidence.mjs');
    const proof=forgeVerifiedWorkAcceptances(reopened.db,projectId,reopened.getWorkspaceSession().id).get(taskId);
    assert.equal(proof.receiptId,receipt.commandId);assert.equal(proof.remotePublicationVerified,false);
    assert.equal(proof.currentGitHeadVerified,false);
  }finally{reopened.close();}
});


test('remote-main acceptance handles a 17-file integration, observes live origin and rejects stale tracking refs',async t=>{
  const paths=['README.md',...Array.from({length:16},(_,i)=>'module-'+String(i).padStart(2,'0')+'.txt')];
  const f=await fixture(t,{integration:true,remote:true,paths});
  const projectId=f.scope.projectId,taskId=f.taskId,repository=REPO;
  const base=run(f.root,'rev-parse','HEAD');
  const args={projectId,taskId,repository,claimToken:f.claim.claimToken,claimGeneration:f.claim.claim.generation};
  const grant=({access})=>({...f.binding,validUntil:new Date(Date.now()+120000).toISOString(),
    processAuthorized:true,writeAuthorized:true,
    attestation:{...f.binding.attestation,verifiedAt:new Date().toISOString(),
      ...(access==='process'?{schema:'ordax.forge.owner-repository-process-attestation/1',repositoryProcessGranted:true}: {}),
      ...(access==='write'?{schema:'ordax.forge.owner-repository-write-attestation/1',repositoryWriteGranted:true}: {})}});
  let remoteReply=null,observations=0;
  // Real checkout/Owner I/O, with only the external GitHub ref response
  // simulated so the fixture never publishes or touches an actual remote.
  const git=async(binary,argv,options)=>{
    if(argv.includes('ls-remote')){
      observations++;
      assert.deepEqual(argv.slice(-5),['ls-remote','--exit-code','--refs','origin','refs/heads/main']);
      assert.ok(argv.includes('protocol.allow=never'));assert.ok(argv.includes('http.sslVerify=true'));
      if(remoteReply===null)throw Error('fixture offline');
      return remoteReply;
    }
    return execFileSync(binary,argv,options);
  };
  const owner={store:f.store,repositoryCatalog:f.catalog,resolveOwnerBinding:grant,git};
  const port=new ForgeRepositoryOwnerProcessPort(owner);
  f.service.repositoryReadPort=new ForgeRepositoryOwnerReadPort(owner);
  f.service.repositoryProcessPort=port;f.service.repositoryWritePort=new ForgeRepositoryOwnerWritePort(owner);
  const invoke=(op,extra={})=>f.service.invoke(f.context,op,extra);
  const contract=(await invoke('work_get',{projectId,taskId})).validationContract;
  assert.equal(contract.requireRemoteMain,true);assert.equal(contract.paths.length,17);
  const {validateOrchestratorInput}=await import('../src/forge-contract.mjs');
  const create={projectId,orchestratorId:(await invoke('orchestrators_list',{projectId})).orchestrators[0].id,title:'bounded proof',requestId:'schema_64',validationRepository:REPO,integrationBaseSha:base,integrationPaths:Array.from({length:64},(_,i)=>'f'+i+'.txt'),validationArgv:[process.execPath,'--version'],integrationRequireRemoteMain:true};
  assert.equal(validateOrchestratorInput('work_create',create).input.integrationPaths.length,64);
  assert.throws(()=>validateOrchestratorInput('work_create',{...create,integrationPaths:[...create.integrationPaths,'extra.txt']}),/orchestrator_invalid_input/);
  const readOnly={...create,validationHeadSha:base};delete readOnly.integrationBaseSha;delete readOnly.integrationPaths;
  assert.throws(()=>validateOrchestratorInput('work_create',readOnly),/orchestrator_invalid_input/);
  const first=await f.service.repositoryReadPort.read({...args,path:'README.md'}),receiptIds=[];
  for(let i=0;i<paths.length;i++){
    const path=paths[i];
    const r=await invoke('repository_file_write',{...args,requestId:'remote_write_'+i,path,
      content:'fixture implementation '+i+'\n',expectedHeadSha:base,...(i===0?{expectedSha256:first.sha256}:{})});
    assert.equal(r.status,'succeeded');receiptIds.push(r.commandId);
  }
  run(f.root,'add','--',...paths);run(f.root,'commit','-qm','17 declared changes');
  const head=run(f.root,'rev-parse','HEAD');
  run(f.root,'update-ref','refs/remotes/origin/main',head);
  const started=await invoke('repository_process_start',{...args,requestId:'remote_test',expectedHeadSha:head,argv:[process.execPath,'--version']});
  const processId=started.result.processId;
  assert.equal(started.result.validation.writes.length,17);
  assert.deepEqual(new Set(started.result.validation.writes.map(w=>w.receiptId)),new Set(receiptIds));
  let status;
  for(let i=0;i<80;i++){
    status=await port.status({...args,processId});
    if(status.state==='exited')break;
    await new Promise(r=>setTimeout(r,50));
  }
  assert.equal(status.state,'exited');assert.equal(status.exitCode,0);
  const accept=requestId=>invoke('work_accept',{projectId,taskId,claimToken:args.claimToken,claimGeneration:args.claimGeneration,processId,requestId});
  await assert.rejects(accept('remote_offline'),/forge_remote_main_unavailable/);
  remoteReply=base+'\trefs/heads/main\n';
  await assert.rejects(accept('remote_stale'),/forge_remote_main_head_mismatch/);
  remoteReply=head+'\trefs/heads/main\n'+head+'\trefs/heads/other\n';
  await assert.rejects(accept('remote_ambiguous'),/forge_remote_main_head_mismatch/);
  assert.equal((await invoke('project_handoff',{projectId,taskId})).workPlan.workers.find(w=>w.taskId===taskId).effectVerified,false);
  remoteReply=head+'\trefs/heads/main\n';
  const receipt=await accept('remote_accept');
  assert.equal(receipt.status,'succeeded');assert.equal(receipt.result.remotePublicationVerified,true);
  assert.equal(receipt.result.remoteMainObservation.headSha,head);assert.equal(receipt.result.websitePublished,false);
  assert.equal(observations,4);
  assert.deepEqual(await accept('remote_accept'),receipt);assert.equal(observations,4);
  const handoff=await invoke('project_handoff',{projectId,taskId});
  const worker=handoff.workPlan.workers.find(t=>t.taskId===taskId);
  assert.equal(worker.state,'succeeded');assert.equal(worker.remotePublicationVerified,true);assert.equal(worker.acceptanceRepository,REPO);
  const reopened=new Store(path.join(f.dir,'app.sqlite'));
  try{
    const {forgeVerifiedWorkAcceptances}=await import('../src/forge-work-acceptance-evidence.mjs');
    const proof=forgeVerifiedWorkAcceptances(reopened.db,projectId,reopened.getWorkspaceSession().id).get(taskId);
    assert.equal(proof.remotePublicationVerified,true);assert.equal(proof.currentRemoteHeadVerified,false);
    assert.equal(proof.remoteMainObservation.headSha,head);assert.equal(proof.productCriteriaCertified,false);
  }finally{reopened.close();}
  await invoke('work_claim',{projectId,taskId,action:'release',requestId:'remote_release',claimToken:args.claimToken,generation:args.claimGeneration});
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});

test('Owner removal preserves repository HEAD and grant fences with verified absence',async t=>{
 const f=await fixture(t),grant=writableGrant(f);
 const input={...newWriteInput(f),path:'README.md',remove:true,expectedSha256:(await f.port.read({...newWriteInput(f),path:'README.md'})).sha256};
 delete input.content;
 await assert.rejects(makeWritePort(f,()=>f.binding).write(input),/forge_repository_owner_port_and_grant_required/);
 await assert.rejects(makeWritePort(f,()=>grant).write({...input,expectedHeadSha:'a'.repeat(40)}),/head_version_conflict/);
 assert.equal(fs.existsSync(path.join(f.root,input.path)),true);
 const proof=await makeWritePort(f,()=>grant).write(input);
 assert.equal(proof.schema,'ordax.forge.repository-file-remove/1');
 assert.equal(proof.previousSha256,input.expectedSha256);
 assert.equal(proof.absent,true);
 assert.equal(proof.gitHeadSha,input.expectedHeadSha);
 assert.equal(proof.ownerGrantVerified,true);
 assert.equal(fs.existsSync(path.join(f.root,input.path)),false);
});

test('integrated deletion checks Git tree and physical absence, rejects recreated file',async t=>{
 const f=await fixture(t,{integration:true});
 const args={projectId:f.scope.projectId,taskId:f.taskId,repository:REPO,path:'README.md'};
 const base=run(f.root,'rev-parse','HEAD');
 const grant=({access})=>({...f.binding,processAuthorized:true,writeAuthorized:true,
  attestation:{...f.binding.attestation,verifiedAt:new Date().toISOString(),
   ...(access==='process'?{schema:'ordax.forge.owner-repository-process-attestation/1',repositoryProcessGranted:true}:{}),
   ...(access==='write'?{schema:'ordax.forge.owner-repository-write-attestation/1',repositoryWriteGranted:true}:{})}});
 const owner={store:f.store,repositoryCatalog:f.catalog,resolveOwnerBinding:grant};
 const port=new ForgeRepositoryOwnerProcessPort(owner);
 const prior=await f.port.read(args);
 const removal=await new ForgeRepositoryOwnerWritePort(owner).write({...args,remove:true,expectedHeadSha:base,expectedSha256:prior.sha256});
 run(f.root,'add','-u');run(f.root,'commit','-qm','Remove declared file');
 const scope=await port.authorize(args,'process');
 const contract={baseSha:base,writes:[{path:args.path,absent:true,previousSha256:prior.sha256,rootIdentitySha256:removal.rootIdentitySha256}]};
 await port.verifyLocalIntegration(args,scope,contract,removal.rootIdentitySha256);
 fs.writeFileSync(path.join(f.root,args.path),'unexpected');
 await assert.rejects(port.verifyLocalIntegration(args,scope,contract,removal.rootIdentitySha256),/forge_file_version_conflict/);
});

test('MCP document removal is receipt-backed, preserves dirty drafts and replays without a second effect',async t=>{
 const f=await fixture(t,{integration:true});
 const args={projectId:f.scope.projectId,taskId:f.taskId,repository:REPO,path:'README.md',claimToken:f.claim.claimToken,claimGeneration:f.claim.claim.generation};
 f.service.repositoryReadPort=f.port;
 const owner=makeWritePort(f,()=>writableGrant(f));
 let calls=0;
 f.service.repositoryWritePort={write:async input=>{calls++;return owner.write(input)}};
 const invoke=(op,input)=>f.service.invoke(f.context,op,input);
 await invoke('repository_document_open',{...args,requestId:'remove_open'});
 const removal={...args,expectedRevision:0,requestId:'remove_exact'};
 const first=await invoke('repository_document_save',{...removal,action:'remove'});
 assert.equal(first.status,'succeeded');assert.equal(first.result.absent,true);
 assert.equal(first.documentState.removed,true);
 assert.equal(f.service.sharedDocuments.snapshot(args),null);
 const again=await invoke('repository_document_save',{...removal,action:'remove'});
 assert.equal(again.commandId,first.commandId);assert.equal(calls,1);
 // Recreate identical bytes at the same HEAD and reopen: old receipt must
 // not consume this new document incarnation.
 fs.writeFileSync(path.join(f.root,args.path),'read-only contract\n');
 await invoke('repository_document_open',{...args,requestId:'remove_reopen'});
 const replay=await invoke('repository_document_save',{...removal,action:'remove'});
 assert.equal(replay.documentState.alreadyReconciled,true);
 assert.equal(replay.documentState.documentRetained,true);
 assert.ok(f.service.sharedDocuments.snapshot(args));assert.equal(calls,1);
 await assert.rejects(invoke('repository_document_save',{...removal,expectedRevision:1,action:'remove'}),/request_conflict/);
 const {forgeNativeIntegrationWrites}=await import('../src/forge-work-acceptance-evidence.mjs');
 const contract=(await invoke('work_get',{projectId:args.projectId,taskId:args.taskId})).validationContract;
 const writes=forgeNativeIntegrationWrites(f.store.db,{projectId:args.projectId,sessionId:f.store.getWorkspaceSession().id,taskId:args.taskId,contract});
 assert.equal(writes[0].absent,true);assert.equal(writes[0].receiptId,first.commandId);
});

test('MCP document move binds both Git paths to one receipt and never replays the effect',async t=>{
 const f=await fixture(t,{integration:true,paths:['README.md','RENAMED.md']});
 const args={projectId:f.scope.projectId,taskId:f.taskId,repository:REPO,path:'README.md',claimToken:f.claim.claimToken,claimGeneration:f.claim.claim.generation};
 f.service.repositoryReadPort=f.port;
 const owner=makeWritePort(f,()=>writableGrant(f));
 let calls=0;
 f.service.repositoryWritePort={write:async input=>{calls++;return owner.write(input)}};
 const invoke=(op,input)=>f.service.invoke(f.context,op,input);
 await invoke('repository_document_open',{...args,requestId:'move_open'});
 const input={...args,destination:'RENAMED.md',expectedRevision:0,requestId:'move_exact'};
 const first=await invoke('repository_document_save',{...input,action:'move'});
 assert.equal(first.status,'succeeded');assert.equal(first.result.absent,true);
 assert.equal(first.result.destination,input.destination);
 assert.equal(fs.existsSync(path.join(f.root,args.path)),false);
 assert.equal(fs.readFileSync(path.join(f.root,input.destination),'utf8'),'read-only contract\n');
 const again=await invoke('repository_document_save',{...input,action:'move'});
 assert.equal(again.commandId,first.commandId);assert.equal(calls,1);
 const {forgeNativeIntegrationWrites}=await import('../src/forge-work-acceptance-evidence.mjs');
 const contract=(await invoke('work_get',{projectId:args.projectId,taskId:args.taskId})).validationContract;
 const writes=forgeNativeIntegrationWrites(f.store.db,{projectId:args.projectId,sessionId:f.store.getWorkspaceSession().id,taskId:args.taskId,contract});
 assert.equal(writes.length,2);assert.equal(writes[0].absent,true);assert.equal(writes[1].sha256,first.result.sha256);
 assert.ok(writes.every(w=>w.receiptId===first.commandId));
});
