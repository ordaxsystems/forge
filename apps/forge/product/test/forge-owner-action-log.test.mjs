import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';
import {recordOwnerAction,ownerActionTarget,ownerActionDetail,redactOwnerActionValue,
  FORGE_OWNER_ACTION_EVENT} from '../src/forge-owner-action-log.mjs';

function fixture(t){
  const store=new Store(':memory:');
  t.after(()=>store.close());
  const context={actorId:'owner',clientId:'local-ui',workspaceSessionId:store.getWorkspaceSession().id};
  const service=new OrchestratorService({store,authorize:({context:actual})=>actual===context});
  let seq=0;
  const invoke=(operation,input={})=>service.invoke(context,operation,
    operation==='project_activity'?input:{requestId:'owner_action_'+(++seq),...input});
  return {store,invoke};
}

test('every Owner-local Forge MCP call is shown on the Task timeline with its real output',async t=>{
  const {store,invoke}=fixture(t);
  const p=(await invoke('project_quick_create',{creationNonce:'owner_action_project'})).result;
  const w=(await invoke('work_create',{projectId:p.projectId,orchestratorId:p.orchestratorId,
    title:'Trabalho ao vivo'})).result;
  const run=recordOwnerAction(store,{operation:'repository_process_start',
    toolName:'forge_repository_process_start',
    args:{projectId:p.projectId,taskId:w.taskId,claimToken:'x'.repeat(43),argv:['node','-v']},
    output:{status:'succeeded',commandId:'command_12345678',result:{processId:'proc_1'}}});
  assert.equal(run.target,'node -v');
  const logs=recordOwnerAction(store,{operation:'repository_process_logs',
    args:{projectId:p.projectId,taskId:w.taskId,processId:'proc_1'},
    output:{result:{stdout:'v24.22.2\n',claimToken:'secret'}}});
  assert.match(logs.detail,/v24\.22\.2/);
  const edit=recordOwnerAction(store,{operation:'repository_document_apply',
    args:{projectId:p.projectId,taskId:w.taskId,path:'src/a.ts',start:4,end:4,expectedRevision:2,text:','},
    output:{status:'succeeded'}});
  assert.match(edit.detail,/substituído por:\n,$/,'a single comma is visible');
  const failed=recordOwnerAction(store,{operation:'repository_file_read',
    args:{projectId:p.projectId,taskId:w.taskId,path:'missing.ts'},error:'forge_file_missing'});
  assert.equal(failed.outcome,'failed');
  const feed=await invoke('project_activity',{projectId:p.projectId,maxUpdates:150});
  const actions=feed.workUpdates.entries.filter(x=>x.source==='forge_owner_local_mcp')
    .sort((a,b)=>a.seq-b.seq);
  assert.deepEqual(actions.map(x=>x.operation),['repository_process_start',
    'repository_process_logs','repository_document_apply','repository_file_read']);
  assert.ok(actions.every(x=>x.kind==='action'&&x.taskId===w.taskId&&
    x.providerReplyVerified===false&&x.externalEffectVerified===false));
  const raw=store.db.prepare('SELECT payload FROM events WHERE kind=?').all(FORGE_OWNER_ACTION_EVENT)
    .map(row=>row.payload).join('\n');
  assert.doesNotMatch(raw,/secret|x{43}/,'claim and bearer tokens are never stored');
});

test('owner action helpers bound and redact values',()=>{
  assert.equal(ownerActionTarget({path:'a/b.ts'}),'a/b.ts');
  assert.equal(ownerActionTarget({argv:['npm','test']}),'npm test');
  assert.equal(ownerActionTarget({argv:['C:\\Program Files\\nodejs\\node.exe',
    'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npx-cli.js','vitest','run']}),'npx vitest run');
  assert.deepEqual(redactOwnerActionValue({claimToken:'t',a:{bearerToken:'b',ok:1}}),{a:{ok:1}});
  assert.ok(ownerActionDetail('repository_file_read',{},{result:{content:'x'.repeat(5000)}}).length<=1800);
});

test('any MCP client learns the work loop at initialize and GPT calls are labelled by ingress',async t=>{
  const {FORGE_MCP_INSTRUCTIONS,FORGE_SCOPED_MCP_INSTRUCTIONS,FORGE_EXECUTOR_PROTOCOL}=
    await import('../src/forge-executor-context.mjs');
  for(const text of [FORGE_MCP_INSTRUCTIONS,FORGE_SCOPED_MCP_INSTRUCTIONS]){
    assert.match(text,/^[^]{0,200}HOW TO WORK/,'the loop comes first');
    for(const tool of ['forge_work_claim','forge_repository_git_status','forge_repository_document_apply',
      'forge_repository_process_start','forge_repository_process_logs','forge_work_progress'])
      assert.ok(text.includes(tool),tool);
  }
  assert.ok(FORGE_EXECUTOR_PROTOCOL.workLoop.length>=6);
  const {store,invoke}=fixture(t);
  const p=(await invoke('project_quick_create',{creationNonce:'owner_action_ingress'})).result;
  const w=(await invoke('work_create',{projectId:p.projectId,orchestratorId:p.orchestratorId,title:'GPT'})).result;
  recordOwnerAction(store,{operation:'repository_git_status',ingress:'remote_gateway',
    args:{projectId:p.projectId,taskId:w.taskId},output:{entries:[' M a.ts']}});
  const feed=await invoke('project_activity',{projectId:p.projectId});
  assert.equal(feed.workUpdates.entries.find(x=>x.kind==='action').ingress,'remote_gateway');
  const bridge=readFileSync(new URL('../scripts/forge-mcp-stdio.mjs',import.meta.url),'utf8');
  assert.match(bridge,/owner-local-mcp\.json/);
  assert.match(bridge,/readline/);
});

test('the Host wires the Owner-local ingress and the UI renders Forge actions',()=>{
  const host=readFileSync(new URL('../host/host-application.mjs',import.meta.url),'utf8');
  assert.match(host,/createForgeLoopbackMcp\(/);
  assert.match(host,/ingress:'owner_loopback'/);
  assert.match(host,/recordOwnerAction\(store/);
  const start=readFileSync(new URL('../scripts/start-host.mjs',import.meta.url),'utf8');
  assert.match(start,/owner-local-mcp\.json/);
  assert.match(start,/stopOwnerLocalMcp/);
  const ui=readFileSync(new URL('../desktop/forge-workbench-panels.mjs',import.meta.url),'utf8');
  assert.match(ui,/forge_owner_local_mcp/);
  assert.match(ui,/renderOwnerAction/);
});
