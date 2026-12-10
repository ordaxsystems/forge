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

test('each project keeps its own activity: Forge work is recorded apart, history included',async t=>{
  const {store,invoke}=fixture(t);
  const p=(await invoke('project_quick_create',{creationNonce:'scope_project_a'})).result;
  const w=(await invoke('work_create',{projectId:p.projectId,orchestratorId:p.orchestratorId,
    title:'Trabalho do projeto'})).result;
  const q=(await invoke('project_quick_create',{creationNonce:'scope_project_b'})).result;
  const v=(await invoke('work_create',{projectId:q.projectId,orchestratorId:q.orchestratorId,
    title:'Outro projeto'})).result;
  // Project work through an agent.
  const edit=recordOwnerAction(store,{operation:'repository_document_apply',client:'claude-code',
    args:{projectId:p.projectId,taskId:w.taskId,path:'src/a.ts',start:1,end:1,expectedRevision:1,text:'x'}});
  assert.equal(edit.scope,'project');
  assert.equal(edit.client,'claude-code');
  // The Forge's own operations (no projectId in the catalog input).
  const listed=recordOwnerAction(store,{operation:'projects_list',args:{projectId:p.projectId,taskId:w.taskId}});
  assert.equal(listed.scope,'forge');
  assert.equal(recordOwnerAction(store,{operation:'host_health',args:{projectId:p.projectId,taskId:w.taskId}}).scope,'forge');
  // Scheduled maintenance touching the project's Task is still Forge work.
  const kept=recordOwnerAction(store,{operation:'work_claim',client:'forge-preview-supervisor',
    args:{projectId:p.projectId,taskId:w.taskId,action:'acquire'}});
  assert.equal(kept.scope,'forge');
  // An event written before scopes existed: classified by its operation, not rewritten.
  store.event(w.taskId,FORGE_OWNER_ACTION_EVENT,{projectId:p.projectId,taskId:w.taskId,
    source:'forge_owner_local_mcp',ingress:'remote_gateway',operation:'projects_list',
    target:'',outcome:'ok',detail:'{}',commandId:null});
  store.event(w.taskId,FORGE_OWNER_ACTION_EVENT,{projectId:p.projectId,taskId:w.taskId,
    source:'forge_owner_local_mcp',ingress:'owner_loopback',operation:'work_list',
    target:'',outcome:'ok',detail:'{}',commandId:null});
  // Another project's work never shows up here.
  recordOwnerAction(store,{operation:'repository_file_read',args:{projectId:q.projectId,taskId:v.taskId,path:'b.ts'}});
  const before=store.db.prepare('SELECT COUNT(*) AS n FROM events WHERE kind=?').get(FORGE_OWNER_ACTION_EVENT).n;
  const feed=await invoke('project_activity',{projectId:p.projectId,maxUpdates:150});
  const project=feed.workUpdates.entries.filter(x=>x.kind==='action');
  assert.deepEqual(project.map(x=>x.operation).sort(),['repository_document_apply','work_list']);
  assert.ok(project.every(x=>x.scope==='project'));
  const forge=feed.forgeActivity.entries;
  assert.deepEqual(forge.map(x=>x.operation).sort(),['host_health','projects_list','projects_list','work_claim']);
  assert.ok(forge.every(x=>x.scope==='forge'));
  assert.equal(forge.find(x=>x.operation==='work_claim').client,'forge-preview-supervisor');
  const other=await invoke('project_activity',{projectId:q.projectId,maxUpdates:150});
  assert.deepEqual(other.workUpdates.entries.filter(x=>x.kind==='action').map(x=>x.operation),['repository_file_read']);
  assert.deepEqual(other.forgeActivity.entries,[]);
  assert.equal(store.db.prepare('SELECT COUNT(*) AS n FROM events WHERE kind=?').get(FORGE_OWNER_ACTION_EVENT).n,
    before,'reading never deletes or rewrites history');
});

test('scope follows the catalog: every operation without projectId is Forge work',async()=>{
  const {FORGE_INSTANCE_OPERATIONS,ownerActionScope,ownerActionScopeSql}=await import('../src/forge-activity-scope.mjs');
  for(const operation of ['status','host_health','projects_list','app_ui_inspect','project_quick_create','command_get'])
    assert.ok(FORGE_INSTANCE_OPERATIONS.includes(operation),operation);
  for(const operation of ['work_claim','work_list','repository_document_apply','project_activity','work_progress'])
    assert.equal(ownerActionScope({operation}),'project',operation);
  assert.equal(ownerActionScope({operation:'forge_projects_list'}),'forge');
  assert.equal(ownerActionScope({operation:'something_unknown'}),'project','unknown keeps project attribution');
  assert.equal(ownerActionScope({operation:'work_list',client:'forge-pen'}),'project','agents using forge-pen are not maintenance');
  assert.doesNotMatch(ownerActionScopeSql(),/;|--/);
});

test('the preview supervisor identifies itself as Forge maintenance without touching claims',()=>{
  const pen=readFileSync(new URL('../scripts/forge-pen.mjs',import.meta.url),'utf8');
  const supervisor=readFileSync(new URL('../scripts/forge-preview-supervisor.ps1',import.meta.url),'utf8');
  assert.match(pen,/clientInfo:\{name:penClient/);
  assert.match(pen,/FORGE_PEN_CLIENT/);
  assert.match(supervisor,/\$env:FORGE_PEN_CLIENT = 'forge-preview-supervisor'/);
  assert.doesNotMatch(supervisor,/chatLabel|claimFile/,'maintenance never relabels or splits the shared claim');
});

// F1/R1-Forge B: durationMs measured once around service.invoke.
test('F1/R1 owner action event carries durationMs only when measured',async t=>{
  const {store,invoke}=fixture(t);
  const p=(await invoke('project_quick_create',{creationNonce:'r1-2a'})).result;
  const w=(await invoke('work_create',{projectId:p.projectId,orchestratorId:p.orchestratorId,
    title:'Com duração'})).result;
  const measured=recordOwnerAction(store,{operation:'repository_git_status',durationMs:123,
    args:{projectId:p.projectId,taskId:w.taskId},output:{entries:[]}});
  assert.equal(measured.durationMs,123);
  const stored=JSON.parse(store.db.prepare(`SELECT payload FROM events WHERE kind=? AND
    seq=(SELECT MAX(seq) FROM events WHERE kind=?)`).get(FORGE_OWNER_ACTION_EVENT,
    FORGE_OWNER_ACTION_EVENT).payload);
  assert.equal(stored.durationMs,123);
  const unmeasured=recordOwnerAction(store,{operation:'repository_git_status',
    args:{projectId:p.projectId,taskId:w.taskId},output:{entries:[]}});
  assert.equal('durationMs' in unmeasured,false);
  const invalid=recordOwnerAction(store,{operation:'repository_git_status',durationMs:-5,
    args:{projectId:p.projectId,taskId:w.taskId},output:{entries:[]}});
  assert.equal('durationMs' in invalid,false,'negative duration is never persisted');
});

test('F1/R1 tools/call hands a measured durationMs to afterToolInvoke',async t=>{
  const {createOrchestratorMcp}=await import('../src/orchestrator-mcp.mjs');
  const {store}=fixture(t);
  const context={actorId:'owner',clientId:'local-ui',workspaceSessionId:store.getWorkspaceSession().id};
  const service=new OrchestratorService({store,authorize:({context:actual})=>actual===context});
  let captured=null;
  const mcp=createOrchestratorMcp({service,getContext:()=>context,
    afterToolInvoke:value=>{captured=value;return value.output;}});
  const init=await mcp.handle({jsonrpc:'2.0',id:1,method:'initialize',params:{
    protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'f1-test',version:'1'}}});
  assert.ok(init.result?.protocolVersion);
  await mcp.handle({jsonrpc:'2.0',method:'notifications/initialized'});
  const result=await mcp.handle({jsonrpc:'2.0',id:2,method:'tools/call',
    params:{name:'forge_projects_list',arguments:{}}});
  assert.equal(result.result?.structuredContent?.projects!==undefined,true);
  assert.ok(captured,'afterToolInvoke ran');
  assert.equal(captured.operation,'projects_list');
  assert.ok(Number.isInteger(captured.durationMs)&&captured.durationMs>=0);
});

test('F1/R1 loopback error path measures the call and passes it to recordOwnerCall',()=>{
  // The Host wrapper is not constructible in a unit fixture (needs the full
  // Host composition); the wiring is asserted by reading host-application.mjs,
  // as the neighbouring Host-wiring test does. No fixture is invented.
  const host=readFileSync(new URL('../host/host-application.mjs',import.meta.url),'utf8');
  assert.match(host,/const callStartedAt=message\?\.method==='tools\/call'\?Date\.now\(\):null;/);
  assert.match(host,/const durationMs=callStartedAt===null\?null:Math\.max\(0,Date\.now\(\)-callStartedAt\);/);
  assert.match(host,/recordOwnerCall\(tool\.operation,tool\.name,message\.params\?\.\arguments\?\?\{\},null,\s*String\(text\)\.slice\(0,600\),clientName,durationMs\)/);
  assert.match(host,/recordOwnerCall\(operation,tool\?\.name\?\?null,args,output,null,clientName,durationMs\)/);
});
