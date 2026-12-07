import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHostApplication} from '../host/host-application.mjs';
import {resolveForgeNodeHostMode} from '../host/host-owner-mode.mjs';
import {ForgeMcpOwnerTrust} from '../src/forge-mcp-owner-trust.mjs';
import {readDedicatedForgeProject} from '../src/forge-dedicated-project.mjs';
import {resolveEdition} from '../src/forge-edition-config.mjs';
import {FORGE_NATIVE_OAUTH_CLIENT_ID} from '../src/forge-product-session.mjs';

const productRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const repoRoot=path.resolve(productRoot,'../../..');
const edition=resolveEdition(repoRoot,'acheguese');
const subject='11111111-2222-4333-8444-555555555555';
const issuer='https://jhfphsjptrpmtnzkpwud.supabase.co/auth/v1';
const session={status:()=>({connected:true,mode:'oauth',
  subjectId:subject,issuer,clientId:FORGE_NATIVE_OAUTH_CLIENT_ID}),
  accessToken:async()=> 'FAKE_TEST_ONLY_NO_REMOTE_TRANSPORT'};
const git=(dir,...args)=>execFileSync('git',args,{
  cwd:dir,encoding:'utf8',windowsHide:true,timeout:15000
}).trim();

test('read-only edition Owner selection is explicit; browser and plain Host cannot grant it',()=>{
  const env={LOCALAPPDATA:path.join(os.tmpdir(),'forge-owner-root-test')};
  const args=(...flags)=>['node','host.mjs',...flags];
  const owner=['--forge-owner-core','--forge-owner-core-approved',
    '--forge-edition=acheguese'];
  const checkout=path.join(os.tmpdir(),'forge-acheguese-identity-checkout');
  const mode=resolveForgeNodeHostMode({productRoot,
    argv:args(...owner,'--forge-edition-repository-root='+checkout,
      '--forge-edition-repository-read-approve'),
    environment:env,platform:'win32'});
  assert.equal(mode.repositoryRoot,checkout);
  assert.equal(mode.approveEditionRepositoryRead,true);
  for(const flags of [
    ['--forge-edition=acheguese','--forge-edition-repository-root='+checkout],
    ['--forge-edition-repository-root='+checkout,...owner.slice(0,2)],
    [...owner,'--forge-edition-repository-read-approve'],
    [...owner,'--forge-edition-repository-root=relative/path',
      '--forge-edition-repository-read-approve'],
    [...owner,'--forge-edition-repository-root='+checkout,
      '--forge-edition-repository-root='+checkout],
    [...owner,'--forge-edition-repository-read-approve',
      '--forge-edition-repository-read-approve','--forge-edition-repository-root='+checkout]
  ])assert.throws(()=>resolveForgeNodeHostMode({productRoot,
    argv:args(...flags),environment:env,platform:'win32'}));
});

test('one shared Forge MCP gains only Owner-approved Git READ after live identity bind and keeps grant across restart',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-ache-owner-read-'));
  const checkout=path.join(dir,'checkout');fs.mkdirSync(checkout);
  const physicalRoot=fs.realpathSync.native(checkout);
  git(physicalRoot,'init','-q');
  git(physicalRoot,'config','user.name','Forge Test');
  git(physicalRoot,'config','user.email','test@example.invalid');
  git(physicalRoot,'remote','add','origin','https://github.com/washingtonmsdj/acheguese.git');
  fs.writeFileSync(path.join(physicalRoot,'README.md'),'Achegue-se physical MCP READ fixture\n');
  git(physicalRoot,'add','README.md');
  git(physicalRoot,'commit','-qm','fixture');
  const dataRoot=path.join(dir,'edition','data');
  const calls=[],apps=[];
  const fetchImpl=async(url,opts)=>{
    assert.equal(new URL(url).origin,'https://mcp.ordax.com.br');
    assert.equal(opts.headers.authorization,'Bearer FAKE_TEST_ONLY_NO_REMOTE_TRANSPORT');
    const endpoint=new URL(url).pathname;
    calls.push({endpoint,payload:JSON.parse(opts.body)});
    return new Response(JSON.stringify({ok:true,
      last_seen_at:'2026-11-23T03:00:00.000Z'}),{status:200,
      headers:{'content-type':'application/json'}});
  };
  let app=createHostApplication({productRoot,dataRoot,edition,
    editionCheckoutRoot:physicalRoot,approveEditionRepositoryRead:true,
    remoteSession:session,remoteFetchImpl:fetchImpl,environment:{}});
  apps.push(app);
  t.after(async()=>{
    try{for(const instance of apps)await instance.close();}
    finally{fs.rmSync(dir,{recursive:true,force:true});}
  });
  const userRoot=path.dirname(dataRoot);
  const trust=new ForgeMcpOwnerTrust({store:app.store,appIdentity:userRoot,
    scopeSignature:id=>'app-private:'+id});
  trust.trustApp({expectedScopeHash:trust.appScopeHash()});
  assert.equal(app.service.repositoryReadPort,null,'identity alone does not supply a native grant');
  await app.remoteGateway.register();
  assert.ok(app.service.repositoryReadPort,'Owner root was proven after gateway identity bind');
  assert.equal(app.service.repositoryWritePort,null);
  assert.equal(app.service.repositoryProcessPort,null);
  const first=calls.find(c=>c.endpoint.endsWith('/instance/register'));
  assert.equal(first.payload.catalog.some(x=>x.name==='forge_repository_file_read'),false);
  const updated=calls.find(c=>c.endpoint.endsWith('/instance/presence'));
  assert.ok(updated,'remote catalogue must be republished after Owner binding');
  assert.equal(updated.payload.catalog.some(x=>x.name==='forge_repository_file_read'),true);
  assert.equal(updated.payload.catalog.some(x=>x.name==='forge_repository_file_write'),false);
  assert.equal(updated.payload.catalog.some(x=>x.name==='forge_repository_process_start'),false);
  assert.equal(updated.payload.catalog.some(x=>x.name.startsWith('forge_ordax_')),false);

  const scope=readDedicatedForgeProject(app.store);
  const context=await app.service.invoke(app.context,'project_context',{projectId:scope.projectId});
  assert.deepEqual(context.repositoryMcp,{
    schema:'forge.repository-mcp-ports/1',source:'live_owner_ports',
    readPortAvailable:true,writePortAvailable:false,processPortAvailable:false,
    taskClaimRequired:true,repositoryAssignmentRequired:true,
    executionAuthorized:false
  });
  assert.equal(context.development.available,false,
    'the legacy single-root runner stays disabled');
  const discovery=await app.service.invoke(app.context,'forge_discover',{projectId:scope.projectId});
  assert.deepEqual(discovery.repositoryMcp,context.repositoryMcp);
  assert.equal(discovery.limitations.externalFilesystem,
    'task_claim_repository_scope_and_live_owner_grant_required');
  assert.equal(discovery.limitations.shell,'forge_repository_owner_port_and_grant_required');
  const coordinators=(await app.service.invoke(app.context,'orchestrators_list',
    {projectId:scope.projectId})).orchestrators;
  const task=(await app.service.invoke(app.context,'work_create',{
    projectId:scope.projectId,orchestratorId:coordinators[0].id,
    title:'Read-only Achegue-se source',requestId:'ache_read_only_test_1'})).result;
  const claim=(await app.service.invoke(app.context,'work_claim',{
    projectId:scope.projectId,taskId:task.taskId,action:'acquire',
    chatLabel:'read-only-tests',requestId:'ache_read_claim_1'})).result;
  await app.service.invoke(app.context,'work_repositories_set',{
    projectId:scope.projectId,taskId:task.taskId,
    claimToken:claim.claimToken,claimGeneration:claim.claim.generation,
    repositories:[edition.primaryRepository],requestId:'ache_scope_1'});
  const input={projectId:scope.projectId,taskId:task.taskId,
    repository:edition.primaryRepository,
    claimToken:claim.claimToken,claimGeneration:claim.claim.generation,
    path:'README.md'};
  const read=await app.service.invoke(app.context,'repository_file_read',input);
  assert.equal(read.content,'Achegue-se physical MCP READ fixture\n');
  assert.equal(read.ownerGrantVerified,true);
  assert.equal(read.rootPathExposed,false);
  await assert.rejects(app.service.invoke(app.context,'repository_file_write',{
    ...input,content:'no write grant',requestId:'ache_denied_write_1',
    expectedHeadSha:git(physicalRoot,'rev-parse','HEAD')
  }),/forge_repository_write_owner_grant_required/);

  // A persisted grant restores only when the same physical root and Owner
  // subject are still verified. No second consent and no second registry.
  app.close();
  apps.pop();
  app=createHostApplication({productRoot,dataRoot,edition,
    editionCheckoutRoot:physicalRoot,approveEditionRepositoryRead:false,
    remoteSession:session,remoteFetchImpl:fetchImpl,environment:{}});
  apps.push(app);
  const restartedTrust=new ForgeMcpOwnerTrust({store:app.store,appIdentity:userRoot,
    scopeSignature:id=>'app-private:'+id});
  assert.equal(restartedTrust.isAppTrusted(),true);
  await app.remoteGateway.register();
  assert.equal(readDedicatedForgeProject(app.store).projectId,scope.projectId);
  assert.ok(app.service.repositoryReadPort);
  assert.equal(app.service.repositoryWritePort,null);
  assert.equal(app.service.repositoryProcessPort,null);
  assert.equal((await app.service.invoke(app.context,'repository_file_read',input)).content,
    'Achegue-se physical MCP READ fixture\n');
  git(physicalRoot,'remote','set-url','origin','https://github.com/attacker/other.git');
  await assert.rejects(app.service.invoke(app.context,'repository_file_read',input));
});

test('no explicit read approval or invalid origin means no repository tool catalogue',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-ache-no-grant-'));
  const selected=path.join(dir,'checkout');fs.mkdirSync(selected);
  const checkout=fs.realpathSync.native(selected);
  git(checkout,'init','-q');
  git(checkout,'config','user.name','Forge Test');
  git(checkout,'config','user.email','test@example.invalid');
  git(checkout,'remote','add','origin','https://github.com/unrelated/unrelated.git');
  fs.writeFileSync(path.join(checkout,'README.md'),'No Forge authority\n');
  git(checkout,'add','README.md');git(checkout,'commit','-qm','fixture');
  const app=createHostApplication({productRoot,dataRoot:path.join(dir,'profile','data'),
    edition,editionCheckoutRoot:checkout,remoteSession:session,
    remoteFetchImpl:async()=>new Response(JSON.stringify({ok:true}),
      {status:200,headers:{'content-type':'application/json'}})});
  t.after(async()=>{
    try{await app.close();}
    finally{fs.rmSync(dir,{recursive:true,force:true});}
  });
  const trust=new ForgeMcpOwnerTrust({store:app.store,
    appIdentity:path.join(dir,'profile'),scopeSignature:id=>'app-private:'+id});
  trust.trustApp({expectedScopeHash:trust.appScopeHash()});
  await app.remoteGateway.register();
  assert.equal(app.service.repositoryReadPort,null);
  assert.equal(app.service.repositoryCatalogPort.read().available,false);
  assert.equal(app.service.repositoryWritePort,null);
  assert.equal(app.service.repositoryProcessPort,null);
});


test('edition Owner CLI requires separate native WRITE and PROCESS approval flags',()=>{
  const env={LOCALAPPDATA:path.join(os.tmpdir(),'forge-approval-flags-test')};
  const argv=(...flags)=>['node','host.mjs',...flags];
  const owner=['--forge-owner-core','--forge-owner-core-approved','--forge-edition=acheguese'];
  const root=path.join(os.tmpdir(),'forge-edition-owner-consent-root');
  const selected='--forge-edition-repository-root='+root;
  const write='--forge-edition-repository-write-approve';
  const processFlag='--forge-edition-repository-process-approve';
  const revokeWrite='--forge-edition-repository-write-revoke';
  const revokeProcess='--forge-edition-repository-process-revoke';
  const mode=resolveForgeNodeHostMode({productRoot,
    argv:argv(...owner,selected,write,processFlag),environment:env,platform:'win32'});
  assert.equal(mode.repositoryRoot,root);
  assert.equal(mode.approveEditionRepositoryRead,false);
  assert.equal(mode.approveEditionRepositoryWrite,true);
  assert.equal(mode.approveEditionRepositoryProcess,true);
  assert.equal(mode.revokeEditionRepositoryWrite,false);
  assert.equal(mode.revokeEditionRepositoryProcess,false);
  const revoking=resolveForgeNodeHostMode({productRoot,
    argv:argv(...owner,selected,revokeWrite,revokeProcess),environment:env,platform:'win32'});
  assert.equal(revoking.approveEditionRepositoryWrite,false);
  assert.equal(revoking.approveEditionRepositoryProcess,false);
  assert.equal(revoking.revokeEditionRepositoryWrite,true);
  assert.equal(revoking.revokeEditionRepositoryProcess,true);
  const readOnly=resolveForgeNodeHostMode({productRoot,
    argv:argv(...owner,selected),environment:env,platform:'win32'});
  assert.equal(readOnly.approveEditionRepositoryWrite,false);
  assert.equal(readOnly.approveEditionRepositoryProcess,false);
  for(const flags of [
    [...owner,write], [...owner,processFlag],
    [...owner,selected,write,write], [...owner,selected,processFlag,processFlag],
    [...owner,selected,revokeWrite,revokeWrite],
    [...owner,selected,revokeProcess,revokeProcess],
    [...owner,selected,write,revokeWrite],
    [...owner,selected,processFlag,revokeProcess],
    [...owner,revokeWrite], [...owner,revokeProcess],
    ['--forge-edition=acheguese',selected,revokeWrite],
    ['--forge-edition=acheguese',selected,write],
    ['--forge-edition=acheguese',selected,processFlag],
    ['--forge-owner-core','--forge-owner-core-approved',selected,write],
    ['--forge-owner-core','--forge-owner-core-approved',selected,processFlag]
  ])assert.throws(()=>resolveForgeNodeHostMode({productRoot,
    argv:argv(...flags),environment:env,platform:'win32'}));
});

test('edition grants READ, WRITE and PROCESS independently; same gateway recatalogs and restores verified approvals',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-ache-owner-dev-'));
  const checkout=path.join(dir,'checkout');fs.mkdirSync(checkout);
  const physicalRoot=fs.realpathSync.native(checkout);
  git(physicalRoot,'init','-q');
  git(physicalRoot,'config','user.name','Forge Test');
  git(physicalRoot,'config','user.email','test@example.invalid');
  git(physicalRoot,'remote','add','origin','https://github.com/washingtonmsdj/acheguese.git');
  fs.writeFileSync(path.join(physicalRoot,'README.md'),'Forge edition fixture\n');
  git(physicalRoot,'add','README.md');git(physicalRoot,'commit','-qm','fixture');
  const initialSha=git(physicalRoot,'rev-parse','HEAD');
  const dataRoot=path.join(dir,'owner','data');
  const calls=[],apps=[];
  const fetchImpl=async(url,opts)=>{
    const endpoint=new URL(url).pathname;
    assert.equal(new URL(url).origin,'https://mcp.ordax.com.br');
    calls.push({endpoint,payload:JSON.parse(opts.body)});
    return new Response(JSON.stringify({ok:true,last_seen_at:'2026-11-23T03:00:00.000Z'}),
      {status:200,headers:{'content-type':'application/json'}});
  };
  const start=async approvals=>{
    const app=createHostApplication({productRoot,dataRoot,edition,
      editionCheckoutRoot:physicalRoot,remoteSession:session,
      remoteFetchImpl:fetchImpl,environment:{},...approvals});
    apps.push(app);
    const trust=new ForgeMcpOwnerTrust({store:app.store,appIdentity:path.dirname(dataRoot),
      scopeSignature:id=>'app-private:'+id});
    if(!trust.isAppTrusted())trust.trustApp({expectedScopeHash:trust.appScopeHash()});
    await app.remoteGateway.register();
    return app;
  };
  let app;
  t.after(async()=>{
    try{for(const instance of apps)await instance.close();}
    finally{fs.rmSync(dir,{recursive:true,force:true});}
  });
  // A WRITE or PROCESS command cannot bypass a previous verified local READ root.
  const noRead=await start({approveEditionRepositoryWrite:false});
  const scope=readDedicatedForgeProject(noRead.store);
  assert.equal(noRead.service.repositoryReadPort,null);
  assert.equal(noRead.service.repositoryWritePort,null);
  assert.equal(noRead.service.repositoryProcessPort,null);
  noRead.close();apps.pop();
  const lacksRoot=createHostApplication({productRoot,dataRoot,edition,
    editionCheckoutRoot:physicalRoot,approveEditionRepositoryWrite:true,
    remoteSession:session,remoteFetchImpl:fetchImpl});
  apps.push(lacksRoot);
  await assert.rejects(lacksRoot.remoteGateway.register(),
    /forge_edition_repository_read_approval_required/);
  lacksRoot.close();apps.pop();
  app=await start({approveEditionRepositoryRead:true});
  assert.ok(app.service.repositoryReadPort);
  assert.equal(app.service.repositoryWritePort,null);
  assert.equal(app.service.repositoryProcessPort,null);
  app.close();apps.pop();

  app=await start({approveEditionRepositoryWrite:true});
  assert.ok(app.service.repositoryReadPort);
  assert.ok(app.service.repositoryWritePort);
  assert.equal(app.service.repositoryProcessPort,null);
  let presence=calls.filter(x=>x.endpoint.endsWith('/instance/presence')).at(-1);
  assert.equal(presence.payload.catalog.some(x=>x.name==='forge_repository_file_write'),false, 'Achegue-se raw remote writes must be hidden');
  assert.ok(presence.payload.catalog.some(x=>x.name==='forge_repository_document_save'));
  assert.ok(presence.payload.catalog.some(x=>x.name==='forge_repository_file_read'));
  assert.ok(!presence.payload.catalog.some(x=>x.name==='forge_repository_process_start'));
  const coordinators=(await app.service.invoke(app.context,'orchestrators_list',
    {projectId:scope.projectId})).orchestrators;
  const work=(await app.service.invoke(app.context,'work_create',{
    projectId:scope.projectId,orchestratorId:coordinators[0].id,
    title:'Owner-approved Achegue-se fixture',requestId:'ache_native_owner_dev_work_1'})).result;
  const claim=(await app.service.invoke(app.context,'work_claim',{
    projectId:scope.projectId,taskId:work.taskId,action:'acquire',
    chatLabel:'native-edition-tests',requestId:'ache_native_owner_dev_claim_1'})).result;
  await app.service.invoke(app.context,'work_repositories_set',{
    projectId:scope.projectId,taskId:work.taskId,repositories:[edition.primaryRepository],
    claimToken:claim.claimToken,claimGeneration:claim.claim.generation,
    requestId:'ache_native_owner_dev_scope_1'});
  const req={projectId:scope.projectId,taskId:work.taskId,
    repository:edition.primaryRepository,claimToken:claim.claimToken,
    claimGeneration:claim.claim.generation,expectedHeadSha:initialSha};
  await assert.rejects(app.service.invoke(app.context,'repository_process_start',{
    ...req,argv:[process.execPath,'--version'],requestId:'no_process_grant_1'
  }),/forge_repository_process_owner_grant_required/);
  const written=await app.service.invoke(app.context,'repository_file_write',{
    ...req,path:'forge-edition-proof.txt',content:'Forge-native write checked\n',
    requestId:'ache_native_owner_dev_write_1'});
  assert.equal(written.status,'succeeded');
  assert.equal(fs.readFileSync(path.join(physicalRoot,'forge-edition-proof.txt'),'utf8'),
    'Forge-native write checked\n');
  app.close();apps.pop();

  app=await start({approveEditionRepositoryProcess:true});
  assert.ok(app.service.repositoryReadPort);
  assert.ok(app.service.repositoryWritePort,'WRITE consent persists independently');
  assert.ok(app.service.repositoryProcessPort);
  presence=calls.filter(x=>x.endpoint.endsWith('/instance/presence')).at(-1);
  assert.ok(presence.payload.catalog.some(x=>x.name==='forge_repository_process_start'));
  assert.equal(presence.payload.catalog.some(x=>x.name==='forge_repository_file_write'),false, 'Achegue-se raw remote writes must be hidden');
  assert.ok(presence.payload.catalog.some(x=>x.name==='forge_repository_document_save'));
  assert.ok(!presence.payload.catalog.some(x=>x.name.startsWith('forge_ordax_')));
  // An unsupported Windows shell script must be a deterministic failed
  // command, not a phantom active process or an uncertain ledger receipt.
  if(process.platform==='win32'){
    const command='ache_native_owner_shell_script_refused';
    const count=app.store.db.prepare('SELECT COUNT(*) n FROM forge_repository_process_runs').get().n;
    await assert.rejects(app.service.invoke(app.context,'repository_process_start',{
      ...req,argv:['npm.cmd','--version'],requestId:command
    }),/forge_repository_process_windows_shell_unsupported/);
    const receipt=app.store.db.prepare('SELECT status FROM lab_command_receipts WHERE request_id=?').get(command);
    assert.equal(receipt.status,'failed');
    assert.equal(app.store.db.prepare('SELECT COUNT(*) n FROM forge_repository_process_runs').get().n,count);
  }
  // Even an actual OS spawn failure is deterministic when no child started.
  const missing='ache_native_owner_missing_binary_refused';
  await assert.rejects(app.service.invoke(app.context,'repository_process_start',{
    ...req,argv:['forge_nonexistent_binary_20261123.exe'],requestId:missing
  }),/forge_repository_process_spawn_failed/);
  assert.equal(app.store.db.prepare('SELECT status FROM lab_command_receipts WHERE request_id=?').get(missing).status,'failed');
  // This command observes Node's version only, with no shell and no source mutation.
  const spawnReceipt=await app.service.invoke(app.context,'repository_process_start',{
    ...req,argv:[process.execPath,'--version'],timeoutMs:5000,
    requestId:'ache_native_owner_dev_process_1'});
  assert.equal(spawnReceipt.status,'succeeded');
  assert.equal(spawnReceipt.result.ownerProcessGrantVerified,true);
  assert.equal(spawnReceipt.result.processExecutionAccepted,true);
  await new Promise(resolve=>setTimeout(resolve,500));
  app.close();apps.pop();

  app=await start({});
  assert.ok(app.service.repositoryReadPort);
  assert.ok(app.service.repositoryWritePort);
  assert.ok(app.service.repositoryProcessPort,'PROCESS consent persists only for identical Owner/root');
  app.close();apps.pop();

  app=await start({revokeEditionRepositoryWrite:true});
  assert.ok(app.service.repositoryReadPort);
  assert.equal(app.service.repositoryWritePort,null,'WRITE revocation removes its port');
  assert.ok(app.service.repositoryProcessPort,'WRITE revocation does not revoke PROCESS');
  presence=calls.filter(x=>x.endpoint.endsWith('/instance/presence')).at(-1);
  assert.equal(presence.payload.catalog.some(x=>x.name==='forge_repository_file_write'),false);
  assert.equal(presence.payload.catalog.some(x=>x.name==='forge_repository_process_start'),true);
  app.close();apps.pop();

  app=await start({revokeEditionRepositoryProcess:true});
  assert.ok(app.service.repositoryReadPort,'READ persists after both independent revocations');
  assert.equal(app.service.repositoryWritePort,null);
  assert.equal(app.service.repositoryProcessPort,null,'PROCESS revocation removes its port');
  presence=calls.filter(x=>x.endpoint.endsWith('/instance/presence')).at(-1);
  assert.equal(presence.payload.catalog.some(x=>x.name==='forge_repository_file_write'),false);
  assert.equal(presence.payload.catalog.some(x=>x.name==='forge_repository_process_start'),false);
  await assert.rejects(app.service.invoke(app.context,'repository_process_start',{
    ...req,argv:[process.execPath,'--version'],requestId:'revoked_process_attempt'
  }),/forge_repository_process_owner_grant_required/);
  git(physicalRoot,'remote','set-url','origin','https://github.com/unrelated/unrelated.git');
  const readback=await app.service.invoke(app.context,'repository_file_read',{
    ...req,path:'README.md'}).then(()=>null,e=>e.message);
  assert.ok(readback,'changed origin must be denied even with previously published catalog');
});
