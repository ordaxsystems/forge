import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';
import {ORCHESTRATOR_TOOLS} from '../src/forge-contract.mjs';
import {FORGE_REMOTE_MCP_MAX_TOOLS} from '../src/forge-remote-gateway-client.mjs';
import {FORGE_NODE_REMOTE_MCP_OPERATIONS,FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS} from '../src/forge-remote-mcp-owner.mjs';

function fixture(t,{hostInfo}={}) {
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'forge-host-health-'));
  const file=path.join(directory,'canonical.sqlite');
  const store=new Store(file);
  const service=new OrchestratorService({store,authorize:()=>true,...(hostInfo?{hostInfo}:{})});
  const context={actorId:'owner',clientId:'test',workspaceSessionId:store.getWorkspaceSession().id};
  const call=(operation,args={})=>service.invoke(context,operation,args);
  t.after(()=>{try{store.close();}catch{} fs.rmSync(directory,{recursive:true,force:true});});
  return {store,service,call};
}

async function makeWork(f) {
  const projectId=(await f.call('project_create',
    {name:'Health',objective:'Watch',requestId:'health_project_1'})).result.projectId;
  const orchestratorId=(await f.call('orchestrator_create',
    {projectId,name:'Coord',mission:'M',requestId:'health_orch_1'})).result.orchestratorId;
  const taskId=(await f.call('work_create',
    {projectId,orchestratorId,title:'W',requestId:'health_work_1'})).result.taskId;
  return {projectId,orchestratorId,taskId};
}

function insertRun(store,taskId,runId,status) {
  const now=new Date().toISOString();
  store.db.prepare(`INSERT INTO runs(id,task_id,status,started_at,completed_at)
    VALUES(?,?,?,?,?)`).run(runId,taskId,status,now,status==='running'?null:now);
}

test('host_health and work_watch are published read-only operations inside the 128-tool budget',()=>{
  assert.equal(FORGE_REMOTE_MCP_MAX_TOOLS,128);
  assert.equal(ORCHESTRATOR_TOOLS.length,107);
  for(const name of ['forge_host_health','forge_work_watch']) {
    const tool=ORCHESTRATOR_TOOLS.find(item=>item.name===name);
    assert.ok(tool,name+' is in the contract');
    assert.equal(tool.readOnly,true,name+' is read-only');
  }
  assert.ok(FORGE_NODE_REMOTE_MCP_OPERATIONS.includes('host_health'));
  assert.ok(FORGE_NODE_REMOTE_MCP_OPERATIONS.includes('work_watch'));
  assert.ok(FORGE_NODE_REMOTE_MCP_OPERATIONS.includes('work_plan_claim'),'Node remote surface advertises work_plan_claim');
  assert.ok(FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS.includes('host_health'));
  assert.ok(FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS.includes('work_watch'));
  assert.equal(FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS.length,70);
  assert.ok(FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS.length<=FORGE_REMOTE_MCP_MAX_TOOLS);
});

test('host_health reports process facts without a hostInfo port',async t=>{
  const f=fixture(t);
  const health=await f.call('host_health',{});
  assert.equal(health.schema,'forge.host_health/1');
  assert.equal(health.pid,process.pid);
  assert.ok(Number.isSafeInteger(health.uptimeSeconds)&&health.uptimeSeconds>=0);
  assert.ok(Date.parse(health.startedAt)<=Date.now());
  assert.equal(health.edition,null);
  assert.equal(health.version,null);
  assert.equal(health.http,null);
  assert.equal(health.eventLoop,null);
  assert.equal(health.activeRuns,0);
});

test('host_health prefers the Host-provided facts when hostInfo is wired',async t=>{
  const provided={version:'0.2.0-alpha.50',
    edition:{id:'acheguese',label:'Forge Achegue-se'},
    http:{origin:'http://127.0.0.1:47820',url:'http://127.0.0.1:47820/',port:47820},
    eventLoop:{samples:10,currentLagMs:3,maxLagMs:40,maxLagAt:'2026-12-07T00:00:00.000Z',
      overThresholdCount:0,lastOverThresholdAt:null,lastOverThresholdLagMs:null}};
  const f=fixture(t,{hostInfo:()=>provided});
  const health=await f.call('host_health',{});
  assert.equal(health.version,'0.2.0-alpha.50');
  assert.deepEqual(health.edition,{id:'acheguese',label:'Forge Achegue-se'});
  assert.deepEqual(health.http,{origin:'http://127.0.0.1:47820',url:'http://127.0.0.1:47820/',port:47820});
  assert.deepEqual(health.eventLoop,provided.eventLoop);
  assert.equal(health.pid,process.pid);
});

test('work_watch answers no_run for a work without runs',async t=>{
  const f=fixture(t),w=await makeWork(f);
  const watched=await f.call('work_watch',{projectId:w.projectId,taskId:w.taskId});
  assert.equal(watched.schema,'forge.work_watch/1');
  assert.equal(watched.status,'no_run');
  assert.equal(watched.run,null);
  assert.equal(watched.waitedSeconds,0);
});

test('work_watch returns the terminal state of a succeeded run immediately',async t=>{
  const f=fixture(t),w=await makeWork(f);
  insertRun(f.store,w.taskId,'run_health_ok','succeeded');
  const watched=await f.call('work_watch',{projectId:w.projectId,taskId:w.taskId});
  assert.equal(watched.status,'succeeded');
  assert.equal(watched.runId,'run_health_ok');
  assert.equal(watched.run.status,'succeeded');
  assert.ok(watched.waitedSeconds<5);
});

test('work_watch times out on a running run and reports the unknown run id',async t=>{
  const f=fixture(t),w=await makeWork(f);
  insertRun(f.store,w.taskId,'run_health_running','running');
  const started=Date.now();
  const watched=await f.call('work_watch',{projectId:w.projectId,taskId:w.taskId,timeoutSeconds:1});
  assert.equal(watched.status,'timeout');
  assert.equal(watched.runId,'run_health_running');
  assert.equal(watched.run.status,'running');
  assert.ok(Date.now()-started>=1000);
  assert.ok(watched.waitedSeconds>=1);
  const missing=await f.call('work_watch',{projectId:w.projectId,taskId:w.taskId,runId:'run_missing'});
  assert.equal(missing.status,'run_not_found');
  assert.equal(missing.run,null);
  await assert.rejects(f.call('work_watch',{projectId:w.projectId,taskId:'task_missing'}));
});

test('work_watch validates its input like any other operation',async t=>{
  const f=fixture(t),w=await makeWork(f);
  await assert.rejects(f.call('work_watch',{projectId:w.projectId,taskId:w.taskId,timeoutSeconds:0}));
  await assert.rejects(f.call('work_watch',{projectId:w.projectId,taskId:w.taskId,timeoutSeconds:301}));
});
