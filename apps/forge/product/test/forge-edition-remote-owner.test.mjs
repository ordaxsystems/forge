import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHostApplication} from '../host/host-application.mjs';
import {resolveForgeNodeHostMode} from '../host/host-owner-mode.mjs';
import {ForgeMcpOwnerTrust} from '../src/forge-mcp-owner-trust.mjs';
import {resolveEdition} from '../src/forge-edition-config.mjs';
import {readDedicatedForgeProject} from '../src/forge-dedicated-project.mjs';
import {FORGE_NATIVE_OAUTH_CLIENT_ID} from '../src/forge-product-session.mjs';
import {FORGE_REMOTE_MCP_MAX_TOOLS} from '../src/forge-remote-gateway-client.mjs';
import {createForgeRemoteMcpOwner} from '../src/forge-remote-mcp-owner.mjs';
import {FORGE_INTERNAL_APP_MCP_OPERATIONS} from '../src/forge-loopback-mcp.mjs';

const productRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const repoRoot=path.resolve(productRoot,'../../..');
const acheguese=resolveEdition(repoRoot,'acheguese');
const ordax=resolveEdition(repoRoot,'ordax');
const issuer='https://jhfphsjptrpmtnzkpwud.supabase.co/auth/v1';
const subject='11111111-2222-4333-8444-555555555555';
const session={
  status:()=>({connected:true,subjectId:subject,issuer,mode:'oauth',
    clientId:FORGE_NATIVE_OAUTH_CLIENT_ID}),
  accessToken:async()=> 'EDITION_TEST_ONLY_FAKE_BEARER_NEVER_REAL'
};
const argv=(...flags)=>['node','start-host.mjs',...flags];

test('remote Owner fails closed when a caller attempts to publish more than the remote catalog budget',()=>{
  const ports={
    store:{db:{}},service:{invoke(){}},getContext(){},
    ownerTrust:{isAppTrusted(){},bindRemoteOwnerIdentity(){}},
    session:{status(){},accessToken(){}},
    // INTERNAL has 100 operations, below the 128 budget, so pad the real list
    // to one past the budget to exercise the fail-closed rejection.
    allowedOperations:[...FORGE_INTERNAL_APP_MCP_OPERATIONS,...Array.from({length:FORGE_REMOTE_MCP_MAX_TOOLS+1-FORGE_INTERNAL_APP_MCP_OPERATIONS.length},(_,i)=>`status_${i}`)]
  };
  assert.equal(ports.allowedOperations.length,FORGE_REMOTE_MCP_MAX_TOOLS+1);
  assert.throws(()=>createForgeRemoteMcpOwner(ports),/forge_remote_mcp_owner_ports_required/);
});

test('native edition mode shares one sealed login root but separates persistent state and consent',()=>{
  const base='C:\\Users\\dev\\AppData\\Local\\OrdaX\\Forge';
  const env={LOCALAPPDATA:'C:\\Users\\dev\\AppData\\Local'};
  const owner=['--forge-owner-core','--forge-owner-core-approved'];
  const a=resolveForgeNodeHostMode({productRoot,argv:argv(...owner,
    '--forge-edition=acheguese','--forge-edition-mcp-approve'),environment:env,platform:'win32'});
  const o=resolveForgeNodeHostMode({productRoot,argv:argv(...owner,
    '--forge-edition=ordax'),environment:env,platform:'win32'});
  assert.equal(a.owner,true);
  assert.equal(a.edition.id,'acheguese');
  assert.equal(a.approveEditionRemoteMcp,true);
  assert.equal(a.credentialRoot,base);
  assert.equal(o.credentialRoot,base);
  assert.equal(o.approveEditionRemoteMcp,false);
  assert.equal(a.userRoot,path.join(base,'editions','acheguese-forge'));
  assert.equal(o.userRoot,path.join(base,'editions','ordax-forge'));
  assert.equal(a.dataRoot,path.join(a.userRoot,'data'));
  assert.equal(o.dataRoot,path.join(o.userRoot,'data'));
  assert.notEqual(a.dataRoot,o.dataRoot);
  assert.notEqual(a.userRoot,base);
  const main=resolveForgeNodeHostMode({productRoot,argv:argv(...owner),environment:env,platform:'win32'});
  assert.equal(main.userRoot,path.join(base,'profiles','forge-core'));
  assert.equal(main.dataRoot,path.join(main.userRoot,'data'));
  assert.equal(main.credentialRoot,base);
  assert.equal(main.edition,null);
  for(const flags of [
    ['--forge-edition=acheguese','--forge-edition-mcp-approve'],
    ['--forge-edition-mcp-approve'],
    [...owner,'--forge-edition-mcp-approve'],
    [...owner,'--forge-edition=acheguese','--forge-edition-mcp-approve','--forge-edition-mcp-approve'],
    [...owner,'--forge-edition=acheguese','--remote-debugging-port=8877']
  ])assert.throws(()=>resolveForgeNodeHostMode({
    productRoot,argv:argv(...flags),environment:env,platform:'win32'}));
  assert.throws(()=>resolveForgeNodeHostMode({productRoot,
    argv:argv(...owner,'--forge-edition=acheguese'),environment:env,
    platform:'linux'}),/forge_node_owner_explicit_windows_profile_required/);
});

test('two editions register independent instances on the SAME existing Forge MCP without inheriting grants',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-remote-editions-'));
  const apps=[],calls=[];
  t.after(async()=>{
    try{for(const app of apps)await app.close();}
    finally{fs.rmSync(dir,{recursive:true,force:true});}
  });
  const fakeFetch=async(url,opts)=>{
    const pathname=new URL(url).pathname;
    assert.equal(new URL(url).origin,'https://mcp.ordax.com.br');
    assert.equal(opts.headers.authorization,'Bearer EDITION_TEST_ONLY_FAKE_BEARER_NEVER_REAL');
    const payload=JSON.parse(opts.body);
    calls.push({pathname,payload});
    return new Response(JSON.stringify({ok:true,
      last_seen_at:'2026-11-22T23:00:00.000Z'}),{status:200,
      headers:{'content-type':'application/json'}});
  };
  for(const edition of [acheguese,ordax]){
    const userRoot=path.join(dir,edition.id);
    const dataRoot=path.join(userRoot,'data');
    const app=createHostApplication({productRoot,dataRoot,edition,remoteSession:session,
      remoteFetchImpl:fakeFetch,environment:{}});
    apps.push(app);
    assert.ok(app.remoteGateway);
    const scope=readDedicatedForgeProject(app.store);
    assert.equal(scope.editionId,edition.id);
    const callsBeforeUnapprovedRegistration=calls.length;
    await assert.rejects(app.remoteGateway.register(),/forge_mcp_app_untrusted/);
    assert.equal(calls.length,callsBeforeUnapprovedRegistration,
      'OAuth identity alone must not register an edition');
    const trust=new ForgeMcpOwnerTrust({store:app.store,appIdentity:userRoot,
      scopeSignature:id=>'app-private:'+id});
    trust.trustApp({expectedScopeHash:trust.appScopeHash()});
    await app.remoteGateway.register();
    const health=await app.invoke('orchestratorInvoke','ordax:orchestrator:invoke',
      [{operation:'status',input:{}}],{session:'authenticated_host_test'});
    assert.equal(health.remoteGateway.configured,true);
    assert.equal(health.remoteGateway.instanceId,app.remoteGateway.instanceId());
    assert.equal(health.remoteGateway.catalogSynchronized,true);
    assert.equal(health.remoteGateway.running,false);
    assert.equal(JSON.stringify(health.remoteGateway).includes('FAKE_BEARER'),false);
    assert.equal(trust.remoteOwnerSubject(),subject);
    const entry=calls.filter(c=>c.pathname.endsWith('/instance/register')).at(-1).payload;
    assert.equal(entry.display_name,edition.label);
    assert.equal(entry.catalog.some(x=>x.name==='forge_projects_list'),true);
    assert.equal(entry.catalog.some(x=>x.name==='forge_work_create'),true);
    assert.equal(entry.catalog.some(x=>x.name.startsWith('forge_ordax_')),edition.id==='ordax');
    assert.equal(entry.catalog.some(x=>x.name==='forge_repository_file_write'),false);
    assert.equal(entry.catalog.some(x=>x.name==='forge_project_command_run'),false);
    assert.equal(entry.catalog.some(x=>x.name==='forge_app_ui_inspect'),edition.id==='acheguese');
    for(const name of ['forge_app_ui_click','forge_app_ui_fill','forge_app_ui_scroll',
      'forge_app_view_capture','forge_project_view_capture'])
      assert.equal(entry.catalog.some(x=>x.name===name),false,name);
    for(const name of ['forge_repository_file_read','forge_repository_files_list',
      'forge_repository_process_start','forge_repository_document_open',
      'forge_repository_document_save'])
      assert.equal(entry.catalog.some(x=>x.name===name),false,name+' requires an Owner checkout/grant');
    assert.equal(entry.instance_id,app.remoteGateway.instanceId());
    if(edition.id==='acheguese'){
      const inspection=await app.service.invoke(app.context,'app_ui_inspect',{});
      assert.deepEqual(inspection,{available:false,
        reason:'forge_browser_host_unavailable',
        physicalPixelsVerified:false});
    }
  }
  assert.notEqual(apps[0].remoteGateway.instanceId(),apps[1].remoteGateway.instanceId());
  assert.notEqual(apps[0].store.getWorkspaceSession().id,apps[1].store.getWorkspaceSession().id);
  const instanceIds=calls.filter(c=>c.pathname.endsWith('/instance/register'))
    .map(c=>c.payload.instance_id);
  assert.equal(new Set(instanceIds).size,2);
  assert.equal(calls.filter(c=>c.pathname.endsWith('/instance/register')).length,2);
  assert.equal(apps[0].service.repositoryReadPort,null);
  assert.equal(apps[0].service.repositoryWritePort,null);
  assert.equal(apps[0].service.repositoryProcessPort,null);
  assert.equal(apps[0].store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
  assert.equal(apps[1].store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
  const acheProject=readDedicatedForgeProject(apps[0].store);
  const acheAdmin=(await apps[0].service.invoke(apps[0].context,'orchestrators_list',
    {projectId:acheProject.projectId})).orchestrators[0];
  const otherTaskCount=apps[1].store.db.prepare('SELECT COUNT(*) n FROM tasks').get().n;
  const reply=await apps[0].remoteGateway.executeJob({
    request_id:'33333333-3333-4333-8333-333333333333',
    attempt_id:'44444444-4444-4444-8444-444444444444',
    lease_id:'55555555-5555-4555-8555-555555555555',
    tool_name:'forge_work_create',
    arguments:{projectId:acheProject.projectId,orchestratorId:acheAdmin.id,
      title:'Proof: Forge Achegue-se remote transport',requestId:'ache_gateway_proof_1'}
  });
  assert.equal(reply.ok,true);
  const result=calls.find(c=>c.pathname.endsWith('/instance/report'));
  assert.equal(result.payload.succeeded,true);
  assert.equal(result.payload.result.structuredContent.status,'succeeded');
  assert.equal(apps[1].store.db.prepare('SELECT COUNT(*) n FROM tasks').get().n,otherTaskCount);
  assert.equal(apps[0].store.db.prepare(
    "SELECT COUNT(*) n FROM lab_command_receipts WHERE operation='work_create'").get().n,1);
  assert.equal(result.payload.instance_id,apps[0].remoteGateway.instanceId());
  const firstCatalog=calls.filter(c=>c.pathname.endsWith('/instance/register'))[0].payload.catalog;
  assert.ok(firstCatalog.every(x=>!x.name.includes('ordax_')),
    'Achegue-se cannot advertise OrdaX device tools');
});

test('programmatic edition cannot attach native Owner ports even with a verified account',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-remote-edition-no-native-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  assert.throws(()=>createHostApplication({
    productRoot,dataRoot:path.join(dir,'data'),edition:acheguese,remoteSession:session,
    nativeOwner:{userRoot:dir,documentsDirectory:dir}
  }),/forge_edition_native_authority_not_configured/);
});
