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
    assert.equal(new URL(url).origin,'https://forge-mcp.ordax.com.br');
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
  t.after(()=>{
    for(const instance of apps){try{instance.close();}catch{}}
    fs.rmSync(dir,{recursive:true,force:true});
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
  t.after(()=>{app.close();fs.rmSync(dir,{recursive:true,force:true});});
  const trust=new ForgeMcpOwnerTrust({store:app.store,
    appIdentity:path.join(dir,'profile'),scopeSignature:id=>'app-private:'+id});
  trust.trustApp({expectedScopeHash:trust.appScopeHash()});
  await app.remoteGateway.register();
  assert.equal(app.service.repositoryReadPort,null);
  assert.equal(app.service.repositoryCatalogPort.read().available,false);
  assert.equal(app.service.repositoryWritePort,null);
  assert.equal(app.service.repositoryProcessPort,null);
});
