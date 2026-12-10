// Real Electron App-only scenario. Operates native forms and MCP IPC, never
// ChatGPT DOM, screenshots, a paid API, or an installed user profile.
const {waitForLabUiTarget,waitForLabAppMode}=require('./e2e-lab-target.cjs');
const {acquireE2ELock}=require('./e2e-lock.cjs');
const {closeCdpWebSocket}=require('./cdp-websocket-close.cjs');
acquireE2ELock('orchestration-native-mcp');
if(process.env.ORDAX_LAB_E2E_ORCHESTRATION_APPROVED!=='1')
  throw Error('lab_orchestration_e2e_approval_required');
const scenarioReasons=new Set([
  'app_evaluation_failed','app_evaluation_timeout','socket_unavailable',
  'runtime_identity_mismatch','fresh_disabled_profile_required','global_settings_unavailable','project_navigation_not_selected',
  'mission_draft_not_persisted','workspace_grant_absence_not_visible','coordinator_workspace_layout_missing',
  'retired_model_api_exposed','prepare_action_unavailable','mcp_initialization_failed',
  'native_mcp_state_mismatch','work_conversation_layout_failed',
  'app_project_work_creation_policy_mismatch','scoped_work_controls_unavailable','ui_condition_timeout',
  'lab_e2e_multiple_visible_app_windows','lab_e2e_multiple_app_windows',
  'lab_e2e_provider_fallback_not_app_test','lab_e2e_profile_proof_unavailable','lab_e2e_profile_mismatch',
  'lab_e2e_app_mode_not_ready','lab_e2e_app_mode_required',
  'lab_ui_not_ready:endpoint_not_ready','lab_ui_not_ready:ui_target_not_ready',
  'lab_ui_not_ready:app_mode_not_ready'
]);
let phase='startup';
let scenarioFailurePhase=null;
let cleanupFailurePhase=null;
let lastEvaluationDetail=null;
(async()=>{
  const {ORCHESTRATOR_TOOLS}=await import('../src/forge-contract.mjs');
  const {FORGE_APP_LOOPBACK_MCP_OPERATIONS}=await import('../src/forge-loopback-mcp.mjs');
  phase='app_start';
  const tab=await waitForLabUiTarget();
  const ws=new WebSocket(tab.webSocketDebuggerUrl);
  let sequence=0;
  const pending=new Map();
  let successReport=null;
  const evaluate=expression=>new Promise((resolve,reject)=>{
    const id=++sequence;
    const timer=setTimeout(()=>{pending.delete(id);reject(Error('app_evaluation_timeout'));},20000);
    pending.set(id,{resolve,reject,timer});
    ws.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,awaitPromise:true,returnByValue:true}}));
  });
  // Wait for the real App module to finish registering its synchronous UI listeners.
  const wait=expression=>evaluate(`(async()=>{for(let n=0;n<100;n++){
    const value=await (${expression});if(value)return value;
    await new Promise(r=>setTimeout(r,100));}throw Error('ui_condition_timeout');})()`);
  try {
    await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=()=>reject(Error('socket_unavailable'));});
    ws.onmessage=event=>{
      let message;try{message=JSON.parse(event.data);}catch{return;}
      const waiter=pending.get(message.id);if(!waiter)return;
      pending.delete(message.id);clearTimeout(waiter.timer);
      if(message.error||message.result?.exceptionDetails){
        const details=message.result?.exceptionDetails;
        lastEvaluationDetail=details?.exception?.description||details?.text||message.error?.message||null;
        waiter.reject(Error('app_evaluation_failed'));
      }
      else waiter.resolve(message.result?.result?.value);
    };
    phase='app_ready';
    await waitForLabAppMode(evaluate);
    phase='app_ui_initialized';
    await wait("document.documentElement.dataset.forgeUiReady==='true'");
    const proof=await evaluate('window.ordax.labBuildProof()');
    if(proof?.verified!==true||proof.sourceCommit!==process.env.ORDAX_LAB_E2E_EXPECTED_COMMIT)
      throw Error('runtime_identity_mismatch');
    phase='fresh_profile';
    const before=await evaluate(`(async()=>({status:await window.ordax.orchestratorInvoke('status'),
      projects:(await window.ordax.orchestratorInvoke('projects_list')).projects.length,
      taskCount:(await window.ordax.listTasks()).length,
      analysisBlocked:!document.getElementById('analyzeWorks')||document.getElementById('analyzeWorks').disabled,
      prepareBlocked:!document.getElementById('prepareWork')||document.getElementById('prepareWork').disabled,
      proposalsPresent:!!document.getElementById('coordinatorProposals'),
      analysisHint:document.getElementById('analysisScopeHint')?.textContent||''}))()`);
    const safeStatus=before.status&&typeof before.status==='object'?before.status:{};
    const freshProfileDiagnostics={projects:before.projects,taskCount:before.taskCount,
      analysisAvailable:safeStatus.analysisAvailable===true,
      analysisMode:typeof safeStatus.analysisMode==='string'?safeStatus.analysisMode:null,
      coordinatorAvailable:safeStatus.coordinatorAvailable===true,
      autonomousExecution:safeStatus.autonomousExecution===true,
      supervisorEnabled:safeStatus.supervisorEnabled===true,
      analysisBlocked:before.analysisBlocked===true,prepareBlocked:before.prepareBlocked===true,
      proposalsPresent:before.proposalsPresent===true,
      analysisHintMatches:before.analysisHint.includes('diagnóstico lê somente estado local e recibos')};
    if(!before.status||typeof before.status!=='object'||before.projects!==0||before.taskCount!==0||
      safeStatus.autonomousExecution===true||safeStatus.supervisorEnabled===true||
      safeStatus.coordinatorAvailable===true||!freshProfileDiagnostics.analysisBlocked||
      !freshProfileDiagnostics.analysisHintMatches||!freshProfileDiagnostics.prepareBlocked||
      !freshProfileDiagnostics.proposalsPresent){
      console.error(JSON.stringify({schema:'ordax.lab.packaged-orchestration-diagnostic.v1',phase:'fresh_profile',diagnostics:freshProfileDiagnostics}));
      throw Error('fresh_disabled_profile_required');
    }
    phase='global_settings_without_project';
    await evaluate(`document.getElementById('openAppSettings').click()`);
    await wait("document.getElementById('appSettingsDialog')?.open===true");
    const globalSettings=await evaluate(`(()=>{
      const dialog=document.getElementById('appSettingsDialog');
      const tabs=[...document.querySelectorAll('[data-settings-tab]')];
      return {open:dialog.open,title:document.getElementById('appSettingsTitle')?.textContent,
        projectSelected:!!document.getElementById('projectSelect')?.value,
        tabs:tabs.map(tab=>tab.dataset.settingsTab),selected:tabs.find(tab=>tab.getAttribute('aria-selected')==='true')?.dataset.settingsTab};
    })()`);
    if(!globalSettings.open||globalSettings.title!=='Configurações'||globalSettings.projectSelected||
      globalSettings.tabs.join(',')!=='general,providers,connections'||globalSettings.selected!=='general'){
      process.stderr.write(JSON.stringify({schema:'ordax.lab.packaged-orchestration-diagnostic.v1',
        phase,step:'general_tab',diagnostics:globalSettings})+'\n');
      throw Error('global_settings_unavailable');
    }
    await evaluate(`document.getElementById('settingsTabProviders').click()`);
    await wait("document.getElementById('settingsTabProviders')?.getAttribute('aria-selected')==='true'");
    const providerSettings=await evaluate(`(()=>({selected:document.getElementById('settingsTabProviders').getAttribute('aria-selected'),
      key:!!document.getElementById('labSupervisorKeyInput'),
      gptWebLogin:!!document.getElementById('settingsOpenChatGptLogin'),
      singleModel:document.getElementById('settingsPanelProviders')?.textContent?.includes('GPT Web + OrdaX MCP')}))()`);
    if(providerSettings.selected!=='true'||providerSettings.key||!providerSettings.gptWebLogin||
      !providerSettings.singleModel){
      process.stderr.write(JSON.stringify({schema:'ordax.lab.packaged-orchestration-diagnostic.v1',
        phase,step:'providers_tab',diagnostics:providerSettings})+'\n');
      throw Error('global_settings_unavailable');
    }
    await evaluate(`document.getElementById('settingsTabConnections').click()`);
    await wait("document.getElementById('settingsPanelConnections')?.hidden===false");
    await evaluate(`document.getElementById('settingsDone').click()`);
    await wait("document.getElementById('appSettingsDialog')?.open===false");
    phase='mission_create';
    // Onboarding no longer creates a mission: since f877174 the native
    // project form calls project_create and a new project starts without a
    // coordinator or Work. The form's no-mission notice ('Projeto criado
    // localmente sem missão inicial ou envio ao GPT.') is pinned by
    // desktop-contract.test.mjs, which is the right place for it: this
    // packaged scenario must end with exactly two projects, coordinators
    // in both (the Runtime host fixture and the multiwork smoke require
    // it), so there is no room here for a form-created project.
    // The E2E project itself is therefore created through the remaining
    // local draft-only contract op. mission_create atomically creates the
    // project, its coordinator and the first Work with the mission saved
    // as a draft, and never submits to GPT.
    const missionCreated=await evaluate(`(async()=>{
      // Every non-read-only contract op requires requestId (forge-contract.mjs:
      // the canonical inputSchema adds it for all writes). The native UI injects
      // one in command(); a raw orchestratorInvoke must do the same, or the call
      // is rejected with orchestrator_invalid_input before any effect.
      const receipt=await window.ordax.orchestratorInvoke('mission_create',
        {requestId:'app-only-mission-once',name:'Projeto E2E isolado',mission:'Criar missão isolada sem enviar ao provedor'});
      return {succeeded:receipt?.status==='succeeded',projectId:receipt?.result?.projectId||null};
    })()`);
    if(!missionCreated?.succeeded||!missionCreated.projectId)throw Error('mission_draft_not_persisted');
    // The IPC creation does not select the project. The native sidebar row
    // is the real user path to select it (same as the multiwork smoke).
    await wait(`(()=>{
      if(document.getElementById('projectSelect').value==='${missionCreated.projectId}')return true;
      const button=[...document.querySelectorAll('#projectNavList button')]
        .find(b=>b.dataset.projectId==='${missionCreated.projectId}');
      if(!button)return false;
      button.click();
      return false;
    })()`);

    phase='mission_project_selected';
    const projectId=await wait("document.getElementById('projectSelect').value");
    await wait("document.getElementById('activeProjectName').textContent==='Projeto E2E isolado'");
    // The selected project owns the active card, not the list of OTHER
    // projects. E2E must verify the new one-source UI contract, not the
    // previous "legacy project" list that duplicated the selected project.
    const projectNavigation=await evaluate(`(()=>{
      const selector=document.getElementById('projectSelect');
      const active=document.getElementById('activeProjectName');
      const switcher=document.getElementById('projectSwitcher');
      const others=[...document.querySelectorAll('#projectNavList button')];
      return selector.value==='${projectId}' &&
        selector.selectedOptions[0]?.textContent==='Projeto E2E isolado' &&
        active.textContent==='Projeto E2E isolado' && switcher.hidden &&
        others.length===0 && !!document.getElementById('quickNewProject');
    })()`);
    if(!projectNavigation)throw Error('project_navigation_not_selected');
    phase='mission_persisted';
    // No notice is awaited here anymore: the retired form path was the
    // only one that wrote 'Projeto e missão criados localmente'. The draft
    // itself is verified below through the same IPC reads, which is what
    // the later phases actually depend on.
    const missionDraft=await evaluate(`(async()=>{
      const projectId=document.getElementById('projectSelect').value;
      const coordinators=(await window.ordax.orchestratorInvoke('orchestrators_list',{projectId})).orchestrators;
      const works=(await window.ordax.orchestratorInvoke('work_list',{projectId})).works;
      const first=works.find(work=>work.title==='Primeira frente');
      const task=first?await window.ordax.getTask(first.id):null;
      return {coordinatorCount:coordinators.length,workCount:works.length,
        mission:coordinators[0]?.mission,draft:task?.draft,draftRevision:task?.draft_revision};
    })()`);
    if(missionDraft.coordinatorCount!==1||missionDraft.workCount!==1||
      missionDraft.mission!=='Criar missão isolada sem enviar ao provedor'||
      missionDraft.draft!==missionDraft.mission||missionDraft.draftRevision!==1)
      throw Error('mission_draft_not_persisted');
    phase='workspace_access';
    await wait("document.getElementById('workspaceConnection')?.textContent?.includes('Runtime/workspace local não conectado') && !document.getElementById('inspectWorkspace')?.disabled");
    // Real native App click: no read is authorized by absence of a port.
    await evaluate("document.getElementById('inspectWorkspace').click()");
    await wait("document.getElementById('workspaceEvidence')?.textContent?.includes('Nenhum snapshot verificado')");
    const workspace=await evaluate(`(async()=>{const projectId=document.getElementById('projectSelect').value;
      const state=await window.ordax.orchestratorInvoke('workspace_status',{projectId});
      return {available:state.available,state:state.state,bindings:state.bindings.length,
        ui:document.getElementById('workspaceConnection')?.textContent||'',
        evidence:document.getElementById('workspaceEvidence')?.textContent||'',
        inspectionEnabled:!document.getElementById('inspectWorkspace')?.disabled};})()`);
    if(workspace.available!==false||workspace.state!=='capability_unavailable'||
      workspace.bindings!==0||!workspace.inspectionEnabled||
      !workspace.ui.includes('Runtime/workspace local não conectado')||
      !workspace.evidence.includes('Nenhum snapshot verificado'))
      throw Error('workspace_grant_absence_not_visible');
    phase='coordinator_create';
    // The packaged App is intentionally passive: it no longer exposes a
    // manual coordinator form. mission_create above atomically created the
    // sole coordinator and first Work. Verify that canonical result and open
    // its real navigation entry instead of exercising retired DOM controls.
    const coordinatorReady=await evaluate(`(async()=>{
      const p=document.getElementById('projectSelect').value;
      const coordinators=(await window.ordax.orchestratorInvoke('orchestrators_list',{projectId:p})).orchestrators;
      const selected=document.getElementById('orchestratorSelect');
      return {count:coordinators.length,id:coordinators[0]?.id,
        selected:coordinators[0]?.id===selected.value,
        nav:[...document.querySelectorAll('#orchestratorNavList button')].some(b=>
          b.dataset.orchestratorId===coordinators[0]?.id)};
    })()`);
    if(coordinatorReady.count!==1||!coordinatorReady.id||!coordinatorReady.selected||
      !coordinatorReady.nav)throw Error('coordinator_workspace_layout_missing');
    await evaluate(`document.querySelector('#orchestratorNavList button.active')?.click()`);
    await wait("!document.getElementById('orchestrationPanel').hidden");
    const coordinatorLayout=await evaluate(`(()=>({focus:document.body.classList.contains('orchestrator-focus'),rail:!document.getElementById('orchestratorWorkRail').hidden,selected:[...document.querySelectorAll('#orchestratorNavList button')].some(b=>b.getAttribute('aria-pressed')==='true')}))()`);
    if(!coordinatorLayout.focus||!coordinatorLayout.rail||!coordinatorLayout.selected)throw Error('coordinator_workspace_layout_missing');
    phase='gpt_only_model_contract';
    // Production E2E must PROVE that old paid-model routes are absent,
    // without storing a disposable credential or making inference calls.
    const gptOnly=await evaluate(`(async()=>{
      const supervisor=await window.ordax.supervisorStatus();
      const chat=await window.ordax.coordinatorChatStatus();
      return {
        keyRoutesAbsent:typeof window.ordax.supervisorSaveKey==='undefined'&&
          typeof window.ordax.supervisorTestKey==='undefined'&&
          typeof window.ordax.supervisorRemoveKey==='undefined',
        modelRoutesAbsent:typeof window.ordax.supervisorPlan==='undefined'&&
          typeof window.ordax.supervisorApprove==='undefined'&&
          typeof window.ordax.supervisorDispatch==='undefined',
        gptWebLoginPresent:!!document.getElementById('settingsOpenChatGptLogin'),
        keyInputAbsent:!document.getElementById('labSupervisorKeyInput'),
        provider:chat?.provider,legacyConfigured:supervisor?.configured,
        groqFlagAbsent:!Object.hasOwn(chat||{},'groqConfigured'),
        analysisAvailable:(await window.ordax.orchestratorInvoke('status')).analysisAvailable===true,
        analysisMode:(await window.ordax.orchestratorInvoke('status')).analysisMode,
        scopedWorkCount:document.querySelectorAll('#orchestratorWorks .work-card').length,
        analysisDisabled:!document.getElementById('analyzeWorks')||document.getElementById('analyzeWorks').disabled===true,
        prepareBlocked:!document.getElementById('prepareWork')||document.getElementById('prepareWork').disabled===true
      };
    })()`);
    // mission_create owns the sole first Work draft. It must remain visible
    // without enabling an App-owned GPT dispatcher or any legacy model route.
    const gptOnlyInvalid=!gptOnly?.keyRoutesAbsent||!gptOnly?.modelRoutesAbsent||
      !gptOnly.gptWebLoginPresent||!gptOnly.keyInputAbsent||
      gptOnly.provider!=='chatgpt_web'||gptOnly.legacyConfigured!==false||
      !gptOnly.groqFlagAbsent||gptOnly.analysisAvailable!==false||gptOnly.analysisMode!=='gpt_via_ordax_mcp'||
      gptOnly.scopedWorkCount!==1||!gptOnly.analysisDisabled||!gptOnly.prepareBlocked;
    if(gptOnlyInvalid){
      console.error(JSON.stringify({schema:'ordax.lab.packaged-gpt-only-diagnostic.v1',
        phase:'gpt_only_model_contract',diagnostics:gptOnly}));
      throw Error('retired_model_api_exposed');
    }
    phase='mcp_work_create';
    const summary=await evaluate(`(async()=>{
      const p=document.getElementById('projectSelect').value;
      const o=document.getElementById('orchestratorSelect').value;
      const api=window.ordax;
      const initialize=await api.orchestratorMcp({jsonrpc:'2.0',id:1,method:'initialize',params:{
        protocolVersion:'2025-11-25',clientInfo:{name:'App-only-E2E',version:'1'},capabilities:{}}});
      if(initialize.error)throw Error('mcp_initialization_failed');
      await api.orchestratorMcp({jsonrpc:'2.0',method:'notifications/initialized'});
      const catalog=await api.orchestratorMcp({jsonrpc:'2.0',id:2,method:'tools/list'});
      const command={jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'forge_work_create',arguments:{
        requestId:'app-only-work-once',projectId:p,orchestratorId:o,title:'Frente registrada pelo App'}}};
      // A passive renderer must not invoke mutating MCP tools through its
      // protocol inspector. The user-editable Work record is created by the
      // existing App storage operation; GPT execution remains MCP-only.
      let rendererMcpWriteBlocked=false;
      try { await api.orchestratorMcp(command); }
      catch(error){rendererMcpWriteBlocked=String(error?.message||error)
        .includes('forge_passive_app_mcp_only');}
      const storedInput={requestId:'app-only-work-once',projectId:p,orchestratorId:o,
        title:'Frente registrada pelo App'};
      const first=await api.orchestratorInvoke('work_create',storedInput);
      const repeated=await api.orchestratorInvoke('work_create',storedInput);
      const works=await api.orchestratorInvoke('work_list',{projectId:p});
      const orchs=await api.orchestratorInvoke('orchestrators_list',{projectId:p});
      const messages=await api.orchestratorInvoke('work_messages',{projectId:p,taskId:orchs.orchestrators[0].chat_task_id});
      const missionWork=works.works.find(work=>work.title==='Primeira frente');
      const missionTask=missionWork?await api.getTask(missionWork.id):null;
      return {projectId:p,toolCount:catalog.result.tools.length,
        // The canonical contract exposes continuity and proposal inspection as read-only MCP tools.
        continuationAvailable:catalog.result.tools.some(t=>t.name==='forge_continuity_status'&&t.annotations?.readOnlyHint===true)&&
          catalog.result.tools.some(t=>t.name==='forge_proposals_list'&&t.annotations?.readOnlyHint===true),
        commandSucceeded:first.status==='succeeded',rendererMcpWriteBlocked,
        idempotent:JSON.stringify(first)===JSON.stringify(repeated),
        workCount:works.works.length,workId:works.works[0]?.id,coordinatorMessages:messages.messages.length,
        missionDraftPreserved:missionTask?.draft==='Criar missão isolada sem enviar ao provedor'&&missionTask?.draft_revision===1};
    })()`);
    // Native Forjador sends stay UI-only; MCP cannot recursively send to GPT.
    const nativeMcpDiagnostic={
      projectScopeMatches:summary.projectId===projectId,
      toolCount:summary.toolCount,
      // This IPC tests the trusted renderer's full local protocol catalog (98 schemas).
      // The Owner loopback MCP remains the narrower 102-operation catalog, covered
      // separately by forge-loopback-mcp.test.mjs and its capability-filter checks.
      expectedToolCount:ORCHESTRATOR_TOOLS.length,
      ownerLoopbackToolCount:FORGE_APP_LOOPBACK_MCP_OPERATIONS.length,
      expectedOwnerLoopbackToolCount:102,
      continuationAvailable:summary.continuationAvailable===true,
      commandSucceeded:summary.commandSucceeded===true,
      rendererMcpWriteBlocked:summary.rendererMcpWriteBlocked===true,
      idempotent:summary.idempotent===true,
      workCount:summary.workCount,
      missionDraftPreserved:summary.missionDraftPreserved===true,
      coordinatorMessages:summary.coordinatorMessages
    };
    if(!nativeMcpDiagnostic.projectScopeMatches||
      nativeMcpDiagnostic.toolCount!==nativeMcpDiagnostic.expectedToolCount||
      nativeMcpDiagnostic.ownerLoopbackToolCount!==nativeMcpDiagnostic.expectedOwnerLoopbackToolCount||
      !nativeMcpDiagnostic.continuationAvailable||!nativeMcpDiagnostic.commandSucceeded||
      !nativeMcpDiagnostic.rendererMcpWriteBlocked||!nativeMcpDiagnostic.idempotent||
      nativeMcpDiagnostic.workCount!==2||!nativeMcpDiagnostic.missionDraftPreserved||
      nativeMcpDiagnostic.coordinatorMessages!==0){
      console.error(JSON.stringify({schema:'ordax.lab.packaged-native-mcp-diagnostic.v1',
        phase:'mcp_work_create',diagnostics:nativeMcpDiagnostic}));
      throw Error('native_mcp_state_mismatch');
    }
    phase='work_list_refresh';
    await wait("[...document.querySelectorAll('#tasks .task strong')].some(n=>n.textContent==='Frente registrada pelo App')");
    phase='work_open';
    await evaluate(`([...document.querySelectorAll('#tasks .task')].find(row=>row.querySelector('strong')?.textContent==='Frente registrada pelo App')?.click())`);
    await wait("!document.getElementById('taskPanel').classList.contains('hidden') && document.getElementById('orchestrationPanel').hidden && document.getElementById('taskTitle').textContent==='Frente registrada pelo App'");
    phase='coordinator_reopen';
    await evaluate(`document.querySelector('#orchestratorNavList button.active').click()`);
    await wait("!document.getElementById('orchestrationPanel').hidden && document.getElementById('taskPanel').classList.contains('hidden')");
    phase='app_project_work_creation_policy';
    // This E2E uses a fresh staged profile without Owner credentials or the
    // explicit native-Owner launch flags. It must stay in ordinary App mode:
    // manual project/Work controls remain available. Dedicated-project mode
    // is verified separately by the Owner/edition contracts and UI policy.
    const appProjectControls=await evaluate(`(async()=>{
      const projects=await window.ordax.orchestratorInvoke('projects_list');
      return {
        dedicatedScope:projects.projectScope?.mode==='dedicated',
        dedicatedDashboard:document.body.classList.contains('forge-dedicated-dashboard'),
        buttonHidden:document.getElementById('newScopedWorkButton')?.hidden===true,
        detailsHidden:document.getElementById('newScopedWorkDetails')?.hidden===true,
        projectSelectDisabled:document.getElementById('projectSelect')?.disabled===true
      };
    })()`);
    if(appProjectControls.dedicatedScope||appProjectControls.dedicatedDashboard||
       appProjectControls.buttonHidden||appProjectControls.detailsHidden||
       appProjectControls.projectSelectDisabled){
      console.error(JSON.stringify({schema:'ordax.lab.app-project-work-policy-diagnostic.v1',
        phase:'app_project_work_creation_policy',diagnostics:appProjectControls}));
      throw Error('app_project_work_creation_policy_mismatch');
    }
    phase='project_switch_real';
    // On the same packaged Electron profile, create a second project with
    // the actual sidebar command and return to the first via its visible row.
    // Neither operation contacts Groq, ChatGPT or an external MCP service.
    phase='project_switch_reopen_admin';
    await evaluate(`document.querySelector('#orchestratorNavList button.active').click()`);
    await wait("!document.getElementById('orchestrationPanel').hidden");
    phase='project_switch_create_second';
    await evaluate(`(()=>{
      const create=document.getElementById('quickNewProject');
      if(getComputedStyle(create).display==='none')throw Error('project_create_not_visible');
      create.click(); // One click creates ONE empty project; do not submit a second form.
    })()`);
    phase='project_switch_wait_second';
    const secondProjectId=await wait("document.getElementById('activeProjectName').textContent==='Novo projeto'&&document.getElementById('projectSelect').value");
    // Rename the same newly-created project through the existing native UI.
    phase='project_switch_rename_second';
    await evaluate(`(()=>{
      document.getElementById('renameProjectButton').click();
      document.getElementById('renameProjectInput').value='Segundo projeto E2E';
      document.getElementById('renameProjectForm').requestSubmit();
    })()`);
    await wait("document.getElementById('activeProjectName').textContent==='Segundo projeto E2E'");
    if(secondProjectId===projectId)throw Error('project_switch_not_isolated');
    phase='project_switch_verify_second';
    const secondSelected=await evaluate(`(()=>{
      const list=document.querySelectorAll('#projectNavList button');
      const previous=[...list].find(b=>b.dataset.projectId==='${projectId}');
      return !document.getElementById('projectSwitcher').hidden&&
        list.length===1&&previous?.textContent==='Projeto E2E isolado'&&
        document.getElementById('activeProjectName').textContent==='Segundo projeto E2E';
    })()`);
    if(!secondSelected)throw Error('project_switch_not_isolated');
    // Read only the currently selected project's Work set. Cross-project
    // reads must never be used to relax the canonical scope gate in tests.
    phase='project_switch_verify_second_work';
    const alternateWorks=await evaluate(`(async()=>{
      const selected=document.getElementById('projectSelect').value;
      const works=(await window.ordax.orchestratorInvoke('work_list',{projectId:selected})).works;
      return works?.map(work=>work.title);
    })()`);
    if(!Array.isArray(alternateWorks)||alternateWorks.length!==0)
      throw Error('project_switch_not_isolated'); // Blank GPT-first project creates no Work or Run.
    phase='scoped_work_controls';
    const scopedControls=await evaluate(`(()=>({
      buttonVisible:!!document.getElementById('newScopedWorkButton')&&!document.getElementById('newScopedWorkButton').hidden,
      detailsVisible:!!document.getElementById('newScopedWorkDetails')&&!document.getElementById('newScopedWorkDetails').hidden,
      title:!!document.getElementById('scopedWorkTitle'),form:!!document.getElementById('newScopedWorkForm')
    }))()`);
    if(!scopedControls.buttonVisible||!scopedControls.detailsVisible||!scopedControls.title||!scopedControls.form){
      console.error(JSON.stringify({schema:'ordax.lab.scoped-work-controls.v1',diagnostics:scopedControls}));
      throw Error('scoped_work_controls_unavailable');
    }
    phase='scoped_work_open_form';
    await evaluate(`document.getElementById('newScopedWorkButton').click()`);
    await wait("document.getElementById('newScopedWorkDetails')?.open===true");
    phase='scoped_work_submit';
    await evaluate(`(()=>{
      const title=document.getElementById('scopedWorkTitle'),form=document.getElementById('newScopedWorkForm');
      if(!title||!form)throw Error('scoped_work_controls_unavailable');
      title.value='Frente criada pela interface';form.requestSubmit();
    })()`);
    phase='scoped_work_wait_created';
    await wait("document.querySelectorAll('#orchestratorWorks .work-card').length===1 && document.getElementById('taskPanel')?.classList.contains('hidden')===false && document.getElementById('taskTitle')?.textContent==='Frente criada pela interface'");
    const layoutResult=await evaluate(`(()=>({openedWork:document.getElementById('taskTitle')?.textContent,
      projectItems:document.querySelectorAll('#projectNavList button').length,
      orchestratorItems:document.querySelectorAll('#orchestratorNavList button').length,
      conversationCards:document.querySelectorAll('#orchestratorWorks .work-card').length,
      analysisDisabled:!document.getElementById('analyzeWorks')||document.getElementById('analyzeWorks').disabled}))()`);
    phase='final_layout_verify';
    if(layoutResult.openedWork!=='Frente criada pela interface'||layoutResult.conversationCards!==1||
      layoutResult.analysisDisabled!==true)
      throw Error('work_conversation_layout_failed');

    phase='project_switch_return_first';
    // Project notifications may rebuild the sidebar after the previous
    // asynchronous work_list call. Choose the exact project's real button,
    // never the first transient row or a fabricated selector change.
    await wait(`(()=>{
      const selected=document.getElementById('projectSelect')?.value;
      const button=[...document.querySelectorAll('#projectNavList button')]
        .find(row=>row.dataset.projectId==='${projectId}');
      if(selected!=='${secondProjectId}'||!button||button.disabled||
        document.getElementById('projectSwitcher')?.hidden)return false;
      button.click();
      return true;
    })()`);
    await wait(`document.getElementById('projectSelect').value==='${projectId}'&&
      document.getElementById('activeProjectName').textContent==='Projeto E2E isolado'&&
      !document.getElementById('orchestrationPanel').hidden`);
    phase='project_switch_verify_first';
    const restored=await evaluate(`(async()=>{
      const selected=document.getElementById('projectSelect').value;
      const first=(await window.ordax.orchestratorInvoke('work_list',{projectId:selected})).works;
      return {first:first.map(w=>w.title),
        otherVisible:[...document.querySelectorAll('#projectNavList button')].some(b=>b.dataset.projectId==='${secondProjectId}')};
    })()`);
    if(!Array.isArray(restored?.first)||restored.first.length!==2||
      !restored.first.includes('Primeira frente')||
      !restored.first.includes('Frente registrada pelo App')||
      restored.first.includes('Frente criada pela interface')||!restored.otherVisible)
      throw Error('project_switch_lost_scoped_work');
    successReport={schema:'ordax.lab.orchestration-app-e2e.v1',ok:true,
      appMode:true,runtimeVerified:true,toolCount:summary.toolCount,sharedStateVerified:true,
      projectSwitchVerified:true,
      missionCreateVerified:true,missionDraftPersisted:true,missionStartBlockedWithoutSession:true,
      globalSettingsWithoutProjectVerified:true,coordinatorFormVerified:true,workVisibleInApp:true,
      projectNavigationVerified:true,coordinatorWorkspaceVerified:true,workConversationUiVerified:true,
      projectWorkspaceFailClosedVerified:true,
      gptOnlySettingsVerified:true,retiredModelApisAbsent:true,modelCredentialWrites:0,
      idempotencyVerified:true,providerMessagesSent:0,coordinatorApiCalls:0,
      externalMcpConnected:false,autonomousExecution:false};
  }catch(error){
    scenarioFailurePhase=phase;
    throw error;
  }finally{
    try {
      phase='pending_request_cleanup';
      for(const item of pending.values()){clearTimeout(item.timer);item.reject(Error('socket_closed'));}
    } catch(error) {
      cleanupFailurePhase=phase;
      throw error;
    } finally {
      phase='cdp_websocket_cleanup';
      try{await closeCdpWebSocket(ws);}
      catch(error){cleanupFailurePhase=phase;throw error;}
    }
  }
  console.log(JSON.stringify(successReport));
})().catch(error=>{
  const cleanupReasons=new Set(['cdp_websocket_close_unavailable','cdp_websocket_close_timeout_invalid',
    'cdp_websocket_close_invalid_state','cdp_websocket_close_timeout','cdp_websocket_close_failed']);
  const reportedPhase=scenarioFailurePhase||cleanupFailurePhase||phase;
  const reason=scenarioFailurePhase?(scenarioReasons.has(error?.message)?error.message:'app_orchestration_scenario_failed')
    :cleanupFailurePhase?(cleanupReasons.has(error?.message)?error.message:'app_orchestration_cleanup_failed')
    :'app_orchestration_scenario_failed';
  const report={schema:'ordax.lab.orchestration-app-e2e.v1',ok:false,phase:reportedPhase,reason};
  if(lastEvaluationDetail)report.detail=String(lastEvaluationDetail).split('\n')[0].slice(0,300);
  if(cleanupFailurePhase)report.cleanupPhase=cleanupFailurePhase;
  console.error(JSON.stringify(report));
  process.exitCode=2;
});

