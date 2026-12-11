import fs from 'node:fs';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {Store,MESSAGE_PAGE_SIZE} from '../src/store.mjs';
import {createOrchestratorKernel} from '../src/orchestrator-kernel.mjs';
import {createTaskUiHandlers} from '../src/task-ui-handlers.mjs';
import {ORCHESTRATOR_TOOLS} from '../src/forge-contract.mjs';
import {assertPassiveUiOperation,assertPassiveUiMcpMessage} from '../src/forge-passive-ui-policy.mjs';
import {createHostBrowserServer} from './host-browser-server.mjs';
import {ForgeMcpOwnerTrust} from '../src/forge-mcp-owner-trust.mjs';
import {startForgeScheduleSweeper} from '../src/forge-project-schedules.mjs';
import {createForgeRemoteMcpOwner,FORGE_NODE_REMOTE_MCP_OPERATIONS,FORGE_NODE_NATIVE_REMOTE_MCP_OPERATIONS,
  FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS} from '../src/forge-remote-mcp-owner.mjs';
import {createForgeNodeNativeOwnerPorts} from '../src/forge-node-native-owner-ports.mjs';
import {activateDedicatedForgeProject,activateUnifiedForgeProjects,readDedicatedForgeProject} from '../src/forge-dedicated-project.mjs';
import {createForgeOrdaxRepositoryCatalog} from '../src/forge-ordax-repository-catalog.mjs';
import {createForgeOrdaxProductMcp} from '../src/forge-ordax-product-mcp.mjs';
import {ForgeRepositoryOwnerReadPort,ForgeRepositoryOwnerWritePort} from '../src/forge-repository-owner-read-port.mjs';
import {ForgeRepositoryOwnerProcessPort} from '../src/forge-repository-owner-process-port.mjs';
import {isForgeCanvasParentOrigin} from '../src/forge-canvas-preview-launch.mjs';
import {ForgeLocalRepositoryOwnerBindings} from '../src/forge-local-repository-owner-bindings.mjs';
import {FORGE_NATIVE_OAUTH_CLIENT_ID} from '../src/forge-product-session.mjs';
import {parseEditionManifest} from '../src/forge-edition-config.mjs';
import {loadForgeEditionWorkspaceGuide} from '../src/forge-edition-workspace-guide.mjs';
import {createForgeEditionRepositoryCatalog} from '../src/forge-edition-repository-catalog.mjs';
import {createForgeLoopbackMcp,FORGE_APP_MCP_SCOPE} from '../src/forge-loopback-mcp.mjs';
import {createOrchestratorMcp} from '../src/orchestrator-mcp.mjs';
import {dedicatedForgeMcpOperations} from '../src/forge-dedicated-project.mjs';
import {observeMcpToolCall} from '../src/forge-mcp-observation.mjs';
import {createEventLoopLagMonitor} from '../src/forge-event-loop-monitor.mjs';
import {recordOwnerAction} from '../src/forge-owner-action-log.mjs';

const MIME_EXT=new Map([['image/png','png'],['image/jpeg','jpg'],['image/webp','webp'],['image/gif','gif'],['image/avif','avif']]);
const providerUnavailable=()=>{throw Error('provider_transport_unavailable_on_host');};

/**
 * Node-host composition of the existing Orchestrator product. It uses the
 * canonical Store, service, MCP adapter, and shared task handlers. It does not
 * create a provider executor, workspace authority, grant store, or Runtime.
 */
export function createHostApplication({productRoot,dataRoot,environment=process.env,fetchImpl=globalThis.fetch,
  credentialStore,remoteSession=null,remoteFetchImpl=fetchImpl,nativeOwner=null,
  edition=null,editionCheckoutRoot=null,approveEditionRepositoryRead=false,
  approveEditionRepositoryWrite=false,approveEditionRepositoryProcess=false,
  revokeEditionRepositoryWrite=false,revokeEditionRepositoryProcess=false,unifiedEditions=[]}={}) {
  if(typeof productRoot!=='string'||!path.isAbsolute(productRoot)||
    typeof dataRoot!=='string'||!path.isAbsolute(dataRoot))throw Error('host_application_roots_required');
  const resolvedProductRoot=path.resolve(productRoot);
  const resolvedDataRoot=path.resolve(dataRoot);
  const selectedEdition=edition===null?null:parseEditionManifest(edition);
  const workspaceGuide=selectedEdition===null?null:
    loadForgeEditionWorkspaceGuide(path.resolve(resolvedProductRoot,'../../..'),selectedEdition);
  // Edition capabilities (declared in edition.json) decide which Core
  // surfaces an edition gets; the Core never favors one edition id.
  const editionHasCapability=capability=>selectedEdition?.capabilities?.[capability]===true;
  const startupStartedAt=performance.now();
  // Event-loop lag monitor: the Host serves HTTP on the same loop that runs
  // the Store and the orchestrator. When the machine is saturated the loop
  // can stall for minutes while the process stays alive and no log records
  // anything. One cheap interval measures the stall, logs it to stderr and
  // exposes it in the Host status, so the next stall leaves evidence.
  // It never touches SQLite and never blocks a request.
  // F1/R2: lagSink persists overflows to SQLite; null until the Store exists.
  // Declared before the monitor so the callback can close over it.
  let lagSink=null;
  const eventLoopMonitor=createEventLoopLagMonitor({
    onLagExceeded:({lagMs,maxLagMs,overThresholdCount})=>{
      process.stderr.write('FORGE_HOST_EVENT_LOOP_LAG lag_ms='+lagMs+
        ' max_lag_ms='+maxLagMs+' over_threshold_count='+overThresholdCount+
        ' elapsed_ms='+Math.round(performance.now()-startupStartedAt)+'\n');
      // stderr first: a sink failure never suppresses the log line.
      lagSink?.({lagMs,maxLagMs,overThresholdCount,at:new Date().toISOString()});
    }});
  eventLoopMonitor.start();
  const startupStage=stage=>{
    if(editionHasCapability('remoteMcp')&&remoteSession!==null)
      process.stderr.write('FORGE_HOST_COMPOSITION_STAGE='+stage+' elapsed_ms='+Math.round(performance.now()-startupStartedAt)+'\n');
  };
  if(selectedEdition===null&&(editionCheckoutRoot!==null||approveEditionRepositoryRead||
     approveEditionRepositoryWrite||approveEditionRepositoryProcess||
     revokeEditionRepositoryWrite||revokeEditionRepositoryProcess))
    throw Error('forge_edition_checkout_requires_edition');
  if(approveEditionRepositoryRead!==false&&approveEditionRepositoryRead!==true)
    throw Error('forge_edition_repository_read_approval_invalid');
  if(![approveEditionRepositoryWrite,approveEditionRepositoryProcess,
       revokeEditionRepositoryWrite,revokeEditionRepositoryProcess].every(x=>
      x===true||x===false)||
      (approveEditionRepositoryWrite&&revokeEditionRepositoryWrite)||
      (approveEditionRepositoryProcess&&revokeEditionRepositoryProcess))
    throw Error('forge_edition_repository_owner_approval_invalid');
  const localOwnerIdentity=typeof nativeOwner?.ownerIdentity==='string'
    ?nativeOwner.ownerIdentity:null;
  if((approveEditionRepositoryRead||approveEditionRepositoryWrite||
      approveEditionRepositoryProcess||revokeEditionRepositoryWrite||
      revokeEditionRepositoryProcess)&&
     ((remoteSession===null&&localOwnerIdentity===null)||editionCheckoutRoot===null))
    throw Error('forge_edition_repository_read_owner_required');
  if(selectedEdition!==null&&nativeOwner!==null&&
     (localOwnerIdentity===null||nativeOwner.dedicatedProject===true))
    throw Error('forge_edition_native_authority_not_configured');
  const assetsRoot=path.join(resolvedDataRoot,'assets');
  fs.mkdirSync(assetsRoot,{recursive:true});
  startupStage('store_create_started');
  const store=new Store(path.join(resolvedDataRoot,selectedEdition?.profile.databaseFile??'ordax-forge.sqlite'));
  // F1/R2: persist lag overflows; a persistence failure never takes the Host down.
  lagSink=(event)=>{try{store.recordEventLoopLag(event);}catch{/* lag persistence never kills the Host */}};
  startupStage('store_create_completed');
  const recoveredRuns=store.recoverInterruptedRuns();
  store.updateWorkspaceMetadata({last_started_at:new Date().toISOString(),recovered_runs_on_start:recoveredRuns,
    sqlite_open_retries:store.openRetryCount,execution_surface:'node_host'});

  let hostServer=null;
  let scheduleSweeper=null;
  let canvasParentOrigin=null;
  const sessionMetadata=store.getWorkspaceSession()?.metadata||{};
  const hostId=typeof sessionMetadata.ext_agent_host_id==='string'&&/^urn:uuid:[0-9a-f-]{36}$/i.test(sessionMetadata.ext_agent_host_id)
    ?sessionMetadata.ext_agent_host_id:`urn:uuid:${randomUUID()}`;
  if(sessionMetadata.ext_agent_host_id!==hostId)store.updateWorkspaceMetadata({ext_agent_host_id:hostId});
  let observerMode=['auto','fast','beta'].includes(store.getWorkspaceSession()?.metadata?.observer_mode)
    ?store.getWorkspaceSession().metadata.observer_mode:'auto';
  // The browser Host has no verified GPT Web executor. Never fall back
  // to an external model API or to a second model.
  // Native ports are composed only in the explicitly selected Windows Owner
  // process, after the one profile lock. Local-only mode uses the Windows SID;
  // remote login is not a prerequisite for the Owner-local MCP.
  // Ordinary Host/browser clients never gain workspace or terminal authority.
  const native=nativeOwner===null?null:createForgeNodeNativeOwnerPorts({
    store,dataRoot:resolvedDataRoot,userRoot:nativeOwner.userRoot,
    documentsDirectory:nativeOwner.documentsDirectory,
    approveLocalMcp:nativeOwner.approveLocalMcp===true,environment
  });
  let kernel;
  startupStage('kernel_create_started');
  kernel=createOrchestratorKernel({
    store,
    authorize:({context})=>context===kernel?.context,
    ...(native?{fileBroker:native.files,development:native.development}:{}),
    version:'node-host',
    // Host facts for forge_host_health, read lazily: remoteVersion and
    // hostServer are only known after the kernel is created, and the
    // event-loop lag monitor is wired by the watchdog front (null until
    // it lands, instead of a fabricated lag).
    hostInfo:()=>({
      version:remoteVersion,
      edition:selectedEdition===null?null:{id:selectedEdition.id,label:selectedEdition.label},
      http:hostServer?.listeningInfo?.()??null,
      // F1/R2: the same lag monitor the status operation already reports.
      eventLoop:eventLoopMonitor.status()
    })
  });
  startupStage('kernel_create_completed');
  const {context,service,mcp}=kernel;
  // Project-scoped navigation pointers, not an execution authority or Store.
  // The existing project_context MCP tool may return these to GPT for
  // self-orientation across chats; no new Forge MCP operation is introduced.
  if(workspaceGuide!==null)service.editionWorkspaceGuide=workspaceGuide;
  if(selectedEdition!==null){
    startupStage('dedicated_project_activation_started');
    if(unifiedEditions.length>0)activateUnifiedForgeProjects(service,[selectedEdition,...unifiedEditions]);
    else activateDedicatedForgeProject(service,selectedEdition);
    startupStage('dedicated_project_activation_completed');
    // Origin verification is not file, Git, process or Owner permission.
    service.repositoryCatalogPort=createForgeEditionRepositoryCatalog({
      edition:selectedEdition,selectedRoot:editionCheckoutRoot});
  }
  if(nativeOwner?.dedicatedProject===true){
    activateDedicatedForgeProject(service);
    service.repositoryCatalogPort=createForgeOrdaxRepositoryCatalog({
      documentsDirectory:nativeOwner.documentsDirectory
    });
    service.ordaxProductMcp=createForgeOrdaxProductMcp({
      session:remoteSession,fetchImpl:remoteFetchImpl
    });
    // Only the explicitly launched native Owner process may provide this
    // capability. The ordinary browser Host, App renderer, environment,
    // repository catalog and Task assignment cannot construct a grant.
    // The production launcher supplies no resolver until Platform/Runtime
    // confirms a real per-repository Forge grant and Owner-selected root.
    const localRoots=new ForgeLocalRepositoryOwnerBindings({
      store,ownerTrust:native.ownerTrust,repositoryCatalog:service.repositoryCatalogPort,
      session:remoteSession,
      forbiddenRoots:[resolvedDataRoot,nativeOwner.userRoot,
        path.dirname(process.execPath),environment.SystemRoot,
        environment.ProgramFiles,environment.ProgramData,
        environment['ProgramFiles(x86)']].filter(x=>
          typeof x==='string'&&path.isAbsolute(x))
    });
    // A live, Owner-selected root in the single SQLite makes the local port
    // available. Neither Login nor the catalog alone can announce it.
    if(localRoots.hasApprovedRoot(readDedicatedForgeProject(store)?.projectId)){
      service.repositoryReadPort=new ForgeRepositoryOwnerReadPort({
        store,repositoryCatalog:service.repositoryCatalogPort,
        resolveOwnerBinding:scope=>localRoots.resolve(scope)
      });
    }
    if(localRoots.hasApprovedRoot(readDedicatedForgeProject(store)?.projectId,
      {access:'write'})){
      service.repositoryWritePort=new ForgeRepositoryOwnerWritePort({
        store,repositoryCatalog:service.repositoryCatalogPort,
        resolveOwnerBinding:scope=>localRoots.resolve(scope)
      });
    }
    const resolver=nativeOwner.repositoryReadGrantResolver;
    if(resolver!==undefined&&resolver!==null){
      if(typeof resolver!=='function')
        throw Error('forge_native_repository_owner_grant_resolver_invalid');
      service.repositoryReadPort=new ForgeRepositoryOwnerReadPort({
        store,repositoryCatalog:service.repositoryCatalogPort,
        resolveOwnerBinding:async scope=>{
          // Revalidate the sealed Forge OAuth identity on every read.
          const state=remoteSession?.status?.();
          if(state?.connected!==true||state.mode!=='oauth'||
             state.clientId!==FORGE_NATIVE_OAUTH_CLIENT_ID)
            throw Error('forge_native_repository_oauth_unavailable');
          return resolver(scope);
        }
      });
    }
  }
  startupStage('interrupted_command_recovery_started');
  service.recoverInterruptedCommands();
  startupStage('interrupted_command_recovery_completed');

  const assetUrl=id=>`/assets/${encodeURIComponent(id)}`;
  const decorateMessages=messages=>messages.map(message=>({...message,
    assets:(message.assets||[]).map(asset=>({...asset,url:assetUrl(asset.id)}))}));
  const decorateTask=task=>task?{...task,messages:decorateMessages(task.messages||[])}:null;
  const getTaskView=id=>decorateTask(store.getTask(String(id),{messageLimit:MESSAGE_PAGE_SIZE}));
  startupStage('task_ui_handlers_create_started');
  const handlers=createTaskUiHandlers({store,decorateTask,decorateMessages,getTaskView,
    dedicatedProjectId:()=>readDedicatedForgeProject(store)?.projectId??null});
  startupStage('task_ui_handlers_create_completed');
  const add=(channel,handler)=>{
    if(handlers.has(channel))throw Error('host_handler_duplicate');
    handlers.set(channel,handler);
  };
  const notify=()=>hostServer?.publish('orchestrator-changed',{});
  // Independent Core can host the EXISTING remote gateway when a trusted
  // native launcher provides the same sealed-credential session port.
  // Neither environment variables nor browser IPC may supply credentials.
  // The default plain Node Host remains disconnected (fail-closed).
  startupStage('remote_owner_trust_create_started');
  const remoteOwnerTrust=native?.ownerTrust||
    (remoteSession===null?null:new ForgeMcpOwnerTrust({
      store,appIdentity:path.dirname(resolvedDataRoot),
      scopeSignature:projectId=>'app-private:'+projectId
    }));
  startupStage('remote_owner_trust_create_completed');
  startupStage('edition_owner_bindings_create_started');
  const editionOwnerRoots=selectedEdition!==null&&editionCheckoutRoot!==null&&
    (remoteSession!==null||localOwnerIdentity!==null)?
    new ForgeLocalRepositoryOwnerBindings({
      store,ownerTrust:remoteOwnerTrust,
      ...(localOwnerIdentity!==null?{ownerIdentity:localOwnerIdentity}:{session:remoteSession}),
      repositoryCatalog:service.repositoryCatalogPort,
      forbiddenRoots:[resolvedDataRoot,path.dirname(resolvedDataRoot),
        environment.SystemRoot,environment.ProgramFiles,
        environment.ProgramData,environment['ProgramFiles(x86)']]
        .filter(p=>typeof p==='string'&&path.isAbsolute(p))
    }):null;
  startupStage('edition_owner_bindings_create_completed');
  const restoreEditionOwnerPorts=()=>{
    if(!editionOwnerRoots)return;
    const scope=readDedicatedForgeProject(store);
    if(approveEditionRepositoryRead){
      // This flag comes from the Windows Owner launch, never MCP or browser.
      // On restart, an existing binding is revalidated; never widened.
      const existing=editionOwnerRoots.status({
        projectId:scope.projectId,repository:selectedEdition.primaryRepository});
      if(!existing.configured){
        editionOwnerRoots.bindSelected({
          projectId:scope.projectId,repository:selectedEdition.primaryRepository,
          selectedRoot:editionCheckoutRoot});
      }else if(existing.verified!==true){
        throw Error('forge_edition_repository_existing_grant_unverified');
      }
    }
    // Owner launch approval/revocation is not a browser/MCP argument.
    // Separate grants live in the existing SQLite; revocation has priority
    // and does not affect other permissions or unrelated projects.
    if(revokeEditionRepositoryWrite||revokeEditionRepositoryProcess){
      const args={projectId:scope.projectId,repository:selectedEdition.primaryRepository};
      if(revokeEditionRepositoryWrite)editionOwnerRoots.revokeWrite(args);
      if(revokeEditionRepositoryProcess)editionOwnerRoots.revokeProcess(args);
    }
    if(approveEditionRepositoryWrite||approveEditionRepositoryProcess){
      if(!editionOwnerRoots.hasApprovedRoot(scope.projectId))
        throw Error('forge_edition_repository_read_approval_required');
      const args={projectId:scope.projectId,repository:selectedEdition.primaryRepository};
      if(approveEditionRepositoryWrite)editionOwnerRoots.approveWrite(args);
      if(approveEditionRepositoryProcess)editionOwnerRoots.approveProcess(args);
    }
    const args={store,repositoryCatalog:service.repositoryCatalogPort,
      resolveOwnerBinding:scope=>editionOwnerRoots.resolve(scope)};
    service.repositoryReadPort=editionOwnerRoots.hasApprovedRoot(scope.projectId)
      ?new ForgeRepositoryOwnerReadPort(args):null;
    service.repositoryWritePort=editionOwnerRoots.hasApprovedRoot(scope.projectId,{access:'write'})
      ?new ForgeRepositoryOwnerWritePort(args):null;
    service.repositoryProcessPort=editionOwnerRoots.hasApprovedRoot(scope.projectId,{access:'process'})
      ?new ForgeRepositoryOwnerProcessPort(args):null;
    if(canvasParentOrigin&&service.repositoryProcessPort)
      service.repositoryProcessPort.setCanvasParentOrigin(canvasParentOrigin);
  };
  // In local-only mode the native Windows Owner identity is already known;
  // restore the existing per-repository grants before publishing local MCP.
  if(remoteSession===null&&localOwnerIdentity!==null)restoreEditionOwnerPorts();
  const remoteVersion=remoteSession===null?null:
    JSON.parse(fs.readFileSync(path.join(resolvedProductRoot,'package.json'),'utf8')).version;
  if(remoteSession!==null&&(typeof remoteVersion!=='string'||remoteVersion.length>80))
    throw Error('forge_node_product_version_invalid');
  // An edition declares its remote MCP shape in edition.json: without
  // remoteFileWrite it publishes draft/open/apply/save, NOT raw remote file
  // writes; with appUiInspect it adds read-only browser-shell inspection,
  // which is independent of an Owner checkout. Repository operations remain
  // dynamically gated by ports. The internal canonical writer is available
  // only to shared-document save.
  const editionMcpOperations=selectedEdition===null
    ?FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS
    :FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS.filter(op=>
      editionHasCapability('remoteFileWrite')||op!=='repository_file_write')
      .concat(editionHasCapability('appUiInspect')?['app_ui_inspect']:[]);
  // Read the consented browser shell only; no pixels, mutations or product
  // iframe. UI inspection does not depend on an Owner filesystem grant.
  if(editionHasCapability('appUiInspect')&&remoteOwnerTrust){
    service.viewPort=Object.freeze({status:()=>({available:false,reason:'forge_native_view_unavailable'}),
      async ui(operation){
        if(operation!=='app_ui_inspect'||!remoteOwnerTrust.isAppTrusted())
          throw Error('forge_app_ui_unavailable');
        const result=await hostServer?.inspectBrowserUi();
        return result??{available:false,
          reason:hostServer?'forge_browser_inspection_unavailable':'forge_browser_host_unavailable',
          physicalPixelsVerified:false};
      }});
  }
  const ownerMcpOperations=native?FORGE_NODE_NATIVE_REMOTE_MCP_OPERATIONS:
    (editionHasCapability('remoteMcp')||editionOwnerRoots)?editionMcpOperations:
      FORGE_NODE_REMOTE_MCP_OPERATIONS;
  startupStage('remote_mcp_owner_create_started');
  const remote=remoteSession===null?null:createForgeRemoteMcpOwner({
    store,service,getContext:()=>context,ownerTrust:remoteOwnerTrust,
    session:remoteSession,version:remoteVersion,
    displayName:selectedEdition?.label??'OrdaX Forge',
    allowedOperations:ownerMcpOperations,
    onOwnerIdentityBound:restoreEditionOwnerPorts,
    authorizeFileRead:native?native.authorizeFileRead:()=>false,
    fetchImpl:remoteFetchImpl,
    onMutation:({operation,args,output,durationMs})=>{
      // The GPT's calls through the remote gateway are shown live too: the
      // Forge is the only path to the repository, whoever the hand is.
      if(!['work_progress','repository_process_status','status','project_activity'].includes(operation)){
        const tool=ORCHESTRATOR_TOOLS.find(item=>item.operation===operation);
        try{recordOwnerAction(store,{operation,toolName:tool?.name??null,args:args??{},
          output,durationMs,ingress:'remote_gateway'});}catch{}
        notify();
      }else if(ORCHESTRATOR_TOOLS.some(tool=>tool.operation===operation&&!tool.readOnly))notify();
      return output;
    }
  });
  startupStage('remote_mcp_owner_create_completed');
  // Owner-local ingress ("the hand passes through the pen"): the SAME Forge
  // MCP the GPT gateway uses (same tools, ports, claims, CAS and receipts),
  // bound to 127.0.0.1 only for the trusted Owner Host. Every tools/call is
  // recorded on the Task timeline, so nothing reaches the repository without
  // showing up in the App. No new authority: Owner ports stay as granted.
  const recordOwnerCall=(operation,toolName,args,output,error,client=null,durationMs=null)=>{
    // work_progress is already shown as the progress itself; status polls
    // carry no change and would bury the real output under noise.
    if(['work_progress','repository_process_status','status','project_activity'].includes(operation))return;
    try{recordOwnerAction(store,{operation,toolName,args,output,error,client,durationMs});}catch{}
    notify();
  };
  startupStage('owner_local_loopback_create_started');
  const ownerLocal=remoteOwnerTrust===null?null:createForgeLoopbackMcp({
    createMcp:({clientName=null}={})=>{
      const base=createOrchestratorMcp({
        service,getContext:()=>context,version:remoteVersion??'node-host',
        allowedOperations:()=>dedicatedForgeMcpOperations(store,ownerMcpOperations,
          {repositoryReadPortAvailable:Boolean(service.repositoryReadPort),
           repositoryWritePortAvailable:Boolean(service.repositoryWritePort),
           repositoryProcessPortAvailable:Boolean(service.repositoryProcessPort)}),
        authorizeFileRead:native?native.authorizeFileRead:()=>false,
        exposeErrorReason:true,
        afterToolInvoke:({operation,args,output,durationMs})=>{
          try{observeMcpToolCall({store,operation,output,ingress:'owner_loopback'});}catch{}
          const tool=ORCHESTRATOR_TOOLS.find(item=>item.operation===operation);
          recordOwnerCall(operation,tool?.name??null,args,output,null,clientName,durationMs);
          return output;
        }
      });
      return Object.freeze({async handle(message,receipt=null){
        // F1/R1-B: measure the tools/call handling for the error path only.
        // Success duration is measured once around service.invoke in
        // orchestrator-mcp.mjs and arrives via afterToolInvoke.
        const callStartedAt=message?.method==='tools/call'?Date.now():null;
        const result=await base.handle(message,receipt);
        if(message?.method==='tools/call'&&result?.result?.isError===true){
          const tool=ORCHESTRATOR_TOOLS.find(item=>item.name===message.params?.name);
          const text=result.result.content?.find?.(item=>item?.type==='text')?.text??'tool_error';
          const durationMs=callStartedAt===null?null:Math.max(0,Date.now()-callStartedAt);
          if(tool)recordOwnerCall(tool.operation,tool.name,message.params?.arguments??{},null,
            String(text).slice(0,600),clientName,durationMs);
        }
        return result;
      }});
    },
    authorizeProject:projectId=>projectId===FORGE_APP_MCP_SCOPE&&
      remoteOwnerTrust.isAppTrusted()
  });
  startupStage('owner_local_loopback_create_completed');
  startupStage('host_handler_registration_started');

  add('ordax:orchestrator:invoke',async(_event,payload)=>{
    // Apply the exact native App rule to the browser Host, not a second
    // executor policy. Only explicit Forge-owned Page storage edits are
    // human-authorable; Task, repository and external effects stay MCP-only.
    assertPassiveUiOperation(payload?.operation,{dedicatedProject:readDedicatedForgeProject(store)!==null});
    const result=await service.invoke(context,payload.operation,payload?.input??{});
    // Presentation-only references. Never import a project registry into
    // Forge or infer a production release status from the guide.
    if(payload.operation==='projects_list'&&workspaceGuide!==null&&
       result.projectScope?.editionId===workspaceGuide.editionId)
      return {...result,workspaceGuide};
    if(payload.operation==='status'){
      const gateway=remote?.gateway.status()??null;
      return {...result,eventLoop:eventLoopMonitor.status(),remoteGateway:gateway?{
        configured:true,running:gateway.running===true,
        connected:gateway.connected===true,
        instanceId:gateway.instanceId,catalogDigest:gateway.catalogDigest,
        catalogSynchronized:gateway.catalogSynchronized===true,
        accountConnected:gateway.accountConnected===true,
        workers:gateway.workers,lastSeenAt:gateway.lastSeenAt,
        activeRequestCount:gateway.activeRequestIds.length,
        lastErrorCode:typeof gateway.lastError==='string'&&
          /^[a-z][a-z0-9_]{1,119}$/.test(gateway.lastError)?gateway.lastError:
          gateway.lastError===null?null:'forge_gateway_unclassified_error'
      }:{configured:false,running:false,connected:false}};
    }
    if(ORCHESTRATOR_TOOLS.some(tool=>tool.operation===payload?.operation&&!tool.readOnly))notify();
    return result;
  });
  // Browser-only, session-authenticated UI input. Does not enqueue a GPT
  // request and cannot be called through the Forge MCP tool catalog.
  add('ordax:forge:user-note:create',(_event,payload)=>{
    if(!_event?.hostSession||!editionHasCapability('localUserNotes'))
      throw Error('forge_local_user_note_host_required');
    const result=service.recordLocalUserNote(context,payload);
    notify();
    return result;
  });
  add('ordax:orchestrator:mcp',async(_event,message)=>{
    // The browser UI cannot tunnel mutating tools/call envelopes.
    assertPassiveUiMcpMessage(message);
    const result=await mcp.handle(message);
    const operation=message?.method==='tools/call'
      ?ORCHESTRATOR_TOOLS.find(tool=>tool.name===message.params?.name)?.operation:null;
    if(operation&&ORCHESTRATOR_TOOLS.some(tool=>tool.operation===operation&&!tool.readOnly))notify();
    return result;
  });
  add('ordax:orchestrator:chat-status',async()=>({
    enabled:false,configured:false,available:false,provider:null,executionSurface:'node_host',
    reason:'gpt_web_executor_requires_desktop'
  }));
  add('ordax:provider:status',async()=>({
    ready:false,active:false,composer_ready:false,health_observed:false,
    provider_execution_available:false,auth_state:'unavailable',
    unavailable_reason:'gpt_web_executor_requires_desktop',executionSurface:'node_host'
  }));
  add('ordax:provider:diagnostic',()=>({available:false,reason:'provider_transport_unavailable_on_host'}));
  add('ordax:provider:observer-mode:get',()=>observerMode);
  add('ordax:provider:observer-mode:set',(_event,mode)=>{
    const next=String(mode||'').toLowerCase();
    if(!['auto','fast','beta'].includes(next))throw Error('invalid_observer_mode');
    observerMode=next;store.updateWorkspaceMetadata({observer_mode:next});return next;
  });
  add('ordax:provider:login',providerUnavailable);
  add('ordax:provider:home',providerUnavailable);
  add('ordax:provider:reload',providerUnavailable);
  add('ordax:chat:visible',(_event,visible)=>{
    if(visible)throw Error('provider_transport_unavailable_on_host');
    return false;
  });
  add('ordax:lab:build-proof',()=>({status:'unattested',reason:'node_host_source_build'}));
  add('ordax:lab:profile-proof',()=>({schema:'ordax.lab.profile-proof.v1',
    fingerprint:createHash('sha256').update(process.platform==='win32'?resolvedDataRoot.toLowerCase():resolvedDataRoot).digest('hex')}));
  add('ordax:supervisor:status',async()=>({
    enabled:false,configured:false,provider:'chatgpt_web',environment:'node_host',version:'node-host'
  }));
  add('ordax:tasks:supervisor-role:set',(_event,payload)=>{
    if(readDedicatedForgeProject(store))throw Error('forge_dedicated_app_mcp_only');
    return store.setTaskSupervisorRole(String(payload?.taskId||''),payload?.role);
  });
  add('ordax:supervisor:recoverable',(_event,payload)=>({items:[],taskId:payload?.taskId||null,
    reason:'host_supervisor_not_configured'}));
  for(const channel of ['ordax:supervisor:plan','ordax:supervisor:inspect','ordax:supervisor:approve','ordax:supervisor:dispatch'])
    add(channel,()=>{throw Error('host_supervisor_not_configured');});

  startupStage('host_handler_registration_completed');
  const invoke=async(_method,channel,args,{session}={})=>{
    if(!session)throw Error('host_session_required');
    const handler=handlers.get(channel);
    if(!handler)throw Error('host_method_unavailable');
    return handler(Object.freeze({hostSession:session}),...args);
  };
  const createServer=({onShutdown=()=>{}}={})=>{
    const server=createHostBrowserServer({productRoot:resolvedProductRoot,assetsRoot,invoke,
      presentationName:selectedEdition?.label??null,
      readAsset:id=>store.getAsset(String(id)),
      readLivePreview:async projectId=>{
        const scope=readDedicatedForgeProject(store);
        if(!scope||scope.projectId!==projectId||!service.repositoryProcessPort?.livePreview)
          return {schema:'forge.live-preview/1',projectId,verified:false,reason:'forge_preview_scope_unavailable'};
        return service.repositoryProcessPort.livePreview(projectId);
      },
      onShutdown});
    hostServer=server;
    return server;
  };
  startupStage('host_application_composition_completed');
  return Object.freeze({store,service,context,assetsRoot,invoke,createServer,
    setCanvasParentOrigin(origin){
      if(!isForgeCanvasParentOrigin(origin))
        throw Error('forge_canvas_host_origin_invalid');
      canvasParentOrigin=origin;
      service.repositoryProcessPort?.setCanvasParentOrigin?.(origin);
      return {configured:Boolean(service.repositoryProcessPort),origin};
    },
    // Project reminders: the Host sweeps due schedules and publishes a
    // change so the renderer re-reads. Started only by the trusted Owner
    // launcher; tests and plain compositions stay timer-free.
    startScheduleSweeper(options={}){
      if(scheduleSweeper)return {started:false,running:true};
      scheduleSweeper=startForgeScheduleSweeper({schedules:service.schedules,
        onNotify:()=>notify(),...options});
      return {started:true,running:true};
    },
    stopScheduleSweeper(){
      if(!scheduleSweeper)return {stopped:false,running:false};
      const stopped=scheduleSweeper.stop();
      scheduleSweeper=null;
      return {stopped,running:false};
    },
    remoteGateway:remote?.gateway??null,
    async startRemoteGateway(){
      if(!remote)throw Error('forge_node_secure_session_port_unavailable');
      return remote.start();
    },
    async stopRemoteGateway(){return remote?.stop()??null;},
    // Started only by the trusted Owner launcher (start-host). Returns the
    // loopback endpoint and RAM bearer for the Owner's own local client.
    async startOwnerLocalMcp(){
      if(!ownerLocal)throw Error('forge_owner_local_mcp_unavailable');
      if(!remoteOwnerTrust.isAppTrusted())throw Error('forge_mcp_app_untrusted');
      return ownerLocal.start(FORGE_APP_MCP_SCOPE);
    },
    async stopOwnerLocalMcp(){return ownerLocal?.stop()??null;},
    ownerLocalMcpStatus(){return ownerLocal?.status()??null;},
    eventLoopLagStatus(){return eventLoopMonitor.status();},
    async close(){
      if(remote?.gateway.status().running)throw Error('forge_node_gateway_shutdown_required');
      scheduleSweeper?.stop();scheduleSweeper=null;
      let processShutdown=null;
      try{
        processShutdown=await service.repositoryProcessPort?.close?.()??null;
      }finally{
        eventLoopMonitor.stop();
        lagSink=null;
        hostServer=null;store.close();
      }
      return processShutdown;
    }});
}
