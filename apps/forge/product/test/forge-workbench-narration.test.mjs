import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';
import {ORCHESTRATOR_TOOLS} from '../src/forge-contract.mjs';
import {FORGE_REMOTE_MCP_MAX_TOOLS} from '../src/forge-remote-gateway-client.mjs';
import {FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS} from '../src/forge-remote-mcp-owner.mjs';
import {bindForgeWorkbenchTabKeyboard,resolveForgeWorkbenchTaskContext} from '../desktop/forge-workbench-panels.mjs';

function fixture(t){
  const store=new Store(':memory:');
  t.after(()=>store.close());
  const context={actorId:'owner',clientId:'gpt-session',
    workspaceSessionId:store.getWorkspaceSession().id};
  const service=new OrchestratorService({store,authorize:({context:caller})=>
    caller===context});
  let i=0;
  const invoke=(operation,input={})=>service.invoke(context,operation,
    ORCHESTRATOR_TOOLS.find(x=>x.operation===operation)?.readOnly?input:{
      requestId:'narration_'+(++i),...input
    });
  return {store,invoke};
}

test('workbench tabs support roving keyboard navigation and wrap around',()=>{
  const ids=['editor','preview','evidence'];
  const buttons=ids.map(()=>{
    const listeners=new Map();
    return {listeners,focused:false,
      addEventListener(type,listener){listeners.set(type,listener);},
      focus(){this.focused=true;}
    };
  });
  const activated=[];
  bindForgeWorkbenchTabKeyboard(ids.map((id,index)=>[id,buttons[index]]),
    id=>activated.push(id));
  const press=(index,key)=>{
    let prevented=false;
    buttons[index].listeners.get('keydown')({key,preventDefault(){prevented=true;}});
    return prevented;
  };
  assert.equal(press(0,'ArrowRight'),true);
  assert.deepEqual(activated,['preview']);
  assert.equal(buttons[1].focused,true);
  assert.equal(press(0,'ArrowLeft'),true,'left arrow wraps to final tab');
  assert.deepEqual(activated,['preview','evidence']);
  assert.equal(buttons[2].focused,true);
  assert.equal(press(2,'Home'),true);
  assert.equal(activated.at(-1),'editor');
  assert.equal(buttons[0].focused,true);
  assert.equal(press(1,'End'),true);
  assert.equal(activated.at(-1),'evidence');
  assert.equal(buttons[2].focused,true);
  assert.equal(press(0,'Escape'),false,'unrelated keys remain available');
  assert.equal(activated.length,4);
});

test('workbench restores only a unique ready work Task when no MCP Task was presented',()=>{
  const task={taskId:'task_ready',kind:'work',localStatus:'ready',title:'Task pronta'};
  const coordinator={taskId:'orchestrator',kind:'orchestrator',localStatus:'ready',title:'Coordenador'};
  const completed={taskId:'task_completed',kind:'work',localStatus:'completed',title:'Task concluída'};
  assert.deepEqual(resolveForgeWorkbenchTaskContext([coordinator,task],null),
    {taskId:'task_ready',title:'Task pronta',inferred:true});
  assert.deepEqual(resolveForgeWorkbenchTaskContext([coordinator,task,completed],null),
    {taskId:'task_ready',title:'Task pronta',inferred:true},
    'completed work and the coordinator do not make the ready Task ambiguous');
  assert.deepEqual(resolveForgeWorkbenchTaskContext([task],task.taskId),
    {taskId:'task_ready',title:'Task pronta',inferred:false},
    'an explicit MCP presentation remains authoritative');
  const other={taskId:'task_other',kind:'work',localStatus:'ready',title:'Outra'};
  assert.deepEqual(resolveForgeWorkbenchTaskContext([task,other],other.taskId),
    {taskId:'task_other',title:'Outra',inferred:false},
    'an explicit MCP Task wins even when another ready Task exists');
  assert.deepEqual(resolveForgeWorkbenchTaskContext([task,other],null),
    {taskId:null,title:null,inferred:false},
  'multiple ready work Tasks remain unselected');
  assert.deepEqual(resolveForgeWorkbenchTaskContext([coordinator,completed],null),
    {taskId:null,title:null,inferred:false},
    'a coordinator or completed Task is not selected as a default');
});

test('GPT work reports are paginated from canonical events without a new store or tool',async t=>{
  const {store,invoke}=fixture(t);
  const a=(await invoke('project_quick_create',{creationNonce:'narration_scope_a'})).result;
  const b=(await invoke('project_quick_create',{creationNonce:'narration_scope_b'})).result;
  const wa=(await invoke('work_create',{projectId:a.projectId,
    orchestratorId:a.orchestratorId,title:'Revisar localização'})).result;
  const wb=(await invoke('work_create',{projectId:b.projectId,
    orchestratorId:b.orchestratorId,title:'Trabalho de outro projeto'})).result;
  const ca=(await invoke('work_claim',{projectId:a.projectId,taskId:wa.taskId,
    action:'acquire',chatLabel:'GPT Web'})).result;
  const cb=(await invoke('work_claim',{projectId:b.projectId,taskId:wb.taskId,
    action:'acquire',chatLabel:'GPT Web'})).result;
  assert.equal(ca.status,'acquired');
  assert.equal(cb.status,'acquired');
  const note='# Correção aplicada\n**Antes:** Salvador, BA\n**Depois:** território verificado\n- Arquivo salvo';
  for(const text of ['Iniciei a análise',note,'4/4 cenários aprovados']){
    await invoke('work_progress',{projectId:a.projectId,taskId:wa.taskId,
      claimToken:ca.claimToken,generation:ca.claim.generation,
      kind:'checkpoint',summary:text});
  }
  await invoke('work_progress',{projectId:b.projectId,taskId:wb.taskId,
    claimToken:cb.claimToken,generation:cb.claim.generation,
    kind:'checkpoint',summary:'SEGREDO_DE_OUTRO_PROJETO'});
  const tool=ORCHESTRATOR_TOOLS.find(t=>t.operation==='project_activity');
  assert.equal(tool.readOnly,true);
  assert.ok(tool.inputSchema.properties.beforeUpdateSeq);
  assert.ok(tool.inputSchema.properties.maxUpdates);
  const page1=await invoke('project_activity',{projectId:a.projectId,maxUpdates:2});
  assert.equal(page1.workUpdates.schema,'forge.work-updates/1');
  assert.equal(page1.workUpdates.entries.length,2);
  assert.equal(page1.workUpdates.hasEarlier,true);
  assert.equal(page1.workUpdates.entries[0].content,'4/4 cenários aprovados');
  assert.equal(page1.workUpdates.entries[1].content,note);
  assert.equal(page1.workUpdates.entries[1].source,'forge_mcp_claimed_work_progress');
  assert.equal(page1.workUpdates.entries[1].isChatGptTranscript,false);
  assert.equal(page1.workUpdates.entries[1].providerReplyVerified,false);
  assert.equal(page1.workUpdates.entries[1].externalEffectVerified,false);
  assert.equal(page1.workUpdates.entries[1].taskTitle,'Revisar localização');
  const before=page1.workUpdates.nextBeforeSeq;
  assert.equal(before,page1.workUpdates.entries[1].seq);
  const page2=await invoke('project_activity',{projectId:a.projectId,
    beforeUpdateSeq:before,maxUpdates:2});
  assert.equal(page2.workUpdates.entries.length,1);
  assert.equal(page2.workUpdates.entries[0].content,'Iniciei a análise');
  assert.equal(page2.workUpdates.hasEarlier,false);
  assert.equal(page2.workUpdates.nextBeforeSeq,null);
  assert.ok(page2.workUpdates.entries[0].seq<before);
  assert.equal(JSON.stringify(page1).includes('SEGREDO_DE_OUTRO_PROJETO'),false);
  assert.equal(JSON.stringify(page2).includes('SEGREDO_DE_OUTRO_PROJETO'),false);
  assert.equal(JSON.stringify(page1).includes(ca.claimToken),false);
  assert.equal(JSON.stringify(page1).includes(cb.claimToken),false);
  const table=store.db.prepare(
    "SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name='forge_work_updates'").get();
  assert.equal(table.n,0,'no duplicate work update table');
  assert.equal(store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
  assert.ok(FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS.length<=FORGE_REMOTE_MCP_MAX_TOOLS);
  assert.equal(FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS.includes('project_activity'),true);
});

test('invalid activity cursors are rejected without exposing other projects',async t=>{
  const {invoke}=fixture(t);
  const project=(await invoke('project_quick_create',{creationNonce:'narration_cursor'})).result;
  for(const value of [0,-1,1.5,'9',NaN]){
    await assert.rejects(invoke('project_activity',{
      projectId:project.projectId,beforeUpdateSeq:value
    }),/forge_activity_cursor_invalid|orchestrator_invalid_input/);
  }
});

test('Forge workbench is one three-column renderer with safe progress and verified preview',()=>{
  const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
  const html=read('../desktop/ui.html');
  const module=read('../desktop/forge-workbench-panels.mjs');
  const viewer=read('../desktop/forge-shared-document-ui.mjs');
  const server=read('../host/host-browser-server.mjs');
  const css=read('../desktop/ui.css');
  for(const id of ['forgeLiveNarrationList','forgeLiveNarrationOlder',
    'fdInspectorEditorTab','fdInspectorPreviewTab','fdInspectorEvidenceTab',
    'workSurfaceFrame','forgeLivePreviewPane','forgeLiveEditorPane','forgeLiveEvidencePane']){
    assert.ok(html.includes('id="'+id+'"'),id);
  }
  assert.ok(html.includes('sandbox=""'));
  assert.match(html,/id="fdInspectorEditorTab"[^>]*tabindex="0"/);
  assert.match(html,/id="fdInspectorPreviewTab"[^>]*tabindex="-1"/);
  assert.match(html,/id="fdInspectorEvidenceTab"[^>]*tabindex="-1"/);
  assert.match(module,/bindForgeWorkbenchTabKeyboard\(tabs,selectPane\)/);
  assert.match(module,/Task única disponível:/);
  assert.match(module,/button\.tabIndex=active\?0:-1/);
  const previewUi=read('../desktop/ui.js');
  assert.match(previewUi,/buildStaticPreviewSource\(file\.content\)/);
  assert.equal((html.match(/id="workSurfaceFrame"/g)||[]).length,1);
  assert.doesNotMatch(html,/id="forgeLivePreviewFrame"/);
  assert.match(module,/presentPreview:\(\)=>selectPane\('preview'\)/);
  assert.match(previewUi,/target\.prepend\(\$\('#workSurfacePreview'\),\$\('#previewStateCard'\)\)/);
  assert.match(previewUi,/forgeSharedDocumentUi\?\.presentPreview\?\.\(\)/);
  assert.match(module,/else if\(nearEnd\)list\.scrollTop=list\.scrollHeight/);
  assert.match(module,/show\(\{historyPage:true\}\)/);
  assert.match(previewUi,/file\?\.projectId!==projectId/);
  assert.match(previewUi,/file\?\.path!=='index\.html'/);
  assert.match(previewUi,/frame\.setAttribute\('sandbox',''\)/);
  assert.match(module,/import \{renderForgeMarkdown\} from '\.\/forge-markdown-view\.mjs'/);
  assert.match(module,/renderForgeMarkdown\(body,entry\.content\)/);
  const markdown=read('../desktop/forge-markdown-view.mjs');
  assert.match(markdown,/createTextNode/);
  assert.doesNotMatch(markdown,/innerHTML\s*=/);
  assert.doesNotMatch(module,/innerHTML\s*=/);
  assert.doesNotMatch(module,/document\.write\(/);
  assert.doesNotMatch(module,/window\.focus\(/);
  assert.match(viewer,/panels\.update\(activityFeed,\{projectId,taskId:presentedTaskId\}\)/);
  assert.ok(module.includes('registro(s) exibidos ·'),
    'activity count describes the bounded visible list, not the project total');
  assert.match(server,/\['\/forge-workbench-panels\.mjs'/);
  assert.match(css,/\.fd-workbench-conversation/);
  assert.match(css,/\.fd-workbench-inspector/);
  const renderer=read('../desktop/orchestrator-ui.mjs');
  assert.match(renderer,/classList\.toggle\('forge-full-height-workspace',live\)/);
  assert.match(renderer,/fd\('fdLiveFollowWrap'\)\.hidden=!live/);
  assert.match(html,/id="fdLiveFollowWrap"[^>]*hidden/);
  assert.equal((html.match(/id="forgeLiveFollow"/g)||[]).length,1);
  assert.ok(html.indexOf('id="fdLiveFollowWrap"')<
    html.indexOf('id="forgeLiveWorkbench"'));
  assert.doesNotMatch(html,/class="fd-workbench-intro"/);
  assert.match(css,/body\.forge-full-height-workspace \.fd-dashboard/);
  assert.match(css,/grid-template-rows:auto minmax\(0,1fr\)/);
  assert.match(css,/body\.forge-full-height-workspace \.fd-workbench-messages/);
  assert.match(css,/\.fd-mcp-presentation \.fd-follow-toggle\[hidden\]\{display:none!important\}/);
});
