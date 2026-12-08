import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';
import {ORCHESTRATOR_TOOLS} from '../src/forge-contract.mjs';
import {FORGE_APP_MCP_OPERATIONS} from '../src/forge-loopback-mcp.mjs';
import {FORGE_NODE_REMOTE_MCP_OPERATIONS} from '../src/forge-remote-mcp-owner.mjs';

function fixture(t,{repositoryPort=null}={}) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ordax-run-resume-'));
  const file=path.join(dir,'lab.sqlite');
  const store=new Store(file);
  const context=Object.freeze({actorId:'local-test-owner',clientId:'app-test',workspaceSessionId:store.getWorkspaceSession().id});
  let allowed=true;
  const service=new OrchestratorService({store,repositoryPort,authorize:({context:c})=>allowed&&c===context});
  t.after(()=>{try{store.close();}catch{}fs.rmSync(dir,{recursive:true,force:true});});
  let request=0;
  return {file,store,context,service,setAllowed:v=>allowed=v,
    call:(op,input={})=>{const tool=ORCHESTRATOR_TOOLS.find(item=>item.operation===op);
      return service.invoke(context,op,{...(tool&&!tool.readOnly?{requestId:'r'+(++request)}:{}),...input});}};
}
async function project(f,name='Projeto A') {
  const p=(await f.call('project_create',{name,objective:'Criar site'})).result.projectId;
  const o=(await f.call('orchestrator_create',{projectId:p,name:'Arquiteto',mission:'Analisar e evoluir o projeto'})).result;
  const w=(await f.call('work_create',{projectId:p,orchestratorId:o.orchestratorId,title:'Site'})).result.taskId;
  return {p,o:o.orchestratorId,chat:o.chatTaskId,w};
}
// An interrupted Run exactly as a crash/shutdown leaves it: the Run and its
// Task are 'interrupted' and a run.interrupted event is recorded.
function interruptedRun(f,taskId,{checkpoint=true}={}) {
  f.store.setChatUrl(taskId,`https://chatgpt.com/c/${randomUUID()}`);
  const runId=f.store.startRun(taskId,'worker_interrupted');
  const before=checkpoint?f.store.checkpoint(taskId,'Contexto antes da interrupção',{stage:'before'}):null;
  f.store.recoverInterruptedRuns('process_interrupted');
  assert.equal(f.store.db.prepare("SELECT status FROM runs WHERE id=?").get(runId).status,'interrupted');
  return {runId,before};
}

test('run resume restores an interrupted Run from the latest checkpoint without sending',async t=>{
  let sends=0;
  const f=fixture(t,{provider:{send:async()=>{sends++;throw Error('must_not_send');}}});
  const a=await project(f,'Resumo seguro');
  const {runId,before}=interruptedRun(f,a.w);
  const result=await f.call('run_resume',{projectId:a.p,taskId:a.w});
  assert.equal(result.status,'succeeded');
  assert.equal(result.result.runId,runId);
  assert.equal(result.result.resumeGeneration,1);
  assert.equal(result.result.resumedFromCheckpointVersion,before.version);
  assert.equal(result.result.resumedFromCheckpointId,before.id);
  assert.equal(result.result.checkpointVersion,before.version+1);
  assert.equal(result.result.rotationPrepared,true);
  assert.equal(result.result.providerMessagesSent,0);
  assert.equal(result.result.effectsReplayed,false);
  assert.equal(sends,0);
  assert.equal(f.store.getTask(a.w).chat_url,null);
  const conversations=f.store.listConversations(a.w);
  assert.equal(conversations.length,1);
  assert.equal(conversations[0].status,'archived');
  const checkpoint=f.store.latestCheckpoint(a.w);
  assert.equal(checkpoint.version,result.result.checkpointVersion);
  assert.equal(checkpoint.payload.resume_generation,1);
  assert.equal(checkpoint.payload.source_run_id,runId);
  assert.equal(checkpoint.payload.source_checkpoint_version,before.version);
  assert.equal(checkpoint.payload.external_effect_replayed,false);
  const event=f.store.db.prepare("SELECT payload FROM events WHERE task_id=? AND kind='provider.run.resumed' ORDER BY seq DESC LIMIT 1").get(a.w);
  assert.equal(JSON.parse(event.payload).generation,1);
  assert.equal(JSON.parse(event.payload).source_run_id,runId);
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
  // Explicit runId resumes the same interrupted Run.
  const b=await project(f,'Resumo explícito');
  const explicit=interruptedRun(f,b.w);
  const byId=await f.call('run_resume',{projectId:b.p,taskId:b.w,runId:explicit.runId});
  assert.equal(byId.status,'succeeded');
  assert.equal(byId.result.runId,explicit.runId);
  assert.equal(byId.result.resumedFromCheckpointVersion,explicit.before.version);
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});

test('run resume refuses running, succeeded, failed, unknown and already-resumed Runs',async t=>{
  const f=fixture(t);
  const a=await project(f,'Alvo');
  await assert.rejects(f.call('run_resume',{projectId:a.p,taskId:a.w}),/resume_source_missing/);
  const running=f.store.startRun(a.w,'worker_stuck');
  await assert.rejects(f.call('run_resume',{projectId:a.p,taskId:a.w}),/run_active/);
  f.store.finishRun(a.w,running);
  await assert.rejects(f.call('run_resume',{projectId:a.p,taskId:a.w}),/resume_source_completed/);
  const failed=f.store.startRun(a.w,'worker_failed');
  f.store.finishRun(a.w,failed,'provider_session_failed');
  await assert.rejects(f.call('run_resume',{projectId:a.p,taskId:a.w}),/resume_source_failed_use_failover/);
  const {runId}=interruptedRun(f,a.w);
  await assert.rejects(
    f.call('run_resume',{projectId:a.p,taskId:a.w,runId:'run_does_not_exist'}),
    /resume_source_missing/);
  const first=await f.call('run_resume',{projectId:a.p,taskId:a.w,runId});
  assert.equal(first.status,'succeeded');
  await assert.rejects(f.call('run_resume',{projectId:a.p,taskId:a.w,runId}),/resume_already_resumed/);
  // A resumed attempt that interrupts again is a new Run and is resumable.
  const again=f.store.startRun(a.w,'worker_resumed');
  f.store.recoverInterruptedRuns('process_interrupted');
  const second=await f.call('run_resume',{projectId:a.p,taskId:a.w,runId:again});
  assert.equal(second.status,'succeeded');
  assert.equal(second.result.resumeGeneration,2);
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});

test('run resume requires a durable checkpoint and reconciled transport',async t=>{
  const f=fixture(t);
  const a=await project(f,'Sem checkpoint');
  interruptedRun(f,a.w,{checkpoint:false});
  await assert.rejects(f.call('run_resume',{projectId:a.p,taskId:a.w}),/resume_checkpoint_missing/);
  const b=await project(f,'Transporte incerto');
  interruptedRun(f,b.w);
  const reserved=f.service.transaction(()=>f.service.reserve(f.context,'work_send',{
    requestId:'uncertain_resume_source',projectId:b.p,taskId:b.w,content:'efeito possivelmente enviado'}));
  f.service.finish(reserved.commandId,{taskId:b.w,reason:'transport_unknown'},'uncertain');
  await assert.rejects(f.call('run_resume',{projectId:b.p,taskId:b.w}),/reconciliation_required/);
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});

test('run resume requires the Task claim when a lease is held',async t=>{
  const f=fixture(t);
  const a=await project(f,'Lease ativo');
  const {runId}=interruptedRun(f,a.w);
  const claim=await f.call('work_claim',{projectId:a.p,taskId:a.w,action:'acquire',chatLabel:'Chat dono'});
  assert.equal(claim.result.status,'acquired');
  await assert.rejects(
    f.call('run_resume',{projectId:a.p,taskId:a.w,runId}),
    /forge_work_claim_not_owned/);
  const proof={claimToken:claim.result.claimToken,claimGeneration:claim.result.claim.generation};
  const resumed=await f.call('run_resume',{projectId:a.p,taskId:a.w,runId,...proof});
  assert.equal(resumed.status,'succeeded');
  assert.equal(resumed.result.runId,runId);
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});

test('run resume is published as a write op in the remote catalogs',async t=>{
  const tool=ORCHESTRATOR_TOOLS.find(item=>item.operation==='run_resume');
  assert.ok(tool);
  assert.equal(tool.name,'forge_run_resume');
  assert.equal(tool.readOnly,false);
  assert.deepEqual(tool.inputSchema.required,['requestId','projectId','taskId']);
  assert.equal(tool.inputSchema.properties.runId.type,'string');
  assert.equal(tool.inputSchema.properties.claimToken.type,'string');
  assert.equal(FORGE_APP_MCP_OPERATIONS.includes('run_resume'),true);
  assert.equal(FORGE_NODE_REMOTE_MCP_OPERATIONS.includes('run_resume'),true);
  assert.equal(new Set(ORCHESTRATOR_TOOLS.map(item=>item.name)).size,ORCHESTRATOR_TOOLS.length);
});
