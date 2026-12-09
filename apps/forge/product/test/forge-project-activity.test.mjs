import test from 'node:test';
import assert from 'node:assert/strict';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';
import {ORCHESTRATOR_TOOLS} from '../src/forge-contract.mjs';
import {FORGE_APP_MCP_OPERATIONS} from '../src/forge-loopback-mcp.mjs';
import {createOrchestratorMcp} from '../src/orchestrator-mcp.mjs';
import {observeMcpToolCall} from '../src/forge-mcp-observation.mjs';

function fixture(t){
  const store=new Store(':memory:');
  t.after(()=>store.close());
  const context={actorId:'owner',clientId:'desktop',workspaceSessionId:store.getWorkspaceSession().id};
  const service=new OrchestratorService({store,authorize:({context:who})=>who===context});
  let seq=0;
  const invoke=(operation,input={})=>service.invoke(context,operation,
    ORCHESTRATOR_TOOLS.find(tool=>tool.operation===operation)?.readOnly
      ?input:{requestId:'activity_'+(++seq),...input});
  return {store,context,service,invoke};
}

test('project activity derives active and idle state from canonical SQLite without a scheduler',async t=>{
  const f=fixture(t);
  assert.ok(FORGE_APP_MCP_OPERATIONS.includes('project_activity'));
  const tool=ORCHESTRATOR_TOOLS.find(x=>x.operation==='project_activity');
  assert.equal(tool?.readOnly,true);

  const project=(await f.invoke('project_quick_create',{creationNonce:'activity_project'})).result;
  const work=(await f.invoke('work_create',{
    projectId:project.projectId,orchestratorId:project.orchestratorId,title:'Activity target'
  })).result;

  let view=await f.invoke('project_activity',{projectId:project.projectId});
  assert.equal(view.schema,'ordax.forge.project-activity/1');
  let item=view.tasks.find(x=>x.taskId===work.taskId);
  assert.equal(item.state,'idle');
  assert.equal(item.claim,null);
  assert.ok(item.lastActivityAt);
  assert.equal(view.notificationPreparation.storageReady,true);
  assert.equal(view.notificationPreparation.automaticWakeEnabled,false);
  assert.equal(view.notificationPreparation.notificationsEnabled,false);
  assert.equal(view.notificationPreparation.backgroundSchedulerEnabled,false);
  assert.equal(view.notificationPreparation.idleDerivedAtReadTime,true);

  const claimed=await f.invoke('work_claim',{
    projectId:project.projectId,taskId:work.taskId,action:'acquire',chatLabel:'GPT activity test'
  });
  assert.equal(claimed.result.status,'acquired');
  const token=claimed.result.claimToken,generation=claimed.result.claim.generation;
  await f.invoke('work_progress',{
    projectId:project.projectId,taskId:work.taskId,claimToken:token,generation,
    kind:'checkpoint',summary:'Persisted checkpoint'
  });

  view=await f.invoke('project_activity',{projectId:project.projectId});
  item=view.tasks.find(x=>x.taskId===work.taskId);
  assert.equal(item.state,'active');
  assert.equal(item.claim.state,'occupied');
  assert.equal(item.claim.chatLabel,'GPT activity test');
  assert.equal(item.claim.chatIdentityVerified,false);
  assert.equal(item.claim.coordinationIdentity,null);
  assert.equal(item.claim.lastProgress,'Persisted checkpoint');
  assert.equal(item.idleSince,null);
  assert.ok(view.recentActivity.some(x=>
    x.taskId===work.taskId&&x.kind==='forge.work_progress.recorded'));

  await f.invoke('work_claim',{
    projectId:project.projectId,taskId:work.taskId,action:'release',
    claimToken:token,generation
  });
  view=await f.invoke('project_activity',{projectId:project.projectId});
  item=view.tasks.find(x=>x.taskId===work.taskId);
  assert.equal(item.state,'idle');
  assert.equal(item.claim.state,'released');
  assert.ok(item.idleSince);
  assert.equal(view.counts.active,0);
  assert.ok(view.counts.idle>=1);
  assert.ok(view.recentActivity.some(x=>
    x.taskId===work.taskId&&x.kind==='forge.work_claim.released'));
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});


test('project activity distinguishes observed gateway coordination without inventing GPT chat identity',async t=>{
  const f=fixture(t);
  const project=(await f.invoke('project_quick_create',{creationNonce:'activity_gateway'})).result;
  const work=(await f.invoke('work_create',{
    projectId:project.projectId,orchestratorId:project.orchestratorId,title:'Remote gateway work'
  })).result;
  const mcp=createOrchestratorMcp({
    service:f.service,getContext:()=>f.context,
    afterToolInvoke:({operation,output,transportReceipt})=>{
      observeMcpToolCall({
        store:f.store,operation,output,ingress:'remote_gateway',transportReceipt
      });
      return output;
    }
  });
  await mcp.handle({jsonrpc:'2.0',id:1,method:'initialize',params:{
    protocolVersion:'2025-11-25',clientInfo:{name:'activity-test',version:'1'},capabilities:{}
  }});
  await mcp.handle({jsonrpc:'2.0',method:'notifications/initialized'});
  const gateway={
    gatewayRequestId:'61000000-0000-4000-8000-000000000001',
    gatewayAttemptId:'61000000-0000-4000-8000-000000000002',
    gatewayAgentInstanceId:'61000000-0000-4000-8000-000000000003',
    leaseStartObserved:true
  };
  const claimed=await mcp.handle({jsonrpc:'2.0',id:2,method:'tools/call',params:{
    name:'forge_work_claim',arguments:{
      projectId:project.projectId,taskId:work.taskId,action:'acquire',
      chatLabel:'Remote Chat A',requestId:'activity_remote_claim'
    }
  }},gateway);
  assert.equal(claimed.result.structuredContent.status,'succeeded');
  assert.equal(claimed.result.structuredContent.result.status,'acquired');
  const contenderGateway={
    gatewayRequestId:'62000000-0000-4000-8000-000000000001',
    gatewayAttemptId:'62000000-0000-4000-8000-000000000002',
    gatewayAgentInstanceId:'62000000-0000-4000-8000-000000000003',
    leaseStartObserved:true
  };
  const denied=await mcp.handle({jsonrpc:'2.0',id:3,method:'tools/call',params:{
    name:'forge_work_claim',arguments:{
      projectId:project.projectId,taskId:work.taskId,action:'acquire',
      chatLabel:'Remote Chat C',requestId:'activity_remote_denied'
    }
  }},contenderGateway);
  assert.equal(denied.result.structuredContent.status,'succeeded');
  assert.equal(denied.result.structuredContent.result.status,'occupied');

  const view=await f.invoke('project_activity',{projectId:project.projectId});
  const item=view.tasks.find(x=>x.taskId===work.taskId);
  assert.equal(item.state,'active');
  assert.equal(item.claim.chatLabel,'Remote Chat A');
  assert.equal(item.claim.coordinationIdentity.kind,'gateway_agent_instance');
  assert.equal(item.claim.coordinationIdentity.mcpToolCallObserved,true);
  assert.equal(item.claim.coordinationIdentity.mcpIngress,'remote_gateway');
  assert.equal(item.claim.coordinationIdentity.gatewayLeaseStartObserved,true);
  assert.equal(item.claim.coordinationIdentity.gatewayRequestId,gateway.gatewayRequestId);
  assert.equal(item.claim.coordinationIdentity.gatewayAttemptId,gateway.gatewayAttemptId);
  assert.equal(item.claim.coordinationIdentity.gatewayAgentInstanceId,gateway.gatewayAgentInstanceId);
  assert.equal(item.claim.coordinationIdentity.gptRunIdentityVerified,false);
  assert.equal(item.claim.coordinationIdentity.chatIdentityVerified,false);
  assert.equal(view.coordinationSessions.length,1);
  assert.equal(view.coordinationSessions[0].taskId,work.taskId);
  assert.equal(view.coordinationSessions[0].chatIdentityVerified,false);
  assert.equal(view.coordinationSessions[0].coordinationIdentity.gatewayAgentInstanceId,
    gateway.gatewayAgentInstanceId);
  assert.equal(JSON.stringify(view).includes(claimed.result.structuredContent.result.claimToken),false);
  const refused=view.recentActivity.find(event=>
    event.kind==='forge.mcp.work_tool_observed'&&event.outcome==='occupied');
  assert.ok(refused,'the real denied MCP claim must be visible');
  assert.equal(refused.taskId,work.taskId);
  assert.equal(refused.operation,'work_claim');
  assert.deepEqual(Object.keys(refused).sort(),
    ['createdAt','kind','operation','outcome','seq','taskId']);
  assert.equal(JSON.stringify(refused).includes(contenderGateway.gatewayAgentInstanceId),false);
  assert.equal(JSON.stringify(refused).includes(contenderGateway.gatewayRequestId),false);
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});


test('native process receipts appear in the passive App, bounded and project-scoped without child logs',async t=>{
  const f=fixture(t);
  const a=(await f.invoke('project_quick_create',{creationNonce:'proc_receipts_a'})).result;
  const b=(await f.invoke('project_quick_create',{creationNonce:'proc_receipts_b'})).result;
  const before=await f.invoke('project_administrator_snapshot',{projectId:a.projectId});
  assert.deepEqual(before.recentRepositoryProcesses,[],'no native port does not fabricate process evidence');
  assert.equal(before.limits.repositoryProcessesTruncated,false);
  f.store.db.exec(`CREATE TABLE forge_repository_process_runs (
    id TEXT PRIMARY KEY,workspace_session_id TEXT,project_id TEXT,
    task_id TEXT,repository TEXT,command_id TEXT,state TEXT,
    exit_code INTEGER,reason TEXT,started_at TEXT,ended_at TEXT,
    stdout TEXT,stderr TEXT)`);
  const session=f.store.getWorkspaceSession().id;
  const insert=(id,projectId,state,exitCode,at)=>f.store.db.prepare(`INSERT INTO
    forge_repository_process_runs(id,workspace_session_id,project_id,task_id,
      repository,command_id,state,exit_code,reason,started_at,ended_at,stdout,stderr)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    id,session,projectId,'task_process_fixture','washingtonmsdj/acheguese',
    'command_'+id,state,exitCode,null,at,state==='exited'?at:null,
    'SECRET_STDOUT_MUST_NOT_LEAK','SECRET_STDERR_MUST_NOT_LEAK');
  insert('process_exit',a.projectId,'exited',0,'2026-11-23T08:40:00Z');
  insert('process_running',a.projectId,'running',null,'2026-11-23T08:41:00Z');
  insert('process_other',b.projectId,'failed',1,'2026-11-23T08:42:00Z');
  const view=await f.invoke('project_administrator_snapshot',{projectId:a.projectId});
  assert.equal(view.recentRepositoryProcesses.length,2);
  assert.equal(view.recentRepositoryProcesses[0].state,'unverified',
    'persisted running is never proof of a live child after restart');
  assert.equal(view.recentRepositoryProcesses[0].persistedState,'running');
  assert.equal(view.recentRepositoryProcesses[1].state,'exited');
  assert.equal(view.recentRepositoryProcesses[1].exitCode,0);
  assert.equal(view.recentRepositoryProcesses[1].taskCompletionVerified,false);
  assert.equal(view.recentRepositoryProcesses[1].childOutputAttested,false);
  assert.equal(view.limits.repositoryProcessesTruncated,false);
  assert.equal(JSON.stringify(view).includes('process_other'),false);
  assert.equal(JSON.stringify(view).includes('SECRET_STDOUT_MUST_NOT_LEAK'),false);
  assert.equal(JSON.stringify(view).includes('SECRET_STDERR_MUST_NOT_LEAK'),false);
});

test('F1/M2 MCP project activity is compact by default and full on request',async t=>{
  const f=fixture(t);
  const project=(await f.invoke('project_quick_create',{creationNonce:'activity_compact'})).result;
  const work=(await f.invoke('work_create',{
    projectId:project.projectId,orchestratorId:project.orchestratorId,title:'Compact target'
  })).result;
  const claimed=await f.invoke('work_claim',{
    projectId:project.projectId,taskId:work.taskId,action:'acquire',chatLabel:'Compact chat'
  });
  await f.invoke('work_progress',{
    projectId:project.projectId,taskId:work.taskId,claimToken:claimed.result.claimToken,
    generation:claimed.result.claim.generation,kind:'checkpoint',summary:'x'.repeat(1500)
  });
  const mcp=createOrchestratorMcp({service:f.service,getContext:()=>f.context});
  await mcp.handle({jsonrpc:'2.0',id:1,method:'initialize',params:{
    protocolVersion:'2025-11-25',clientInfo:{name:'compact-test',version:'1'},capabilities:{}
  }});
  await mcp.handle({jsonrpc:'2.0',method:'notifications/initialized'});
  let id=10;
  const read=async args=>{
    const reply=await mcp.handle({jsonrpc:'2.0',id:++id,method:'tools/call',
      params:{name:'forge_project_activity',arguments:args}});
    const out=reply.result.structuredContent;
    return out?.schema?out:out?.result;
  };
  const compact=await read({projectId:project.projectId});
  assert.equal(compact.view,'compact');
  assert.equal(compact.tasks.length,1);
  assert.equal(compact.tasks[0].state,'active');
  assert.equal(compact.tasks[0].claim.chatLabel,'Compact chat');
  assert.equal('coordinationIdentity' in compact.tasks[0].claim,false);
  assert.equal(compact.coordinationSessions,undefined);
  assert.equal(compact.recentActivity,undefined);
  const update=compact.workUpdates.entries.find(x=>x.kind==='checkpoint');
  assert.equal(update.contentTruncated,true);
  assert.ok(update.content.length<=281);
  assert.ok(compact.userNoteInbox);

  const full=await read({projectId:project.projectId,view:'full'});
  assert.equal(full.view,undefined);
  assert.ok(Array.isArray(full.recentActivity));
  assert.equal(full.workUpdates.entries.find(x=>x.kind==='checkpoint').content.length,1500);
  assert.ok(JSON.stringify(compact).length<JSON.stringify(full).length/2);

  // The App reads the service directly and keeps the full projection.
  const app=await f.invoke('project_activity',{projectId:project.projectId});
  assert.equal(app.view,undefined);
  assert.ok(Array.isArray(app.coordinationSessions));
});
