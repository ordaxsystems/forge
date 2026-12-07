import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';
import {FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS} from '../src/forge-remote-mcp-owner.mjs';

function fixture(t){
  const store=new Store(':memory:');
  t.after(()=>store.close());
  const context={actorId:'owner',clientId:'local-ui',
    workspaceSessionId:store.getWorkspaceSession().id};
  const service=new OrchestratorService({store,authorize:({context:actual})=>actual===context});
  let seq=0;
  const invoke=(operation,input={})=>service.invoke(context,operation,
    operation==='project_activity'?input:{requestId:'inbox_test_'+(++seq),...input});
  return {store,context,service,invoke};
}

test('local Task input shares Forge events, remains idempotent, and is readable to GPT via project_activity',async t=>{
  const {store,context,service,invoke}=fixture(t);
  const a=(await invoke('project_quick_create',{creationNonce:'inbox_project_a'})).result;
  const b=(await invoke('project_quick_create',{creationNonce:'inbox_project_b'})).result;
  const wa=(await invoke('work_create',{projectId:a.projectId,
    orchestratorId:a.orchestratorId,title:'Revisão do usuário'})).result;
  const wb=(await invoke('work_create',{projectId:b.projectId,
    orchestratorId:b.orchestratorId,title:'Outra Task'})).result;
  const input={requestId:'forge_ui_6a4b7221a1d049d68f4a35ee',
    projectId:a.projectId,taskId:wa.taskId,
    content:'### Corrigir a localização\n**Sem inventar dados**.\n- Testar o resultado'};
  const first=service.recordLocalUserNote(context,input);
  assert.equal(first.status,'succeeded');
  assert.equal(first.operation,'forge_local_user_note');
  assert.equal(first.result.schema,'forge.local-user-note/1');
  assert.equal(first.result.providerMessagesSent,0);
  assert.equal(first.result.providerReplyVerified,false);
  assert.equal(first.result.recorded,true);
  assert.deepEqual(service.recordLocalUserNote(context,input),first);
  assert.throws(()=>service.recordLocalUserNote(context,{...input,content:'Alterado'}),
    /orchestrator_request_conflict/);
  const feed=await invoke('project_activity',{projectId:a.projectId,maxUpdates:5});
  const entries=feed.workUpdates.entries.filter(x=>x.source==='forge_local_user_note');
  assert.equal(entries.length,1);
  assert.equal(entries[0].seq,first.result.seq);
  assert.equal(entries[0].taskId,wa.taskId);
  assert.equal(entries[0].content,input.content);
  assert.equal(entries[0].kind,'request');
  assert.equal(entries[0].providerReplyVerified,false);
  const other=await invoke('project_activity',{projectId:b.projectId,maxUpdates:5});
  assert.equal(other.workUpdates.entries.some(x=>x.content===input.content),false);
  assert.throws(()=>service.recordLocalUserNote(context,{...input,
    requestId:'forge_ui_3d4d7221a1d049d68f4a35ee',taskId:wb.taskId}),
    /orchestrator_work_unavailable/);
  assert.throws(()=>service.recordLocalUserNote({...context,clientId:'remote'},{
    ...input,requestId:'forge_ui_4d4d7221a1d049d68f4a35ee'
  }),/orchestrator_access_denied/);
  for(const content of [' ','x'.repeat(2001),'a\0b']){
    assert.throws(()=>service.recordLocalUserNote(context,{...input,
      requestId:'forge_ui_5d4d7221a1d049d68f4a35ee',content}),
      /forge_local_user_note_invalid/);
  }
  assert.equal(store.messagesPage(wa.taskId).total_messages,0,
    'input cannot contaminate provider conversation history');
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM runs WHERE task_id=?')
    .get(wa.taskId).n,0);
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM lab_work_claims WHERE task_id=?')
    .get(wa.taskId).n,0);
  assert.equal(store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});

test('browser-only note action is unavailable to remote Forge MCP tools and does not send GPT',()=>{
  const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
  const host=read('../host/host-application.mjs');
  const server=read('../host/host-browser-server.mjs');
  const bridge=read('../desktop/host-browser-bridge.js');
  const ui=read('../desktop/forge-workbench-panels.mjs');
  const html=read('../desktop/ui.html');
  const contract=read('../src/forge-contract.mjs');
  for(const id of ['forgeLiveUserNoteForm','forgeLiveUserNoteText',
    'forgeLiveUserNoteStatus','forgeLiveUserNoteSend'])
    assert.ok(html.includes('id="'+id+'"'),id);
  assert.ok(!FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS.includes('forge_local_user_note'));
  assert.ok(!contract.includes("['forge_local_user_note'"));
  assert.match(server,/forgeUserNoteCreate:\['ordax:forge:user-note:create'/);
  assert.match(bridge,/forgeUserNoteCreate:\['payload'\]/);
  assert.match(host,/!editionHasCapability\('localUserNotes'\)/);
  assert.match(host,/!_event\?\.hostSession/);
  assert.match(ui,/api\.forgeUserNoteCreate\(/);
  assert.match(ui,/state\.uncertain=true/);
  assert.match(ui,/entry\.source==='forge_local_user_note'/);
  assert.match(ui,/crypto\.randomUUID\(\)/);
  assert.doesNotMatch(ui,/innerHTML\s*=/);
});
