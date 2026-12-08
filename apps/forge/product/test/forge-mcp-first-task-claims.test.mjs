import {FORGE_REMOTE_MCP_MAX_TOOLS} from '../src/forge-remote-gateway-client.mjs';
import {FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS} from '../src/forge-remote-mcp-owner.mjs';
import {forgeProjectHandoffView} from '../src/forge-project-handoff-view.mjs';
import {forgeTaskClaimAdmission} from '../src/forge-work-claims.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';
import {createOrchestratorMcp} from '../src/orchestrator-mcp.mjs';
import {FORGE_APP_MCP_OPERATIONS} from '../src/forge-loopback-mcp.mjs';
import {ORCHESTRATOR_TOOLS,validateOrchestratorInput} from '../src/forge-contract.mjs';

function fixture(t){
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'forge-claim-'));
  const file=path.join(directory,'canonical.sqlite');
  let store=new Store(file),service=new OrchestratorService({store,authorize:()=>true});
  const context=clientId=>({actorId:'authorized-owner',clientId,
    workspaceSessionId:store.getWorkspaceSession().id});
  let sequence=0;
  const call=(clientId,operation,args={})=>service.invoke(context(clientId),operation,{
    ...(!ORCHESTRATOR_TOOLS.find(x=>x.operation===operation).readOnly
      ?{requestId:'claim_request_'+(++sequence)}:{}),...args
  });
  t.after(()=>{try{store.close();}catch{}fs.rmSync(directory,{recursive:true,force:true});});
  return {file,call,context,get store(){return store;},get service(){return service;},
    restart(){store.close();store=new Store(file);
      service=new OrchestratorService({store,authorize:()=>true});}};
}

async function setup(f){
  const projectId=(await f.call('setup','project_create',
    {name:'Forge MCP-first',objective:'A, B e C no mesmo projeto'})).result.projectId;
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

test('MCP-first: A owns auth, B owns UI, C cannot duplicate auth, activity and memory are shared',async t=>{
  const f=fixture(t),p=await setup(f);
  const a=await acquire(f,'chat-a',p.projectId,p.auth,'Chat A');
  assert.equal(a.status,'succeeded');
  assert.equal(a.result.status,'acquired');
  assert.equal(a.result.claim.state,'occupied');
  const occupied=await acquire(f,'chat-c',p.projectId,p.auth,'Chat C');
  assert.equal(occupied.result.status,'occupied');
  assert.equal(occupied.result.claim.chatLabel,'Chat A');
  assert.equal(occupied.result.claimToken,undefined);

  const b=await acquire(f,'chat-b',p.projectId,p.ui,'Chat B');
  assert.equal(b.result.status,'acquired');
  const progress=await f.call('chat-a','work_progress',
    {projectId:p.projectId,taskId:p.auth,...active(a),kind:'checkpoint',summary:'Auth: estrutura inicial'});
  assert.equal(progress.result.status,'recorded');
  assert.equal(progress.result.externalEffectVerified,false);
  const memory=await f.call('chat-a','work_memory_set',
    {projectId:p.projectId,taskId:p.auth,...active(a),category:'decision',
      key:'auth-flow',content:'Usar tabela de sessão já existente'});
  assert.equal(memory.result.status,'recorded');

  const fromB=await f.call('chat-b','project_handoff',{projectId:p.projectId,taskId:p.auth});
  assert.equal(fromB.selectedTask.claim.chatLabel,'Chat A');
  assert.equal(fromB.selectedTask.claim.lastProgress,'Auth: estrutura inicial');
  assert.equal(fromB.tasks.find(x=>x.taskId===p.ui).claim.chatLabel,'Chat B');
  const seen=await f.call('chat-b','project_memory',{projectId:p.projectId});
  assert.ok(seen.canonical.some(x=>x.content==='Usar tabela de sessão já existente'));
  assert.equal(seen.canonical.find(x=>x.content==='Usar tabela de sessão já existente').verifiedExternalEffect,false);
  const listing=await f.call('chat-b','work_list',{projectId:p.projectId});
  assert.equal(listing.works.find(x=>x.id===p.auth).claim.state,'occupied');
  await assert.rejects(f.call('chat-c','work_progress',{
    projectId:p.projectId,taskId:p.auth,claimToken:'A'.repeat(43),
    generation:a.result.claim.generation,kind:'progress',summary:'Falsificado'}),
  /forge_work_claim_not_owned/);
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});

test('Claim receipt is idempotent and retains memory and ownership across App restart',async t=>{
  const f=fixture(t),p=await setup(f),params={projectId:p.projectId,taskId:p.auth,
    action:'acquire',chatLabel:'Chat A',requestId:'same_acquire'};
  const first=await f.service.invoke(f.context('chat-a'),'work_claim',params);
  const again=await f.service.invoke(f.context('chat-a'),'work_claim',params);
  assert.deepEqual(first,again);
  const claimToken=first.result.claimToken;
  f.restart();
  const handoff=await f.call('new-reader','project_handoff',{projectId:p.projectId,taskId:p.auth});
  assert.equal(handoff.selectedTask.claim.state,'occupied');
  assert.equal(handoff.selectedTask.claim.chatLabel,'Chat A');
  const renewal=await f.call('chat-a','work_claim',
    {projectId:p.projectId,taskId:p.auth,action:'renew',claimToken,generation:1});
  assert.equal(renewal.result.status,'renewed');
  const denied=await acquire(f,'chat-c',p.projectId,p.auth,'Chat C');
  assert.equal(denied.result.status,'occupied');
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});

test('Expired claim cannot be taken over while a Run or uncertain scoped command exists',async t=>{
  const f=fixture(t),p=await setup(f),a=await acquire(f,'chat-a',p.projectId,p.auth,'Chat A');
  f.store.db.prepare('UPDATE lab_work_claims SET lease_until=? WHERE task_id=?')
    .run('2020-01-01T00:00:00.000Z',p.auth);
  const runId=f.store.startRun(p.auth);
  assert.equal((await acquire(f,'chat-c',p.projectId,p.auth,'Chat C')).result.status,'blocked_unreconciled_effects');
  f.store.finishRun(p.auth,runId);
  const reserved=f.service.transaction(()=>f.service.reserve(f.context('chat-a'),
    'work_send',{requestId:'unresolved_provider',projectId:p.projectId,taskId:p.auth,content:'X'}));
  assert.ok(reserved.commandId);
  assert.equal((await acquire(f,'chat-c',p.projectId,p.auth,'Chat C')).result.status,'blocked_unreconciled_effects');
  f.store.db.prepare("UPDATE lab_command_receipts SET status='failed' WHERE id=?").run(reserved.commandId);
  const successor=await acquire(f,'chat-c',p.projectId,p.auth,'Chat C');
  assert.equal(successor.result.status,'acquired');
  assert.equal(successor.result.claim.generation,2);
  await assert.rejects(f.call('chat-a','work_progress',
    {projectId:p.projectId,taskId:p.auth,...active(a),kind:'progress',summary:'antigo'}),
  /forge_work_claim_not_owned/);
});

test('An occupied Task denies conflicting draft, terminal and file mutations while independent Tasks remain writable',async t=>{
  const f=fixture(t),p=await setup(f);
  const a=await acquire(f,'chat-a',p.projectId,p.auth,'Chat A');
  await assert.rejects(f.call('chat-b','work_draft_set',
    {projectId:p.projectId,taskId:p.auth,content:'conflict',draftRevision:1}),
  /forge_work_claim_not_owned/);
  const verified={claimToken:a.result.claimToken,claimGeneration:a.result.claim.generation};
  const own=await f.call('chat-a','work_draft_set',
    {projectId:p.projectId,taskId:p.auth,content:'Fluxo de autenticação',draftRevision:1,...verified});
  assert.equal(own.status,'succeeded');
  assert.equal(f.store.getTaskDraft(p.auth).draft,'Fluxo de autenticação');
  assert.equal((await f.call('chat-b','work_draft_set',
    {projectId:p.projectId,taskId:p.ui,content:'Interface independente',draftRevision:1})).status,'succeeded');
  let commands=0,files=0;
  f.service.development={run:async()=>{commands++;return {completed:true};}};
  f.service.files={write:()=>{files++;return {verified:true};}};
  await assert.rejects(f.call('chat-b','project_command_run',
    {projectId:p.projectId,taskId:p.auth,command:'echo duplicate'}),
  /forge_work_claim_not_owned/);
  await assert.rejects(f.call('chat-b','project_file_write',
    {projectId:p.projectId,taskId:p.auth,path:'index.html',content:'duplicate'}),
  /forge_work_claim_not_owned/);
  assert.equal(commands,0);assert.equal(files,0);
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});

test('Real MCP tool path can execute a claimed Task while passive UI stays blocked',async t=>{
  const f=fixture(t),p=await setup(f);
  const held=await acquire(f,'gpt-chat',p.projectId,p.auth,'GPT externo');
  let calls=0;
  f.service.development={run:async input=>{
    calls++;
    assert.equal(input.taskId,p.auth);
    assert.equal(input.command,'echo from-mcp');
    return {completed:true,exitCode:0,commandOutcome:'exit_zero'};
  }};
  const mcp=createOrchestratorMcp({service:f.service,getContext:()=>f.context('gpt-chat')});
  await mcp.handle({jsonrpc:'2.0',id:1,method:'initialize',
    params:{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'gpt-chat',version:'1'}}});
  await mcp.handle({jsonrpc:'2.0',method:'notifications/initialized'});
  const result=await mcp.handle({jsonrpc:'2.0',id:2,method:'tools/call',
    params:{name:'forge_project_command_run',arguments:{
      requestId:'mcp_effect_1',projectId:p.projectId,taskId:p.auth,
      command:'echo from-mcp',claimToken:held.result.claimToken,
      claimGeneration:held.result.claim.generation}}});
  assert.equal(result.result?.structuredContent?.status,'succeeded');
  assert.equal(result.result.structuredContent.result.exitCode,0);
  assert.equal(calls,1);
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});

test('MCP JSON-RPC surfaces claim tools without exposing deprecated autonomous controls',async t=>{
  const f=fixture(t),p=await setup(f);
  assert.ok(FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS.length<=FORGE_REMOTE_MCP_MAX_TOOLS);
  assert.equal(new Set(FORGE_APP_MCP_OPERATIONS).size,FORGE_APP_MCP_OPERATIONS.length);
  assert.ok(FORGE_APP_MCP_OPERATIONS.includes('work_claim'));
  assert.ok(!FORGE_APP_MCP_OPERATIONS.includes('autonomous_dialogue_continue'));
  const mcp=createOrchestratorMcp({service:f.service,getContext:()=>f.context('gpt-tool')});
  await mcp.handle({jsonrpc:'2.0',id:1,method:'initialize',
    params:{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'manual-test',version:'1'}}});
  await mcp.handle({jsonrpc:'2.0',method:'notifications/initialized'});
  const tools=await mcp.handle({jsonrpc:'2.0',id:2,method:'tools/list'});
  assert.ok(tools.result.tools.some(x=>x.name==='forge_work_claim'));
  const claimed=await mcp.handle({jsonrpc:'2.0',id:3,method:'tools/call',
    params:{name:'forge_work_claim',arguments:{
      requestId:'jsonrpc_claim',projectId:p.projectId,taskId:p.auth,
      action:'acquire',chatLabel:'GPT tool caller'}}});
  assert.equal(claimed.result.structuredContent.status,'succeeded');
  assert.equal(claimed.result.structuredContent.result.status,'acquired');
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});


test('Live Task claims fence all Task-scoped lifecycle mutations, not only terminal and drafts',async t=>{
  const f=fixture(t),p=await setup(f);
  const acquired=await acquire(f,'gpt-a',p.projectId,p.auth,'GPT A');
  const proof={claimToken:acquired.result.claimToken,
    claimGeneration:acquired.result.claim.generation};
  let physicalEffects=0,providerSends=0;
  f.service.development={
    prepareWorktree:async()=>{physicalEffects++;return {status:'prepared'};},
    verifyWorktree:async()=>{physicalEffects++;return {verified:true};},
    integrateWorktree:async()=>{physicalEffects++;return {integrated:true};},
    status:()=>({available:true})
  };
  f.service.provider={
    available:()=>true,busy:()=>false,
    send:async()=>{providerSends++;return {responseObserved:true};}
  };
  const sameTask=[
    ['project_worktree_prepare',{}],
    ['project_worktree_verify',{command:'node --version'}],
    ['project_worktree_integrate',{expectedBranchHeadSha:'a'.repeat(40),
      expectedMainHeadSha:'b'.repeat(40),verificationReceiptIds:['receipt_example']}],
    ['work_accept',{integrationReceiptId:'receipt_example',
      expectedIntegratedHeadSha:'c'.repeat(40),testCommand:'node --version'}],
    ['work_dependency_set',{dependsOn:[p.ui]}],
    ['conversation_rotate',{}],
    ['work_failover_prepare',{}],
    ['project_memory_propose',{sourceMessageId:'message_example',category:'decision',
      key:'test',content:'unauthorized memory',evidence:'Persisted excerpt'}]
  ];
  for(const [operation,extra] of sameTask){
    await assert.rejects(f.call('gpt-b',operation,{
      projectId:p.projectId,taskId:p.auth,...extra
    }),/forge_work_claim_not_owned/,operation);
  }
  assert.equal(physicalEffects,0);
  assert.equal(providerSends,0);
  assert.equal(f.store.db.prepare("SELECT COUNT(*) n FROM lab_work_dependencies WHERE task_id=?")
    .get(p.auth).n,0);
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
  // The same claimed Task is mutable by the holder; another Task remains independent.
  assert.equal((await f.call('gpt-a','work_dependency_set',{
    projectId:p.projectId,taskId:p.auth,dependsOn:[p.ui],...proof})).status,'succeeded');
  assert.equal((await f.call('gpt-b','work_dependency_set',{
    projectId:p.projectId,taskId:p.ui,dependsOn:[]})).status,'succeeded');
});

test('Claim turnover fences the old generation and leaves canonical SQLite intact',async t=>{
  const f=fixture(t),p=await setup(f);
  const a=await acquire(f,'gpt-a',p.projectId,p.auth,'GPT A');
  const proof={claimToken:a.result.claimToken,claimGeneration:a.result.claim.generation};
  await f.call('gpt-a','work_claim',{projectId:p.projectId,taskId:p.auth,action:'release',
    claimToken:proof.claimToken,generation:proof.claimGeneration});
  const b=await acquire(f,'gpt-b',p.projectId,p.auth,'GPT B');
  assert.equal(b.result.status,'acquired');
  assert.equal(b.result.claim.generation,2);
  await assert.rejects(f.call('gpt-a','work_dependency_set',{
    projectId:p.projectId,taskId:p.auth,dependsOn:[],...proof
  }),/forge_work_claim_not_owned/);
  assert.equal((await f.call('gpt-b','work_dependency_set',{
    projectId:p.projectId,taskId:p.auth,dependsOn:[],
    claimToken:b.result.claimToken,claimGeneration:b.result.claim.generation
  })).status,'succeeded');
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});

test('removed App dispatch operations are absent from the canonical contract',()=>{
  for(const operation of ['work_send','forjador_send','proposal_send','work_parallel_launch']){
    assert.equal(ORCHESTRATOR_TOOLS.some(tool=>tool.operation===operation),false,operation);
    assert.equal(FORGE_APP_MCP_OPERATIONS.includes(operation),false,operation);
    assert.throws(()=>validateOrchestratorInput(operation,{requestId:'removed_'+operation}),
      /orchestrator_unknown_operation/,operation);
  }
});


test('Proven Owner pre-spawn failures permit Task takeover without rewriting the uncertain receipt',async t=>{
  const f=fixture(t),p=await setup(f);
  const held=await acquire(f,'previous-chat',p.projectId,p.auth,'Chat anterior');
  assert.equal(held.result.status,'acquired');
  f.store.db.prepare('UPDATE lab_work_claims SET lease_until=? WHERE task_id=?')
    .run('2020-01-01T00:00:00.000Z',p.auth);

  // Match the durable owner process state captured after spawn() rejects the
  // command before a child exists. A text checkpoint alone cannot clear it.
  f.store.db.exec(`CREATE TABLE IF NOT EXISTS forge_repository_process_runs (
    id TEXT PRIMARY KEY, workspace_session_id TEXT, project_id TEXT,
    task_id TEXT, repository TEXT, command_id TEXT UNIQUE, state TEXT,
    pid INTEGER, exit_code INTEGER, reason TEXT, ended_at TEXT)`);
  const session=f.store.getWorkspaceSession().id;
  const commandId='command_11111111-1111-4111-8111-111111111111';
  const now=new Date().toISOString();
  f.store.db.prepare(`INSERT INTO lab_command_receipts
    (id,workspace_session_id,actor_id,client_id,request_id,project_id,
     operation,input_hash,status,result,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      commandId,session,'authorized-owner','previous-chat','failed_process_probe',
      p.projectId,'repository_process_start','f'.repeat(64),'uncertain',
      JSON.stringify({taskId:p.auth,reason:'forge_repository_process_outcome_uncertain'}),
      now,now);
  f.store.db.prepare(`INSERT INTO forge_repository_process_runs
    (id,workspace_session_id,project_id,task_id,repository,command_id,
      state,pid,exit_code,reason,ended_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(
        'process_11111111-1111-4111-8111-111111111111',session,p.projectId,
        p.auth,'washingtonmsdj/acheguese',commandId,'failed',null,null,
        'forge_process_spawn_failed',now);
  assert.equal(f.store.db.prepare('SELECT status FROM lab_command_receipts WHERE id=?')
    .get(commandId).status,'uncertain');
  const admission=forgeTaskClaimAdmission(f.store.db,p.projectId,p.auth);
  assert.equal(admission.blocked,false);
  assert.equal(admission.blockingUnresolvedReceipt,false);
  assert.equal(admission.taskLeaseGranted,false);
  const handoff=forgeProjectHandoffView(f.store,p.projectId,{taskId:p.auth});
  assert.deepEqual(handoff.taskClaimAdmission,admission);
  assert.equal(handoff.receiptAdmission.blockingUnresolvedCommands,1);
  assert.equal(handoff.unresolvedCommands.some(row=>row.commandId===commandId),true);
  const plan=(await f.call('reader','work_plan',{projectId:p.projectId})).plan;
  assert.ok(plan.claimCandidates.includes(p.auth));
  assert.ok(!plan.claimBlockedTaskIds.includes(p.auth));
  const decision=(await f.call('reader','project_handoff',{projectId:p.projectId,taskId:p.auth})).continuation;
  assert.equal(decision.nextStep,'request_task_claim');
  assert.equal(decision.historicalReceiptReviewRequired,true);
  assert.equal(decision.historicalReceiptReplayAllowed,false);
  const successor=await acquire(f,'new-chat',p.projectId,p.auth,'Chat sucessor');
  assert.equal(successor.result.status,'acquired');
  assert.equal(successor.result.claim.generation,2);
  assert.equal(f.store.db.prepare('SELECT status FROM lab_command_receipts WHERE id=?')
    .get(commandId).status,'uncertain');
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});

test('A process that may have spawned never qualifies as proven pre-spawn failure',async t=>{
  const f=fixture(t),p=await setup(f);
  await acquire(f,'previous-chat',p.projectId,p.auth,'Chat anterior');
  f.store.db.prepare('UPDATE lab_work_claims SET lease_until=? WHERE task_id=?')
    .run('2020-01-01T00:00:00.000Z',p.auth);
  f.store.db.exec(`CREATE TABLE forge_repository_process_runs (
    id TEXT PRIMARY KEY,workspace_session_id TEXT,project_id TEXT,task_id TEXT,
    repository TEXT,command_id TEXT UNIQUE,state TEXT,pid INTEGER,
    exit_code INTEGER,reason TEXT,ended_at TEXT)`);
  const session=f.store.getWorkspaceSession().id,now=new Date().toISOString();
  const commandId='command_22222222-2222-4222-8222-222222222222';
  f.store.db.prepare(`INSERT INTO lab_command_receipts
    (id,workspace_session_id,actor_id,client_id,request_id,project_id,
     operation,input_hash,status,result,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      commandId,session,'authorized-owner','previous-chat','maybe_spawned',
      p.projectId,'repository_process_start','e'.repeat(64),'uncertain',
      JSON.stringify({taskId:p.auth}),now,now);
  f.store.db.prepare(`INSERT INTO forge_repository_process_runs
    (id,workspace_session_id,project_id,task_id,repository,command_id,
      state,pid,exit_code,reason,ended_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(
      'process_22222222-2222-4222-8222-222222222222',session,p.projectId,
      p.auth,'washingtonmsdj/acheguese',commandId,'failed',1234,null,
      'forge_process_spawn_failed',now);
  assert.equal((await acquire(f,'new-chat',p.projectId,p.auth,'Sucessor'))
    .result.status,'blocked_unreconciled_effects');
  assert.equal(forgeTaskClaimAdmission(f.store.db,p.projectId,p.auth).blocked,true);
  f.store.db.prepare('UPDATE forge_repository_process_runs SET pid=NULL,state=? WHERE command_id=?')
    .run('running',commandId);
  assert.equal((await acquire(f,'new-chat',p.projectId,p.auth,'Sucessor'))
    .result.status,'blocked_unreconciled_effects');
  f.store.db.prepare('UPDATE forge_repository_process_runs SET state=?,reason=? WHERE command_id=?')
    .run('failed','forge_process_unverified_after_restart',commandId);
  assert.equal((await acquire(f,'new-chat',p.projectId,p.auth,'Sucessor'))
    .result.status,'blocked_unreconciled_effects');
});

test('Process start that never reached spawn leaves no process row and permits Task takeover',async t=>{
  const f=fixture(t),p=await setup(f);
  await acquire(f,'previous-chat',p.projectId,p.auth,'Chat anterior');
  f.store.db.prepare('UPDATE lab_work_claims SET lease_until=? WHERE task_id=?')
    .run('2020-01-01T00:00:00.000Z',p.auth);

  // Match the orphaned pen start of 2026-12-06: an uncertain
  // repository_process_start receipt whose command never reached the port
  // INSERT, so no process row exists at all. The port INSERTs the row
  // synchronously before spawn(), so absence proves no child ever existed.
  f.store.db.exec(`CREATE TABLE forge_repository_process_runs (
    id TEXT PRIMARY KEY,workspace_session_id TEXT,project_id TEXT,task_id TEXT,
    repository TEXT,command_id TEXT UNIQUE,state TEXT,pid INTEGER,
    exit_code INTEGER,reason TEXT,ended_at TEXT)`);
  const session=f.store.getWorkspaceSession().id,now=new Date().toISOString();
  const commandId='command_33333333-3333-4333-8333-333333333333';
  f.store.db.prepare(`INSERT INTO lab_command_receipts
    (id,workspace_session_id,actor_id,client_id,request_id,project_id,
     operation,input_hash,status,result,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      commandId,session,'lab-owner','lab-ui','pen_orphan_start',
      p.projectId,'repository_process_start','d'.repeat(64),'uncertain',
      null,now,now);

  assert.equal(forgeTaskClaimAdmission(f.store.db,p.projectId,p.auth).blocked,false);
  const successor=await acquire(f,'new-chat',p.projectId,p.auth,'Chat sucessor');
  assert.equal(successor.result.status,'acquired');
  assert.equal(successor.result.claim.generation,2);
  assert.equal(f.store.db.prepare('SELECT status FROM lab_command_receipts WHERE id=?')
    .get(commandId).status,'uncertain');

  // The same receipt blocks again the moment ANY process row appears for
  // it: a row in 'starting' means a child may exist, even without a PID yet.
  f.store.db.prepare(`INSERT INTO forge_repository_process_runs
    (id,workspace_session_id,project_id,task_id,repository,command_id,
      state,pid,exit_code,reason,ended_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(
      'process_33333333-3333-4333-8333-333333333333',session,p.projectId,
      p.auth,'washingtonmsdj/acheguese',commandId,'starting',null,null,null,null);
  assert.equal(forgeTaskClaimAdmission(f.store.db,p.projectId,p.auth).blocked,true);
  f.store.db.prepare('DELETE FROM forge_repository_process_runs WHERE command_id=?').run(commandId);
  assert.equal(forgeTaskClaimAdmission(f.store.db,p.projectId,p.auth).blocked,false);
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});
test('Spawn-failed proof for one Task unblocks takeover of another Task',async t=>{
  const f=fixture(t),p=await setup(f);

  // Production case (2026-12-08): the uncertain repository_process_start
  // receipt command_fc74627a is project-scoped (no taskId in its result, so
  // the scope view carries task_id NULL) and its spawn-failed proof row is
  // tied to "Evolucao continua". The proof identifies the command, not the
  // claiming Task: it must unblock every Task the receipt would block, or
  // forge-pen -- which claims the first ready work Task -- can never acquire
  // a claim and the preview supervisor never starts the preview.
  f.store.db.exec(`CREATE TABLE forge_repository_process_runs (
    id TEXT PRIMARY KEY,workspace_session_id TEXT,project_id TEXT,task_id TEXT,
    repository TEXT,command_id TEXT UNIQUE,state TEXT,pid INTEGER,
    exit_code INTEGER,reason TEXT,ended_at TEXT)`);
  const session=f.store.getWorkspaceSession().id,now=new Date().toISOString();
  const commandId='command_44444444-4444-4444-8444-444444444444';
  f.store.db.prepare(`INSERT INTO lab_command_receipts
    (id,workspace_session_id,actor_id,client_id,request_id,project_id,
     operation,input_hash,status,result,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      commandId,session,'lab-owner','lab-ui','pen_spawn_failed_probe',
      p.projectId,'repository_process_start','c'.repeat(64),'uncertain',
      null,now,now);
  f.store.db.prepare(`INSERT INTO forge_repository_process_runs
    (id,workspace_session_id,project_id,task_id,repository,command_id,
      state,pid,exit_code,reason,ended_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(
      'process_44444444-4444-4444-8444-444444444444',session,p.projectId,
      p.auth,'washingtonmsdj/acheguese',commandId,'failed',null,null,
      'forge_process_spawn_failed',now);

  assert.equal(f.store.db.prepare('SELECT status FROM lab_command_receipts WHERE id=?')
    .get(commandId).status,'uncertain');
  assert.equal(forgeTaskClaimAdmission(f.store.db,p.projectId,p.auth).blocked,false);
  assert.equal(forgeTaskClaimAdmission(f.store.db,p.projectId,p.ui).blocked,false);
  const successor=await acquire(f,'new-chat',p.projectId,p.ui,'Chat sucessor');
  assert.equal(successor.result.status,'acquired');
  assert.equal(successor.result.claim.generation,1);
  assert.equal(f.store.db.prepare('SELECT status FROM lab_command_receipts WHERE id=?')
    .get(commandId).status,'uncertain');
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});


test('Process receipt stays uncertain when a Task claim expires after an accepted start or stop',async t=>{
  for(const operation of ['repository_process_start','repository_process_stop']){
    const f=fixture(t),p=await setup(f);
    const held=await acquire(f,'owner',p.projectId,p.auth,'Owner');
    const scope={projectId:p.projectId,taskId:p.auth,repository:'washingtonmsdj/acheguese',
      claimToken:held.result.claimToken,claimGeneration:held.result.claim.generation};
    let effects=0;
    const accepted=async()=>{
      effects++;
      f.store.db.prepare('UPDATE lab_work_claims SET lease_until=? WHERE task_id=?')
        .run('2020-01-01T00:00:00.000Z',p.auth);
      return {state:'running'};
    };
    f.service.repositoryProcessPort={start:accepted,stop:accepted};
    const method=operation.endsWith('start')?'startRepositoryProcess':'stopRepositoryProcess';
    const input={...scope,requestId:'post_effect_expired',...(operation.endsWith('start')
      ?{argv:['node','--version'],expectedHeadSha:'a'.repeat(40)}
      :{processId:'process_11111111-1111-4111-8111-111111111111'})};
    await assert.rejects(f.service[method](f.context('owner'),input),/forge_work_claim_/);
    const row=f.store.db.prepare('SELECT status,result FROM lab_command_receipts WHERE request_id=?')
      .get(input.requestId);
    assert.equal(effects,1);
    assert.equal(row.status,'uncertain');
    assert.equal(JSON.parse(row.result).taskId,p.auth);
    assert.equal(JSON.parse(row.result).externalEffectsVerified,false);
    assert.equal(forgeTaskClaimAdmission(f.store.db,p.projectId,p.auth).blocked,true);
  }
});

test('Proven pre-effect process failure remains a failed Task-scoped receipt',async t=>{
  const f=fixture(t),p=await setup(f);
  const held=await acquire(f,'owner',p.projectId,p.auth,'Owner');
  f.service.repositoryProcessPort={start:async()=>{throw Error('forge_repository_process_spawn_failed');}};
  const input={projectId:p.projectId,taskId:p.auth,repository:'washingtonmsdj/acheguese',
    claimToken:held.result.claimToken,claimGeneration:held.result.claim.generation,
    requestId:'pre_effect_failed',argv:['node','--version'],expectedHeadSha:'a'.repeat(40)};
  await assert.rejects(f.service.startRepositoryProcess(f.context('owner'),input),/forge_repository_process_spawn_failed/);
  const row=f.store.db.prepare('SELECT status,result FROM lab_command_receipts WHERE request_id=?').get(input.requestId);
  assert.equal(row.status,'failed');
  assert.equal(JSON.parse(row.result).taskId,p.auth);
  assert.equal(forgeTaskClaimAdmission(f.store.db,p.projectId,p.auth).blocked,false);
});
