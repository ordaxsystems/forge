import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {mountSharedDocumentViewer,describeForgeLiveWork} from '../desktop/forge-shared-document-ui.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const projectId='project_test',taskId='task_test',repository='washingtonmsdj/acheguese';
const file='src/modules/business/company/pages/TerritoryBusinessDetail.tsx';

function element(tag='div',id=''){
  const handlers=new Map();
  const node={tagName:tag.toUpperCase(),id,hidden:false,checked:false,
    value:'',textContent:'',className:'',scrollTop:0,clientHeight:200,scrollHeight:210,
    children:[],closest:()=>null,
    addEventListener(name,cb){handlers.set(name,cb);},
    trigger(name){handlers.get(name)?.();},
    append(...children){node.children.push(...children);},
    replaceChildren(...children){node.children=[...children];if(tag==='select')node.value='';}
  };
  return node;
}

test('Achegue-se has a real live workbench separate from the overview and gated to one edition',()=>{
  const html=read('desktop/ui.html');
  const ui=read('desktop/orchestrator-ui.mjs');
  const source=read('desktop/forge-shared-document-ui.mjs');
  const css=read('desktop/ui.css');
  const launcher=read('scripts/open-edition-ui.ps1');
  assert.ok(html.indexOf('data-fd-view="workbench"')<html.indexOf('data-fd-view="overview"'));
  assert.ok(html.indexOf('id="forgeLiveWorkbench"')<html.indexOf('id="fdKpis"'));
  assert.ok(html.indexOf('id="forgeLiveDocuments"')>html.indexOf('id="forgeLiveWorkbench"'));
  for(const id of ['forgeLiveActivityList','forgeLiveActivityStatus','forgeLiveFollow',
      'forgeLiveDocumentText'])assert.match(html,new RegExp('id="'+id+'"'));
  assert.match(ui,/dedicatedScope\?\.editionId==='acheguese'/);
  assert.match(ui,/fdView=dedicatedScope\?\.editionId==='acheguese'\?'workbench':'overview'/);
  assert.match(ui,/forge:document:edited/);
  assert.match(css,/@media\(min-width:621px\) and \(max-width:820px\)\{[\s\S]*?body\.forge-dedicated-dashboard\.orchestrator-focus \.app-shell\{[\s\S]*?grid-template-columns:205px minmax\(0,1fr\)!important;[\s\S]*?grid-template-rows:minmax\(0,1fr\);[\s\S]*?body\.forge-dedicated-dashboard\.orchestrator-focus \.chat-column\{[\s\S]*?grid-column:2;grid-row:1;/);
  assert.match(css,/@media\(max-width:620px\)\{\s*body\.forge-dedicated-dashboard \.app-shell,body\.forge-dedicated-dashboard\.orchestrator-focus \.app-shell\{\s*display:flex!important;flex-direction:column\}[\s\S]*?\.fd-nav\{flex-direction:row;overflow:auto;white-space:nowrap\}/);
  assert.match(css,/@media\(max-width:1100px\)\{[\s\S]*?body\.forge-full-height-workspace \.fd-workbench-columns\{[^}]*flex:0 0 auto;display:flex;flex-direction:column;align-items:stretch;[^}]*min-height:0;/);
  assert.match(css,/@media\(max-width:1100px\)\{[\s\S]*?body\.forge-full-height-workspace \.fd-workbench-inspector\{order:0\}[\s\S]*?body\.forge-full-height-workspace \.fd-workbench-conversation\{order:1\}/);
  assert.match(css,/@media\(max-width:1100px\)\{[\s\S]*?body\.forge-full-height-workspace \.fd-workbench-messages\{\s*min-height:180px;max-height:34vh;/);
  assert.match(source,/repository_document_events/);
  assert.match(source,/project_administrator_snapshot/);
  assert.doesNotMatch(source,/repository_file_write|process_start|\.click\(/);
  assert.match(launcher,/forge_edition_multiple_ui_instances_detected/);
  assert.match(launcher,/FORGE_EDITION_UI_REUSED/);
  assert.match(launcher,/forge_edition_stale_ui_close_rejected/);
  assert.match(launcher,/forge_edition_stale_ui_close_unconfirmed/);
  assert.match(launcher,/FORGE_EDITION_STALE_UI_WINDOW_CLOSED/);
  assert.match(launcher,/\$unquoted\.Contains\('--app=http:\/\/127\.0\.0\.1:'\)/);
  assert.match(launcher,/\$editionAppPath = if \(\$Edition -eq 'acheguese'\) \{ '\/studio' \} else \{ '\/' \}/);
  assert.match(launcher,/\$expectedAppArg = '--app=' \+ \$origin \+ \$editionAppPath/);
  assert.match(launcher,/\$arguments = \@\('--app=' \+ \$origin \+ \$editionAppPath/);
  assert.ok(launcher.indexOf('$previousForeground = [ForgeEditionWindow]::GetForegroundWindow()')<
    launcher.indexOf('$editionBrowsers = @('), 'NoFocus captures the user window before checking for a dedicated app');
  assert.match(launcher,/if \(\$NoFocus\.IsPresent -and \$previousForeground -ne \[IntPtr\]::Zero\)/);
  assert.ok(launcher.indexOf('CloseMainWindow()')<
    launcher.lastIndexOf('Start-Process -FilePath $chromeExecutable'));
  assert.ok(launcher.indexOf('if ($editionBrowsers.Count -eq 1)')<
    launcher.lastIndexOf('Start-Process -FilePath $chromeExecutable'));
});

test('live workbench renders actual SQLite edit batches and never fabricates a filesystem effect',async()=>{
  const ids=['forgeLiveDocuments','forgeLiveWorkbench','forgeLiveDocumentSelect',
    'forgeLiveDocumentText','forgeLiveDocumentStatus','forgeLiveDocumentEvidence',
    'forgeLiveActivityList','forgeLiveActivityStatus','forgeLiveFollow'];
  const nodes=new Map(ids.map(id=>[id,element(id.includes('Select')?'select':'div',id)]));
  nodes.get('forgeLiveWorkbench').hidden=false;
  nodes.get('forgeLiveDocuments').hidden=true;
  nodes.get('forgeLiveFollow').checked=true;
  let revision=0,content='foto inicial';
  const seen=[];
  const commands=[];
  const baseTime='2026-11-23T15:00:00.000Z';
  const events=[{revision:0,operation:'opened',updatedAt:baseTime}];
  const processes=[];
  const operations={
    repository_document_list:()=>({schema:'forge.shared-document-list/1',projectId,
      documents:[{taskId,repository,path:file,revision,savedRevision:0,
        dirty:revision!==0,updatedAt:baseTime}]}),
    repository_document_snapshot:()=>({schema:'forge.shared-document/1',projectId,
      taskId,repository,path:file,revision,savedRevision:0,
      dirty:revision!==0,content,baseSha256:'a'.repeat(64)}),
    repository_document_events:()=>({schema:'forge.shared-document-events/1',events}),
    project_administrator_snapshot:()=>({schema:'ordax.forge.project-administrator/1',
      project:{id:projectId},recentRepositoryProcesses:processes})
  };
  const prior={document:Object.getOwnPropertyDescriptor(globalThis,'document'),
    setInterval:Object.getOwnPropertyDescriptor(globalThis,'setInterval'),
    CustomEvent:Object.getOwnPropertyDescriptor(globalThis,'CustomEvent')};
  const doc={hidden:false,getElementById:id=>nodes.get(id)||null,
    createElement:tag=>element(tag),addEventListener:()=>{},
    dispatchEvent:event=>{seen.push(event);return true;}};
  Object.defineProperty(globalThis,'document',{configurable:true,value:doc});
  Object.defineProperty(globalThis,'setInterval',{configurable:true,value:()=>1});
  Object.defineProperty(globalThis,'CustomEvent',{configurable:true,
    value:class{constructor(type,{detail}={}){this.type=type;this.detail=detail;}}});
  try{
    const api={orchestratorInvoke:async(name,input)=>{
      commands.push([name,input]);return operations[name]?.(input);
    },onOrchestratorChanged:()=>()=>{}};
    const view=mountSharedDocumentViewer({api,getProjectId:()=>projectId});
    await view.refresh();
    assert.equal(nodes.get('forgeLiveDocuments').hidden,false);
    assert.equal(nodes.get('forgeLiveDocumentText').value,'foto inicial');
    assert.equal(seen.length,0,'initial hydration must not claim an active GPT edit');
    revision=1;content='foto inicial, nova legenda';
    events.push({revision:1,operation:'splice',start:12,end:12,
      text:', nova legenda',updatedAt:'2026-11-23T15:00:05.000Z'});
    await view.refresh();
    assert.equal(nodes.get('forgeLiveDocumentText').value,'foto inicial, nova legenda');
    assert.match(nodes.get('forgeLiveDocumentStatus').textContent,/NÃO SALVO/);
    const timeline=JSON.stringify(nodes.get('forgeLiveActivityList').children
      .map(x=>({title:x.children[0]?.textContent,desc:x.children[2]?.textContent,
        excerpt:x.children[3]?.textContent})));
    assert.match(timeline,/Lote aplicado · revisão 1/);
    assert.match(timeline,/nova legenda/);
    assert.deepEqual(seen.map(x=>x.type),['forge:document:edited']);
    assert.equal(seen[0].detail.projectId,projectId);
    assert.equal(commands.some(([name])=>name==='repository_file_write'),false);
    // A real Owner process timeout must be visible even with all drafts saved.
    processes.unshift({
      processId:'process_timeout_fixture',state:'timed_out',reason:'timeout',
      exitCode:1,repository,taskId,startedAt:'2026-11-23T15:01:00.000Z',
      endedAt:'2026-11-23T15:04:00.000Z'
    });
    await view.refresh();
    assert.match(nodes.get('forgeLiveActivityStatus').textContent,
      /Último processo: tempo limite excedido/);
    assert.match(JSON.stringify(nodes.get('forgeLiveActivityList').children
      .map(row=>row.children.map(child=>child.textContent))),/Processo interrompido · tempo limite/);
    processes[0].state='running';
    processes[0].exitCode=null;
    processes[0].endedAt=null;
    await view.refresh();
    assert.match(nodes.get('forgeLiveActivityStatus').textContent,/1 processo\(s\) MCP em execução/);

  }finally{
    for(const [key,descriptor] of Object.entries(prior)){
      if(descriptor)Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    }
  }
});

test('Task presentation survives initial hydration and manual file pinning',async t=>{
  const ids=['forgeLiveDocuments','forgeLiveWorkbench','forgeLiveDocumentSelect','forgeLiveDocumentText',
    'forgeLiveDocumentStatus','forgeLiveDocumentEvidence','forgeLiveActivityList','forgeLiveActivityStatus','forgeLiveFollow',
    'forgeLiveTaskContext','forgeLiveDocumentScope','forgeLiveNarrationList','forgeLiveNarrationStatus','forgeLiveNarrationOlder','forgeLiveUserNoteForm','forgeLiveUserNoteText','forgeLiveUserNoteStatus','forgeLiveUserNoteSend',
    'fdInspectorEditorTab','forgeLiveEditorPane','fdInspectorPreviewTab','forgeLivePreviewPane','fdInspectorEvidenceTab','forgeLiveEvidencePane'];
  const nodes=new Map(ids.map(id=>[id,element(id.includes('Select')?'select':'div',id)]));
  const get=id=>nodes.get(id);
  const patch=node=>Object.assign(node,{classList:{toggle(){}},setAttribute(){},querySelectorAll(){return []},focus(){},dataset:{}});
  for(const node of nodes.values())patch(node);
  get('forgeLiveFollow').checked=true;
  const taskB='task_other',fileB='src/Other.tsx';
  const rows=[{taskId,repository,path:file,revision:0,savedRevision:0,dirty:false,updatedAt:'2026-11-23T15:00:00Z'},
    {taskId:taskB,repository,path:fileB,revision:0,savedRevision:0,dirty:false,updatedAt:'2026-11-23T15:01:00Z'}];
  const handlers=new Map();
  const prior={document:Object.getOwnPropertyDescriptor(globalThis,'document'),setInterval:Object.getOwnPropertyDescriptor(globalThis,'setInterval')};
  t.after(()=>{for(const [k,d] of Object.entries(prior)){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}});
  Object.defineProperty(globalThis,'document',{configurable:true,value:{hidden:false,getElementById:get,createElement:tag=>patch(element(tag)),createTextNode:x=>x,
    addEventListener:(name,cb)=>handlers.set(name,cb),dispatchEvent:()=>true}});
  Object.defineProperty(globalThis,'setInterval',{configurable:true,value:()=>1});
  const api={forgeUserNoteCreate:async()=>{throw Error('not submitted')},orchestratorInvoke:async(name,input)=>{
    if(name==='repository_document_list')return {schema:'forge.shared-document-list/1',projectId,documents:[...rows]};
    if(name==='repository_document_snapshot')return {schema:'forge.shared-document/1',projectId,...rows.find(r=>r.taskId===input.taskId),content:input.path,baseSha256:'a'.repeat(64)};
    if(name==='repository_document_events')return {events:[]};
    if(name==='project_administrator_snapshot')return {schema:'ordax.forge.project-administrator/1',project:{id:projectId},recentRepositoryProcesses:[]};
    if(name==='project_activity')return {schema:'ordax.forge.project-activity/1',project:{id:projectId},workUpdates:{schema:'forge.work-updates/1',projectId,entries:[],hasEarlier:false},userNoteInbox:{schema:'forge.user-note-inbox/1',projectId,pendingCount:0}};
  }};
  const view=mountSharedDocumentViewer({api,getProjectId:()=>projectId,onPreviewChange(){}});
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  const present=id=>handlers.get('forge:presentation:task')({detail:{projectId,taskId:id}});
  const stage=id=>view.stageCanvasSelection({projectId,taskId:id,selection:{path:'/ba/salvador',tag:'h1',source:'src/Example.tsx',line:1}});
  present(taskId);await settle();
  assert.equal(get('forgeLiveDocumentText').value,file);
  assert.equal(stage(taskId),true);assert.equal(stage(taskB),false);
  const note=get('forgeLiveUserNoteText').value;
  get('forgeLiveDocumentSelect').value=JSON.stringify([taskB,repository,fileB]);
  get('forgeLiveDocumentSelect').trigger('change');await settle();
  assert.equal(get('forgeLiveDocumentText').value,fileB);
  assert.equal(get('forgeLiveUserNoteText').value,note);
  assert.equal(get('forgeLiveDocumentScope').hidden,false);
  assert.match(get('forgeLiveDocumentScope').textContent,/outra Task/);
  assert.match(get('forgeLiveTaskContext').textContent,new RegExp(taskId));
  assert.equal(get('forgeLiveFollow').checked,false);
  assert.equal(stage(taskB),false);assert.equal(stage(taskId),true);
  present(taskB);await settle();
  assert.equal(get('forgeLiveDocumentScope').hidden,true);
  assert.match(get('forgeLiveTaskContext').textContent,/task_other/);
  assert.equal(get('forgeLiveDocumentText').value,fileB);
  assert.equal(get('forgeLiveUserNoteText').value,'');
  assert.equal(stage(taskId),false);assert.equal(stage(taskB),true);
  get('forgeLiveFollow').checked=true;get('forgeLiveFollow').trigger('change');await settle();
  assert.equal(get('forgeLiveDocumentText').value,fileB);
  assert.equal(stage(taskB),true);
  present(null);await settle();assert.equal(stage(taskB),false);assert.equal(stage(taskId),false);
});

test('edition launcher distinguishes an existing booting Core from a missing Core',()=>{
  const source=read('scripts/open-edition-ui.ps1');
  assert.match(source,/\$nodeCommands = @\(Get-Command node\.exe -CommandType Application -ErrorAction Stop\)/);
  assert.match(source,/\$nodeExecutable = \[string\]\$nodeCommands\[0\]\.Source/);
  assert.match(source,/function Get-ForgeEditionHostProcesses/);
  assert.match(source,/\$pending = @\(Get-ForgeEditionHostProcesses\)/);
  assert.match(source,/if \(\$pending\.Count -eq 0\) \{[\s\S]*?\$started = Start-Process -FilePath \$nodeExecutable[^\n]*-WindowStyle Hidden/);
  assert.match(source,/\$started\.HasExited/);
  assert.match(source,/forge_edition_host_start_exited:/);
  assert.match(source,/\$nodes\.Count -gt 1/);
  assert.ok(source.includes('scripts/start-host.mjs'));
  assert.ok(source.includes('-WorkingDirectory $productRoot'));
  assert.equal(source.includes('product/scripts/start-host.mjs'),false);
});

test('edition launcher requires independent native consent for each repository grant',()=>{
  const source=read('scripts/open-edition-ui.ps1');
  assert.match(source,/\[switch\]\$AuthorizeRepositoryRead/);
  assert.match(source,/System\.Windows\.Forms\.FolderBrowserDialog/);
  assert.match(source,/Consentimento Owner · Forge MCP/);
  assert.match(source,/forge_edition_owner_read_requires_host_stopped/);
  assert.match(source,/forge_edition_owner_read_requires_host_start/);
  assert.match(source,/FORGE_EDITION_OWNER_READ_CANCELLED/);
  assert.match(source,/primaryRepository \+ \$lineBreak/);
  assert.match(source,/'Pasta: ' \+ \$RepositoryRoot/);
  assert.match(source,/--forge-edition-repository-read-approve/);
  assert.match(source,/--forge-edition-repository-root="' \+ \$RepositoryRoot/);
  assert.match(source,/\[switch\]\$ApproveRepositoryWrite/);
  assert.match(source,/\[switch\]\$ApproveRepositoryProcess/);
  assert.match(source,/Autorizar escrita de arquivos pelo Forge MCP neste checkout/);
  assert.match(source,/Autorizar execução de processos pelo Forge MCP neste checkout/);
  assert.match(source,/Esta autorização não permite escrita nem execução de processos/);
  assert.match(source,/if \(\$ApproveRepositoryWrite\.IsPresent\) \{\s*\$argv \+= '--forge-edition-repository-write-approve'/);
  assert.match(source,/if \(\$ApproveRepositoryProcess\.IsPresent\) \{\s*\$argv \+= '--forge-edition-repository-process-approve'/);
  assert.ok(source.indexOf('forge_edition_owner_read_requires_host_stopped')<
    source.lastIndexOf('Start-Process -FilePath $nodeExecutable'));
});


test('live work summary scopes Task records and distinguishes claims, historical receipts and blockers',()=>{
  const feed={schema:'ordax.forge.project-activity/1',project:{id:projectId},tasks:[
    {taskId,kind:'work',title:'Selected task',claim:{state:'released'}},
    {taskId:'other',kind:'work',title:'Other task',claim:{state:'occupied'}}],
    workUpdates:{entries:[{taskId:'other',kind:'result',content:'OTHER'},{taskId,kind:'blocked',content:'Awaiting evidence'}]}};
  const admin={schema:'ordax.forge.project-administrator/1',project:{id:projectId},totals:{unresolvedCommands:1},
    recentFileWriteReceipts:[{historicalReadbackVerified:true,artifact:{path:'src/file.js',sha256:'a'.repeat(64)}},{historicalReadbackVerified:false,artifact:{path:'fake',sha256:'b'.repeat(64)}}],
    recentRepositoryProcesses:[{taskId:'other'},{taskId}]};
  const documents=[{taskId,dirty:true},{taskId:'other',dirty:false}];
  const result=describeForgeLiveWork({projectId,taskId,feed,admin,documents});
  assert.match(result.status,/liberada/);assert.match(result.checkpoint,/Impedimento informado: Awaiting evidence/);
  assert.doesNotMatch(JSON.stringify(result),/OTHER|fake/);assert.match(result.documents,/1 documento.*1 não salvo/);
  assert.match(result.evidence,/1 recibo.*1 escrita.*1 processo/);
  assert.match(result.note,/não atribuídos/);
  assert.match(describeForgeLiveWork({projectId,feed,admin,documents}).status,/reservada.*não atestada/);
  assert.match(describeForgeLiveWork({projectId,taskId:'unknown',feed,admin,documents}).scope,/não confirmada/);
  assert.match(describeForgeLiveWork({projectId:'foreign',feed,admin,documents}).status,/indisponível/);
});


test('live work uses the existing scoped DAG and never infers completion from a checkpoint',()=>{
 const feed={schema:'ordax.forge.project-activity/1',project:{id:projectId},tasks:[{kind:'work',taskId,title:'Current'},{kind:'work',taskId:'dependency',title:'Prerequisite'}],workUpdates:{entries:[{taskId,kind:'result',content:'Done per GPT'}]}};
 const admin={schema:'ordax.forge.project-administrator/1',project:{id:projectId,objective:'Canonical objective'},works:[{taskId,completionVerified:false}]};
 const plan={projectId,workCount:2,workers:[{taskId,state:'pending',dependsOn:['dependency']},{taskId:'dependency',state:'succeeded',dependsOn:[]}],waiting:[taskId],candidates:[],blocked:[]};
 const a=describeForgeLiveWork({projectId,taskId,feed,admin,plan});
 assert.equal(a.objective,'Canonical objective');assert.equal(a.result,'Sem aceitação comprovada');
 assert.equal(a.planRows[0].title,'Current');assert.deepEqual(a.planRows[0].dependencies,['Prerequisite']);
 assert.equal(a.planRows[0].next,'Aguardando dependências');assert.equal(a.planRows[1].state,'Aceitação comprovada');
 assert.equal(describeForgeLiveWork({projectId,taskId,feed,admin,plan:{...plan,projectId:'foreign'}}).planRows.length,0);
 assert.match(describeForgeLiveWork({projectId,taskId,feed,admin,plan:{...plan,projectId:'foreign'}}).planStatus,/não consultado/);
 assert.match(read('desktop/ui.js'),/getWorkPlan:.*orchestrationUi/);
 assert.match(read('desktop/orchestrator-ui.mjs'),/getWorkPlan:.*observedWorkPlan/);
});
