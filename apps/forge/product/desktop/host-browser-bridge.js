(() => {
  if (window.ordax || location.protocol !== 'http:' || location.hostname !== '127.0.0.1') return;
  const listeners=new Map();
  const confirmationQueue=[];
  let eventSource=null;
  let activeConfirmation=null;
  let confirmationResolution='idle';
  let transportState='connecting';
  let sessionReady=false;
  let sessionEverEstablished=false;
  let reconnectTimer=null;
  let reconnectRunning=false;
  let reconnectDelayMs=1000;
  const reconnectMaxDelayMs=30000;
  // A shell read is requested by the Owner-authorized Host, not the browser.
  // Reuse that authority; no separate renderer consent or grant is created.
  const notice=document.getElementById('hostBrowserSessionNotice');
  const title=document.getElementById('hostBrowserSessionTitle');
  const message=document.getElementById('hostBrowserSessionMessage');
  const offlineNotice=document.getElementById('hostBrowserOfflineNotice');
  const offlineTitle=document.getElementById('hostBrowserOfflineTitle');
  const offlineMessage=document.getElementById('hostBrowserOfflineMessage');
  const hostControls=document.getElementById('hostBrowserControls');
  const shutdownButton=document.getElementById('hostBrowserShutdown');
  const shutdownStatus=document.getElementById('hostBrowserShutdownStatus');
  const confirmationStatus=document.getElementById('hostBrowserConfirmationStatus');
  const confirmationApprove=document.getElementById('hostBrowserConfirmationApprove');
  const confirmationCancel=document.getElementById('hostBrowserConfirmationCancel');
  const reconnectButton=document.getElementById('hostBrowserReconnectNow');
  const transportErrors=new Set(['host_connection_lost','host_request_outcome_unknown','host_confirmation_outcome_unknown','host_session_unavailable']);

  function updateConfirmationControls() {
    const locked=transportState!=='ready'||confirmationResolution!=='idle';
    if(confirmationApprove)confirmationApprove.disabled=locked;
    if(confirmationCancel)confirmationCancel.disabled=locked;
    if(!confirmationStatus)return;
    if(!activeConfirmation) {
      confirmationStatus.hidden=true;
      confirmationStatus.textContent='';
    } else if(confirmationResolution==='unknown') {
      confirmationStatus.hidden=false;
      confirmationStatus.textContent='Não foi possível confirmar se a decisão chegou ao Host. Esta confirmação está bloqueada para evitar uma decisão duplicada; confira o estado da ação antes de continuar.';
    } else if(confirmationResolution==='expired') {
      confirmationStatus.hidden=false;
      confirmationStatus.textContent='Esta confirmação expirou ou deixou de estar pendente no Host. O OrdaX não repetirá a decisão.';
    } else if(transportState!=='ready') {
      confirmationStatus.hidden=false;
      confirmationStatus.textContent='Host desconectado. A confirmação continua pendente; os botões serão liberados quando a conexão voltar.';
    } else {
      confirmationStatus.hidden=true;
      confirmationStatus.textContent='';
    }
  }

  function setSessionState(ready,errorCode='') {
    transportState=ready?'ready':'offline';
    sessionReady=ready;
    if(ready)sessionEverEstablished=true;
    updateConfirmationControls();
    document.documentElement.dataset.ordaxHostSession=ready?'ready':
      transportErrors.has(errorCode)?'offline':'rejected';
    if(offlineNotice)offlineNotice.hidden=true;
    if(ready) {
      if(notice)notice.hidden=true;
      if(hostControls)hostControls.hidden=false;
      const summary=document.getElementById('hostBrowserStatusSummary');
      if(summary)summary.textContent='Host local ativo';
      return;
    }
    if(transportErrors.has(errorCode)) {
      if(notice)notice.hidden=true;
      if(hostControls)hostControls.hidden=true;
      const summary=document.getElementById('hostBrowserStatusSummary');
      if(summary)summary.textContent='Host local desconectado';
      const copies={
        host_connection_lost:['Host reiniciado — reconectando…','A conexão com o Host local caiu. Esta aba está tentando reconectar sozinha; as ações continuam bloqueadas até a conexão voltar. Se preferir, use “Reconectar agora”.'],
        host_request_outcome_unknown:['Resultado da solicitação incerto','A conexão caiu durante uma solicitação. O Host pode tê-la recebido; não repita até conferir o histórico/recibo. Reabra o endereço emitido pelo processo ativo.'],
        host_confirmation_outcome_unknown:['Confirmação não confirmada','A conexão caiu ao registrar uma decisão de confirmação. O processo pode tê-la recebido; a ação está bloqueada nesta aba para evitar duplicidade. Confira o estado no app antes de continuar.']
      };
      const copy=copies[errorCode]||copies.host_connection_lost;
      if(offlineTitle)offlineTitle.textContent=copy[0];
      if(offlineMessage)offlineMessage.textContent=copy[1];
      if(offlineNotice)offlineNotice.hidden=false;
      maybeScheduleReconnect(errorCode);
      return;
    }
    if(!notice)return;
    notice.hidden=false;
    if(hostControls)hostControls.hidden=true;
    const copies={
      host_session_limit:['O host local atingiu o limite de sessões','Feche abas antigas ou reinicie o host local do OrdaX.'],
      host_session_required:['Sessão local expirada','Esta aba está criando uma nova sessão com o Host local. Se a conexão não voltar, reinicie o host do OrdaX e abra o novo link local gerado pelo processo.'],
      default:['Não foi possível validar a sessão local','Abra o link local gerado pelo processo OrdaX. O acesso só aceita a sessão deste host e navegador.']
    };
    const copy=copies[errorCode]||copies.default;
    if(title)title.textContent=copy[0];
    if(message)message.textContent=copy[1];
    maybeScheduleReconnect(errorCode);
  }

  const reconnectableErrors=new Set(['host_connection_lost','host_request_outcome_unknown','host_confirmation_outcome_unknown','host_session_required','host_session_unavailable']);

  async function establishSession() {
    try {
      const response=await fetch('/api/session',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw Object.assign(new Error(data.error||'host_session_unavailable'),{code:data.error||'host_session_unavailable'});
      setSessionState(true);
      return true;
    } catch(error) {
      setSessionState(false,error.code||'host_session_unavailable');
      return false;
    }
  }

  function restartEventStream() {
    if(eventSource){eventSource.close();eventSource=null;}
    ensureEvents();
  }

  async function runReconnectProbe() {
    if(reconnectRunning||sessionReady)return;
    reconnectRunning=true;
    try {
      if(await establishSession()) {
        reconnectDelayMs=1000;
        restartEventStream();
      } else {
        reconnectDelayMs=Math.min(reconnectDelayMs*2,reconnectMaxDelayMs);
        scheduleReconnect();
      }
    } finally {
      reconnectRunning=false;
    }
  }

  function scheduleReconnect(immediate=false) {
    if(sessionReady)return;
    if(reconnectTimer) {
      if(!immediate)return;
      clearTimeout(reconnectTimer);
      reconnectTimer=null;
    }
    reconnectTimer=setTimeout(()=>{reconnectTimer=null;void runReconnectProbe();},immediate?0:reconnectDelayMs);
  }

  function maybeScheduleReconnect(errorCode) {
    if(reconnectRunning||!reconnectableErrors.has(errorCode))return;
    scheduleReconnect();
  }

  const ready=establishSession();

  async function invoke(method,...args) {
    if(!sessionReady) {
      if(sessionEverEstablished)throw Object.assign(new Error('host_transport_offline'),{code:'host_transport_offline',transportOutcome:'not_submitted'});
      throw new Error('host_session_required');
    }
    let response;
    try {
      response=await fetch('/api/invoke',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({method,args})});
    } catch {
      setSessionState(false,'host_request_outcome_unknown');
      throw Object.assign(new Error('host_request_outcome_unknown'),{code:'host_request_outcome_unknown',transportOutcome:'unknown'});
    }
    const data=await response.json().catch(()=>({}));
    if(response.status===401) {
      setSessionState(false,'host_session_required');
      throw Object.assign(new Error('host_session_required'),{code:'host_session_required',transportOutcome:'not_submitted'});
    }
    if(!response.ok)throw Object.assign(new Error(data.error||'request_failed'),{code:data.error||'request_failed'});
    return data;
  }

  async function inspectOpenCanvas(){
    const frame=document.getElementById('workSurfaceFrame');
    const panel=document.getElementById('workSurfacePreview');
    if(!frame||!panel||panel.hidden||!frame.getClientRects().length||!frame.contentWindow)return null;
    let url;try{url=new URL(frame.src);}catch{return null;}
    if(url.origin!==location.origin||url.pathname!=='/preview/live')return null;
    const projectId=url.searchParams.get('projectId'),processId=url.searchParams.get('processId');
    const requestId=crypto.randomUUID();
    return new Promise(resolve=>{
      const child=frame.contentWindow;
      const finish=value=>{clearTimeout(timer);window.removeEventListener('message',receive);resolve(value);};
      const receive=event=>{
        const m=event.data;
        if(event.source!==child||event.origin!==location.origin||m?.type!=='forge.canvas.shell-inspected/1'||
           m.requestId!==requestId||m.projectId!==projectId||m.processId!==processId)return;
        if(frame.contentWindow!==child||frame.src!==url.href||panel.hidden)return finish(null);
        finish(m.inspection?{projectId,processId,taskId:m.taskId,inspection:m.inspection}:null);
      };
      const timer=setTimeout(()=>finish(null),1700);
      window.addEventListener('message',receive);
      child.postMessage({type:'forge.canvas.shell-inspect/1',requestId},location.origin);
    });
  }
  function ensureEvents() {
    if(eventSource||!listeners.size)return;
    eventSource=new EventSource('/api/events');
    eventSource.addEventListener('open',()=>setSessionState(true));
    eventSource.addEventListener('error',()=>setSessionState(false,'host_connection_lost'));
    for(const name of ['orchestrator-changed','run-started','task-stage','task-stream','task-provider-navigation','task-reconciled']) {
      eventSource.addEventListener(name,event=>{
        let payload;try{payload=JSON.parse(event.data);}catch{return;}
        for(const callback of listeners.get(name)||[])callback(payload);
      });
    }
    eventSource.addEventListener('ui-inspection',async event=>{
      let request;try{request=JSON.parse(event.data);}catch{return;}
      if(typeof request.id!=='string'||typeof request.clientId!=='string')return;
      let state=null,canvas=null;
      if(transportState==='ready'){
        try{
          const {inspectForgeAppUiDom}=await import('/src/forge-app-ui-dom.mjs');
          if(transportState==='ready')
            state=inspectForgeAppUiDom({mode:'inspect'}).state;
          if(state&&transportState==='ready')canvas=await inspectOpenCanvas();
        }catch{}
      }
      const focused=typeof document.hasFocus==='function'&&document.hasFocus();
      const visible=document.visibilityState==='visible';
      try{await fetch('/api/ui-inspection',{method:'POST',credentials:'same-origin',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({id:request.id,clientId:request.clientId,focused,visible,
          available:Boolean(state)&&transportState==='ready',
          ...(state&&transportState==='ready'?{state,canvas}:{})})});}catch{}
    });
    eventSource.addEventListener('confirm',event=>{
      let request;try{request=JSON.parse(event.data);}catch{return;}
      confirmationQueue.push(request);showNextConfirmation();
    });
  }
  function showNextConfirmation() {
    if(activeConfirmation||!confirmationQueue.length)return;
    const dialog=document.getElementById('hostBrowserConfirmation');
    activeConfirmation=confirmationQueue.shift();
    confirmationResolution='idle';
    if(!dialog){void resolveConfirmation(false);return;}
    document.getElementById('hostBrowserConfirmationTitle').textContent=activeConfirmation.title||'Confirmar ação';
    document.getElementById('hostBrowserConfirmationMessage').textContent=activeConfirmation.message||'';
    document.getElementById('hostBrowserConfirmationDetail').textContent=activeConfirmation.detail||'';
    document.getElementById('hostBrowserConfirmationApprove').textContent=activeConfirmation.approveLabel||'Confirmar';
    document.getElementById('hostBrowserConfirmationCancel').textContent=activeConfirmation.cancelLabel||'Cancelar';
    dialog.dataset.confirmationId=String(activeConfirmation.id||'');
    if(!dialog.open)dialog.showModal();
    updateConfirmationControls();
  }
  async function resolveConfirmation(approved) {
    const request=activeConfirmation;
    if(!request||confirmationResolution!=='idle')return;
    if(!sessionReady) {
      updateConfirmationControls();
      return;
    }
    confirmationResolution='submitting';
    updateConfirmationControls();
    try {
      const response=await fetch('/api/confirmation',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({id:request.id,approved})});
      if(response.status===401) {
        confirmationResolution='expired';
        setSessionState(false,'host_session_required');
        updateConfirmationControls();
        return;
      }
      if(response.status===409) {
        confirmationResolution='expired';
        updateConfirmationControls();
        return;
      }
      if(!response.ok)throw new Error('confirmation_response_unknown');
      activeConfirmation=null;
      confirmationResolution='idle';
      const dialog=document.getElementById('hostBrowserConfirmation');
      if(dialog?.open)dialog.close();
      if(dialog)delete dialog.dataset.confirmationId;
      updateConfirmationControls();
      showNextConfirmation();
    } catch {
      confirmationResolution='unknown';
      setSessionState(false,'host_confirmation_outcome_unknown');
      updateConfirmationControls();
    }
  }
  function subscribe(name,callback) {
    if(typeof callback!=='function')throw new TypeError('event_callback_required');
    let set=listeners.get(name);if(!set)listeners.set(name,set=new Set());set.add(callback);
    void ready.then(()=>ensureEvents());
    return ()=>{set.delete(callback);if(!set.size)listeners.delete(name);if(!listeners.size&&eventSource){eventSource.close();eventSource=null;}};
  }

  const api={};
  const methods={
    coordinatorChatStatus:[],chatgptPlanStatus:[],chatgptPlanDisconnect:[],
    orchestratorInvoke:['operation','input'],orchestratorMcp:['message'],
    forgeUserNoteCreate:['payload'],
    supervisorStatus:[],setTaskSupervisorRole:['taskId','role'],
    supervisorRecoverable:['payload'],supervisorInspect:['payload'],
    workspace:[],setWorkspaceNavigation:['navigation'],listTasks:[],createTask:['title'],getTask:['id'],getTaskDraft:['id'],openTask:['id'],inspectLinkedThread:['taskId'],loadMessagePage:['taskId','before'],
    renameTask:['taskId','title'],setDraft:['taskId','content','revision'],resumeCapsule:['id'],rotateConversation:['id'],
    upsertProjectMemory:['taskId','item'],archiveProjectMemory:['taskId','memoryId'],scanMemoryCandidates:['taskId'],
    reviewMemoryCandidate:['taskId','candidateId','action','changes'],send:['payload'],labProfileProof:[],labBuildProof:[],providerStatus:[],
    providerDiagnostic:[],getObserverMode:[],setObserverMode:['mode'],login:[],home:[],reload:[],setChatVisible:['visible']
  };
  for(const [name,parameters] of Object.entries(methods))api[name]=(...args)=>invoke(name,...parameters.map((_,index)=>args[index]));
  api.forgeLivePreviewStatus=async projectId=>{
    if(!sessionReady)throw Error('host_session_required');
    const response=await fetch('/api/live-preview?projectId='+encodeURIComponent(projectId),{credentials:'same-origin',cache:'no-store'});
    if(!response.ok)throw Error('forge_preview_status_unavailable');
    return response.json();
  };
  api.chatgptPlanLogin=async()=>{
    const result=await invoke('chatgptPlanLogin');
    let authorization;
    try {authorization=new URL(result?.authorizationUrl);} catch {throw Object.assign(new Error('chatgpt_authorization_url_invalid'),{code:'chatgpt_authorization_url_invalid'});}
    if(authorization.protocol!=='https:'||authorization.hostname!=='auth.openai.com'||
      authorization.pathname!=='/api/accounts/authorize')
      throw Object.assign(new Error('chatgpt_authorization_url_invalid'),{code:'chatgpt_authorization_url_invalid'});
    location.assign(authorization.href);
    return {opening:true};
  };
  api.onOrchestratorChanged=callback=>subscribe('orchestrator-changed',callback);
  api.onRunStarted=callback=>subscribe('run-started',callback);
  api.onTaskStage=callback=>subscribe('task-stage',callback);
  api.onTaskStream=callback=>subscribe('task-stream',callback);
  api.onTaskProviderNavigation=callback=>subscribe('task-provider-navigation',callback);
  api.onTaskReconciled=callback=>subscribe('task-reconciled',callback);
  Object.defineProperty(window,'ordax',{value:api,configurable:false,writable:false});
  Object.defineProperty(window,'ordaxHost',{value:Object.freeze({ready,hostMode:true}),configurable:false,writable:false});
  document.documentElement.dataset.ordaxHostUi='true';
  document.getElementById('hostBrowserConfirmationApprove')?.addEventListener('click',event=>{
    event.preventDefault();const dialog=document.getElementById('hostBrowserConfirmation');
    if(dialog?.dataset.confirmationId)void resolveConfirmation(true);
  });
  document.getElementById('hostBrowserConfirmationCancel')?.addEventListener('click',event=>{
    event.preventDefault();const dialog=document.getElementById('hostBrowserConfirmation');
    if(dialog?.dataset.confirmationId)void resolveConfirmation(false);
  });
  document.getElementById('hostBrowserConfirmation')?.addEventListener('cancel',event=>{
    event.preventDefault();const dialog=event.currentTarget;
    if(dialog.dataset.confirmationId)void resolveConfirmation(false);
  });
  shutdownButton?.addEventListener('click',async()=>{
    shutdownButton.disabled=true;
    if(shutdownStatus)shutdownStatus.textContent='Encerrando o processo do OrdaX…';
    try {
      if(!sessionReady)throw new Error('host_session_required');
      const response=await fetch('/api/shutdown',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'});
      if(!response.ok)throw new Error('shutdown_rejected');
      if(shutdownStatus)shutdownStatus.textContent='Solicitação recebida. O serviço local será encerrado.';
    } catch {
      setSessionState(false,'host_request_outcome_unknown');
      shutdownButton.disabled=false;
      if(shutdownStatus)shutdownStatus.textContent='Resultado do encerramento incerto. Verifique se o serviço continua ativo antes de tentar novamente.';
    }
  });
  reconnectButton?.addEventListener('click',()=>scheduleReconnect(true));
  window.addEventListener('online',()=>scheduleReconnect(true));
  window.addEventListener('focus',()=>scheduleReconnect(true));
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')scheduleReconnect(true);});
})();

