import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';
import {ORCHESTRATOR_TOOLS} from '../src/forge-contract.mjs';
import {startForgeScheduleSweeper} from '../src/forge-project-schedules.mjs';
import {FORGE_APP_MCP_OPERATIONS} from '../src/forge-loopback-mcp.mjs';
import {FORGE_NODE_REMOTE_MCP_OPERATIONS} from '../src/forge-remote-mcp-owner.mjs';
import {createHostApplication} from '../host/host-application.mjs';
import {assertPassiveUiOperation} from '../src/forge-passive-ui-policy.mjs';

const productRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');

function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-schedules-'));
  const dbFile=path.join(dir,'forge.sqlite');
  let store=new Store(dbFile);
  let service=new OrchestratorService({store,authorize:()=>true});
  const context={actorId:'owner',clientId:'gpt',workspaceSessionId:store.getWorkspaceSession().id};
  let n=0;
  const invoke=(operation,input={})=>service.invoke(context,operation,{
    ...(!ORCHESTRATOR_TOOLS.find(tool=>tool.operation===operation)?.readOnly
      ?{requestId:'forge_schedule_operation_'+(++n)}:{}),...input});
  t.after(()=>{store.close();fs.rmSync(dir,{recursive:true,force:true})});
  return {invoke,get store(){return store},get service(){return service},
    restart(){
      store.close();
      store=new Store(dbFile);
      service=new OrchestratorService({store,authorize:()=>true});
      context.workspaceSessionId=store.getWorkspaceSession().id;
    }};
}

async function project(f){
  return (await f.invoke('project_create',{name:'Agenda',objective:'Lembretes'})).result.projectId;
}

test('Schedule tools are published in the contract, app catalog and Node remote surface',()=>{
  const ops=['schedule_create','schedule_list','schedule_delete'];
  for(const operation of ops){
    const tool=ORCHESTRATOR_TOOLS.find(item=>item.operation===operation);
    assert.ok(tool,'missing '+operation);
    assert.equal(tool.name,'forge_'+operation);
    assert.equal(tool.readOnly,operation==='schedule_list');
    assert.ok(FORGE_APP_MCP_OPERATIONS.includes(operation),operation+' missing from app catalog');
    assert.ok(FORGE_NODE_REMOTE_MCP_OPERATIONS.includes(operation),operation+' missing from Node remote surface');
  }
  const create=ORCHESTRATOR_TOOLS.find(item=>item.operation==='schedule_create');
  assert.deepEqual(create.inputSchema.required,['requestId','projectId','title','dueAt']);
  assert.equal(create.inputSchema.properties.dueAt.minimum,1);
  assert.equal(create.inputSchema.properties.dueAt.maximum,Number.MAX_SAFE_INTEGER);
  assert.deepEqual(ORCHESTRATOR_TOOLS.find(item=>item.operation==='schedule_list').inputSchema.required,['projectId']);
  const idSchema=ORCHESTRATOR_TOOLS.find(item=>item.operation==='schedule_delete').inputSchema.properties.scheduleId;
  assert.equal(idSchema.minLength,45);
  assert.equal(idSchema.maxLength,45);
  assert.match('schedule_00000000-0000-0000-0000-000000000000',new RegExp(idSchema.pattern));
  assert.equal(new RegExp(idSchema.pattern).test('schedule_malformed'),false);
});

test('Schedule CRUD persists in canonical SQLite and lists by due time',async t=>{
  const f=fixture(t);
  const projectId=await project(f);
  const now=Date.now();
  const later=await f.invoke('schedule_create',{projectId,title:'Revisar PR',dueAt:now+60_000,notes:'depois do almoco'});
  assert.equal(later.status,'succeeded');
  assert.match(later.result.scheduleId,/^schedule_/);
  assert.equal(later.result.status,'pending');
  assert.equal(later.result.notes,'depois do almoco');
  assert.equal(later.result.notifiedAt,null);
  const sooner=await f.invoke('schedule_create',{projectId,title:'Ligar para o cliente',dueAt:now+1_000});
  const listed=await f.invoke('schedule_list',{projectId});
  assert.deepEqual(listed.schedules.map(row=>row.title),['Ligar para o cliente','Revisar PR']);
  assert.equal(listed.schedules[0].dueAt,now+1_000);
  assert.equal((await f.invoke('schedule_list',{projectId,status:'pending'})).schedules.length,2);
  assert.deepEqual((await f.invoke('schedule_list',{projectId,status:'notified'})).schedules,[]);
  const deleted=await f.invoke('schedule_delete',{projectId,scheduleId:sooner.result.scheduleId});
  assert.equal(deleted.status,'succeeded');
  assert.equal(deleted.result.deleted,true);
  assert.equal(deleted.result.title,'Ligar para o cliente');
  assert.equal((await f.invoke('schedule_list',{projectId})).schedules.length,1);
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});

test('Schedule create replays the same requestId without duplicating',async t=>{
  const f=fixture(t);
  const projectId=await project(f);
  const input={projectId,title:'Unico',dueAt:Date.now()+5_000,requestId:'schedule_replay_1'};
  const first=await f.invoke('schedule_create',input);
  const replay=await f.invoke('schedule_create',input);
  assert.deepEqual(first,replay);
  assert.equal((await f.invoke('schedule_list',{projectId})).schedules.length,1);
});

test('Schedules reject invalid input and cannot cross project boundaries',async t=>{
  const f=fixture(t);
  const a=await project(f);
  const b=await project(f);
  const dueAt=Date.now()+5_000;
  await assert.rejects(f.invoke('schedule_create',{projectId:'project_missing',title:'X',dueAt}),/orchestrator_project_unavailable/);
  assert.throws(()=>f.service.schedules.create({projectId:'project_missing',title:'X',dueAt}),/forge_schedule_project_unavailable/);
  await assert.rejects(f.invoke('schedule_create',{projectId:a,title:'',dueAt}),/orchestrator_invalid_input/);
  await assert.rejects(f.invoke('schedule_create',{projectId:a,title:'x'.repeat(181),dueAt}),/orchestrator_invalid_input/);
  await assert.rejects(f.invoke('schedule_create',{projectId:a,title:'Com\nquebra',dueAt}),/forge_schedule_title_invalid/);
  await assert.rejects(f.invoke('schedule_create',{projectId:a,title:'X',dueAt:0}),/orchestrator_invalid_input/);
  await assert.rejects(f.invoke('schedule_create',{projectId:a,title:'X',dueAt:'amanha'}),/orchestrator_invalid_input/);
  await assert.rejects(f.invoke('schedule_list',{projectId:a,status:'done'}),/forge_schedule_status_invalid/);
  await assert.rejects(f.invoke('schedule_list',{projectId:a,limit:0}),/orchestrator_invalid_input/);
  await assert.rejects(f.invoke('schedule_list',{projectId:a,limit:101}),/orchestrator_invalid_input/);
  const created=await f.invoke('schedule_create',{projectId:a,title:'Segredo',dueAt});
  assert.deepEqual((await f.invoke('schedule_list',{projectId:b})).schedules,[]);
  await assert.rejects(f.invoke('schedule_delete',{projectId:b,scheduleId:created.result.scheduleId}),/forge_schedule_unavailable/);
  await assert.rejects(f.invoke('schedule_delete',{projectId:a,scheduleId:'schedule_malformed'}),/orchestrator_invalid_input/);
  const deleted=await f.invoke('schedule_delete',{projectId:a,scheduleId:created.result.scheduleId});
  assert.equal(deleted.result.deleted,true);
  await assert.rejects(f.invoke('schedule_delete',{projectId:a,scheduleId:created.result.scheduleId}),/forge_schedule_unavailable/);
});

test('Sweeper fires each due schedule exactly once and records the notification',async t=>{
  const f=fixture(t);
  const projectId=await project(f);
  await f.invoke('orchestrator_create',{projectId,name:'Coord',mission:'Coordenar'});
  const coordinator=f.store.db.prepare(`SELECT task_id FROM lab_task_bindings WHERE project_id=? AND kind='orchestrator'`).get(projectId);
  assert.ok(coordinator,'coordinator binding missing');
  const now=Date.now();
  const due=await f.invoke('schedule_create',{projectId,title:'Vencido',dueAt:now-1_000});
  const future=await f.invoke('schedule_create',{projectId,title:'Futuro',dueAt:now+3_600_000});
  const first=f.service.schedules.sweepDue({nowMs:now});
  assert.equal(first.fired.length,1);
  assert.equal(first.fired[0].scheduleId,due.result.scheduleId);
  assert.equal(first.fired[0].title,'Vencido');
  const row=f.store.db.prepare('SELECT * FROM forge_project_schedules WHERE id=?').get(due.result.scheduleId);
  assert.equal(row.status,'notified');
  assert.ok(row.notified_at);
  const note=f.store.db.prepare('SELECT * FROM forge_schedule_notifications WHERE schedule_id=?').get(due.result.scheduleId);
  assert.ok(note);
  assert.equal(note.title,'Vencido');
  assert.equal(note.due_at,now-1_000);
  const event=f.store.db.prepare(`SELECT * FROM events WHERE kind='forge.schedule.due' AND task_id=?`).get(coordinator.task_id);
  assert.ok(event,'due event missing on coordinator task');
  assert.equal(JSON.parse(event.payload).scheduleId,due.result.scheduleId);
  const second=f.service.schedules.sweepDue({nowMs:now});
  assert.deepEqual(second.fired,[]);
  assert.equal(f.store.db.prepare('SELECT COUNT(*) AS n FROM forge_schedule_notifications').get().n,1);
  assert.equal((await f.invoke('schedule_list',{projectId,status:'notified'})).schedules.length,1);
  assert.equal((await f.invoke('schedule_list',{projectId,status:'pending'})).schedules[0].scheduleId,future.result.scheduleId);
});

test('Sweeper timer fires due schedules and stops cleanly',async t=>{
  const f=fixture(t);
  const projectId=await project(f);
  const schedules=f.service.schedules;
  const notified=[];
  const sweeper=startForgeScheduleSweeper({schedules,intervalMs:100,
    onNotify:(result)=>notified.push(result)});
  t.after(()=>{sweeper.stop();});
  assert.equal(sweeper.running,true);
  const created=schedules.create({projectId,title:'Timer',dueAt:Date.now()-10});
  await new Promise(resolve=>setTimeout(resolve,350));
  assert.equal(notified.length,1);
  assert.equal(notified[0].fired[0].scheduleId,created.scheduleId);
  assert.equal(schedules.list({projectId,status:'notified'}).schedules.length,1);
  assert.equal(sweeper.stop(),true);
  assert.equal(sweeper.stop(),false);
  assert.equal(sweeper.running,false);
});

test('Sweeper rejects invalid configuration',()=>{
  assert.throws(()=>startForgeScheduleSweeper({}),/forge_schedule_sweeper_schedules_required/);
  const fake={sweepDue(){return {schema:'forge.schedule-sweep/1',firedAt:null,fired:[]};}};
  assert.throws(()=>startForgeScheduleSweeper({schedules:fake,intervalMs:10}),/forge_schedule_sweeper_interval_invalid/);
  const ok=startForgeScheduleSweeper({schedules:fake,intervalMs:100});
  assert.equal(ok.running,true);
  assert.equal(ok.stop(),true);
});

test('Schedules survive a Host restart and still fire',async t=>{
  const f=fixture(t);
  const projectId=await project(f);
  const created=await f.invoke('schedule_create',{projectId,title:'Apos reinicio',dueAt:Date.now()-5_000});
  f.restart();
  const listed=await f.invoke('schedule_list',{projectId});
  assert.equal(listed.schedules.length,1);
  assert.equal(listed.schedules[0].scheduleId,created.result.scheduleId);
  const swept=f.service.schedules.sweepDue({nowMs:Date.now()});
  assert.equal(swept.fired.length,1);
});

test('Node Host exposes the schedule sweeper and fires due reminders on start',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'forge-schedule-host-'));
  const dataRoot=path.join(root,'profile');
  const application=createHostApplication({productRoot,dataRoot,environment:{}});
  t.after(async()=>{
    application.stopScheduleSweeper();
    await application.close();
    fs.rmSync(root,{recursive:true,force:true});
  });
  const context=application.context;
  const created=await application.service.invoke(context,'project_create',{requestId:'host-schedule-project',name:'Host Agenda'});
  const projectId=created.result.projectId;
  await application.service.invoke(context,'schedule_create',{requestId:'host-schedule-create',projectId,title:'Lembrete do Host',dueAt:Date.now()-1_000});
  assert.deepEqual(application.startScheduleSweeper({intervalMs:100}),{started:true,running:true});
  assert.deepEqual(application.startScheduleSweeper(),{started:false,running:true});
  const listed=await application.service.invoke(context,'schedule_list',{projectId});
  assert.equal(listed.schedules[0].status,'notified');
  assert.equal(listed.schedules[0].title,'Lembrete do Host');
  assert.deepEqual(application.stopScheduleSweeper(),{stopped:true,running:false});
});

test('schedule create and delete are passive UI storage operations, like other user-edited records',()=>{
  for(const operation of ['schedule_create','schedule_delete'])
    assert.doesNotThrow(()=>assertPassiveUiOperation(operation),operation);
  assert.doesNotThrow(()=>assertPassiveUiOperation('schedule_list'),
    'schedule_list is read-only');
  for(const operation of ['schedule_create','schedule_delete'])
    assert.throws(()=>assertPassiveUiOperation(operation,{dedicatedProject:true}),
      /forge_dedicated_app_mcp_only/,operation);
});
