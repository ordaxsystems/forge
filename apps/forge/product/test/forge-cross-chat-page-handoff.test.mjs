import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';
import {ORCHESTRATOR_TOOLS} from '../src/forge-contract.mjs';

test('two GPT clients recover one Task and its Pages, without duplicate claims or receipt replay',async t=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'forge-cross-chat-handoff-'));
  const filename=path.join(directory,'forge.sqlite');
  let store=new Store(filename);
  let sessionId=store.getWorkspaceSession().id;
  let service=new OrchestratorService({store,authorize:({context})=>
    context.actorId==='owner'&&context.workspaceSessionId===sessionId});
  const clientA={actorId:'owner',clientId:'first-chat',workspaceSessionId:sessionId};
  const clientB={actorId:'owner',clientId:'second-chat',workspaceSessionId:sessionId};
  let sequence=0;
  const call=(client,operation,input={})=>{
    const tool=ORCHESTRATOR_TOOLS.find(t=>t.operation===operation);
    assert.ok(tool,operation);
    return service.invoke(client,operation,tool.readOnly?input:{
      requestId:'cross_chat_'+(++sequence),...input});
  };
  t.after(()=>{
    try{store.close();}finally{
      fs.rmSync(directory,{recursive:true,force:true,maxRetries:5,retryDelay:100});
    }
  });
  const project=(await call(clientA,'project_quick_create',
    {creationNonce:'handoff_linked_pages_project'})).result;
  const work=(await call(clientA,'work_create',
    {projectId:project.projectId,orchestratorId:project.orchestratorId,
      title:'Continuar a galeria do Achegue-se'})).result;
  const page=(await call(clientA,'project_page_create',
    {projectId:project.projectId,title:'Estado da galeria',
      content:'# Curadoria\n\nPróxima ação: conferir a classificação.'})).result;
  const linked=(await call(clientA,'project_page_task_link_set',
    {projectId:project.projectId,pageId:page.pageId,taskId:work.taskId,linked:true}));
  assert.equal(linked.status,'succeeded');
  const originalCount=store.db.prepare(
    'SELECT COUNT(*) AS count FROM lab_command_receipts').get().count;
  const claimed=await call(clientA,'work_claim',{projectId:project.projectId,
    taskId:work.taskId,action:'acquire',chatLabel:'Chat A'});
  assert.equal(claimed.result.status,'acquired');
  const token=claimed.result.claimToken;
  const generation=claimed.result.claim.generation;
  const crossChat=await call(clientB,'project_handoff',
    {projectId:project.projectId,taskId:work.taskId});
  assert.equal(crossChat.selectedTask.taskId,work.taskId);
  assert.equal(crossChat.linkedPages.schema,'ordax.forge.handoff-linked-pages/1');
  assert.equal(crossChat.linkedPages.pages.length,1);
  assert.equal(crossChat.linkedPages.pages[0].pageId,page.pageId);
  assert.equal(crossChat.linkedPages.pages[0].sha256,page.sha256);
  assert.equal(crossChat.linkedPages.taskExecutionVerified,false);
  assert.equal(crossChat.linkedPages.fullPageReadRequired,true);
  assert.equal(crossChat.nextSession.taskClaimRequired,true);
  assert.equal(crossChat.nextSession.linkedPagesRequireRead,true);
  assert.equal(crossChat.selectedTask.claim.state,'occupied');
  assert.ok(crossChat.continuation.blockedReasons.includes('selected_task_claim_occupied'));
  assert.equal(crossChat.continuation.taskLeaseGranted,false);
  assert.equal(crossChat.continuation.claimOwnershipVerified,false);
  assert.equal(JSON.stringify(crossChat).includes(token),false,
    'the secret claim token must never be returned by read-only handoff');
  const blocked=await call(clientB,'work_claim',{projectId:project.projectId,
    taskId:work.taskId,action:'acquire',chatLabel:'Chat B'});
  assert.equal(blocked.result.status,'occupied');
  assert.equal(blocked.result.acquired,false);
  const read=await call(clientB,'project_page_read',
    {projectId:project.projectId,pageId:page.pageId});
  assert.match(read.content,/Próxima ação/);
  assert.equal(store.db.prepare(
    'SELECT COUNT(*) AS count FROM forge_project_page_task_links').get().count,1);
  await call(clientA,'work_progress',{projectId:project.projectId,
    taskId:work.taskId,claimToken:token,generation,kind:'checkpoint',
    summary:'Documentação da galeria preservada na Page'});
  await call(clientA,'work_claim',{projectId:project.projectId,
    taskId:work.taskId,action:'release',claimToken:token,generation});
  const second=await call(clientB,'work_claim',{projectId:project.projectId,
    taskId:work.taskId,action:'acquire',chatLabel:'Chat B'});
  assert.equal(second.result.status,'acquired');
  assert.equal(second.result.claim.generation,generation+1,
    'new claimant has a higher fencing generation');
  await assert.rejects(call(clientA,'work_progress',{projectId:project.projectId,
    taskId:work.taskId,claimToken:token,generation,kind:'progress',
    summary:'Stale client must fail'}),/forge_work_claim_not_owned/);
  await call(clientB,'work_claim',{projectId:project.projectId,
    taskId:work.taskId,action:'release',claimToken:second.result.claimToken,
    generation:second.result.claim.generation});
  store.close();
  store=new Store(filename);
  sessionId=store.getWorkspaceSession().id;
  service=new OrchestratorService({store,authorize:({context})=>
    context.actorId==='owner'&&context.workspaceSessionId===sessionId});
  const afterRestart=await call(clientB,'project_handoff',
    {projectId:project.projectId,taskId:work.taskId});
  assert.equal(afterRestart.linkedPages.pages[0].pageId,page.pageId);
  assert.equal(afterRestart.selectedTask.claim.state,'released');
  assert.equal(afterRestart.selectedTask.claim.generation,generation+1);
  assert.equal(afterRestart.selectedTask.claim.lastProgress,
    'Documentação da galeria preservada na Page');
  assert.equal(afterRestart.continuation.taskClaimRequired,true);
  assert.ok(!afterRestart.continuation.blockedReasons.includes('selected_task_claim_occupied'));
  const afterReadCount=store.db.prepare(
    'SELECT COUNT(*) AS count FROM lab_command_receipts').get().count;
  await call(clientB,'project_handoff',{projectId:project.projectId,taskId:work.taskId});
  assert.equal(store.db.prepare(
    'SELECT COUNT(*) AS count FROM lab_command_receipts').get().count,afterReadCount,
    'reading handoff cannot enqueue or replay commands');
  assert.ok(afterReadCount>originalCount);
  // A historical unknown external effect is quarantined: a new conversation
  // may inspect the receipt but cannot acquire the Task or replay the effect.
  const at=store.now();
  store.db.prepare(`INSERT INTO lab_command_receipts
    (id,workspace_session_id,actor_id,client_id,request_id,project_id,
      operation,input_hash,status,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run('command_unverified_external',
    sessionId,clientA.actorId,clientA.clientId,'unknown_external_effect',
    project.projectId,'project_command_run','hash','uncertain',at,at);
  const quarantined=await call(clientB,'project_handoff',
    {projectId:project.projectId,taskId:work.taskId});
  assert.ok(quarantined.continuation.blockedReasons.includes('unresolved_command_receipts'));
  assert.equal(quarantined.continuation.requiresReceiptReconciliation,true);
  const refusal=await call(clientB,'work_claim',{projectId:project.projectId,
    taskId:work.taskId,action:'acquire',chatLabel:'Chat B'});
  assert.equal(refusal.result.status,'blocked_unreconciled_effects');
  assert.equal(refusal.result.acquired,false);
  assert.equal(store.db.prepare(
    "SELECT status FROM lab_command_receipts WHERE id='command_unverified_external'")
    .get().status,'uncertain','unknown effect is never made successful by handoff');
  assert.equal(store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});

test('project handoff omits foreign Pages and does not confuse a coordinator with a Work',async t=>{
  const store=new Store(':memory:');
  t.after(()=>store.close());
  const context={actorId:'owner',clientId:'audit',
    workspaceSessionId:store.getWorkspaceSession().id};
  const service=new OrchestratorService({store,authorize:()=>true});
  let n=0;
  const run=(operation,input={})=>service.invoke(context,operation,
    ORCHESTRATOR_TOOLS.find(t=>t.operation===operation)?.readOnly
      ?input:{requestId:'handoff_scope_'+(++n),...input});
  const a=(await run('project_quick_create',{creationNonce:'scope_a'})).result;
  const b=(await run('project_quick_create',{creationNonce:'scope_b'})).result;
  const work=(await run('work_create',{projectId:a.projectId,
    orchestratorId:a.orchestratorId,title:'A'})).result;
  const foreign=(await run('project_page_create',{projectId:b.projectId,
    title:'Segredo B',content:'Não pertence a A'})).result;
  const local=(await run('project_page_create',{projectId:a.projectId,
    title:'Plano A',content:'Local'})).result;
  await run('project_page_task_link_set',{projectId:a.projectId,pageId:local.pageId,
    taskId:work.taskId,linked:true});
  const packet=await run('project_handoff',{projectId:a.projectId,taskId:work.taskId});
  assert.deepEqual(packet.linkedPages.pages.map(p=>p.pageId),[local.pageId]);
  assert.equal(JSON.stringify(packet).includes(foreign.pageId),false);
  assert.equal(JSON.stringify(packet).includes('Segredo B'),false);
  assert.equal((await run('project_handoff',{projectId:a.projectId})).linkedPages,null);
  const coordinator=await run('project_handoff',
    {projectId:a.projectId,taskId:a.chatTaskId});
  assert.equal(coordinator.linkedPages,null);
  assert.equal(coordinator.nextSession.taskClaimRequired,false);
});
