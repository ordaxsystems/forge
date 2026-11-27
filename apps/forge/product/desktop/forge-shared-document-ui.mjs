import {mountForgeWorkbenchPanels} from './forge-workbench-panels.mjs';

// Read-only presentation of ONE Forge SQLite SSOT and its real MCP receipts.
// The GPT edits through Forge MCP; this panel never writes product files,
// sends provider messages, grants Owner rights or simulates a typing stream.
// Derive the summary from the same scoped read models as the editor and
// timeline. A reservation or GPT checkpoint is never a live Run or proof.
export function describeForgeLiveWork({projectId,taskId=null,feed,admin,plan,documents=[]}={}){
  if(!projectId||feed?.schema!=='ordax.forge.project-activity/1'||feed.project?.id!==projectId)
    return {scope:'Estado não confirmado',status:'Leitura indisponível',checkpoint:'Aguardando leitura do Core.',documents:'Não verificado',evidence:'Não verificado'};
  const tasks=Array.isArray(feed.tasks)?feed.tasks:[];
  const active=tasks.filter(t=>t.kind==='work'&&t.claim?.state==='occupied');
  const selected=taskId?tasks.find(t=>t.taskId===taskId&&t.kind==='work'):active.length===1?active[0]:null;
  const invalid=Boolean(taskId&&!selected);
  const scoped=invalid?[]:documents.filter(d=>!selected||d.taskId===selected.taskId);
  const updates=invalid?[]:(feed.workUpdates?.entries||[]).filter(u=>u.kind!=='request'&&(!selected||u.taskId===selected.taskId));
  const latest=updates[0];
  const snapshot=admin?.schema==='ordax.forge.project-administrator/1'&&admin.project?.id===projectId?admin:null;
  const proven=(snapshot?.recentFileWriteReceipts||[]).filter(r=>r.historicalReadbackVerified===true&&r.artifact?.path);
  const processes=(snapshot?.recentRepositoryProcesses||[]).filter(r=>!selected||r.taskId===selected.taskId);
  const pending=snapshot?.totals?.unresolvedCommands;
  const workPlan=plan?.projectId===projectId&&Array.isArray(plan.workers)?plan:null;
  const titles=new Map(tasks.map(t=>[t.taskId,t.title||t.taskId]));
  const labels={pending:'Pendente',running:'Run registrado',succeeded:'Aceitação comprovada',failed:'Falha registrada',uncertain:'Resultado incerto',blocked:'Bloqueada'};
  const planned=invalid?[]:(workPlan?.workers||[]).filter(w=>titles.has(w.taskId));
  const ordered=selected?[...planned.filter(w=>w.taskId===selected.taskId),...planned.filter(w=>w.taskId!==selected.taskId)]:planned;
  const planRows=ordered.slice(0,8).map(w=>({
    title:titles.get(w.taskId),selected:w.taskId===selected?.taskId,
    state:w.state==='succeeded'&&w.acceptanceScope==='verified_local_integrated_repository_milestone'?(w.remotePublicationVerified?'Main remota observada no aceite':'Integração na main local comprovada')+(w.acceptanceRepository?' · '+w.acceptanceRepository:''):w.state==='succeeded'&&w.acceptanceScope==='verified_repository_validation_milestone'?'Validação de repositório comprovada':labels[w.state]||'Estado não identificado',
    dependencies:(Array.isArray(w.dependsOn)?w.dependsOn:[]).map(id=>titles.get(id)||'Dependência fora desta leitura'),
    next:workPlan.claimOccupiedTaskIds?.includes(w.taskId)?'Reservada; não disputar claim':workPlan.claimBlockedTaskIds?.includes(w.taskId)?'Claim impedido por efeito não reconciliado':w.verificationRequired?'Verificação necessária':workPlan.blocked?.includes(w.taskId)?'Dependência bloqueada':workPlan.waiting?.includes(w.taskId)?'Aguardando dependências':workPlan.claimCandidates?.includes(w.taskId)?'Candidata a claim; sem disparo automático':null
  }));
  const acceptance=selected?snapshot?.works?.find(w=>w.taskId===selected.taskId):null;
  const result=invalid?'Task não confirmada':!selected?'Selecione uma Task para ver sua aceitação':acceptance?.completionVerified===true?(acceptance.acceptanceEvidence?.scope==='verified_repository_validation_milestone'?'Validação do repositório comprovada; não certifica o produto':acceptance.acceptanceEvidence?.scope==='verified_local_integrated_repository_milestone'?(acceptance.acceptanceEvidence.remotePublicationVerified?'Main remota observada no aceite; não é prova de deploy':'Integração na main local e teste comprovados; publicação não verificada'):'Aceitação comprovada pelo registro canônico'):acceptance?'Sem aceitação comprovada':'Aceitação não consultada';
  return {
    scope:invalid?'Task não confirmada':selected?selected.title||selected.taskId:'Projeto · nenhuma Task única selecionada',
    status:invalid?'Identidade indisponível':selected?selected.claim?.state==='occupied'?'Task reservada · execução GPT não atestada':selected.claim?.state==='expired'?'Reserva expirada':selected.claim?.state==='released'?'Reserva liberada':'Sem reserva ativa':active.length+' Task(s) reservada(s) no projeto',
    checkpoint:invalid?'Nenhum relato atribuído.':latest?(latest.kind==='blocked'?'Impedimento informado: ':'Último relato ('+latest.kind+'): ')+latest.content:selected?.claim?.lastProgress||'Nenhum checkpoint nesta leitura.',
    checkpointAt:latest?.createdAt||selected?.claim?.heartbeatAt||null,
    objective:snapshot?.project?.objective||'Objetivo do projeto não disponível',
    planStatus:invalid?'Task não confirmada':!workPlan?'Planejamento não consultado':planned.length+' de '+workPlan.workCount+' Task(s) do projeto nesta leitura; '+Math.max(0,workPlan.workCount-planRows.length)+' não exibida(s)',
    planRows,result,
    documents:invalid?'Não atribuído':scoped.length+' documento(s) nesta leitura · '+scoped.filter(d=>d.dirty).length+' não salvo(s)',
    evidence:snapshot?(Number.isInteger(pending)?pending+' recibo(s) pendente(s) no projeto': 'Total de recibos pendentes não confirmado')+' · '+proven.length+' escrita(s) históricas com readback no projeto · '+processes.length+' processo(s) nesta leitura'+(snapshot.limits?.fileWriteReceiptsTruncated?' · escritas parciais':''):'Evidências ainda não consultadas.',
    recentWrites:proven.slice(0,3).map(r=>r.artifact.path+(r.artifact.destination?' → '+r.artifact.destination:r.artifact.absent?' · Excluído':'')+' · SHA '+(r.artifact.sha256??r.artifact.previousSha256??'').slice(0,12)),
    note:'Relatos não comprovam efeitos externos. Recibos de escrita são históricos do projeto, não atribuídos a uma Task sem evidência. Próximos passos constam no checkpoint; não há porcentagem inferida.'
  };
}

export function mountSharedDocumentViewer({api,getProjectId,getWorkPlan=()=>null,onPreviewChange}={}){
  const el=id=>document.getElementById(id);
  const root=el('forgeLiveDocuments');
  const workbench=el('forgeLiveWorkbench');
  const selection=el('forgeLiveDocumentSelect');
  const viewer=el('forgeLiveDocumentText');
  const status=el('forgeLiveDocumentStatus'),documentScope=el('forgeLiveDocumentScope');
  const evidence=el('forgeLiveDocumentEvidence');
  const activity=el('forgeLiveActivityList');
  const activityStatus=el('forgeLiveActivityStatus');
  const follow=el('forgeLiveFollow');
  const summary=el('forgeLiveWorkSummary');
  function renderSummary(data){
    if(!summary)return;
    summary.replaceChildren();
    for(const [label,value] of [['Escopo',data.scope],['Objetivo',data.objective||'Não consultado'],['Estado',data.status],['Último relato',data.checkpoint],
      ['Resultado',data.result||'Não consultado'],['Documentos',data.documents],['Evidências',data.evidence],['Planejamento',data.planStatus||'Não consultado']]){
      const row=document.createElement('div');row.className='fd-live-summary-row';
      const heading=document.createElement('strong');heading.textContent=label;
      const body=document.createElement('span');body.textContent=value;
      row.append(heading,body);summary.append(row);
    }
    for(const step of data.planRows||[]){
      const row=document.createElement('div');row.className='fd-live-summary-row';
      const heading=document.createElement('strong');heading.textContent=step.selected?'Task atual':'Task';
      const body=document.createElement('span');body.textContent=[step.title,step.state,step.dependencies.length?'Depende de: '+step.dependencies.join(', '):'Sem dependências',step.next].filter(Boolean).join(' · ');
      row.append(heading,body);summary.append(row);
    }
    if(data.checkpointAt){const time=document.createElement('small');time.textContent='Registro: '+data.checkpointAt;summary.append(time);}
    for(const write of data.recentWrites||[]){const line=document.createElement('small');line.textContent='Readback histórico · '+write;summary.append(line);}
    if(data.note){const note=document.createElement('small');note.textContent=data.note;summary.append(note);}
  }
  if(!root||!workbench||!selection||!viewer||!status||!evidence||
     !activity||!activityStatus||!follow||
     typeof api?.orchestratorInvoke!=='function'||
     typeof getProjectId!=='function')return {refresh:async()=>{}};

  const panels=mountForgeWorkbenchPanels({api,getProjectId,onPreviewChange});
  const key=row=>JSON.stringify([row.taskId,row.repository,row.path]);
  let activeKey=null,latestProject=null,seen=new Map();
  let busy=false,again=false,epoch=0,initialized=false,admin=null,adminReadAt=0,
      activityFeed=null,presentedTaskId=null;
  const now=()=>Date.now();
  const describeTime=stamp=>{
    const date=new Date(stamp||0);
    return Number.isFinite(date.getTime())?date.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',second:'2-digit'}):'';
  };
  const clear=()=>{
    activeKey=null;seen=new Map();initialized=false;admin=null;adminReadAt=0;
    activityFeed=null;presentedTaskId=null;
    panels.reset();
    viewer.value='';selection.replaceChildren();activity.replaceChildren();
    status.textContent='Nenhum arquivo aberto';
    if(documentScope){documentScope.hidden=true;documentScope.textContent='';}
    evidence.textContent='O GPT abre e edita documentos pelo Forge MCP; as revisões aparecem aqui antes do salvamento.';
    activityStatus.textContent='Aguardando registros do Forge MCP';
    renderSummary(describeForgeLiveWork());
  };
  function renderTimeline(events,docMap){
    activity.replaceChildren();
    const entries=[];
    for(const item of events){
      if(item.status==='rejected')continue;
      const {doc,result}=item.value;
      for(const event of result.events||[]){
        if(!Number.isSafeInteger(event.revision))continue;
        const editing=event.operation==='splice';
        const count=typeof event.text==='string'?event.text.length:0;
        const start=Number.isSafeInteger(event.start)?event.start:0;
        const end=Number.isSafeInteger(event.end)?event.end:start;
        entries.push({
          stamp:event.updatedAt,
          key:key(doc)+':'+event.revision,
          title:editing?'Lote aplicado · revisão '+event.revision:'Arquivo aberto no Forge',
          detail:doc.path+' · '+(editing?Math.max(0,end-start)+' substituídos, '+count+' inseridos':'rascunho compartilhado'),
          excerpt:editing&&count>0?event.text.replace(/\s+/g,' ').trim().slice(0,110):'',
          kind:editing?'edit':'open'
        });
      }
    }
    for(const doc of docMap){
      if(doc.savedRevision>0&&doc.savedRevision===doc.revision)
        entries.push({stamp:doc.updatedAt,key:key(doc)+':saved:'+doc.savedRevision,
          title:'Revisão '+doc.savedRevision+' · salva no Forge',
          detail:doc.path+' · estado atual verificado no SQLite',
          excerpt:'',kind:'saved'});
    }
    const processes=Array.isArray(admin?.recentRepositoryProcesses)?admin.recentRepositoryProcesses:[];
    for(const proc of processes.slice(0,12)){
      if(typeof proc.processId!=='string')continue;
      const running=proc.state==='running';
      const succeeded=proc.state==='exited'&&proc.exitCode===0;
      const timedOut=proc.state==='timed_out';
      const failed=proc.state==='failed'||(proc.state==='exited'&&
        Number.isInteger(proc.exitCode)&&proc.exitCode!==0);
      const title=running?'Processo supervisionado em execução'
        :succeeded?'Processo concluído · saída 0'
        :timedOut?'Processo interrompido · tempo limite'
        :failed?'Processo supervisionado falhou'
        :'Processo · '+(proc.state||'estado não verificado');
      const reason=typeof proc.reason==='string'&&proc.reason.length>0
        ?' · motivo: '+proc.reason.slice(0,96):'';
      entries.push({stamp:proc.endedAt||proc.startedAt||proc.updatedAt,
        key:'proc:'+proc.processId,title,
        detail:(proc.repository||'Repositório não identificado')+' · '+proc.processId.slice(-12)+
          (Number.isInteger(proc.exitCode)?' · saída '+proc.exitCode:'')+reason,
        excerpt:'',kind:running?'running':succeeded?'saved':'attention'});
    }
    // Claims, checkpoints and receipt blockers are real SQLite observations.
    // Caller-authored summaries are marked declarations, never file proofs.
    const recent=Array.isArray(activityFeed?.recentActivity)
      ?activityFeed.recentActivity.slice(-18):[];
    const kinds=new Map([
      ['forge.work_claim.acquired','Claim da Task adquirido'],
      ['forge.work_claim.released','Claim da Task liberado'],
      ['forge.work_claim.heartbeat','Claim da Task renovado'],
      ['forge.work_progress.recorded','Checkpoint de trabalho registrado'],
      ['forge.mcp.work_tool_observed','Operação MCP observada']
    ]);
    for(const event of recent){
      if(!kinds.has(event.kind)||typeof event.taskId!=='string')continue;
      entries.push({stamp:event.createdAt,key:'work:'+event.seq,
        title:kinds.get(event.kind),
        detail:'Task '+event.taskId.slice(-12)+
          (event.outcome?' · '+event.outcome:'')+
          ' · registro do Forge, não prova de arquivo',
        excerpt:'',kind:'open'});
    }
    for(const task of activityFeed?.tasks||[]){
      if(typeof task.claim?.lastProgress!=='string'||!task.claim.lastProgress)continue;
      entries.push({stamp:task.claim.heartbeatAt,key:'checkpoint:'+task.taskId,
        title:'Último relato da Task · não verificado',
        detail:task.title||task.taskId,
        excerpt:task.claim.lastProgress.slice(0,150),kind:'open'});
    }
    for(const item of admin?.unresolvedCommands||[]){
      entries.push({stamp:item.updatedAt||null,key:'unresolved:'+item.commandId,
        title:'Recibo sem resultado confirmado',
        detail:(item.operation||'Operação')+' · '+String(item.commandId||'').slice(-12)+
          ' · não repetir antes de reconciliar',
        excerpt:'',kind:'attention'});
    }
    const stamp=value=>{const ms=Date.parse(value||'');return Number.isFinite(ms)?ms:0;};
    entries.sort((a,b)=>stamp(b.stamp)-stamp(a.stamp)||b.key.localeCompare(a.key));
    const limit=entries.slice(0,25);
    for(const entry of limit){
      const row=document.createElement('li');
      row.className='fd-workbench-event fd-workbench-'+entry.kind;
      const header=document.createElement('strong');header.textContent=entry.title;
      const time=document.createElement('time');time.textContent=describeTime(entry.stamp);
      const description=document.createElement('span');description.textContent=entry.detail;
      row.append(header,time,description);
      if(entry.excerpt){const excerpt=document.createElement('code');excerpt.textContent=entry.excerpt;row.append(excerpt);}
      activity.append(row);
    }
    if(!limit.length){
      const empty=document.createElement('li');empty.className='fd-workbench-empty';
      empty.textContent='Nenhuma operação recuperada. A próxima edição real aparecerá aqui quando o Forge MCP registrar o evento.';
      activity.append(empty);
    }
  }
  async function update(){
    const projectId=getProjectId();
    const request=++epoch;
    if(!projectId){
      latestProject=null;clear();return;
    }
    if(latestProject!==projectId){latestProject=projectId;clear();}
    root.hidden=false;
    const packet=await api.orchestratorInvoke('repository_document_list',{projectId});
    if(epoch!==request||getProjectId()!==projectId)return;
    if(packet?.schema!=='forge.shared-document-list/1'||packet.projectId!==projectId||
       !Array.isArray(packet.documents))throw Error('forge_document_listing_invalid');
    const docs=packet.documents.filter(d=>typeof d.taskId==='string'&&
      typeof d.repository==='string'&&typeof d.path==='string'&&
      Number.isSafeInteger(d.revision)&&Number.isSafeInteger(d.savedRevision));
    docs.sort((a,b)=>Date.parse(b.updatedAt||'')-Date.parse(a.updatedAt||''));
    const changed=docs.filter(d=>seen.has(key(d))&&seen.get(key(d))<d.revision);
    const opened=initialized?docs.filter(d=>!seen.has(key(d))):[];
    const isNewActivity=changed.length>0||opened.length>0;
    if(follow.checked&&presentedTaskId){
      // Task presentation always scopes the editor to that real Task.
      // Never substitute a stale draft from another Task.
      const owned=docs.find(d=>d.taskId===presentedTaskId);
      activeKey=owned?key(owned):null;
    }else if(follow.checked&&(isNewActivity||!activeKey||!docs.some(d=>key(d)===activeKey)))
      activeKey=docs[0]?key(docs[0]):null;
    if(!follow.checked&&!docs.some(d=>key(d)===activeKey))
      activeKey=docs[0]?key(docs[0]):null;
    const previousValue=selection.value;
    selection.replaceChildren();
    if(activeKey===null){
      const placeholder=document.createElement('option');
      placeholder.value='';placeholder.textContent=presentedTaskId
        ?'Nenhum arquivo desta Task':'Nenhum arquivo selecionado';
      selection.append(placeholder);
    }
    for(const doc of docs){
      const option=document.createElement('option');
      option.value=key(doc);
      option.textContent=doc.path+' · '+doc.repository+
        (doc.dirty?' · NÃO SALVO':' · salvo');
      selection.append(option);
    }
    if(activeKey)selection.value=activeKey;
    const selected=docs.find(d=>key(d)===activeKey);
    if(documentScope){
      const other=Boolean(selected&&presentedTaskId&&selected.taskId!==presentedTaskId);
      documentScope.hidden=!other;
      documentScope.textContent=other?'Arquivo fixado de outra Task. As solicitações continuam na Task ativa.':'';
    }
    if(!selected){
      viewer.value='';status.textContent=presentedTaskId
        ?'Task selecionada · sem rascunho compartilhado':'Nenhum arquivo aberto';
      evidence.textContent=presentedTaskId
        ?'Nenhum documento dessa Task foi aberto pelo Forge MCP. Não exibiremos o arquivo de outra Task.'
        :'Abra um arquivo pelo Forge MCP para visualizar os lotes de edição.';
    }else{
      const snapshot=await api.orchestratorInvoke('repository_document_snapshot',{
        projectId,taskId:selected.taskId,repository:selected.repository,path:selected.path});
      if(epoch!==request||getProjectId()!==projectId||key(selected)!==activeKey)return;
      if(snapshot?.schema!=='forge.shared-document/1'||snapshot.projectId!==projectId||
         snapshot.taskId!==selected.taskId||snapshot.repository!==selected.repository||
         snapshot.path!==selected.path||!Number.isSafeInteger(snapshot.revision)||
         typeof snapshot.content!=='string')throw Error('forge_document_snapshot_invalid');
      if(viewer.value!==snapshot.content){
        const atBottom=viewer.scrollTop+viewer.clientHeight>=viewer.scrollHeight-32;
        const scroll=viewer.scrollTop;
        viewer.value=snapshot.content;
        viewer.scrollTop=atBottom?viewer.scrollHeight:scroll;
      }
      if(previousValue!==selection.value)viewer.scrollTop=0;
      status.textContent='Revisão '+snapshot.revision+
        (snapshot.dirty?' · NÃO SALVO':' · salva');
      evidence.textContent=snapshot.dirty
        ?'Rev. '+snapshot.revision+' persistida no SQLite. O arquivo do produto não foi salvo nesta revisão.'
        :'Última revisão salva no Forge: '+snapshot.savedRevision+
          '. SHA de base '+snapshot.baseSha256.slice(0,12)+'.';
    }

    // All events are read from the same durable document event table. No
    // synthetic progress counter, guessed process output or provider traffic.
    const eventResults=await Promise.allSettled(docs.slice(0,12).map(async doc=>({
      doc,result:await api.orchestratorInvoke('repository_document_events',{
        projectId,taskId:doc.taskId,repository:doc.repository,path:doc.path,
        afterRevision:Math.max(-1,doc.revision-8)})
    })));
    if(epoch!==request||getProjectId()!==projectId)return;
    if(!workbench.hidden&&(admin===null||now()-adminReadAt>8000)){
      try{
        const result=await api.orchestratorInvoke('project_administrator_snapshot',{projectId});
        if(epoch!==request||getProjectId()!==projectId)return;
        admin=result?.schema==='ordax.forge.project-administrator/1'&&
          result.project?.id===projectId?result:null;
      }catch{admin=null;}
      adminReadAt=now();
    }
    if(!workbench.hidden){
      try{
        const feed=await api.orchestratorInvoke('project_activity',{projectId});
        if(epoch!==request||getProjectId()!==projectId)return;
        activityFeed=feed?.schema==='ordax.forge.project-activity/1'&&
          feed.project?.id===projectId?feed:null;
      }catch{activityFeed=null;}
    }
    panels.update(activityFeed,{projectId,taskId:presentedTaskId});
    renderSummary(describeForgeLiveWork({projectId,taskId:presentedTaskId,feed:activityFeed,admin,plan:getWorkPlan(),documents:docs}));
    renderTimeline(eventResults,docs);
    const knownProcesses=Array.isArray(admin?.recentRepositoryProcesses)
      ?admin.recentRepositoryProcesses:[];
    const runningCount=knownProcesses.filter(proc=>proc.state==='running').length;
    const unsavedCount=docs.filter(doc=>doc.dirty).length;
    const latestProcess=knownProcesses[0];
    const lastFailed=latestProcess?.state==='timed_out'||latestProcess?.state==='failed'||
      (latestProcess?.state==='exited'&&Number.isInteger(latestProcess.exitCode)&&
        latestProcess.exitCode!==0);
    activityStatus.textContent=eventResults.some(item=>item.status==='rejected')
      ?'Histórico parcial · verifique a conexão'
      :runningCount>0
        ?runningCount+' processo(s) MCP em execução'+
          (unsavedCount>0?' · '+unsavedCount+' rascunho(s) não salvos':'')
        :lastFailed
          ?(latestProcess.state==='timed_out'
            ?'Último processo: tempo limite excedido'
            :'Último processo: falha confirmada')+
              (unsavedCount>0?' · '+unsavedCount+' rascunho(s) não salvos':'')
          :unsavedCount>0
            ?'Rascunhos não salvos: '+unsavedCount
            :latestProcess?.state==='exited'&&latestProcess.exitCode===0
              ?'Último processo: concluído · saída 0'
              :'Eventos persistidos · aguardando nova operação';
    for(const doc of docs)seen.set(key(doc),doc.revision);
    initialized=true;
    if(isNewActivity&&follow.checked){
      document.dispatchEvent(new CustomEvent('forge:document:edited',{
        detail:{projectId,path:(changed[0]||opened[0]||docs[0])?.path??null}
      }));
    }
  }
  async function refresh(){
    if(busy){again=true;return;}
    busy=true;
    try{
      do{
        again=false;
        try{await update();}
        catch(error){
          panels.update(null,{projectId:getProjectId(),taskId:presentedTaskId});
          status.textContent='Não foi possível consultar o documento';
          activityStatus.textContent='Estado não verificado';
          renderSummary(describeForgeLiveWork());
          evidence.textContent=String(error?.message||'Falha de sincronização').slice(0,160);
        }
      }while(again);
    }finally{busy=false;}
  }
  document.addEventListener('forge:presentation:task',event=>{
    const scope=getProjectId(),next=event.detail?.taskId;
    if(!scope||event.detail?.projectId!==scope||
       (next!==null&&typeof next!=='string'))return;
    // Task context is independent of the manually pinned document. The first
    // presentation can arrive before the first document list has hydrated.
    if(latestProject!==scope){latestProject=scope;clear();}
    if(presentedTaskId===next)return;
    presentedTaskId=next;
    ++epoch;
    if(follow.checked)activeKey=null;
    if(activityFeed?.project?.id===scope)panels.update(activityFeed,{projectId:scope,taskId:presentedTaskId});
    else panels.reset();
    void refresh();
  });
  selection.addEventListener('change',()=>{
    activeKey=selection.value;
    ++epoch;
    // Manual choice pins the document until the user re-enables live follow.
    follow.checked=false;void refresh();
  });
  follow.addEventListener('change',()=>{
    if(follow.checked)activeKey=null;
    ++epoch;void refresh();
  });
  api.onOrchestratorChanged?.(()=>{void refresh();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
  // Reconcile after SSE reconnection while the workbench is visible.
  setInterval(()=>{
    if(document.hidden||workbench.hidden||!getProjectId())return;
    void refresh();
  },4000);
  return {refresh,presentPreview:panels.presentPreview,stageCanvasSelection:panels.stageCanvasSelection};
}
