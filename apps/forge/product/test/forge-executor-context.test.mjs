import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';
import {FORGE_EXECUTOR_PROTOCOL,FORGE_MCP_INSTRUCTIONS,FORGE_SCOPED_MCP_INSTRUCTIONS,FORGE_EXECUTION_DISCIPLINE,FORGE_VISUAL_TOOL_DISCIPLINE} from '../src/forge-executor-context.mjs';
import {FORGE_LOCAL_MCP_OPERATIONS} from '../src/forge-loopback-mcp.mjs';
import {ORCHESTRATOR_TOOLS} from '../src/forge-contract.mjs';
import {createOrchestratorMcp} from '../src/orchestrator-mcp.mjs';

test('canonical instructions reference only real typed MCP tool names, never invented names',()=>{
  const catalog=new Map(ORCHESTRATOR_TOOLS.map(tool=>[tool.name,tool.operation]));
  // A diagnostic error code is NOT a callable MCP tool. Keep strict checks
  // for every other forge_* name in the user-facing instructions.
  const diagnosticCodes=new Set(['forge_repository_owner_port_and_grant_required']);
  const mentioned=text=>[...new Set([...text.matchAll(/\bforge_[a-z][a-z0-9_]*\b/g)].map(m=>m[0]))]
    .filter(name=>!diagnosticCodes.has(name));
  const scoped=[...FORGE_EXECUTOR_PROTOCOL.flow,FORGE_SCOPED_MCP_INSTRUCTIONS].join(' ');
  for(const name of mentioned(scoped)){
    assert.ok(catalog.has(name),'scoped instructions refer to missing MCP tool: '+name);
    assert.ok(FORGE_LOCAL_MCP_OPERATIONS.includes(catalog.get(name)),
      'scoped instructions refer to a tool not available to the authorized connection: '+name);
  }
  for(const name of mentioned(FORGE_MCP_INSTRUCTIONS))
    assert.ok(catalog.has(name),'unscoped instructions refer to missing MCP tool: '+name);
  assert.ok(mentioned(scoped).includes('forge_discover'));
  assert.ok(mentioned(scoped).includes('forge_work_messages'));
  assert.ok(mentioned(scoped).includes('forge_project_activity'));
  assert.ok(mentioned(FORGE_MCP_INSTRUCTIONS).includes('forge_projects_list'));
  assert.ok(mentioned(FORGE_MCP_INSTRUCTIONS).includes('forge_project_activity'));
  assert.ok(FORGE_LOCAL_MCP_OPERATIONS.includes('project_activity'));
  assert.doesNotMatch(JSON.stringify(FORGE_EXECUTOR_PROTOCOL),/\bGroq\b/i);
  assert.doesNotMatch(FORGE_MCP_INSTRUCTIONS,/\bGroq\b/i);
  assert.doesNotMatch(FORGE_SCOPED_MCP_INSTRUCTIONS,/\bGroq\b/i);
  assert.match(FORGE_EXECUTOR_PROTOCOL.roles.gpt,/intelligence/);
  assert.match(FORGE_MCP_INSTRUCTIONS,/The user works through GPT chats connected to the single canonical OrdaX MCP entry/);
  assert.match(FORGE_MCP_INSTRUCTIONS,/Platform owns public OAuth, instance routing and remote dispatch/);
  assert.match(FORGE_MCP_INSTRUCTIONS,/Forge App remains owner of project semantics, Tasks, claims, memory, receipts and canonical Store state/);
  assert.match(FORGE_MCP_INSTRUCTIONS,/single canonical OrdaX MCP entry/);
  assert.match(scoped,/never (?:grants a lease|grants a claim)/);
  assert.match(scoped,/never (?:wakes|wake)/i);
  assert.match(scoped,/never (?:triggers a notification|trigger a notification)/i);
});

test('Forge exposes project context without granting filesystem access or inferring a path',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-context-'));
  const store=new Store(path.join(dir,'data.sqlite'));
  t.after(()=>{store.close();fs.rmSync(dir,{recursive:true,force:true});});
  const context={actorId:'owner',clientId:'local',workspaceSessionId:store.getWorkspaceSession().id};
  const service=new OrchestratorService({store,authorize:({context:who})=>who===context});
  const project=await service.invoke(context,'mission_create',{
    name:'Cafeteria',mission:'Crie um site de cafeteria',requestId:'demo_create_1'
  });
  assert.equal(project.status,'succeeded');
  const id=project.result.projectId;
  const result=await service.invoke(context,'project_context',{projectId:id});
  assert.equal(result.schema,'ordax.forge.project-context/1');
  assert.equal(result.project.name,'Cafeteria');
  assert.equal(result.work.registered,1);
  assert.equal(result.workspace.fileWriteAvailable,false);
  assert.equal(result.workspace.projectFolderCreated,false);
  assert.equal(result.project.remoteRepositoryAccessVerified,false);
  assert.equal(result.protocol.version,FORGE_EXECUTOR_PROTOCOL.version);
  assert.equal(result.limitations.physicalFileAccess,'requires_verified_project_binding_and_typed_file_tools');
  assert.equal(JSON.stringify(result).includes('C:\\Users\\'),false);
  await assert.rejects(service.invoke(context,'project_context',{projectId:'project_fake'}),
    /orchestrator_project_unavailable|orchestrator_access_denied/);
  const foreign={...context,actorId:'other'};
  await assert.rejects(service.invoke(foreign,'project_context',{projectId:id}),/orchestrator_access_denied/);
});

test('ChatGPT uses the single public OrdaX MCP entry while Forge owns its tool catalog and Task state',()=>{
  assert.equal(FORGE_EXECUTOR_PROTOCOL.guidanceOnly,true);
  assert.match(FORGE_EXECUTOR_PROTOCOL.roles.user,/canonical OrdaX MCP entry/);
  assert.match(FORGE_EXECUTOR_PROTOCOL.roles.gpt,/Forge-owned tools projected through the canonical OrdaX MCP entry/);
  assert.match(FORGE_MCP_INSTRUCTIONS,/single canonical OrdaX MCP entry/);
  assert.match(FORGE_MCP_INSTRUCTIONS,/Platform owns public OAuth/);
  assert.match(FORGE_MCP_INSTRUCTIONS,/Forge App remains owner of project semantics/);
  assert.match(FORGE_MCP_INSTRUCTIONS,/does not replace the required per-repository Owner port or grant/);
  assert.doesNotMatch(FORGE_MCP_INSTRUCTIONS,/register a separate Forge MCP/);
});

test('Forge MCP advertises its operating protocol as discovery, not as a new grant',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-mcp-context-'));
  const store=new Store(path.join(dir,'data.sqlite'));
  t.after(()=>{store.close();fs.rmSync(dir,{recursive:true,force:true});});
  const context={actorId:'owner',clientId:'local',workspaceSessionId:store.getWorkspaceSession().id};
  const service=new OrchestratorService({store,authorize:({context:who})=>who===context});
  assert.equal(ORCHESTRATOR_TOOLS.find(x=>x.name==='forge_project_context')?.readOnly,true);
  const mcp=createOrchestratorMcp({service,getContext:()=>context});
  const hello=await mcp.handle({jsonrpc:'2.0',id:1,method:'initialize',
    params:{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'test',version:'1'}}});
  assert.equal(hello.result.instructions.includes(FORGE_MCP_INSTRUCTIONS),true);
  assert.equal(hello.result.instructions.includes('general computer shell'),true);
  await mcp.handle({jsonrpc:'2.0',method:'notifications/initialized'});
  const list=await mcp.handle({jsonrpc:'2.0',id:2,method:'tools/list'});
  assert.equal(list.result.tools.some(x=>x.name==='forge_project_context'),true);
  // Typed project file writes are now explicitly supported; this is NOT a
  // blanket computer shell grant and still requires a verified project binding.
  assert.equal(list.result.tools.some(x=>/shell_exec/.test(x.name)),false);
  assert.equal(list.result.tools.some(x=>x.name==='forge_project_file_write'),true);
});


test('all Forge context surfaces share one operational discipline without conferring authority',()=>{
  assert.equal(FORGE_EXECUTOR_PROTOCOL.guidanceOnly,true);
  assert.match(FORGE_EXECUTOR_PROTOCOL.guidanceRevision,/^\d{4}-\d{2}-\d{2}\.\d+$/);
  for(const rule of FORGE_EXECUTION_DISCIPLINE){
    assert.equal(FORGE_EXECUTOR_PROTOCOL.flow.filter(x=>x===rule).length,1);
    assert.equal(FORGE_MCP_INSTRUCTIONS.split(rule).length,2);
    assert.equal(FORGE_SCOPED_MCP_INSTRUCTIONS.split(rule).length,2);
  }
  assert.equal(FORGE_EXECUTOR_PROTOCOL.safety.modelCanCreateGrants,false);
});

test('every GPT using Forge-owned tools evaluates and records continuous improvements within owner gates',()=>{
  const rule=FORGE_EXECUTION_DISCIPLINE.find(x=>x.startsWith('Continuously improve Forge'));
  assert.ok(rule);
  assert.match(rule,/standing responsibility of every GPT/i);
  assert.match(rule,/Every GPT must surface non-duplicate proposals/);
  assert.match(rule,/canonical OrdaX MCP projection/);
  assert.match(rule,/non-duplicate proposals/);
  assert.match(rule,/existing Task, project memory or handoff/);
  assert.match(rule,/low-risk and reversible/);
  assert.match(rule,/active Task claim, repository owner, CAS and grants/);
  assert.match(rule,/responsible owner and explicit approval\/gates/);
  assert.match(rule,/Never self-grant/);
  assert.match(rule,/no-change result is correct/);
  assert.ok(FORGE_EXECUTOR_PROTOCOL.flow.includes(rule));
  assert.ok(FORGE_EXECUTOR_PROTOCOL.workLoop.some(step=>step.startsWith('6 Evolve:')));
  assert.ok(FORGE_MCP_INSTRUCTIONS.includes(rule));
  assert.ok(FORGE_SCOPED_MCP_INSTRUCTIONS.includes(rule));
  assert.equal(FORGE_EXECUTOR_PROTOCOL.guidanceRevision,'2026-12-04.2');
});

test('visual MCP guidance requires the exact operation to be present in the live catalog',()=>{
  assert.equal(FORGE_EXECUTOR_PROTOCOL.guidanceRevision,'2026-12-04.2');
  assert.ok(FORGE_EXECUTOR_PROTOCOL.flow.includes(FORGE_VISUAL_TOOL_DISCIPLINE));
  assert.ok(FORGE_MCP_INSTRUCTIONS.includes(FORGE_VISUAL_TOOL_DISCIPLINE));
  assert.ok(FORGE_SCOPED_MCP_INSTRUCTIONS.includes(FORGE_VISUAL_TOOL_DISCIPLINE));
  assert.match(FORGE_VISUAL_TOOL_DISCIPLINE,/current tools\/list/);
  assert.match(FORGE_VISUAL_TOOL_DISCIPLINE,/only when that exact name appears/);
  assert.match(FORGE_VISUAL_TOOL_DISCIPLINE,/If the needed operation is absent, do not dispatch it/);
});


test('GPT maintains shared memory on meaningful changes before handoff without requiring routine human entry',()=>{
  const rule=FORGE_EXECUTION_DISCIPLINE.find(x=>x.startsWith('Maintain shared project memory'));
  assert.ok(rule);assert.match(rule,/forge_work_memory_set/);assert.match(rule,/before releasing/);assert.match(rule,/update obsolete notes instead of duplicating/);assert.match(rule,/never ask the user to maintain routine notes manually/);
  const ui=fs.readFileSync(new URL('../desktop/orchestrator-ui.mjs',import.meta.url),'utf8');
  assert.match(ui,/renderFDMemoryRecords\(records,memory\)/);
  assert.match(ui,/canonical\.filter\(item=>item\.category!==['"]directive['"]\)/);
  assert.match(ui,/onOrchestratorChanged\?\.\(\(\)=>void refreshMcpPresentation\(\)\)/);
});


test('GPT owns routine maintenance of the entire Forge project, not memory alone',()=>{
  const rule=FORGE_EXECUTION_DISCIPLINE.find(x=>x.startsWith('Own the complete operational maintenance'));
  assert.ok(rule);for(const item of ['Tasks','dependencies','work plans','progress','Pages','documentation','decisions','memory','evidence','handoff'])assert.ok(rule.includes(item),item);
  assert.match(rule,/do not make the user manually/);assert.match(rule,/Never invent receipts/);
  assert.match(rule,/before every handoff/i);assert.match(rule,/authorized MCP tools/);
});
