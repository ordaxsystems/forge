import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';
import {ORCHESTRATOR_TOOLS} from '../src/forge-contract.mjs';
import {FORGE_REMOTE_MCP_MAX_TOOLS} from '../src/forge-remote-gateway-client.mjs';
import {FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS as ownerOps} from '../src/forge-remote-mcp-owner.mjs';

function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-page-links-'));
  const file=path.join(dir,'forge.sqlite');
  let store=new Store(file);
  let service=new OrchestratorService({store,authorize:()=>true});
  const context={actorId:'owner',clientId:'test-gpt',
    workspaceSessionId:store.getWorkspaceSession().id};
  let serial=0;
  const invoke=(operation,input={})=>service.invoke(context,operation,{
    ...(!ORCHESTRATOR_TOOLS.find(x=>x.operation===operation)?.readOnly
      ?{requestId:'link_test_'+(++serial)}:{}),...input});
  t.after(()=>{store.close();fs.rmSync(dir,{recursive:true,force:true})});
  return {invoke,get store(){return store;},restart(){
    store.close();store=new Store(file);
    service=new OrchestratorService({store,authorize:()=>true});
    context.workspaceSessionId=store.getWorkspaceSession().id;
  }};
}

test('Page-Task links persist across restart, read in both directions, and never claim Work',async t=>{
  const f=fixture(t);
  const mission=(await f.invoke('mission_create',{name:'Achegue-se',mission:'Continuar curadoria'})).result;
  const {projectId,taskId,chatTaskId,orchestratorId}=mission;
  const other=(await f.invoke('work_create',{projectId,orchestratorId,title:'Galeria'})).result.taskId;
  const pageId=(await f.invoke('project_page_create',{projectId,title:'Plano curadoria',content:'Estado atual'})).result.pageId;
  assert.deepEqual((await f.invoke('project_page_task_links',{projectId,pageId})).links,[]);
  const payload={projectId,pageId,taskId,linked:true,requestId:'link_first_saved_once'};
  const linked=await f.invoke('project_page_task_link_set',payload);
  assert.equal(linked.status,'succeeded');
  assert.equal(linked.result.linked,true);
  assert.equal(linked.result.taskExecutionVerified,false);
  assert.deepEqual(await f.invoke('project_page_task_link_set',payload),linked);
  assert.equal((await f.invoke('project_page_task_link_set',{projectId,pageId,taskId,linked:true})).result.unchanged,true);
  await f.invoke('project_page_task_link_set',{projectId,pageId,taskId:other,linked:true});
  const byPage=await f.invoke('project_page_task_links',{projectId,pageId});
  assert.equal(byPage.links.length,2);
  assert.equal(byPage.hasMore,false);
  assert.deepEqual(new Set(byPage.links.map(x=>x.taskId)),new Set([taskId,other]));
  const byWork=await f.invoke('project_page_task_links',{projectId,taskId});
  assert.equal(byWork.links.length,1);
  assert.equal(byWork.links[0].pageId,pageId);
  assert.equal(byWork.links[0].taskTitle,'Primeira frente');
  await assert.rejects(f.invoke('project_page_task_link_set',
    {projectId,pageId,taskId:chatTaskId,linked:true}),/orchestrator_work_unavailable/);
  assert.equal(f.store.db.prepare('PRAGMA foreign_key_check').all().length,0);
  f.restart();
  assert.equal((await f.invoke('project_page_task_links',{projectId,pageId})).links.length,2);
  const unlinked=await f.invoke('project_page_task_link_set',{projectId,pageId,taskId,linked:false});
  assert.equal(unlinked.result.linked,false);
  assert.equal(unlinked.result.unchanged,false);
  assert.equal((await f.invoke('project_page_task_links',{projectId,taskId})).links.length,0);
  assert.equal((await f.invoke('project_page_task_links',{projectId,pageId})).links.length,1);
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});

test('Page-Task links never cross project, accept fabricated tasks or run effects',async t=>{
  const f=fixture(t);
  const A=(await f.invoke('mission_create',{name:'A',mission:'Project A'})).result;
  const B=(await f.invoke('mission_create',{name:'B',mission:'Project B'})).result;
  const pageA=(await f.invoke('project_page_create',{projectId:A.projectId,title:'A only',content:'A'})).result.pageId;
  const pageB=(await f.invoke('project_page_create',{projectId:B.projectId,title:'B only',content:'B'})).result.pageId;
  await assert.rejects(f.invoke('project_page_task_link_set',{projectId:A.projectId,
    pageId:pageA,taskId:B.taskId,linked:true}),/orchestrator_work_unavailable/);
  await assert.rejects(f.invoke('project_page_task_link_set',{projectId:A.projectId,
    pageId:pageB,taskId:A.taskId,linked:true}),/forge_page_unavailable/);
  await assert.rejects(f.invoke('project_page_task_links',{projectId:A.projectId,
    taskId:B.taskId}),/forge_page_task_unavailable/);
  await assert.rejects(f.invoke('project_page_task_links',{projectId:A.projectId}),
    /forge_page_link_selector_required/);
  await assert.rejects(f.invoke('project_page_task_links',{projectId:A.projectId,
    pageId:pageA,taskId:A.taskId}),/forge_page_link_selector_required/);
  await assert.rejects(f.invoke('project_page_task_link_set',{projectId:A.projectId,
    pageId:pageA,taskId:A.taskId,linked:'yes'}),/orchestrator_invalid_input/);
  const rows=f.store.db.prepare('SELECT count(*) AS n FROM forge_project_page_task_links').get();
  assert.equal(rows.n,0);
});

test('Dedicated MCP budget remains under 64 and exposes links through the canonical projection',()=>{
  assert.ok(ownerOps.includes('project_page_task_links'));
  assert.ok(ownerOps.includes('project_page_task_link_set'));
  assert.ok(ownerOps.length<=FORGE_REMOTE_MCP_MAX_TOOLS,'the Owner catalog must remain bounded by the shared budget');
  assert.equal(new Set(ownerOps).size,ownerOps.length);
  const links=ORCHESTRATOR_TOOLS.find(tool=>tool.operation==='project_page_task_links');
  assert.deepEqual(links.inputSchema.oneOf,[
    {required:['pageId'],not:{required:['taskId']}},
    {required:['taskId'],not:{required:['pageId']}}
  ]);
  assert.match(links.description,/Exactly one selector/);
});
