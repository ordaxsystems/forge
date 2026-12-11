import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {Store} from '../src/store.mjs';
import {ForgeMcpOwnerTrust} from '../src/forge-mcp-owner-trust.mjs';
import {ForgeLocalRepositoryOwnerBindings} from '../src/forge-local-repository-owner-bindings.mjs';
import {ForgeRepositoryOwnerReadPort,ForgeRepositoryOwnerWritePort} from '../src/forge-repository-owner-read-port.mjs';
import {ForgeRepositoryOwnerProcessPort,ownerCheckStopReason} from '../src/forge-repository-owner-process-port.mjs';
import {createOrchestratorKernel} from '../src/orchestrator-kernel.mjs';
import {activateDedicatedForgeProject,dedicatedForgeMcpOperations} from '../src/forge-dedicated-project.mjs';
import {FORGE_APP_MCP_OPERATIONS} from '../src/forge-loopback-mcp.mjs';
import {FORGE_NATIVE_OAUTH_CLIENT_ID} from '../src/forge-product-session.mjs';
import {installVitePreviewFixture} from './forge-vite-preview-fixture.mjs';

const REPO='ordaxsystems/ordax-apps';
const SUBJECT='11111111-2222-4333-8444-555555555555';
const ISSUER='https://jhfphsjptrpmtnzkpwud.supabase.co/auth/v1';
const git=(root,...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',timeout:10000,windowsHide:true}).trim();

async function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-owner-repository-grant-'));
  const root=path.join(dir,'approved-repository');
  fs.mkdirSync(root);
  git(root,'init','-q');
  git(root,'config','user.email','forge-test@example.invalid');
  git(root,'config','user.name','Forge Owner Test');
  git(root,'remote','add','origin','https://github.com/ordaxsystems/ordax-apps.git');
  fs.writeFileSync(path.join(root,'README.md'),'only the selected local repository\n');
  git(root,'add','README.md');git(root,'commit','-qm','fixture');
  const store=new Store(path.join(dir,'forge.sqlite'));
  t.after(()=>{store.close();fs.rmSync(dir,{recursive:true,force:true})});
  let kernel;
  kernel=createOrchestratorKernel({store,
    authorize:({context})=>context===kernel?.context});
  const scope=activateDedicatedForgeProject(kernel.service);
  const catalog={read:()=>({available:true,checkedOrigin:true,
    repositories:[{repo:REPO},{repo:'ordaxsystems/ordax-os'}]})};
  kernel.service.repositoryCatalogPort=catalog;
  const orch=await kernel.service.invoke(kernel.context,'orchestrators_list',
    {projectId:scope.projectId});
  const work=await kernel.service.invoke(kernel.context,'work_create',{
    projectId:scope.projectId,orchestratorId:orch.orchestrators[0].id,
    title:'Local Owner reader fixture',requestId:'local_grant_create'});
  const taskId=work.result.taskId;
  const claim=await kernel.service.invoke(kernel.context,'work_claim',{
    projectId:scope.projectId,taskId,action:'acquire',
    chatLabel:'test',requestId:'local_grant_claim'});
  await kernel.service.invoke(kernel.context,'work_repositories_set',{
    projectId:scope.projectId,taskId,claimToken:claim.result.claimToken,
    claimGeneration:claim.result.claim.generation,repositories:[REPO],
    requestId:'local_grant_assign'});
  const trust=new ForgeMcpOwnerTrust({
    store,appIdentity:path.join(dir,'trusted-user'),
    scopeSignature:projectId=>'app-private:'+projectId});
  let connected=true;
  const session={status:()=>({connected,mode:'oauth',
    clientId:FORGE_NATIVE_OAUTH_CLIENT_ID})};
  const roots=new ForgeLocalRepositoryOwnerBindings({
    store,ownerTrust:trust,repositoryCatalog:catalog,session,
    forbiddenRoots:[path.join(dir,'system-reserved')]});
  return {dir,root,store,kernel,scope,taskId,claim:claim.result,
    catalog,trust,session,roots,setConnected(value){connected=value}};
}

test('Windows local Owner identity authorizes the Forge repository without OAuth or Supabase',async t=>{
  const f=await fixture(t),projectId=f.scope.projectId;
  const ownerIdentity='windows:S-1-5-21-111111111-222222222-333333333-1001';
  f.trust.trustApp({expectedScopeHash:f.trust.appScopeHash()});
  const local=new ForgeLocalRepositoryOwnerBindings({
    store:f.store,ownerTrust:f.trust,repositoryCatalog:f.catalog,ownerIdentity});
  local.bindSelected({projectId,repository:REPO,selectedRoot:f.root});
  assert.equal(local.status({projectId,repository:REPO}).readGranted,true);
  assert.equal(local.status({projectId,repository:REPO}).writeGranted,false);
  local.approveWrite({projectId,repository:REPO});
  local.approveProcess({projectId,repository:REPO});
  const read=await local.resolve({projectId,taskId:f.taskId,repository:REPO,access:'read'});
  const write=await local.resolve({projectId,taskId:f.taskId,repository:REPO,access:'write'});
  const process=await local.resolve({projectId,taskId:f.taskId,repository:REPO,access:'process'});
  assert.equal(read.root,f.root);
  assert.equal(write.root,f.root);
  assert.equal(process.root,f.root);
  assert.equal(local.hasApprovedRoot(projectId,{access:'process'}),true);
});

test('local Owner migration renames old identity column and preserves only verified scoped grants',async t=>{
  const f=await fixture(t),projectId=f.scope.projectId;
  const ownerIdentity='windows:S-1-5-21-111111111-222222222-333333333-1001';
  f.trust.trustApp({expectedScopeHash:f.trust.appScopeHash()});
  f.trust.bindRemoteOwnerIdentity({subjectId:SUBJECT,issuer:ISSUER});
  f.roots.bindSelected({projectId,repository:REPO,selectedRoot:f.root});
  f.roots.approveWrite({projectId,repository:REPO});
  f.roots.approveProcess({projectId,repository:REPO});
  f.store.db.exec('ALTER TABLE forge_local_repository_roots RENAME COLUMN owner_identity TO owner_subject_id');
  const migrated=new ForgeLocalRepositoryOwnerBindings({
    store:f.store,ownerTrust:f.trust,repositoryCatalog:f.catalog,ownerIdentity});
  const columns=f.store.db.prepare('PRAGMA table_info(forge_local_repository_roots)').all().map(x=>x.name);
  assert.ok(columns.includes('owner_identity'));
  assert.equal(columns.includes('owner_subject_id'),false);
  const status=migrated.status({projectId,repository:REPO});
  assert.equal(status.readGranted,true);
  assert.equal(status.writeGranted,true);
  assert.equal(status.processGranted,true);
  assert.equal(migrated.hasApprovedRoot(projectId,{access:'process'}),true);
});

test('unapproved local paths remain invisible and OAuth alone does not grant a repo',async t=>{
  const f=await fixture(t);
  const args={projectId:f.scope.projectId,repository:REPO,selectedRoot:f.root};
  assert.equal(f.roots.hasApprovedRoot(args.projectId),false);
  assert.throws(()=>f.roots.bindSelected(args),
    /forge_local_repository_owner_oauth_required/);
  f.trust.trustApp({expectedScopeHash:f.trust.appScopeHash()});
  assert.equal(f.roots.hasApprovedRoot(args.projectId),false);
  assert.throws(()=>f.roots.bindSelected(args),
    /forge_local_repository_owner_identity_required/);
  f.trust.bindRemoteOwnerIdentity({subjectId:SUBJECT,issuer:ISSUER});
  const proof=f.roots.bindSelected(args);
  assert.equal(proof.configured,true);
  assert.equal(proof.writeGranted,false);
  assert.equal(f.roots.hasApprovedRoot(args.projectId),true);
  assert.throws(()=>f.roots.bindSelected(args),
    /forge_local_repository_already_bound/);
  f.setConnected(false);
  assert.equal(f.roots.hasApprovedRoot(args.projectId),false);
  await assert.rejects(f.roots.resolve({
    projectId:args.projectId,taskId:f.taskId,repository:REPO,access:'read'
  }),/forge_local_repository_owner_oauth_required/);
});

test('real local Owner binding reads only the exact approved repository via Forge MCP',async t=>{
  const f=await fixture(t),projectId=f.scope.projectId;
  f.trust.trustApp({expectedScopeHash:f.trust.appScopeHash()});
  f.trust.bindRemoteOwnerIdentity({subjectId:SUBJECT,issuer:ISSUER});
  f.roots.bindSelected({projectId,repository:REPO,selectedRoot:f.root});
  const port=new ForgeRepositoryOwnerReadPort({
    store:f.store,repositoryCatalog:f.catalog,
    resolveOwnerBinding:scope=>f.roots.resolve(scope)});
  f.kernel.service.repositoryReadPort=port;
  const args={projectId,taskId:f.taskId,repository:REPO,
    claimToken:f.claim.claimToken,
    claimGeneration:f.claim.claim.generation,path:'README.md'};
  const read=await f.kernel.service.invoke(f.kernel.context,'repository_file_read',args);
  assert.equal(read.content,'only the selected local repository\n');
  assert.equal(read.rootPathExposed,false);
  assert.match(read.sha256,/^[a-f0-9]{64}$/);
  const grant=await f.roots.resolve({projectId,taskId:f.taskId,repository:REPO,access:'read'});
  assert.equal(grant.attestation.source,'forge_native_local_owner');
  assert.equal(grant.attestation.deviceBindingAttested,false);
  await assert.rejects(f.kernel.service.invoke(f.kernel.context,'repository_file_read',{
    ...args,repository:'ordaxsystems/ordax-os'
  }),/forge_task_repository_scope_not_assigned/);
  const revoked=f.roots.revoke({projectId,repository:REPO});
  assert.equal(revoked.revoked,true);
  assert.equal(f.roots.hasApprovedRoot(projectId),false);
  await assert.rejects(f.kernel.service.invoke(f.kernel.context,'repository_file_read',args),
    /forge_local_repository_owner_binding_required/);
});

test('physical identity and Git origin are revalidated even after local approval',async t=>{
  const f=await fixture(t),projectId=f.scope.projectId;
  f.trust.trustApp({expectedScopeHash:f.trust.appScopeHash()});
  f.trust.bindRemoteOwnerIdentity({subjectId:SUBJECT,issuer:ISSUER});
  const args={projectId,repository:REPO,selectedRoot:f.root};
  f.roots.bindSelected(args);
  git(f.root,'remote','set-url','origin','https://github.com/unknown/another.git');
  assert.equal(f.roots.hasApprovedRoot(projectId),false);
  await assert.rejects(f.roots.resolve({
    projectId,taskId:f.taskId,repository:REPO,access:'read'
  }),/forge_local_repository_origin_mismatch/);
  assert.throws(()=>f.roots.bindSelected({
    ...args,repository:'ordaxsystems/ordax-os'
  }),/forge_local_repository_origin_mismatch/);
});

test('App Owner revocation denies new reads without a second grant database',async t=>{
  const f=await fixture(t),projectId=f.scope.projectId;
  f.trust.trustApp({expectedScopeHash:f.trust.appScopeHash()});
  f.trust.bindRemoteOwnerIdentity({subjectId:SUBJECT,issuer:ISSUER});
  f.roots.bindSelected({projectId,repository:REPO,selectedRoot:f.root});
  f.trust.revokeApp();
  assert.equal(f.roots.hasApprovedRoot(projectId),false);
  await assert.rejects(f.roots.resolve({
    projectId,taskId:f.taskId,repository:REPO,access:'read'
  }),/forge_local_repository_owner_oauth_required/);
});

test('Owner revocation during asynchronous identity verification cannot mint a process grant',async t=>{
  const f=await fixture(t),projectId=f.scope.projectId;
  f.trust.trustApp({expectedScopeHash:f.trust.appScopeHash()});
  f.trust.bindRemoteOwnerIdentity({subjectId:SUBJECT,issuer:ISSUER});
  f.roots.bindSelected({projectId,repository:REPO,selectedRoot:f.root});
  f.roots.approveProcess({projectId,repository:REPO});
  const pending=f.roots.resolve({projectId,taskId:f.taskId,repository:REPO,access:'process'});
  const rejected=assert.rejects(pending,/forge_local_repository_owner_binding_changed/);
  await new Promise(resolve=>setImmediate(resolve));
  f.roots.revokeProcess({projectId,repository:REPO});
  await rejected;
});

test('Owner PROCESS is separate from WRITE and launches a Task-scoped child with receipt and logs',async t=>{
  const f=await fixture(t),projectId=f.scope.projectId;
  f.trust.trustApp({expectedScopeHash:f.trust.appScopeHash()});
  f.trust.bindRemoteOwnerIdentity({subjectId:SUBJECT,issuer:ISSUER});
  f.roots.bindSelected({projectId,repository:REPO,selectedRoot:f.root});
  f.roots.approveWrite({projectId,repository:REPO});
  assert.equal(f.roots.status({projectId,repository:REPO}).processGranted,false);
  await assert.rejects(f.roots.resolve({projectId,taskId:f.taskId,
    repository:REPO,access:'process'}),/forge_local_repository_process_approval_required/);
  f.roots.approveProcess({projectId,repository:REPO});
  const gitTimeouts=[];
  const port=new ForgeRepositoryOwnerProcessPort({store:f.store,
    repositoryCatalog:f.catalog,resolveOwnerBinding:x=>f.roots.resolve(x),
    git:(binary,args,options)=>{gitTimeouts.push(options.timeout);
      return execFileSync(binary,args,options);}});
  f.kernel.service.repositoryProcessPort=port;
  const unavailable=dedicatedForgeMcpOperations(f.store,FORGE_APP_MCP_OPERATIONS);
  assert.equal(unavailable.includes('repository_process_start'),false);
  const live=dedicatedForgeMcpOperations(f.store,FORGE_APP_MCP_OPERATIONS,
    {repositoryProcessPortAvailable:true});
  assert.equal(live.includes('repository_process_start'),true);
  assert.equal(live.includes('repository_process_stop'),true);
  assert.equal(live.includes('repository_process_logs'),true);
  const claim={projectId,taskId:f.taskId,repository:REPO,
    claimToken:f.claim.claimToken,claimGeneration:f.claim.claim.generation};
  const input={...claim,requestId:'process_test_once',
    expectedHeadSha:git(f.root,'rev-parse','HEAD'),
    argv:[process.execPath,'-e',
      'console.log("FORGE_PROCESS_CHECKPOINT|{\\\"step\\\":1,\\\"total\\\":1,\\\"stage\\\":\\\"test\\\"}");console.log("RUN_OK")']};
  const first=await f.kernel.service.invoke(f.kernel.context,'repository_process_start',input);
  assert.equal(first.status,'succeeded');
  assert.ok(gitTimeouts.length>=6);
  assert.ok(gitTimeouts.every(ms=>ms===12000));
  const replay=await f.kernel.service.invoke(f.kernel.context,'repository_process_start',input);
  assert.equal(replay.id,first.id);
  const processId=first.result.processId;
  let state;
  for(let n=0;n<100;n++){
    state=await f.kernel.service.invoke(f.kernel.context,'repository_process_status',
      {...claim,processId});
    if(state.state!=='running')break;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.equal(state.state,'exited');
  assert.equal(state.exitCode,0);
  const logs=await f.kernel.service.invoke(f.kernel.context,
    'repository_process_logs',{...claim,processId});
  assert.match(logs.stdout,/RUN_OK/);
  assert.equal(logs.checkpoint?.source,'unverified_child_stdout');
  assert.equal(logs.externalEffectsVerified,false);
  assert.equal((await f.kernel.service.invoke(f.kernel.context,
    'repository_process_list',claim)).processes.length,1);
  f.roots.revokeProcess({projectId,repository:REPO});
  assert.equal(f.roots.hasApprovedRoot(projectId,{access:'process'}),false);
  assert.equal(f.roots.hasApprovedRoot(projectId,{access:'write'}),true);
  await assert.rejects(f.kernel.service.invoke(f.kernel.context,
    'repository_process_status',{...claim,processId}),
    /forge_local_repository_process_approval_required/);
});
test('missing executable never produces a false accepted-process receipt',async t=>{
  const f=await fixture(t),projectId=f.scope.projectId;
  f.trust.trustApp({expectedScopeHash:f.trust.appScopeHash()});
  f.trust.bindRemoteOwnerIdentity({subjectId:SUBJECT,issuer:ISSUER});
  f.roots.bindSelected({projectId,repository:REPO,selectedRoot:f.root});
  f.roots.approveProcess({projectId,repository:REPO});
  f.kernel.service.repositoryProcessPort=new ForgeRepositoryOwnerProcessPort({
    store:f.store,repositoryCatalog:f.catalog,
    resolveOwnerBinding:x=>f.roots.resolve(x)});
  const input={projectId,taskId:f.taskId,repository:REPO,
    claimToken:f.claim.claimToken,claimGeneration:f.claim.claim.generation,
    requestId:'missing_binary_once',expectedHeadSha:git(f.root,'rev-parse','HEAD'),
    argv:['no-such-forge-owner-test-binary-8cc29.exe']};
  await assert.rejects(f.kernel.service.invoke(f.kernel.context,
    'repository_process_start',input),/forge_repository_process_spawn_failed/);
  const receipt=f.store.db.prepare('SELECT status FROM lab_command_receipts WHERE request_id=?')
    .get(input.requestId);
  assert.equal(receipt.status,'failed');
  await assert.rejects(f.kernel.service.invoke(f.kernel.context,
    'repository_process_start',{...input,requestId:'missing_binary_again'}),
    /forge_repository_process_spawn_failed/);
});
test('Forge process stop terminates only an owned Task child with durable receipt',async t=>{
  const f=await fixture(t),projectId=f.scope.projectId;
  f.trust.trustApp({expectedScopeHash:f.trust.appScopeHash()});
  f.trust.bindRemoteOwnerIdentity({subjectId:SUBJECT,issuer:ISSUER});
  f.roots.bindSelected({projectId,repository:REPO,selectedRoot:f.root});
  f.roots.approveProcess({projectId,repository:REPO});
  const port=new ForgeRepositoryOwnerProcessPort({store:f.store,
    repositoryCatalog:f.catalog,resolveOwnerBinding:x=>f.roots.resolve(x)});
  f.kernel.service.repositoryProcessPort=port;
  const unavailable=dedicatedForgeMcpOperations(f.store,FORGE_APP_MCP_OPERATIONS);
  assert.equal(unavailable.includes('repository_process_start'),false);
  const live=dedicatedForgeMcpOperations(f.store,FORGE_APP_MCP_OPERATIONS,
    {repositoryProcessPortAvailable:true});
  assert.equal(live.includes('repository_process_start'),true);
  assert.equal(live.includes('repository_process_stop'),true);
  assert.equal(live.includes('repository_process_logs'),true);
  const claim={projectId,taskId:f.taskId,repository:REPO,
    claimToken:f.claim.claimToken,claimGeneration:f.claim.claim.generation};
  const first=await f.kernel.service.invoke(f.kernel.context,'repository_process_start',{
    ...claim,requestId:'owner_process_stop_start',
    expectedHeadSha:git(f.root,'rev-parse','HEAD'),
    argv:[process.execPath,'-e','setInterval(()=>console.log("tick"),200)'],
    timeoutMs:30000});
  const processId=first.result.processId;
  const recovered=new ForgeRepositoryOwnerProcessPort({store:f.store,
    repositoryCatalog:f.catalog,resolveOwnerBinding:x=>f.roots.resolve(x)});
  const uncertain=await recovered.status({...claim,processId});
  assert.equal(uncertain.state,'uncertain');
  assert.equal(uncertain.reason,'forge_process_unverified_after_restart');
  await f.kernel.service.invoke(f.kernel.context,'work_claim',{
    projectId,taskId:f.taskId,action:'release',
    claimToken:f.claim.claimToken,generation:f.claim.claim.generation,
    requestId:'process_handoff_release'});
  const replacement=await f.kernel.service.invoke(f.kernel.context,'work_claim',{
    projectId,taskId:f.taskId,action:'acquire',chatLabel:'second-chat',
    requestId:'process_handoff_acquire'});
  const nextClaim={...claim,claimToken:replacement.result.claimToken,
    claimGeneration:replacement.result.claim.generation};
  // Survive a full Owner/process-monitor interval after the original claim
  // is released. The process remains owned by Forge, not by the GPT turn.
  await new Promise(resolve=>setTimeout(resolve,5300));
  const observed=await f.kernel.service.invoke(f.kernel.context,
    'repository_process_status',{...nextClaim,processId});
  assert.equal(observed.state,'running');
  const stopped=await f.kernel.service.invoke(f.kernel.context,'repository_process_stop',{
    ...nextClaim,requestId:'owner_process_stop_once',processId});
  assert.equal(stopped.status,'succeeded');
  assert.equal(stopped.result.stopRequested,true);
  const again=await f.kernel.service.invoke(f.kernel.context,'repository_process_stop',{
    ...nextClaim,requestId:'owner_process_stop_once',processId});
  assert.equal(again.id,stopped.id);
  for(let n=0;n<100;n++){
    const status=await f.kernel.service.invoke(f.kernel.context,
      'repository_process_status',{...nextClaim,processId});
    if(status.state==='stopped'){
      assert.equal(status.externalEffectsVerified,false);
      return;
    }
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.fail('owned process did not stop');
});
test('local write approval is independent, persisted, per-repository and revocable without losing read',async t=>{
  const f=await fixture(t),projectId=f.scope.projectId;
  f.trust.trustApp({expectedScopeHash:f.trust.appScopeHash()});
  f.trust.bindRemoteOwnerIdentity({subjectId:SUBJECT,issuer:ISSUER});
  f.roots.bindSelected({projectId,repository:REPO,selectedRoot:f.root});
  assert.equal(f.roots.hasApprovedRoot(projectId,{access:'write'}),false);
  await assert.rejects(f.roots.resolve({projectId,taskId:f.taskId,
    repository:REPO,access:'write'}),/forge_local_repository_write_approval_required/);
  const approved=f.roots.approveWrite({projectId,repository:REPO});
  assert.equal(approved.writeGranted,true);
  assert.equal(f.roots.hasApprovedRoot(projectId,{access:'write'}),true);
  assert.equal(f.roots.status({projectId,repository:REPO}).writeGranted,true);
  const writePort=new ForgeRepositoryOwnerWritePort({
    store:f.store,repositoryCatalog:f.catalog,
    resolveOwnerBinding:scope=>f.roots.resolve(scope)
  });
  f.kernel.service.repositoryWritePort=writePort;
  const args={projectId,taskId:f.taskId,repository:REPO,
    claimToken:f.claim.claimToken,claimGeneration:f.claim.claim.generation,
    requestId:'owner_write_permission_e2e',path:'WRITE.md',
    content:'owner approval proof\n',expectedHeadSha:git(f.root,'rev-parse','HEAD')};
  const proof=await f.kernel.service.invoke(f.kernel.context,'repository_file_write',args);
  assert.equal(proof.status,'succeeded');
  assert.equal(proof.result.verified,true);
  assert.equal(fs.readFileSync(path.join(f.root,'WRITE.md'),'utf8'),args.content);
  const revoked=f.roots.revokeWrite({projectId,repository:REPO});
  assert.equal(revoked.writeRevoked,true);
  assert.equal(f.roots.hasApprovedRoot(projectId,{access:'read'}),true);
  assert.equal(f.roots.hasApprovedRoot(projectId,{access:'write'}),false);
  assert.equal(f.roots.status({projectId,repository:REPO}).readGranted,true);
  await assert.rejects(f.roots.resolve({projectId,taskId:f.taskId,
    repository:REPO,access:'write'}),/forge_local_repository_write_approval_required/);
  await assert.rejects(f.kernel.service.invoke(f.kernel.context,'repository_file_write',{
    ...args,requestId:'owner_write_after_revoke',content:'forbidden'
  }),/forge_local_repository_write_approval_required/);
  assert.equal(fs.readFileSync(path.join(f.root,'WRITE.md'),'utf8'),args.content);
});

test('Owner process monitor reports bounded Git timeouts separately from deliberate revocation',()=>{
  assert.equal(ownerCheckStopReason(Object.assign(Error('spawnSync git ETIMEDOUT'),{code:'ETIMEDOUT'})),
    'owner_identity_check_timeout');
  assert.equal(ownerCheckStopReason(Error('forge_repository_owner_port_and_grant_required')),
    'owner_process_grant_revoked');
  assert.equal(ownerCheckStopReason(Error('forge_task_repository_scope_not_assigned')),
    'repository_task_scope_revoked');
  assert.equal(ownerCheckStopReason(Error('unavailable')),'owner_or_repository_revoked');
});

test('all Owner root checks get bounded Git timeout without weakening grants or OAuth',async t=>{
  const f=await fixture(t),projectId=f.scope.projectId;
  f.trust.trustApp({expectedScopeHash:f.trust.appScopeHash()});
  f.trust.bindRemoteOwnerIdentity({subjectId:SUBJECT,issuer:ISSUER});
  f.roots.bindSelected({projectId,repository:REPO,selectedRoot:f.root});
  f.roots.approveProcess({projectId,repository:REPO});
  const timeouts=[],originalGit=f.roots.git,originalAsyncGit=f.roots.gitAsync;
  f.roots.git=(...args)=>{timeouts.push(args[2]?.timeout);return originalGit(...args);};
  f.roots.gitAsync=(...args)=>{timeouts.push(args[2]?.timeout);return originalAsyncGit(...args);};
  const args={projectId,taskId:f.taskId,repository:REPO};
  await f.roots.resolve({...args,access:'read'});
  assert.deepEqual(timeouts,[12000,12000,12000]);
  timeouts.length=0;
  f.roots.approveWrite({projectId,repository:REPO});
  assert.deepEqual(timeouts,[12000,12000,12000]);
  timeouts.length=0;
  await f.roots.resolve({...args,access:'write'});
  assert.deepEqual(timeouts,[12000,12000,12000]);
  timeouts.length=0;
  await f.roots.resolve({...args,access:'process'});
  assert.deepEqual(timeouts,[12000,12000,12000]);
  timeouts.length=0;
  assert.equal(f.roots.hasApprovedRoot(projectId,{access:'process'}),true);
  assert.deepEqual(timeouts,[12000,12000,12000]);
  f.setConnected(false);
  await assert.rejects(f.roots.resolve({...args,access:'process'}),
    /forge_local_repository_owner_oauth_required/);
  assert.equal(ownerCheckStopReason(Error('forge_local_repository_owner_oauth_required')),
    'owner_oauth_session_unavailable');
});

test('Windows Owner status verifies real child loopback listener and rejects unrelated ports', {skip:process.platform!=='win32',timeout:90000},async t=>{
  const f=await fixture(t),projectId=f.scope.projectId;
  installVitePreviewFixture(f.root);
  f.trust.trustApp({expectedScopeHash:f.trust.appScopeHash()});
  f.trust.bindRemoteOwnerIdentity({subjectId:SUBJECT,issuer:ISSUER});
  f.roots.bindSelected({projectId,repository:REPO,selectedRoot:f.root});
  f.roots.approveProcess({projectId,repository:REPO});
  const port=new ForgeRepositoryOwnerProcessPort({store:f.store,
    repositoryCatalog:f.catalog,resolveOwnerBinding:x=>f.roots.resolve(x)});
  port.setCanvasParentOrigin('http://127.0.0.1:47820');
  f.kernel.service.repositoryProcessPort=port;
  const claim={projectId,taskId:f.taskId,repository:REPO,
    claimToken:f.claim.claimToken,claimGeneration:f.claim.claim.generation};
  const head=git(f.root,'rev-parse','HEAD');
  const net=await import('node:net');
  const probe=net.createServer();
  await new Promise((resolve,reject)=>{probe.once('error',reject);probe.listen(0,'127.0.0.1',resolve);});
  const selectedPort=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const first=await f.kernel.service.invoke(f.kernel.context,'repository_process_start',{
    ...claim,requestId:'preview_listener_physical_start',expectedHeadSha:head,previewPort:selectedPort,
    argv:[process.execPath,'node_modules/vite/bin/vite.js'],
    timeoutMs:120000});
  const processId=first.result.processId;
  try{
    const selected=selectedPort;
    assert.ok(selected>=1024&&selected<=65535);
    assert.equal(first.result.previewPort,selected);
    let proof;
    for(let n=0;n<4;n++){
      proof=await f.kernel.service.invoke(f.kernel.context,'repository_process_status',{
        ...claim,processId,previewPort:selected});
      if(proof.previewListener?.verified===true)break;
      await new Promise(resolve=>setTimeout(resolve,250));
    }
    assert.equal(proof.previewListener.verified,true,JSON.stringify(proof.previewListener));
    assert.equal(proof.previewListener.origin,'http://127.0.0.1:'+selected);
    assert.equal(proof.previewListener.gitHeadSha,head);
    assert.equal(proof.previewListener.browserNavigationAuthorized,false);
    const live=await port.livePreview(projectId);
    assert.equal(live.verified,true);
    assert.equal(live.processId,processId);
    assert.equal(live.port,selectedPort);
    assert.equal((await port.livePreview('project_other')).reason,'forge_preview_no_live_process');
    const other=await port.status({...claim,processId,previewPort:selected===65535?65534:selected+1});
    assert.equal(other.previewListener.verified,false);
    assert.equal(Object.hasOwn(other.previewListener,'origin'),false);
  }finally{
    await port.stop({...claim,processId});
    assert.equal((await port.livePreview(projectId)).reason,'forge_preview_no_live_process');
    // Stop is an accepted request, not proof of process exit; wait for the
    // supervised child to release its Windows working-directory handle.
    for(let n=0;n<100;n++){
      if(!port.live.has(processId))break;
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    assert.equal(port.live.has(processId),false);
  }
});
