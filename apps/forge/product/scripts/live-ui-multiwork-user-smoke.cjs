// Packaged Windows Electron: one project coordinator, three independent Work
// conversations. No provider login, paid request, forged model reply, installed
// profile, App-owned GPT dispatcher or synthetic UI DOM.
const {waitForLabUiTarget,waitForLabAppMode}=require('./e2e-lab-target.cjs');
const {acquireE2ELock}=require('./e2e-lock.cjs');
const {closeCdpWebSocket}=require('./cdp-websocket-close.cjs');
acquireE2ELock('packaged-multiwork-user');
if(process.platform!=='win32'||process.env.GITHUB_ACTIONS!=='true'||
   process.env.ORDAX_LAB_E2E_ORCHESTRATION_APPROVED!=='1')
  throw Error('multiwork_packaged_ci_required');
const reasons=new Set(['multiwork_app_identity_invalid','multiwork_baseline_unavailable',
  'multiwork_project_unavailable',
  'multiwork_coordinator_selection_failed','multiwork_work_creation_failed',
  'multiwork_draft_unconfirmed','multiwork_draft_leaked',
  'multiwork_session_scope_wrong','multiwork_provider_send_unexpected',
  'multiwork_dom_timeout','multiwork_socket_unavailable',
  'multiwork_app_evaluation_failed']);
let phase='startup',failurePhase=null;
(async()=>{
  const tab=await waitForLabUiTarget();
  const ws=new WebSocket(tab.webSocketDebuggerUrl);
  let seq=0;const pending=new Map();
  const evaluate=source=>new Promise((resolve,reject)=>{
    const id=++seq;
    const timer=setTimeout(()=>{pending.delete(id);reject(Error('multiwork_dom_timeout'));},20000);
    pending.set(id,{resolve,reject,timer});
    ws.send(JSON.stringify({id,method:'Runtime.evaluate',
      params:{expression:source,awaitPromise:true,returnByValue:true}}));
  });
  let report=null;
  try{
    await new Promise((resolve,reject)=>{
      ws.onopen=resolve;ws.onerror=()=>reject(Error('multiwork_socket_unavailable'));
    });
    ws.onmessage=event=>{
      let message;try{message=JSON.parse(event.data);}catch{return;}
      const q=pending.get(message.id);if(!q)return;
      pending.delete(message.id);clearTimeout(q.timer);
      if(message.error||message.result?.exceptionDetails)
        q.reject(Error('multiwork_app_evaluation_failed'));
      else q.resolve(message.result?.result?.value);
    };
    phase='app_ready';
    await waitForLabAppMode(evaluate);
    const proof=await evaluate('window.ordax.labBuildProof()');
    if(proof?.verified!==true||proof.sourceCommit!==process.env.ORDAX_LAB_E2E_EXPECTED_COMMIT)
      throw Error('multiwork_app_identity_invalid');
    const wait=expression=>evaluate(`(async()=>{for(let i=0;i<90;i++){
      if(await (${expression}))return true;
      await new Promise(resolve=>setTimeout(resolve,100));
    }return false;})()`);
    phase='baseline';
    const initial=await evaluate(`(async()=>{
      const projects=(await window.ordax.orchestratorInvoke('projects_list')).projects;
      const p=projects.find(x=>x.name==='Projeto E2E isolado');
      if(!p)return null;
      const coordinators=(await window.ordax.orchestratorInvoke('orchestrators_list',
        {projectId:p.id})).orchestrators;
      const works=(await window.ordax.orchestratorInvoke('work_list',{projectId:p.id})).works;
      return {id:p.id,projectCount:projects.length,coordinatorIds:coordinators.map(a=>a.id),
        coordinatorId:coordinators[0]?.id,baselineWorkIds:works.map(w=>w.id),
        baselineWorkTitles:works.map(w=>w.title)};
    })()`);
    if(initial?.projectCount!==2||initial.coordinatorIds?.length!==1||
       initial.baselineWorkIds?.length!==2||
       !initial.baselineWorkTitles?.includes('Primeira frente')||
       !initial.baselineWorkTitles?.includes('Frente registrada pelo App')||
       !initial.coordinatorId)
      throw Error('multiwork_baseline_unavailable');
    const p=initial.id;
    phase='select_project';
    const selected=await wait(`(()=>{
      if(document.getElementById('projectSelect').value===${JSON.stringify(p)})return true;
      const btn=[...document.querySelectorAll('#projectNavList button')]
        .find(b=>b.dataset.projectId===${JSON.stringify(p)});
      if(!btn)return false;btn.click();return false;
    })()`);
    if(!selected||!(await wait(`document.getElementById('projectSelect').value===${JSON.stringify(p)}&&
      !document.getElementById('orchestrationPanel').hidden`)))
      throw Error('multiwork_project_unavailable');
    const coordinator=initial.coordinatorId;
    const tasks=[];
    const addConversation=async(title,coordinatorId,draft)=>{
      phase='create_work_'+tasks.length;
      const ready=await wait(`document.getElementById('orchestratorSelect').value===
        ${JSON.stringify(coordinatorId)}&&
        !document.getElementById('orchestrationPanel').hidden`);
      if(!ready)throw Error('multiwork_coordinator_selection_failed');
      await evaluate(`(()=>{
        document.getElementById('newScopedWorkButton').click();
        document.getElementById('scopedWorkTitle').value=${JSON.stringify(title)};
        document.getElementById('newScopedWorkForm').requestSubmit();
      })()`);
      if(!(await wait(`document.getElementById('taskTitle').textContent===
        ${JSON.stringify(title)}&&
        !document.getElementById('taskPanel').classList.contains('hidden')`))){
        // Diagnostic is limited to synthetic fixture booleans/counts, never
        // credentials, user content, or provider URLs. The gate still fails.
        try{
          const diagnostic=await evaluate(`(async()=>({
            taskTitleMatches:document.getElementById('taskTitle')?.textContent===
              ${JSON.stringify(title)},
            taskPanelVisible:!document.getElementById('taskPanel')?.classList.contains('hidden'),
            selectedCoordinator:document.getElementById('orchestratorSelect')?.value===
              ${JSON.stringify(coordinatorId)},
            workExists:(await window.ordax.orchestratorInvoke('work_list',
              {projectId:${JSON.stringify(p)}})).works.some(w=>w.title===${JSON.stringify(title)})
          }))()`);
          console.error(JSON.stringify({schema:'ordax.forge.packaged-work-create-diagnostic/1',
            phase,diagnostic}));
        }catch{}
        throw Error('multiwork_work_creation_failed');
      }
      const taskId=await evaluate("document.getElementById('taskId').textContent.trim()");
      if(!taskId||tasks.some(t=>t.taskId===taskId))
        throw Error('multiwork_work_creation_failed');
      phase='type_draft_'+tasks.length;
      await evaluate(`(()=>{
        const input=document.getElementById('prompt');
        input.value=${JSON.stringify(draft)};
        input.dispatchEvent(new Event('input',{bubbles:true}));
      })()`);
      const persisted=await wait(`(async()=>{
        const state=await window.ordax.getTaskDraft(${JSON.stringify(taskId)});
        return state?.draft===${JSON.stringify(draft)};
      })()`);
      if(!persisted)throw Error('multiwork_draft_unconfirmed');
      const availability=await evaluate(`(()=>({
        disabled:document.getElementById('send').disabled,
        sendReady:document.getElementById('composer').dataset.sendReady,
        taskVisible:document.getElementById('taskTitle').textContent
      }))()`);
      if(availability.sendReady==='true'||availability.disabled!==true)
        throw Error('multiwork_provider_send_unexpected');
      tasks.push({taskId,title,coordinatorId,draft});
      await evaluate("document.getElementById('taskBackToForjador').click()");
      if(!(await wait("!document.getElementById('orchestrationPanel').hidden")))
        throw Error('multiwork_coordinator_selection_failed');
    };
    const selectCoordinator=async id=>{
      phase='select_coordinator';
      const clicked=await evaluate(`(()=>{
        const row=[...document.querySelectorAll('#orchestratorNavList button')]
          .find(x=>x.dataset.orchestratorId===${JSON.stringify(id)});
        if(!row||row.disabled)return false;row.click();return true;
      })()`);
      if(!clicked||!(await wait(`document.getElementById('orchestratorSelect').value===
         ${JSON.stringify(id)}&&
         !document.getElementById('orchestrationPanel').hidden`)))
        throw Error('multiwork_coordinator_selection_failed');
    };
    await selectCoordinator(coordinator);
    await addConversation('Revisão visual E2E',coordinator,
      'Revisar legibilidade do painel sem enviar ao GPT - agente revisão');
    await selectCoordinator(coordinator);
    await addConversation('Implementar layout E2E',coordinator,
      'Construir componentes do layout - agente implementação');
    await addConversation('Testes e backend E2E',coordinator,
      'Validar SQLite, UI e MCP - agente backend');
    // User switches between three independent Work views under one coordinator.
    // Drafts and persisted Task identities may NEVER follow another Work.
    for(const item of [tasks[0],tasks[2],tasks[1],tasks[0]]){
      await selectCoordinator(item.coordinatorId);
      phase='open_conversation';
      const visible=await wait(`!!document.querySelector(
        '#tasks .task[data-id=${JSON.stringify(item.taskId)}]')`);
      if(!visible)throw Error('multiwork_session_scope_wrong');
      const opened=await evaluate(`(()=>{
        const button=[...document.querySelectorAll('#tasks .task')]
          .find(x=>x.dataset.id===${JSON.stringify(item.taskId)});
        if(!button)return false;button.click();return true;
      })()`);
      const ready=opened&&await wait(`document.getElementById('taskTitle').textContent===
        ${JSON.stringify(item.title)}&&
        document.getElementById('prompt').value===${JSON.stringify(item.draft)}`);
      if(!ready){
        // No drafts, user text, account data or provider URLs in diagnostics:
        // only booleans to distinguish stale UI from wrong SQLite identity.
        try{
          const proof=await evaluate(`(async()=>({
            expectedTaskVisible:document.getElementById('taskId').textContent.trim()===
              ${JSON.stringify(item.taskId)},
            titleMatches:document.getElementById('taskTitle').textContent===
              ${JSON.stringify(item.title)},
            inputMatches:document.getElementById('prompt').value===
              ${JSON.stringify(item.draft)},
            savedDraftMatches:(await window.ordax.getTaskDraft(
              ${JSON.stringify(item.taskId)})).draft===${JSON.stringify(item.draft)},
            panelVisible:!document.getElementById('taskPanel').classList.contains('hidden')
          }))()`);
          console.error(JSON.stringify({
            schema:'ordax.forge.packaged-multiwork-open-diagnostic/1',
            ordinal:tasks.indexOf(item),clicked:opened===true,proof}));
        }catch{}
        throw Error('multiwork_draft_leaked');
      }
      const state=await evaluate(`(async()=>({
        id:document.getElementById('taskId').textContent.trim(),
        draft:(await window.ordax.getTaskDraft(${JSON.stringify(item.taskId)})).draft,
        sendReady:document.getElementById('composer').dataset.sendReady
      }))()`);
      if(state.id!==item.taskId||state.draft!==item.draft||state.sendReady==='true')
        throw Error('multiwork_draft_leaked');
      await evaluate("document.getElementById('taskBackToForjador').click()");
      if(!(await wait("!document.getElementById('orchestrationPanel').hidden")))
        throw Error('multiwork_coordinator_selection_failed');
    }
    phase='backend_integrity';
    const integrity=await evaluate(`(async()=>{
      const api=window.ordax,p=${JSON.stringify(p)};
      const tasks=${JSON.stringify(tasks.map(x=>({taskId:x.taskId,title:x.title,coordinatorId:x.coordinatorId})))};
      const works=(await api.orchestratorInvoke('work_list',{projectId:p})).works;
      const source=await Promise.all(tasks.map(async item=>({
        ...item,draft:(await api.getTaskDraft(item.taskId)).draft,
        messages:(await api.orchestratorInvoke('work_messages',
          {projectId:p,taskId:item.taskId,limit:10})).messages.length
      })));
      const all=await api.listTasks();
      return {works,source,activeRuns:all.filter(x=>x.status==='running').length,
        totalNew:source.length};
    })()`);
    if(integrity.totalNew!==3||integrity.activeRuns!==0||
       integrity.source.some((x,i)=>x.messages!==0||x.draft!==tasks[i].draft)||
       tasks.some(x=>!integrity.works.some(w=>w.id===x.taskId&&
         w.orchestrator_id===x.coordinatorId&&w.provider_segments===0&&
         w.running_runs===0)))
      throw Error('multiwork_session_scope_wrong');
    const foreign=await evaluate(`(async()=>{
      const other=(await window.ordax.orchestratorInvoke('projects_list')).projects
        .find(project=>project.id!==${JSON.stringify(p)});
      if(!other)return null;
      const works=(await window.ordax.orchestratorInvoke('work_list',
        {projectId:other.id})).works;
      return {projectId:other.id,workIds:works.map(item=>item.id)};
    })()`);
    if(!foreign||foreign.workIds.some(id=>tasks.some(task=>task.taskId===id)))
      throw Error('multiwork_session_scope_wrong');
    report={schema:'ordax.forge.packaged-multiwork-user-e2e/1',ok:true,
      packagedElectron:true,nativeUiClicks:true,disposableProfile:true,
      coordinatorCount:1,independentConversations:3,
      switchSequenceVerified:4,draftPersistenceVerified:true,
      canonicalSQLiteVerified:true,unconfirmedGptReplies:0,
      realGptRepliesVerified:false,providerMessagesSent:0,
      crossWorkLeakDetected:false,parallelGptExecutionVerified:false};
  }catch(e){failurePhase=phase;throw e;}
  finally{
    for(const q of pending.values()){clearTimeout(q.timer);q.reject(Error('socket_closed'));}
    pending.clear();
    await closeCdpWebSocket(ws);
  }
  console.log(JSON.stringify(report));
})().catch(error=>{
  console.error(JSON.stringify({schema:'ordax.forge.packaged-multiwork-user-e2e/1',
    ok:false,phase:failurePhase||phase,
    reason:reasons.has(error?.message)?error.message:'multiwork_scenario_unconfirmed'}));
  process.exitCode=2;
});
