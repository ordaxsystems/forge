import {FORGE_NODE_REMOTE_MCP_OPERATIONS} from '../src/forge-remote-mcp-owner.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';
import {FORGE_APP_MCP_OPERATIONS} from '../src/forge-loopback-mcp.mjs';
import {ORCHESTRATOR_TOOLS,validateOrchestratorInput} from '../src/forge-contract.mjs';

function fixture(t){
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'forge-close-'));
  const file=path.join(directory,'canonical.sqlite');
  let store=new Store(file),service=new OrchestratorService({store,authorize:()=>true});
  const context=clientId=>({actorId:'authorized-owner',clientId,
    workspaceSessionId:store.getWorkspaceSession().id});
  let sequence=0;
  const call=(clientId,operation,args={})=>service.invoke(context(clientId),operation,{
    ...(!ORCHESTRATOR_TOOLS.find(x=>x.operation===operation).readOnly
      ?{requestId:'close_request_'+(++sequence)}:{}),...args
  });
  t.after(()=>{try{store.close();}catch{}fs.rmSync(directory,{recursive:true,force:true});});
  return {file,call,context,get store(){return store;},get service(){return service;},
    restart(){store.close();store=new Store(file);
      service=new OrchestratorService({store,authorize:()=>true});}};
}

async function setup(f){
  const projectId=(await f.call('setup','project_create',
    {name:'Forge work_close',objective:'Fechar Tasks sem apagar'})).result.projectId;
  const orchestratorId=(await f.call('setup','orchestrator_create',
    {projectId,name:'Coordenador',mission:'Coordenar chats'})).result.orchestratorId;
  const auth=(await f.call('setup','work_create',
    {projectId,orchestratorId,title:'Autenticação'})).result.taskId;
  const ui=(await f.call('setup','work_create',
    {projectId,orchestratorId,title:'Interface'})).result.taskId;
  return {projectId,orchestratorId,auth,ui};
}
const acquire=(f,clientId,projectId,taskId,chatLabel)=>f.call(clientId,'work_claim',
  {projectId,taskId,action:'acquire',chatLabel});
const active=receipt=>({claimToken:receipt.result.claimToken,
  generation:receipt.result.claim.generation});
// work_close takes the claimProof shape (claimGeneration), like
// work_repositories_set/work_draft_set, not the `generation` of work_claim.
const proof=receipt=>({claimToken:receipt.result.claimToken,
  claimGeneration:receipt.result.claim.generation});
const closeEvents=(f,taskId)=>f.store.db.prepare(
  "SELECT COUNT(*) AS n FROM events WHERE task_id=? AND kind='forge.work_close.recorded'")
  .get(taskId).n;

test('work_close: closes a ready Task without a lease and keeps the record',async t=>{
  const f=fixture(t),p=await setup(f);
  const closed=await f.call('chat-a','work_close',
    {projectId:p.projectId,taskId:p.auth,reason:'Probe obsoleta apos o fix'});
  assert.equal(closed.status,'succeeded');
  assert.equal(closed.result.status,'closed');
  assert.equal(closed.result.closedReason,'Probe obsoleta apos o fix');
  assert.equal(closed.result.closedBy,'authorized-owner');
  assert.ok(closed.result.closedAt);
  const got=await f.call('chat-a','work_get',{projectId:p.projectId,taskId:p.auth});
  assert.equal(got.status,'closed');
  assert.equal(got.closed_reason,'Probe obsoleta apos o fix');
  assert.equal(got.closed_by,'authorized-owner');
  assert.equal(got.closed_at,closed.result.closedAt);
  const listing=await f.call('chat-a','work_list',{projectId:p.projectId});
  const row=listing.works.find(x=>x.id===p.auth);
  assert.equal(row.status,'closed');
  assert.equal(row.closed_reason,'Probe obsoleta apos o fix');
  assert.equal(closeEvents(f,p.auth),1);
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});

test('work_close: lease holder closes with proof and the lease is released atomically',async t=>{
  const f=fixture(t),p=await setup(f);
  const a=await acquire(f,'chat-a',p.projectId,p.auth,'Chat A');
  assert.equal(a.result.status,'acquired');
  const closed=await f.call('chat-a','work_close',
    {projectId:p.projectId,taskId:p.auth,...proof(a),reason:'Trabalho concluido fora do Forge'});
  assert.equal(closed.result.status,'closed');
  const got=await f.call('chat-a','work_get',{projectId:p.projectId,taskId:p.auth});
  assert.equal(got.claim.state,'released');
  assert.equal(got.status,'closed');
});

test('work_close: another chat active lease blocks a proof-less close',async t=>{
  const f=fixture(t),p=await setup(f);
  await acquire(f,'chat-a',p.projectId,p.auth,'Chat A');
  await assert.rejects(f.call('chat-b','work_close',
    {projectId:p.projectId,taskId:p.auth,reason:'Tentativa de outro chat'}),
  /forge_work_close_claim_active/);
  const got=await f.call('chat-a','work_get',{projectId:p.projectId,taskId:p.auth});
  assert.equal(got.status,'ready');
  assert.equal(got.claim.state,'occupied');
});

test('work_close: a lease proof from a non-holder is rejected',async t=>{
  const f=fixture(t),p=await setup(f);
  await acquire(f,'chat-a',p.projectId,p.auth,'Chat A');
  await assert.rejects(f.call('chat-b','work_close',
    {projectId:p.projectId,taskId:p.auth,claimToken:'A'.repeat(43),claimGeneration:1,
      reason:'Token falsificado'}),
  /forge_work_claim_not_owned/);
});

test('work_close: an expired lease does not block a proof-less close (probe case)',async t=>{
  const f=fixture(t),p=await setup(f);
  await acquire(f,'chat-a',p.projectId,p.auth,'Chat A');
  f.store.db.prepare('UPDATE lab_work_claims SET lease_until=? WHERE task_id=?')
    .run('2020-01-01T00:00:00.000Z',p.auth);
  const closed=await f.call('chat-b','work_close',
    {projectId:p.projectId,taskId:p.auth,reason:'Lease expirado, probe travada'});
  assert.equal(closed.result.status,'closed');
  const got=await f.call('chat-a','work_get',{projectId:p.projectId,taskId:p.auth});
  assert.equal(got.claim.state,'expired');
});

test('work_close: a running Run blocks the close until it finishes',async t=>{
  const f=fixture(t),p=await setup(f);
  const runId=f.store.startRun(p.auth);
  await assert.rejects(f.call('chat-a','work_close',
    {projectId:p.projectId,taskId:p.auth,reason:'Run em andamento'}),
  /forge_work_close_run_active/);
  f.store.finishRun(p.auth,runId);
  const closed=await f.call('chat-a','work_close',
    {projectId:p.projectId,taskId:p.auth,reason:'Run terminou'});
  assert.equal(closed.result.status,'closed');
});

test('work_close: a second close is already_closed and records no second event',async t=>{
  const f=fixture(t),p=await setup(f);
  const first=await f.call('chat-a','work_close',
    {projectId:p.projectId,taskId:p.auth,reason:'Primeiro fechamento'});
  const second=await f.call('chat-b','work_close',
    {projectId:p.projectId,taskId:p.auth,reason:'Segundo motivo diferente'});
  assert.equal(second.status,'succeeded');
  assert.equal(second.result.status,'already_closed');
  assert.equal(second.result.closedAt,first.result.closedAt);
  assert.equal(second.result.closedReason,'Primeiro fechamento');
  assert.equal(second.result.closedBy,'authorized-owner');
  assert.equal(closeEvents(f,p.auth),1);
});

test('work_close: the same requestId replays the same receipt',async t=>{
  const f=fixture(t),p=await setup(f);
  const params={projectId:p.projectId,taskId:p.auth,
    reason:'Fechamento idempotente',requestId:'same_close'};
  const first=await f.service.invoke(f.context('chat-a'),'work_close',params);
  const again=await f.service.invoke(f.context('chat-a'),'work_close',params);
  assert.deepEqual(first,again);
  assert.equal(first.result.status,'closed');
});

test('work_close: a missing Task is unavailable, but the coordinator chat Task closes like a work Task',async t=>{
  const f=fixture(t),p=await setup(f);
  await assert.rejects(f.call('chat-a','work_close',
    {projectId:p.projectId,taskId:'task_does_not_exist',reason:'Inexistente'}),
  /orchestrator_work_unavailable/);
  const coordinatorTask=f.store.db.prepare(
    'SELECT chat_task_id FROM lab_orchestrators WHERE id=?')
    .get(p.orchestratorId).chat_task_id;
  const closed=await f.call('chat-a','work_close',
    {projectId:p.projectId,taskId:coordinatorTask,reason:'Coordenador de homologacao'});
  assert.equal(closed.status,'succeeded');
  assert.equal(closed.result.status,'closed');
  assert.equal(closed.result.closedReason,'Coordenador de homologacao');
  assert.equal(closed.result.closedBy,'authorized-owner');
  const got=await f.call('chat-a','work_get',{projectId:p.projectId,taskId:coordinatorTask});
  assert.equal(got.status,'closed');
  assert.equal(got.kind,'orchestrator');
  assert.equal(got.closed_reason,'Coordenador de homologacao');
  assert.equal(got.closed_at,closed.result.closedAt);
  // The coordinator row itself is untouched: only its chat Task closed.
  const row=f.store.db.prepare('SELECT status FROM lab_orchestrators WHERE id=?').get(p.orchestratorId);
  assert.equal(row.status,'ready');
  // work_claim stays work-only, so the closed coordinator takes no lease.
  await assert.rejects(f.call('chat-c','work_claim',
    {projectId:p.projectId,taskId:coordinatorTask,action:'acquire',chatLabel:'Chat C'}),
  /orchestrator_work_unavailable/);
  // The live plan still offers the work Tasks only.
  const plan=f.service.projectPlan(p.projectId,4);
  assert.ok(plan.claimCandidates.includes(p.auth));
  assert.equal(closeEvents(f,coordinatorTask),1);
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});

test('work_close: a coordinator chat Task with a running Run is blocked, then closes',async t=>{
  const f=fixture(t),p=await setup(f);
  const coordinatorTask=f.store.db.prepare(
    'SELECT chat_task_id FROM lab_orchestrators WHERE id=?')
    .get(p.orchestratorId).chat_task_id;
  const runId=f.store.startRun(coordinatorTask);
  await assert.rejects(f.call('chat-a','work_close',
    {projectId:p.projectId,taskId:coordinatorTask,reason:'Run em andamento'}),
  /forge_work_close_run_active/);
  f.store.finishRun(coordinatorTask,runId);
  const closed=await f.call('chat-a','work_close',
    {projectId:p.projectId,taskId:coordinatorTask,reason:'Run terminou'});
  assert.equal(closed.result.status,'closed');
});

test('work_close: a coordinator chat Task holds no lease, so a proof is rejected and a second close is already_closed',async t=>{
  const f=fixture(t),p=await setup(f);
  const coordinatorTask=f.store.db.prepare(
    'SELECT chat_task_id FROM lab_orchestrators WHERE id=?')
    .get(p.orchestratorId).chat_task_id;
  await assert.rejects(f.call('chat-a','work_close',
    {projectId:p.projectId,taskId:coordinatorTask,claimToken:'A'.repeat(43),claimGeneration:1,
      reason:'Prova sem lease'}),
  /forge_work_claim_not_owned/);
  const first=await f.call('chat-a','work_close',
    {projectId:p.projectId,taskId:coordinatorTask,reason:'Primeiro fechamento'});
  const second=await f.call('chat-b','work_close',
    {projectId:p.projectId,taskId:coordinatorTask,reason:'Segundo motivo diferente'});
  assert.equal(second.status,'succeeded');
  assert.equal(second.result.status,'already_closed');
  assert.equal(second.result.closedAt,first.result.closedAt);
  assert.equal(second.result.closedReason,'Primeiro fechamento');
  assert.equal(closeEvents(f,coordinatorTask),1);
});

test('work_close: a closed Task refuses new claims, progress and memory',async t=>{
  const f=fixture(t),p=await setup(f);
  const a=await acquire(f,'chat-a',p.projectId,p.auth,'Chat A');
  const held=active(a);
  await f.call('chat-a','work_close',
    {projectId:p.projectId,taskId:p.auth,...proof(a),reason:'Fechada pelo dono da lease'});
  await assert.rejects(acquire(f,'chat-c',p.projectId,p.auth,'Chat C'),
    /forge_work_closed/);
  await assert.rejects(f.call('chat-a','work_progress',
    {projectId:p.projectId,taskId:p.auth,...held,kind:'progress',summary:'Tarde demais'}),
  /forge_work_closed/);
  await assert.rejects(f.call('chat-a','work_memory_set',
    {projectId:p.projectId,taskId:p.auth,...held,category:'fact',
      key:'tarde',content:'Nao entra'}),
  /forge_work_closed/);
});

test('work_close: a closed Task never becomes a plan candidate',async t=>{
  const f=fixture(t),p=await setup(f);
  await f.call('chat-a','work_close',
    {projectId:p.projectId,taskId:p.ui,reason:'Fora do plano'});
  const plan=f.service.projectPlan(p.projectId,4);
  assert.ok(!plan.claimCandidates.includes(p.ui));
  assert.equal(plan.workers.find(w=>w.taskId===p.ui).state,'blocked');
  assert.ok(plan.claimCandidates.includes(p.auth));
});

test('work_close: contract validation and remote surface',async t=>{
  const f=fixture(t),p=await setup(f);
  assert.throws(()=>validateOrchestratorInput('work_close',
    {requestId:'close_no_reason',projectId:p.projectId,taskId:p.auth}),
  /orchestrator_invalid_input/);
  assert.throws(()=>validateOrchestratorInput('work_close',
    {requestId:'close_half_proof',projectId:p.projectId,taskId:p.auth,
      reason:'x',claimToken:'A'.repeat(43)}),
  /orchestrator_invalid_input/);
  assert.doesNotThrow(()=>validateOrchestratorInput('work_close',
    {requestId:'close_full_proof',projectId:p.projectId,taskId:p.auth,
      reason:'x',claimToken:'A'.repeat(43),claimGeneration:1}));
  assert.throws(()=>validateOrchestratorInput('work_close',
    {requestId:'close_long_reason',projectId:p.projectId,taskId:p.auth,
      reason:'x'.repeat(201)}),
  /orchestrator_invalid_input/);
  const tool=ORCHESTRATOR_TOOLS.find(x=>x.operation==='work_close');
  assert.equal(tool.name,'forge_work_close');
  assert.match(tool.description,/coordinator chat/);
  assert.equal(tool.readOnly,false);
  assert.equal(tool.annotations.destructiveHint,true);
  assert.equal(tool.annotations.idempotentHint,true);
  assert.deepEqual(tool.inputSchema.required,
    ['requestId','projectId','taskId','reason']);
  assert.ok(FORGE_NODE_REMOTE_MCP_OPERATIONS.includes('work_close'),
    'Node remote surface advertises work_close');
  assert.ok(FORGE_APP_MCP_OPERATIONS.includes('work_close'),
    'public Forge catalog advertises work_close');
});

test('work_close: the closed state survives an App restart',async t=>{
  const f=fixture(t),p=await setup(f);
  await f.call('chat-a','work_close',
    {projectId:p.projectId,taskId:p.auth,reason:'Persistencia'});
  f.restart();
  const got=await f.call('chat-a','work_get',{projectId:p.projectId,taskId:p.auth});
  assert.equal(got.status,'closed');
  assert.equal(got.closed_reason,'Persistencia');
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});
