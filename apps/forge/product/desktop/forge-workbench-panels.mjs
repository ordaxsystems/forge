// One project event feed over the canonical Forge SQLite Store. The only
// local input is an authenticated UI note; it never sends GPT or edits files.
import {renderForgeMarkdown} from './forge-markdown-view.mjs';

export function bindForgeWorkbenchTabKeyboard(tabs,onActivate){
  if(!Array.isArray(tabs)||typeof onActivate!=='function'||!tabs.length)return;
  for(let index=0;index<tabs.length;index++){
    const [id,button]=tabs[index]??[];
    if(typeof id!=='string'||typeof button?.addEventListener!=='function')continue;
    button.addEventListener('keydown',event=>{
      let targetIndex;
      switch(event.key){
        case 'ArrowRight':targetIndex=(index+1)%tabs.length;break;
        case 'ArrowLeft':targetIndex=(index-1+tabs.length)%tabs.length;break;
        case 'Home':targetIndex=0;break;
        case 'End':targetIndex=tabs.length-1;break;
        default:return;
      }
      const target=tabs[targetIndex];
      if(!target)return;
      event.preventDefault();
      void onActivate(target[0]);
      target[1]?.focus?.();
    });
  }
}

export function resolveForgeWorkbenchTaskContext(tasks,requestedTaskId=null){
  if(typeof requestedTaskId==='string'&&requestedTaskId.trim()){
    const task=Array.isArray(tasks)?tasks.find(item=>item?.taskId===requestedTaskId):null;
    return {taskId:requestedTaskId,title:task?.title??null,inferred:false};
  }
  const ready=Array.isArray(tasks)?tasks.filter(task=>task?.kind==='work'&&
    task.localStatus==='ready'&&typeof task.taskId==='string'&&task.taskId.trim()):[];
  if(ready.length!==1)return {taskId:null,title:null,inferred:false};
  return {taskId:ready[0].taskId,title:ready[0].title??null,inferred:true};
}

export function mountForgeWorkbenchPanels({api,getProjectId,onPreviewChange}={}){
  const el=id=>document.getElementById(id);
  const list=el('forgeLiveNarrationList'),status=el('forgeLiveNarrationStatus');
  const older=el('forgeLiveNarrationOlder'),taskContext=el('forgeLiveTaskContext');
  const noteForm=el('forgeLiveUserNoteForm'),noteText=el('forgeLiveUserNoteText');
  const noteStatus=el('forgeLiveUserNoteStatus'),noteSend=el('forgeLiveUserNoteSend');
  const tabs=[
    ['editor',el('fdInspectorEditorTab'),el('forgeLiveEditorPane')],
    ['preview',el('fdInspectorPreviewTab'),el('forgeLivePreviewPane')],
    ['evidence',el('fdInspectorEvidenceTab'),el('forgeLiveEvidencePane')]
  ];
  if(!list||!status||!older||typeof onPreviewChange!=='function'||
    !noteForm||!noteText||!noteStatus||!noteSend||
    tabs.some(([,button,panel])=>!button||!panel)||
    typeof api?.orchestratorInvoke!=='function'||typeof getProjectId!=='function')
    return {update:()=>{},reset:()=>{},presentPreview:()=>{}};

  const columns=el('forgeLiveWorkbench')?.querySelector?.('.fd-workbench-columns');
  const width=el('forgeCanvasWidth'),widthValue=el('forgeCanvasWidthValue'),focus=el('forgeCanvasFocus');
  if(columns&&width&&widthValue&&focus){
    width.addEventListener('input',()=>{const value=Math.max(45,Math.min(68,Number(width.value)||60));columns.style.setProperty('--forge-canvas-width',value+'%');widthValue.textContent=value+'%';});
    focus.addEventListener('click',()=>{const active=focus.getAttribute('aria-pressed')!=='true';columns.classList.toggle('canvas-focus',active);focus.setAttribute('aria-pressed',String(active));focus.textContent=active?'Restaurar':'Expandir';width.disabled=active;});
  }
  let project=null,previous=[],cursor=null,selectedTask=null,historyLoaded=false;
  const reportExpansion=new Map();
  let recent=[],loading=false,selectedPane='editor';
  let pendingCount=0,contextVerified=false,taskTitle=null,taskContextInferred=false;
  // Ephemeral input belongs to the exact project/Task, never to the visible pane.
  const drafts=new Map();
  let draft=null;
  function selectDraft(projectId,taskId){
    if(draft)draft.content=noteText.value;
    if(!projectId||!taskId){draft=null;noteText.value='';noteText.disabled=true;return;}
    const key=JSON.stringify([projectId,taskId]);
    if(!drafts.has(key))drafts.set(key,{content:'',busy:false,uncertain:false,message:null});
    draft=drafts.get(key);noteText.value=draft.content;
  }
  function renderDraft(){
    const available=typeof api.forgeUserNoteCreate==='function';
    noteText.disabled=!contextVerified||!draft||draft.busy||draft.uncertain;
    noteSend.disabled=!contextVerified||!draft||draft.busy||draft.uncertain||!available;
    if(taskContext)taskContext.textContent=!contextVerified?'Contexto da Task não confirmado':selectedTask?(taskContextInferred?'Task única disponível: ':'Task: ')+(taskTitle||selectedTask):'Nenhuma Task selecionada';
    noteStatus.textContent=!contextVerified?'Contexto da Task não confirmado. Aguardando sincronização.':!draft?'Selecione uma Task para registrar uma solicitação.':
      !available?'Entrada indisponível neste Host.':draft.message??
      (pendingCount?pendingCount+' solicitação(ões) ainda aguardam resposta vinculada. ':'Nenhuma solicitação pendente. ')+'Registro na Task, sem envio automático.';
  }
  noteText.addEventListener('input',()=>{if(draft&&!draft.busy&&!draft.uncertain){draft.content=noteText.value;draft.message=null;renderDraft();}});
  const time=value=>{
    const date=new Date(value||0);
    return Number.isFinite(date.getTime())
      ?date.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'';
  };
  function reset(){
    project=null;previous=[];recent=[];cursor=null;selectedTask=null;historyLoaded=false;pendingCount=0;contextVerified=false;taskTitle=null;taskContextInferred=false;
    list.replaceChildren();reportExpansion.clear();status.textContent='Aguardando registros da Task';
    older.hidden=true;
    selectDraft(null,null);renderDraft();
  }
  // Owner-local Forge MCP action: the Forge is the pen, so every command,
  // read, edit and Git query appears here with its real output.
  const OWNER_ACTION_LABEL={
    repository_process_start:'Terminal · comando',repository_process_logs:'Terminal · saída',
    repository_process_status:'Terminal · estado',repository_process_list:'Terminal · processos',
    repository_process_stop:'Terminal · parado',repository_file_read:'Leitura',
    repository_files_list:'Pasta',repository_inspect:'Repositório',
    repository_git_status:'Git status',repository_git_diff:'Git diff',
    repository_git_log:'Git log',repository_git_branches:'Git branches',
    repository_document_open:'Arquivo aberto',repository_document_apply:'Edição',
    repository_document_save:'Arquivo salvo',work_claim:'Claim da Task',
    work_memory_set:'Memória',work_accept:'Aceite',status:'Status do Forge'
  };
  function renderOwnerAction(entry,isLatest){
    const li=document.createElement('li');li.className='fd-workbench-message fd-owner-action';
    li.dataset.author='owner';li.dataset.outcome=/^(failed|rejected|uncertain)$/.test(entry.outcome)?'failed':'ok';
    if(isLatest)li.dataset.latest='true';
    const head=document.createElement('div');head.className='fd-workbench-message-head';
    const actor=document.createElement('strong');
    actor.textContent=OWNER_ACTION_LABEL[entry.operation]||entry.operation;
    const label=document.createElement('small');
    label.textContent=(entry.target?entry.target+' · ':'')+(entry.outcome||'ok')+
      ' · executado pelo Forge'+(entry.ingress==='remote_gateway'?' · via GPT':' · via agente local');
    const stamp=document.createElement('time');stamp.textContent=time(entry.createdAt);
    head.append(actor,label,stamp);
    const pre=document.createElement('pre');pre.className='fd-owner-action-output';
    pre.textContent=entry.content;
    li.append(head);
    if(entry.content.length>320||entry.content.split('\n').length>8){
      const detail=document.createElement('details'),summary=document.createElement('summary');
      summary.textContent=isLatest?'Recolher saída':'Ver saída ('+entry.content.split('\n').length+' linha(s))';
      detail.open=isLatest;
      detail.addEventListener('toggle',()=>{summary.textContent=detail.open?'Recolher saída':'Ver saída';});
      detail.append(summary,pre);li.append(detail);
    }else li.append(pre);
    return li;
  }
  function show({historyPage=false}={}){
    // Follow fresh GPT/MCP updates only while the reader was at the end.
    // Older-page insertion preserves the current reading position instead.
    const previousHeight=list.scrollHeight,previousTop=list.scrollTop;
    const nearEnd=list.children.length===0||
      previousHeight-previousTop-list.clientHeight<68;
    list.replaceChildren();
    const ordered=[...new Map([...previous,...recent].map(x=>[x.seq,x])).values()]
      .filter(x=>!selectedTask||x.taskId===selectedTask)
      .sort((a,b)=>a.seq-b.seq);
    const latest=ordered.findLast(entry=>entry.source==='forge_mcp_claimed_work_progress');
    const lastAction=ordered.findLast(entry=>entry.source==='forge_owner_local_mcp');
    for(const entry of ordered){
      if(!Number.isSafeInteger(entry.seq)||entry.seq<1||
        typeof entry.content!=='string'||entry.content.length>2000||
        !['forge_mcp_claimed_work_progress','forge_local_user_note','forge_owner_local_mcp'].includes(entry.source)||
        entry.providerReplyVerified!==false||
        entry.externalEffectVerified!==false)continue;
      if(entry.source==='forge_owner_local_mcp'){list.append(renderOwnerAction(entry,entry===lastAction));continue;}
      const li=document.createElement('li');li.className='fd-workbench-message';
      const head=document.createElement('div');head.className='fd-workbench-message-head';
      const actor=document.createElement('strong');
      const userNote=entry.source==='forge_local_user_note';
      li.dataset.author=userNote?'user':'gpt';
      actor.textContent=userNote?'Você':'Agente · Forge MCP';
      if(entry===latest)li.dataset.latest='true';
      const label=document.createElement('small');label.textContent=userNote
        ?(entry.replyState==='answered'
          ?'Resposta vinculada pelo Forge MCP · sem envio automático'
          :'Aguardando resposta vinculada · sem envio automático')
        :(entry.replyToSeq
          ?'Resposta vinculada à solicitação #'+entry.replyToSeq
          :(entry.kind==='result'?'Resultado declarado':
            entry.kind==='checkpoint'?'Checkpoint':
            entry.kind==='blocked'?'Bloqueio relatado':'Progresso'))+
          ' · relato, não recibo';
      const stamp=document.createElement('time');stamp.textContent=time(entry.createdAt);
      head.append(actor,label,stamp);
      const body=document.createElement('div');body.className='fd-workbench-markdown';
      renderForgeMarkdown(body,entry.content);
      li.append(head);
      if(!userNote&&entry.kind==='checkpoint'&&entry.content.length>180){
        const detail=document.createElement('details'),summary=document.createElement('summary');
        const first=entry.content.split(/\r?\n/).find(line=>line.trim())||'Checkpoint';
        const collapsed=first.length>140?first.slice(0,137)+'…':first;
        const reportKey=JSON.stringify([project,entry.seq]);
        const initialOpen=reportExpansion.get(reportKey)??entry===latest;
        detail.open=initialOpen;
        const updateSummary=()=>{summary.textContent=detail.open?'Recolher relato':collapsed;};
        updateSummary();
        detail.addEventListener('toggle',()=>{updateSummary();if(detail.open!==initialOpen||reportExpansion.has(reportKey))reportExpansion.set(reportKey,detail.open);});
        detail.append(summary,body);li.append(detail);
      }else li.append(body);
      list.append(li);
    }
    if(!list.children.length){
      const empty=document.createElement('li');empty.className='fd-workbench-empty';
      empty.textContent='Nenhuma atividade nesta Task ainda. Cada comando, leitura, edição e relato feito pelo Forge MCP aparece aqui.';
      list.append(empty);
    }
    status.textContent=(list.querySelectorAll('.fd-workbench-message').length)+
      ' registro(s) exibidos · '+(pendingCount
        ?pendingCount+' solicitação(ões) aguardando resposta vinculada no projeto'
        :'nenhuma solicitação pendente no projeto');
    older.hidden=cursor===null;
    if(historyPage)list.scrollTop=previousTop+Math.max(0,list.scrollHeight-previousHeight);
    else if(nearEnd)list.scrollTop=list.scrollHeight;
  }
  function update(feed,{projectId,taskId=null}={}){
    if(!projectId||feed?.schema!=='ordax.forge.project-activity/1'||
      feed.project?.id!==projectId||feed.workUpdates?.schema!=='forge.work-updates/1'||
      feed.workUpdates.projectId!==projectId||!Array.isArray(feed.workUpdates.entries)){
      contextVerified=false;renderDraft();status.textContent='Relatos não verificados';return;
    }
    const inbox=feed.userNoteInbox;
    if(inbox?.schema!=='forge.user-note-inbox/1'||inbox.projectId!==projectId||
      !Number.isSafeInteger(inbox.pendingCount)||inbox.pendingCount<0){
      contextVerified=false;renderDraft();status.textContent='Estado das solicitações não verificado';return;
    }
    if(project!==projectId){reset();project=projectId;}
    pendingCount=inbox.pendingCount;
    contextVerified=true;
    const taskContext=resolveForgeWorkbenchTaskContext(feed.tasks,taskId);
    const selectedTaskId=taskContext.taskId;
    taskTitle=typeof taskContext.title==='string'&&taskContext.title.trim()?taskContext.title.slice(0,180):null;
    taskContextInferred=taskContext.inferred;
    if(selectedTask!==selectedTaskId||!draft){selectedTask=selectedTaskId;selectDraft(projectId,selectedTaskId);}
    renderDraft();
    const nextRecent=feed.workUpdates.entries;
    if(historyLoaded&&recent.length&&nextRecent.length){
      const nextOldest=Math.min(...nextRecent.map(entry=>entry.seq).filter(Number.isSafeInteger));
      if(Number.isSafeInteger(nextOldest)){
        const slipped=recent.filter(entry=>Number.isSafeInteger(entry.seq)&&entry.seq<nextOldest);
        if(slipped.length)previous=[...new Map([...previous,...slipped].map(entry=>[entry.seq,entry])).values()];
      }
    }
    recent=nextRecent;
    if(!previous.length)cursor=feed.workUpdates.hasEarlier?
      feed.workUpdates.nextBeforeSeq:null;
    show();
  }
  noteForm.addEventListener('submit',async event=>{
    event.preventDefault();
    if(!contextVerified||!draft||draft.busy||draft.uncertain||!project||!selectedTask||
      getProjectId()!==project||typeof api.forgeUserNoteCreate!=='function')return;
    const content=noteText.value,state=draft;
    if(typeof content!=='string'||content.includes('\0')||!content.trim()||content.length>2000){
      state.message='Informe uma solicitação válida de até 2.000 caracteres.';renderDraft();return;
    }
    const scope=project,taskId=selectedTask;
    const requestId='forge_ui_'+crypto.randomUUID();
    state.content=content;state.busy=true;state.message='Registrando solicitação na Task...';renderDraft();
    try{
      const receipt=await api.forgeUserNoteCreate({projectId:scope,taskId,requestId,content});
      if(receipt?.status!=='succeeded'||receipt.result?.recorded!==true||
        receipt.result.projectId!==scope||receipt.result.taskId!==taskId||
        receipt.result.source!=='forge_local_user_note'||!Number.isSafeInteger(receipt.result.seq))
        throw Error('forge_user_note_receipt_unverified');
      state.content='';
      if(draft===state)noteText.value='';
      state.message='Registrado na Task. O GPT poderá ler pelo Forge MCP; ainda não foi notificado automaticamente.';
      try{
        const feed=await api.orchestratorInvoke('project_activity',{projectId:scope,maxUpdates:80});
        if(draft===state&&project===scope&&getProjectId()===scope&&selectedTask===taskId)
          update(feed,{projectId:scope,taskId});
      }catch{/* Receipt already confirmed. */}
    }catch{
      state.uncertain=true;
      state.message='Resultado da gravação não confirmado. Consulte a Task antes de tentar enviar novamente.';
    }finally{
      state.busy=false;
      if(draft===state)renderDraft();
    }
  });
  older.addEventListener('click',async()=>{
    if(loading||cursor===null||!project)return;
    // Once the reader expands history, retain the trailing edge of the old
    // recent page when fresh updates shift the bounded window forward.
    historyLoaded=true;
    loading=true;older.disabled=true;
    const scope=project,at=cursor;
    try{
      const feed=await api.orchestratorInvoke('project_activity',{
        projectId:scope,beforeUpdateSeq:at,maxUpdates:80
      });
      if(getProjectId()!==scope||project!==scope)return;
      const page=feed?.workUpdates;
      if(feed?.project?.id!==scope||page?.schema!=='forge.work-updates/1'||
        page.projectId!==scope||!Array.isArray(page.entries)||
        page.entries.some(x=>!Number.isSafeInteger(x.seq)||x.seq>=at))
        throw Error('forge_work_updates_page_invalid');
      previous.push(...page.entries);
      cursor=page.hasEarlier?page.nextBeforeSeq:null;
      show({historyPage:true});
    }catch{status.textContent='Não foi possível consultar relatos anteriores';}
    finally{loading=false;older.disabled=false;}
  });
  function selectPane(pane){
    const previous=selectedPane;
    selectedPane=pane;
    for(const [id,button,panel] of tabs){
      const active=id===pane;
      button.classList.toggle('active',active);
      button.setAttribute('aria-selected',String(active));
      button.tabIndex=active?0:-1;
      panel.hidden=!active;
    }
    if(pane==='preview'||previous==='preview')return onPreviewChange(pane==='preview');
  }
  for(const [id,button] of tabs){
    button.addEventListener('click',()=>void selectPane(id));
  }
  bindForgeWorkbenchTabKeyboard(tabs,selectPane);
  selectPane('editor');
  function stageCanvasSelection({projectId,taskId,selection}){
    if(!contextVerified||projectId!==project||projectId!==getProjectId()||taskId!==selectedTask||!draft||draft.busy||draft.uncertain)return false;
    const description='Canvas: rota '+selection.path+'; elemento '+selection.tag+(selection.component?' / '+selection.component:'')+'; fonte candidata '+(selection.source?(selection.source+(selection.line?':'+selection.line:'')):'não identificada')+'. Verificar a fonte pelo Forge MCP antes de editar.\nSolicitação: ';
    if(noteText.value.length+description.length+1>2000)return false;
    noteText.value+=(noteText.value?'\n':'')+description;
    draft.content=noteText.value;draft.message='Seleção adicionada ao rascunho. Revise e envie à Task.';
    renderDraft();noteText.focus();return true;
  }
  return {update,reset,presentPreview:()=>selectPane('preview'),stageCanvasSelection};
}
