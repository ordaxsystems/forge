import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHostApplication} from '../host/host-application.mjs';
import {activateDedicatedForgeProject,readDedicatedForgeProject} from '../src/forge-dedicated-project.mjs';
import {resolveForgeNodeHostMode} from '../host/host-owner-mode.mjs';
import {resolveEdition} from '../../../../packages/edition-config/src/index.mjs';

const productRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const repoRoot=path.resolve(productRoot,'../../..');
const ordax=resolveEdition(repoRoot,'ordax');
const acheguese=resolveEdition(repoRoot,'acheguese');

test('two editions share code and isolate projects and receipts',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'forge-editions-'));
  let a=createHostApplication({productRoot,dataRoot:path.join(root,'a'),edition:acheguese,environment:{}});
  const b=createHostApplication({productRoot,dataRoot:path.join(root,'b'),edition:ordax,environment:{}});
  t.after(async()=>{
    try{if(a)await a.close();await b.close();}
    finally{fs.rmSync(root,{recursive:true,force:true});}
  });
  const as=readDedicatedForgeProject(a.store),bs=readDedicatedForgeProject(b.store);
  assert.equal(as.name,'Achegue-se');
  assert.equal(bs.name,'OrdaX OS');
  assert.equal(as.editionId,'acheguese');
  const presentation=await a.invoke('orchestratorInvoke','ordax:orchestrator:invoke',
    [{operation:'projects_list',input:{}}],{session:'host-edition-test'});
  assert.equal(presentation.projectScope?.editionId,'acheguese');
  assert.equal(presentation.workspaceGuide?.sections.length,5);
  const mcpContext=await a.service.invoke(a.context,'project_context',{projectId:as.projectId});
  assert.equal(mcpContext.workspaceGuide?.editionId,'acheguese');
  assert.equal(mcpContext.workspaceGuide?.sections.length,5);
  assert.equal(mcpContext.workspaceGuide?.workflow.steps.length,4);
  assert.match(mcpContext.workspaceGuide.workflow.summary,/O GPT coordena/);
  assert.match(mcpContext.workspaceGuide.workflow.summary,/O Forge App apenas armazena/);
  assert.equal(mcpContext.repositoryMcp.readPortAvailable,false);
  assert.equal(mcpContext.repositoryMcp.writePortAvailable,false);
  assert.equal(mcpContext.repositoryMcp.processPortAvailable,false);
  assert.equal(mcpContext.repositoryMcp.executionAuthorized,false);
  const discovery=await a.service.invoke(a.context,'forge_discover',{projectId:as.projectId});
  assert.deepEqual(discovery.repositoryMcp,mcpContext.repositoryMcp);
  assert.equal(discovery.product,'Forge Achegue-se');
  assert.deepEqual(discovery.workspaceGuide?.workflow,mcpContext.workspaceGuide.workflow);
  const mcpHandoff=await a.service.invoke(a.context,'project_handoff',{projectId:as.projectId});
  assert.deepEqual(mcpHandoff.workspaceGuide?.workflow,mcpContext.workspaceGuide.workflow);
  assert.equal(mcpHandoff.continuation?.automaticDispatchAllowed,false);
  assert.ok(!JSON.stringify(mcpContext.workspaceGuide).includes('status'));
  assert.ok(!JSON.stringify(presentation.workspaceGuide).includes('status'));
  const original=await b.invoke('orchestratorInvoke','ordax:orchestrator:invoke',
    [{operation:'projects_list',input:{}}],{session:'host-ordax-test'});
  assert.equal(original.workspaceGuide,undefined);
  const ordaxContext=await b.service.invoke(b.context,'project_context',{projectId:bs.projectId});
  assert.equal(ordaxContext.workspaceGuide,undefined);
  const ordaxDiscovery=await b.service.invoke(b.context,'forge_discover',{projectId:bs.projectId});
  assert.equal(ordaxDiscovery.workspaceGuide,undefined);
  assert.equal(ordaxDiscovery.product,'OrdaX Forge');
  const ordaxHandoff=await b.service.invoke(b.context,'project_handoff',{projectId:bs.projectId});
  assert.equal(ordaxHandoff.workspaceGuide,undefined);
  assert.equal(bs.editionId,'ordax');
  assert.ok(fs.existsSync(path.join(root,'a',acheguese.profile.databaseFile)));
  assert.ok(fs.existsSync(path.join(root,'b',ordax.profile.databaseFile)));
  assert.equal((await a.service.invoke(a.context,'projects_list')).projects.length,1);
  const c=(await a.service.invoke(a.context,'orchestrators_list',{projectId:as.projectId})).orchestrators[0];
  assert.equal(c.name,'Administrador Achegue-se');
  const otherTasksBefore=b.store.db.prepare('SELECT COUNT(*) n FROM tasks').get().n;
  const input={projectId:as.projectId,orchestratorId:c.id,title:'Work is isolated',requestId:'edition_task_1'};
  const x=await a.service.invoke(a.context,'work_create',input);
  assert.equal(x.status,'succeeded');
  assert.equal((await a.service.invoke(a.context,'work_create',input)).commandId,x.commandId);
  assert.equal(b.store.db.prepare('SELECT COUNT(*) n FROM tasks').get().n,otherTasksBefore);
  await assert.rejects(a.service.invoke(a.context,'project_context',{projectId:bs.projectId}),
    /forge_dedicated_project_scope_denied/);
  await assert.rejects(a.service.invoke(a.context,'ordax_devices',{projectId:as.projectId}),
    /forge_edition_specific_operation_unavailable/);
  assert.throws(()=>activateDedicatedForgeProject(a.service,ordax),/forge_edition_profile_mismatch/);
  assert.equal(a.service.repositoryCatalogPort.read().available,false);
  assert.equal(a.service.repositoryCatalogPort.read().reason,'forge_edition_repository_root_not_selected');
  assert.equal(a.service.ordaxProductMcp,null);
  assert.equal(a.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
  const taskCountBeforeRestart=a.store.db.prepare('SELECT COUNT(*) n FROM tasks').get().n;
  a.close();a=null;
  a=createHostApplication({productRoot,dataRoot:path.join(root,'a'),edition:acheguese,environment:{}});
  assert.equal(readDedicatedForgeProject(a.store).projectId,as.projectId);
  assert.equal(a.store.db.prepare('SELECT COUNT(*) n FROM tasks').get().n,taskCountBeforeRestart);
});

test('edition CLI isolates profiles and cannot reuse Owner authority',()=>{
  const env={LOCALAPPDATA:path.join(os.tmpdir(),'forge-test-localappdata')};
  const argv=(...flags)=>['node','start-host.mjs',...flags];
  const result=resolveForgeNodeHostMode({productRoot,argv:argv('--forge-edition=acheguese'),environment:env,platform:'win32'});
  assert.equal(result.owner,false);
  assert.equal(result.edition.id,'acheguese');
  assert.equal(result.dataRoot,path.join(productRoot,'.host-profile','acheguese'));
  for(const flags of [
    ['--forge-edition=unknown'],
    ['--forge-edition=acheguese','--forge-edition=ordax'],
  ])assert.throws(()=>resolveForgeNodeHostMode({productRoot,argv:argv(...flags),environment:env,platform:'win32'}));
  const owner=resolveForgeNodeHostMode({productRoot,
    argv:argv('--forge-edition=acheguese','--forge-owner-core','--forge-owner-core-approved'),
    environment:env,platform:'win32'});
  assert.equal(owner.owner,true);
  assert.equal(owner.approveEditionRemoteMcp,false);
  assert.equal(owner.dataRoot,path.join(owner.userRoot,'data'));
  assert.notEqual(owner.dataRoot,result.dataRoot);
  assert.throws(()=>resolveForgeNodeHostMode({
    productRoot,argv:argv('--forge-edition=acheguese'),
    environment:{...env,ORDAX_ORCHESTRATOR_HOST_PROFILE_DIR:path.join(os.tmpdir(),'unsafe')},
    platform:'win32'
  }),/forge_edition_profile_override_forbidden/);
});
