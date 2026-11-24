import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';

test('Workbench labels pending and linked requests without inventing GPT delivery',()=>{
  const ui=readFileSync(new URL('../desktop/forge-workbench-panels.mjs',import.meta.url),'utf8');
  assert.match(ui,/entry\.replyState==='answered'/);
  assert.match(ui,/Aguardando resposta vinculada/);
  assert.match(ui,/Resposta vinculada pelo Forge MCP/);
  assert.match(ui,/userNoteInbox/);
  assert.match(ui,/solicitação\(ões\) aguardando resposta vinculada/);
  assert.doesNotMatch(ui,/innerHTML\s*=/);
});

test('explicit claimed Task reply closes only its linked Forge inbox request',async t=>{
  const store=new Store(':memory:');t.after(()=>store.close());
  const context={actorId:'owner',clientId:'gpt',workspaceSessionId:store.getWorkspaceSession().id};
  const service=new OrchestratorService({store,authorize:({context:c})=>c===context});
  let n=0;
  const call=(op,input={})=>service.invoke(context,op,
    op==='project_activity'?input:{requestId:'reply_test_'+(++n),...input});
  const a=(await call('project_quick_create',{creationNonce:'reply_a'})).result;
  const b=(await call('project_quick_create',{creationNonce:'reply_b'})).result;
  const ta=(await call('work_create',{projectId:a.projectId,
    orchestratorId:a.orchestratorId,title:'Task A'})).result.taskId;
  const tb=(await call('work_create',{projectId:a.projectId,
    orchestratorId:a.orchestratorId,title:'Task B'})).result.taskId;
  const tc=(await call('work_create',{projectId:b.projectId,
    orchestratorId:b.orchestratorId,title:'Task externa'})).result.taskId;
  const note=(i,projectId,taskId)=>service.recordLocalUserNote(context,{
    projectId,taskId,requestId:'forge_ui_'+i,content:'Solicitação '+i}).result.seq;
  const one=note('a_20261124_reply',a.projectId,ta);
  const two=note('b_20261124_reply',a.projectId,tb);
  const outside=note('other_20261124_reply',b.projectId,tc);
  let feed=await call('project_activity',{projectId:a.projectId,maxUpdates:20});
  assert.equal(feed.userNoteInbox.pendingCount,2);
  assert.deepEqual(feed.userNoteInbox.pending.map(x=>x.seq),[two,one]);
  assert.equal(feed.workUpdates.entries.find(x=>x.seq===one).replyState,'pending');
  const claimA=(await call('work_claim',{projectId:a.projectId,taskId:ta,
    action:'acquire',chatLabel:'GPT A'})).result;
  const claimB=(await call('work_claim',{projectId:a.projectId,taskId:tb,
    action:'acquire',chatLabel:'GPT B'})).result;
  const grant=(claim,taskId)=>({projectId:a.projectId,taskId,
    claimToken:claim.claimToken,generation:claim.claim.generation});
  await call('work_progress',{...grant(claimA,ta),kind:'result',summary:'Relato genérico'});
  assert.equal((await call('project_activity',{projectId:a.projectId})).userNoteInbox.pendingCount,2);
  await assert.rejects(call('work_progress',{...grant(claimA,ta),kind:'checkpoint',
    summary:'Checkpoint não encerra',replyToSeq:one}),/forge_user_note_reply_requires_result/);
  await assert.rejects(call('work_progress',{...grant(claimB,tb),kind:'result',
    summary:'Outra Task',replyToSeq:one}),/forge_user_note_reply_scope_invalid/);
  await assert.rejects(call('work_progress',{...grant(claimA,ta),kind:'result',
    summary:'Projeto externo',replyToSeq:outside}),/forge_user_note_reply_scope_invalid/);
  const input={...grant(claimA,ta),kind:'result',summary:'Resposta explícita',replyToSeq:one,
    requestId:'reply_explicit_20261124'};
  const receipt=await service.invoke(context,'work_progress',input);
  assert.equal(receipt.status,'succeeded');
  assert.equal(receipt.result.replyToSeq,one);
  assert.deepEqual(await service.invoke(context,'work_progress',input),receipt);
  await assert.rejects(call('work_progress',{...grant(claimA,ta),kind:'result',
    summary:'Resposta duplicada',replyToSeq:one}),/forge_user_note_reply_already_recorded/);
  feed=await call('project_activity',{projectId:a.projectId,maxUpdates:20});
  assert.equal(feed.userNoteInbox.pendingCount,1);
  assert.deepEqual(feed.userNoteInbox.pending.map(x=>x.seq),[two]);
  const answered=feed.workUpdates.entries.find(x=>x.seq===one);
  assert.equal(answered.replyState,'answered');
  assert.ok(Number.isSafeInteger(answered.replySeq));
  assert.equal(feed.workUpdates.entries.find(x=>x.replyToSeq===one).kind,'result');
  assert.equal(feed.workUpdates.entries.find(x=>x.seq===two).replyState,'pending');
  const foreign=await call('project_activity',{projectId:b.projectId,maxUpdates:20});
  assert.equal(foreign.userNoteInbox.pendingCount,1);
  assert.equal(foreign.userNoteInbox.pending[0].seq,outside);
  assert.equal(foreign.workUpdates.entries.some(x=>x.seq===one),false);
  assert.equal(store.messagesPage(ta).total_messages,0);
  assert.equal(store.db.prepare('SELECT COUNT(*) AS n FROM runs WHERE task_id=?').get(ta).n,0);
  assert.equal(store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});
