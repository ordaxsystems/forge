import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {isForgeCanvasRoute} from '../src/forge-canvas-route.mjs';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';
import {ORCHESTRATOR_TOOLS,validateOrchestratorInput} from '../src/forge-contract.mjs';
import {FORGE_REMOTE_MCP_MAX_TOOLS} from '../src/forge-remote-gateway-client.mjs';
import {FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS} from '../src/forge-remote-mcp-owner.mjs';
import {assertPassiveUiOperation} from '../src/forge-passive-ui-policy.mjs';

function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-live-presentation-'));
  const dbFile=path.join(dir,'forge.sqlite');
  let store=new Store(dbFile),service=new OrchestratorService({
    store,authorize:({context})=>context.actorId==='owner'});
  const context={actorId:'owner',clientId:'gpt-chat',
    workspaceSessionId:store.getWorkspaceSession().id};
  let serial=0;
  const invoke=(operation,input={})=>service.invoke(context,operation,
    ORCHESTRATOR_TOOLS.find(tool=>tool.operation===operation)?.readOnly
      ?input:{requestId:'present_'+(++serial),...input});
  t.after(()=>{store.close();fs.rmSync(dir,{recursive:true,force:true})});
  return {invoke,get service(){return service;},get store(){return store;},
    context,restart(){
      store.close();store=new Store(dbFile);
      service=new OrchestratorService({store,
        authorize:({context})=>context.actorId==='owner'});
      context.workspaceSessionId=store.getWorkspaceSession().id;
    }};
}
test('Forge MCP presents an existing Page and Task in one project-scoped SQLite cursor',async t=>{
  const f=fixture(t);
  const a=(await f.invoke('project_quick_create',{creationNonce:'presentation_a'})).result;
  const b=(await f.invoke('project_quick_create',{creationNonce:'presentation_b'})).result;
  const task=(await f.invoke('work_create',{projectId:a.projectId,
    orchestratorId:a.orchestratorId,title:'Trabalho real'})).result;
  const page=(await f.invoke('project_page_create',{projectId:a.projectId,
    title:'Page real',content:'# Markdown persistido'})).result;
  const foreign=(await f.invoke('project_page_create',{projectId:b.projectId,
    title:'Outro projeto'})).result;
  const sourceWorkList=await f.invoke('work_list',{projectId:a.projectId});
  assert.equal(sourceWorkList.works[0].id,task.taskId,
    'Task identity in the list is id, not taskId');
  const first=await f.invoke('project_presentation_set',{projectId:a.projectId,
    view:'pages',pageId:page.pageId,requestId:'stable_presentation_1'});
  assert.equal(first.status,'succeeded');
  assert.equal(first.result.revision,1);
  assert.equal(first.result.view,'pages');
  assert.equal(first.result.pageId,page.pageId);
  assert.equal(first.result.taskLeaseGranted,false);
  assert.equal(first.result.foregroundFocusChanged,false);
  const count=f.store.db.prepare(
    "SELECT count(*) AS n FROM lab_command_receipts WHERE operation='project_presentation_set'").get().n;
  const again=await f.invoke('project_presentation_set',{projectId:a.projectId,
    view:'pages',pageId:page.pageId,requestId:'stable_presentation_1'});
  assert.equal(again.commandId,first.commandId);
  assert.equal(f.store.db.prepare(
    "SELECT count(*) AS n FROM lab_command_receipts WHERE operation='project_presentation_set'").get().n,count);
  assert.equal((await f.invoke('project_activity',{projectId:a.projectId})).presentation.revision,1);
  await assert.rejects(f.invoke('project_presentation_set',{projectId:a.projectId,
    view:'pages',pageId:foreign.pageId}),/forge_presentation_page_scope_invalid/);
  await assert.rejects(f.invoke('project_presentation_set',{projectId:a.projectId,
    view:'tasks',taskId:b.chatTaskId}),/forge_presentation_task_scope_invalid/);
  await assert.rejects(f.invoke('project_presentation_set',{projectId:a.projectId,
    view:'pages',taskId:task.taskId}),/forge_presentation_task_view_required/);
  await assert.rejects(f.invoke('project_presentation_set',{projectId:a.projectId,
    view:'tasks',pageId:page.pageId}),/forge_presentation_page_view_required/);
  assert.equal((await f.invoke('project_activity',{projectId:b.projectId})).presentation.revision,0);
  assert.equal((await f.invoke('project_activity',{projectId:a.projectId})).presentation.revision,1);
  const second=await f.invoke('project_presentation_set',{projectId:a.projectId,
    view:'workbench',taskId:task.taskId});
  assert.equal(second.result.revision,2);
  assert.equal(second.result.taskId,task.taskId);
  assert.equal(second.result.pageId,null);
  const preview=await f.invoke('project_presentation_set',{projectId:a.projectId,
    view:'preview',taskId:task.taskId,previewPath:'/ba/salvador'});
  assert.equal(preview.result.previewPath,'/ba/salvador');
  assert.equal(preview.result.revision,3);
  assert.equal(preview.result.view,'preview');
  assert.equal(preview.result.taskId,task.taskId);
  assert.equal(preview.result.executionVerified,false);
  assert.equal(preview.result.foregroundFocusChanged,false);
  await assert.rejects(f.invoke('project_presentation_set',{projectId:b.projectId,
    view:'preview',taskId:task.taskId}),/forge_presentation_task_scope_invalid/);
  await assert.rejects(f.invoke('project_presentation_set',{projectId:a.projectId,
    view:'preview',pageId:page.pageId}),/forge_presentation_page_view_required/);
  for(const previewPath of ['//evil.example','https://evil.example','/../secret','/a?token=secret','/a#x','/a%2fb','/a\\b']){
    await assert.rejects(f.invoke('project_presentation_set',{projectId:a.projectId,view:'preview',previewPath}),/forge_canvas_route_invalid/);
  }
  await assert.rejects(f.invoke('project_presentation_set',{projectId:a.projectId,view:'tasks',previewPath:'/ba'}),/forge_canvas_route_invalid/);
  assert.equal(isForgeCanvasRoute('/ba\n'),false); // Direct Host validation; MCP string normalization trims whitespace.
  f.restart();
  const restored=(await f.invoke('project_activity',{projectId:a.projectId})).presentation;
  assert.equal(restored.revision,3);
  assert.equal(restored.view,'preview');
  assert.equal(restored.previewPath,'/ba/salvador');
  assert.equal(restored.taskId,task.taskId);
  assert.equal(restored.source,'canonical_forge_sqlite');
  assert.equal(f.store.db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
});

test('passive UI cannot write MCP presentation, and remote catalog keeps the 128-tool budget',()=>{
  const presentation=ORCHESTRATOR_TOOLS.find(tool=>tool.operation==='project_presentation_set');
  assert.deepEqual(presentation.inputSchema.not,{required:['pageId','taskId']});
  assert.throws(()=>validateOrchestratorInput('project_presentation_set',{
    requestId:'invalid_presentation_selectors',projectId:'project_a',view:'pages',
    pageId:'page_12345678-1234-1234-1234-123456789abc',taskId:'task_a'
  }),/forge_presentation_selector_conflict/);
  assert.equal(validateOrchestratorInput('project_presentation_set',{
    requestId:'valid_presentation_page',projectId:'project_a',view:'pages',
    pageId:'page_12345678-1234-1234-1234-123456789abc'
  }).input.pageId,'page_12345678-1234-1234-1234-123456789abc');
  assert.equal(validateOrchestratorInput('project_presentation_set',{
    requestId:'valid_presentation_task',projectId:'project_a',view:'tasks',taskId:'task_a'
  }).input.taskId,'task_a');
  assert.equal(FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS.includes('project_presentation_set'),true);
  assert.equal(FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS.includes('project_presentation_get'),false);
  assert.equal(FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS.includes('project_activity'),true);
  assert.ok(FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS.length<=FORGE_REMOTE_MCP_MAX_TOOLS);
  assert.doesNotThrow(()=>assertPassiveUiOperation('project_activity',{dedicatedProject:true}));
  assert.throws(()=>assertPassiveUiOperation('project_presentation_set',{dedicatedProject:true}),
    /forge_dedicated_app_mcp_only/);
});


test('MCP can present shared memory through the existing cursor without a Task claim',async t=>{
  const f=fixture(t);
  const a=(await f.invoke('project_quick_create',{creationNonce:'memory_presentation'})).result;
  const shown=await f.invoke('project_presentation_set',{projectId:a.projectId,view:'memory'});
  assert.equal(shown.status,'succeeded');assert.equal(shown.result.view,'memory');
  assert.equal(shown.result.taskLeaseGranted,false);assert.equal(shown.result.executionVerified,false);
  f.restart();assert.equal((await f.invoke('project_activity',{projectId:a.projectId})).presentation.view,'memory');
});
