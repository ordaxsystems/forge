import {buildStaticPreviewSource} from '../src/static-html-preview.mjs';

// One project event feed over the canonical Forge SQLite Store. The only
// local input is an authenticated UI note; it never sends GPT or edits files.
export function mountForgeWorkbenchPanels({api,getProjectId}={}){
  const el=id=>document.getElementById(id);
  const list=el('forgeLiveNarrationList'),status=el('forgeLiveNarrationStatus');
  const older=el('forgeLiveNarrationOlder'),preview=el('forgeLivePreviewFrame');
  const previewStatus=el('forgeLivePreviewStatus'),previewCheck=el('forgeLivePreviewCheck');
  const noteForm=el('forgeLiveUserNoteForm'),noteText=el('forgeLiveUserNoteText');
  const noteStatus=el('forgeLiveUserNoteStatus'),noteSend=el('forgeLiveUserNoteSend');
  const tabs=[
    ['editor',el('fdInspectorEditorTab'),el('forgeLiveEditorPane')],
    ['preview',el('fdInspectorPreviewTab'),el('forgeLivePreviewPane')],
    ['evidence',el('fdInspectorEvidenceTab'),el('forgeLiveEvidencePane')]
  ];
  if(!list||!status||!older||!preview||!previewStatus||!previewCheck||
    !noteForm||!noteText||!noteStatus||!noteSend||
    tabs.some(([,button,panel])=>!button||!panel)||
    typeof api?.orchestratorInvoke!=='function'||typeof getProjectId!=='function')
    return {update:()=>{},reset:()=>{}};

  let project=null,previous=[],cursor=null,selectedTask=null;
  let recent=[],loading=false,previewBusy=false,selectedPane='editor';
  let pendingCount=0;
  let noteBusy=false,noteUncertain=false;
  const time=value=>{
    const date=new Date(value||0);
    return Number.isFinite(date.getTime())
      ?date.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'';
  };
  function inline(host,text){
    for(const part of String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g)){
      if(!part)continue;
      if(part.startsWith('**')&&part.endsWith('**')){
        const strong=document.createElement('strong');
        strong.textContent=part.slice(2,-2);host.append(strong);
      }else if(part.startsWith('`')&&part.endsWith('`')){
        const code=document.createElement('code');
        code.textContent=part.slice(1,-1);host.append(code);
      }else host.append(document.createTextNode(part));
    }
  }
  function markdown(host,content){
    let ul=null,code=null;
    for(const line of String(content).split(/\r?\n/)){
      if(line.trim().startsWith('```')){
        if(code){host.append(code);code=null}else code=document.createElement('pre');
        ul=null;continue;
      }
      if(code){code.textContent+=line+'\n';continue;}
      if(!line.trim()){ul=null;continue;}
      const heading=/^#{1,3}\s+(.+)$/.exec(line);
      const bullet=/^[-*]\s+(.+)$/.exec(line);
      if(heading){ul=null;const h=document.createElement('h4');inline(h,heading[1]);host.append(h);}
      else if(bullet){
        if(!ul){ul=document.createElement('ul');host.append(ul);}
        const li=document.createElement('li');inline(li,bullet[1]);ul.append(li);
      }else{
        ul=null;
        const p=document.createElement(line.trim().startsWith('|')?'pre':'p');
        inline(p,line);host.append(p);
      }
    }
    if(code)host.append(code);
  }
  function reset(){
    project=null;previous=[];recent=[];cursor=null;selectedTask=null;pendingCount=0;
    list.replaceChildren();status.textContent='Aguardando registros da Task';
    older.hidden=true;preview.removeAttribute('srcdoc');preview.hidden=true;
    previewStatus.textContent='Nenhuma prévia foi verificada.';
    noteText.value='';noteBusy=false;noteUncertain=false;
    noteStatus.textContent='Selecione uma Task para registrar uma solicitação.';
    noteSend.disabled=true;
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
    for(const entry of ordered){
      if(!Number.isSafeInteger(entry.seq)||entry.seq<1||
        typeof entry.content!=='string'||entry.content.length>2000||
        !['forge_mcp_claimed_work_progress','forge_local_user_note'].includes(entry.source)||
        entry.providerReplyVerified!==false||
        entry.externalEffectVerified!==false)continue;
      const li=document.createElement('li');li.className='fd-workbench-message';
      const head=document.createElement('div');head.className='fd-workbench-message-head';
      const actor=document.createElement('strong');
      const userNote=entry.source==='forge_local_user_note';
      actor.textContent=userNote?'Você · Forge App':'Relato da Task · Forge MCP';
      const label=document.createElement('small');label.textContent=userNote
        ?(entry.replyState==='answered'
          ?'Resposta vinculada pelo Forge MCP · sem envio automático'
          :'Aguardando resposta vinculada · sem envio automático')
        :(entry.replyToSeq
          ?'Resposta vinculada à solicitação #'+entry.replyToSeq
          :(entry.kind==='result'?'Resultado declarado':
            entry.kind==='checkpoint'?'Checkpoint':
            entry.kind==='blocked'?'Bloqueio relatado':'Progresso'))+
          ' · não é prova de execução';
      const stamp=document.createElement('time');stamp.textContent=time(entry.createdAt);
      head.append(actor,label,stamp);
      const body=document.createElement('div');body.className='fd-workbench-markdown';
      markdown(body,entry.content);
      li.append(head,body);list.append(li);
    }
    if(!list.children.length){
      const empty=document.createElement('li');empty.className='fd-workbench-empty';
      empty.textContent='Nenhum relato enviado pelo GPT a esta Task. O GPT pode publicar suas explicações pelo forge_work_progress.';
      list.append(empty);
    }
    status.textContent=(list.querySelectorAll('.fd-workbench-message').length)+
      ' registro(s) persistidos · '+(pendingCount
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
      status.textContent='Relatos não verificados';return;
    }
    const inbox=feed.userNoteInbox;
    if(inbox?.schema!=='forge.user-note-inbox/1'||inbox.projectId!==projectId||
      !Number.isSafeInteger(inbox.pendingCount)||inbox.pendingCount<0){
      status.textContent='Estado das solicitações não verificado';return;
    }
    if(project!==projectId){reset();project=projectId;}
    pendingCount=inbox.pendingCount;
    selectedTask=taskId;
    noteSend.disabled=noteBusy||noteUncertain||!selectedTask||
      typeof api.forgeUserNoteCreate!=='function';
    if(!noteBusy&&!noteUncertain){
      noteStatus.textContent=!selectedTask?'Selecione uma Task para registrar uma solicitação.':
        typeof api.forgeUserNoteCreate!=='function'?'Entrada indisponível neste Host.':
        (pendingCount?pendingCount+' solicitação(ões) ainda aguardam resposta vinculada. ':
          'Nenhuma solicitação pendente. ')+
        'O GPT lê pelo Forge MCP; não há envio automático.';
    }
    recent=feed.workUpdates.entries;
    if(!previous.length)cursor=feed.workUpdates.hasEarlier?
      feed.workUpdates.nextBeforeSeq:null;
    show();
  }
  noteForm.addEventListener('submit',async event=>{
    event.preventDefault();
    if(noteBusy||noteUncertain||!project||!selectedTask||
      typeof api.forgeUserNoteCreate!=='function')return;
    const content=noteText.value;
    if(typeof content!=='string'||content.includes('\0')||
      !content.trim()||content.length>2000){
      noteStatus.textContent='Informe uma solicitação válida de até 2.000 caracteres.';
      return;
    }
    const scope=project,taskId=selectedTask;
    const requestId='forge_ui_'+crypto.randomUUID();
    noteBusy=true;noteSend.disabled=true;
    noteStatus.textContent='Registrando solicitação na Task...';
    try{
      const receipt=await api.forgeUserNoteCreate({
        projectId:scope,taskId,requestId,content
      });
      if(receipt?.status!=='succeeded'||receipt.result?.recorded!==true||
        receipt.result.projectId!==scope||receipt.result.taskId!==taskId||
        receipt.result.source!=='forge_local_user_note'||
        !Number.isSafeInteger(receipt.result.seq))
        throw Error('forge_user_note_receipt_unverified');
      if(project!==scope||getProjectId()!==scope||selectedTask!==taskId)return;
      noteText.value='';
      // The note is already committed. An activity read failure is NOT an
      // uncertain write and must never re-enable another submission.
      try{
        const feed=await api.orchestratorInvoke('project_activity',{projectId:scope,maxUpdates:30});
        if(project===scope&&getProjectId()===scope&&selectedTask===taskId)
          update(feed,{projectId:scope,taskId});
      }catch{/* The existing 4-second refresh reconciles the visible list. */}
      noteStatus.textContent='Registrado na Task. O GPT poderá ler pelo Forge MCP; ainda não foi notificado automaticamente.';
    }catch{
      // A transport error may occur after SQLite committed. Never
      // generate a second request automatically or claim delivery.
      noteUncertain=true;
      noteStatus.textContent='Resultado da gravação não confirmado. Consulte a Task antes de tentar enviar novamente.';
    }finally{
      noteBusy=false;
      noteSend.disabled=noteUncertain||!selectedTask||
        typeof api.forgeUserNoteCreate!=='function';
    }
  });
  older.addEventListener('click',async()=>{
    if(loading||cursor===null||!project)return;
    loading=true;older.disabled=true;
    const scope=project,at=cursor;
    try{
      const feed=await api.orchestratorInvoke('project_activity',{
        projectId:scope,beforeUpdateSeq:at,maxUpdates:30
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
    selectedPane=pane;
    for(const [id,button,panel] of tabs){
      const active=id===pane;
      button.classList.toggle('active',active);
      button.setAttribute('aria-selected',String(active));
      panel.hidden=!active;
    }
  }
  for(const [id,button] of tabs){
    button.addEventListener('click',()=>{
      selectPane(id);
      if(id==='preview')void verifyPreview();
    });
  }
  async function verifyPreview(){
    if(previewBusy||selectedPane!=='preview'||!project)return;
    previewBusy=true;previewCheck.disabled=true;
    preview.hidden=true;preview.removeAttribute('srcdoc');
    previewStatus.textContent='Conferindo ambiente e origem da prévia...';
    const scope=project;
    try{
      if(typeof api.forgeWorkspaceStatus!=='function')
        throw Error('forge_workspace_port_unavailable');
      const space=await api.forgeWorkspaceStatus(scope);
      if(project!==scope||getProjectId()!==scope)return;
      if(space?.projectId!==scope||space.configured!==true||space.verified!==true)
        throw Error('forge_preview_workspace_not_verified');
      const file=await api.orchestratorInvoke('project_file_read',{
        projectId:scope,path:'index.html'
      });
      if(project!==scope||getProjectId()!==scope)return;
      if(file?.projectId!==scope||file.path!=='index.html'||
        file.verified!=='local_readback'||!/^[a-f0-9]{64}$/.test(file.sha256)||
        !Number.isSafeInteger(file.bytes)||file.bytes<40||file.bytes>65536)
        throw Error('forge_preview_source_not_verified');
      const source=buildStaticPreviewSource(file.content);
      if(preview.getAttribute('sandbox')!=='')
        throw Error('forge_preview_sandbox_required');
      preview.srcdoc=source;preview.hidden=false;
      previewStatus.textContent='index.html verificado · SHA-256 '+file.sha256.slice(0,12)+
        ' · prévia isolada (não é host do produto)';
    }catch{
      previewStatus.textContent='Prévia indisponível: o Forge ainda não verificou um index.html autorizado. O host do Achegue-se não será aberto por suposição.';
    }finally{previewBusy=false;previewCheck.disabled=false;}
  }
  previewCheck.addEventListener('click',()=>void verifyPreview());
  selectPane('editor');
  return {update,reset};
}
