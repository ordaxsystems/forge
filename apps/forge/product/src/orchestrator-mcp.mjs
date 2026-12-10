import {ORCHESTRATOR_TOOLS,ORCHESTRATOR_CONTRACT} from './forge-contract.mjs';
import {PRODUCT_NAME} from './product-brand.mjs';
import {FORGE_EXECUTOR_PROTOCOL,FORGE_MCP_INSTRUCTIONS,FORGE_SCOPED_MCP_INSTRUCTIONS} from './forge-executor-context.mjs';
import {SAFE_NO_EFFECT_WORKFLOW_REJECTION_CODES} from './forge-mcp-safe-rejections.mjs';
// Only these App-owned, non-sensitive read-only capture failures may be
// projected as actionable MCP diagnostics. Other failures remain opaque.
const SAFE_APP_CAPTURE_ERRORS=Object.freeze({
  forge_app_view_renderer_occluded:'The Forge application renderer is minimized or hidden. For authorized project evidence, use forge_project_view_capture; for an already open Task HTML View, use forge_project_view_live_inspect. Neither requires bringing Forge to the foreground.',
  forge_app_view_capture_timeout:'The Forge application renderer did not return pixels. Inspect forge_app_view_status and use an authorized project preview or live DOM inspection instead of repeating the same capture.'
});
// These are fixed tool/workflow contract codes, not exception messages from a
// filesystem, provider, token, project name or user-supplied input. Never
// forward arbitrary errors or reveal the private draft body.
const SAFE_WORKFLOW_REJECTION=Object.freeze({
  orchestrator_invalid_input:'The arguments do not match the Forge tool contract. Correct the schema, types, required fields or bounds; validation rejected the call before tool execution.',
  task_draft_revision_conflict:'Read forge_work_get.draftState and use only the next revision. Preserve any newer draft.',
  orchestrator_work_already_started:'Inspect the existing work, Runs and receipts; never resend or create a duplicate Task.',
  orchestrator_parallel_draft_required:'Inspect each child with forge_work_get; prepare missing drafts with revision compare-and-set.',
  orchestrator_parallel_work_already_started:'The child already has activity or a send receipt. Review its state before scheduling work.',
  orchestrator_parallel_work_already_launched:'This Work has an existing durable launch intent; inspect its receipts, do not launch it again.',
  orchestrator_parallel_launch_disabled:'The canonical project coordinator has not authorized continuous agent dispatch.',
  orchestrator_paused:'The project coordinator is paused. Inspect the owner-controlled coordinator state.',
  orchestrator_work_prerequisite_not_confirmed:'One or more prerequisites lack confirmed successful Runs. Review the project work plan.',
  orchestrator_reconciliation_required:'An uncertain command requires reconciliation before another GPT send.',
  forge_worktree_task_unprepared:'The Task has no active worktree. Review the owner-approved development state.',
  forge_worktree_main_dirty:'The canonical project worktree is dirty. Protect unrelated changes before proceeding.',
  forge_page_link_selector_required:'Supply exactly one of pageId or taskId, then retry the read.',
  forge_presentation_selector_conflict:'Remove either pageId or taskId, then retry; validation rejected the call before changing the presentation.',
  forge_page_cursor_invalid:'This Page-list cursor is invalid for this project or query. Restart the listing without a cursor.',
  forge_page_query_invalid:'The Page search query is invalid. Use at most 120 characters and one to eight searchable terms, or clear it to list all Pages.',
  forge_page_title_invalid:'The Page title must be 1-180 characters, without control characters or leading/trailing whitespace.',
  forge_page_content_invalid:'Page Markdown must be UTF-8 text no larger than 64 KiB.',
  forge_page_revision_conflict:'The Page changed since expectedRevision. Read its current revision and resolve the conflict before updating; do not overwrite blindly.',
  forge_page_update_unverified:'The Page compare-and-set did not confirm the update outcome. Read its current revision and content before considering another write.',
  forge_page_no_change:'The requested update leaves the Page unchanged. Provide different title or content.',
  forge_page_link_state_unverified:'The requested Page-to-Task link state could not be confirmed. Read forge_project_page_task_links before considering another write.',
  forge_page_unavailable:'This Page is unavailable in the selected project. Confirm its identity with forge_project_pages_list; no Page data was returned.',
  forge_page_project_unavailable:'The selected project is unavailable. Confirm the project identity with forge_projects_list.',
  forge_page_task_unavailable:'This Task is unavailable in the selected project. Confirm its identity with forge_work_list.',
  orchestrator_work_unavailable:'This Task is unavailable in the selected project. Confirm its identity with forge_work_list.',
  orchestrator_unavailable:'This coordinator is unavailable in the selected project. Confirm its identity with forge_orchestrators_list.',
  orchestrator_project_unavailable:'This project is unavailable in the current Forge session. Confirm its identity with forge_projects_list.',
  orchestrator_command_unavailable:'This command receipt is unavailable to the current Forge client. Check recorded receipts in forge_project_administrator_snapshot or forge_project_handoff; do not replay the command.',
  forge_work_claim_not_owned:'This Task claim token or generation is not current. Read forge_work_get and use only the matching live claim; if another chat owns it, wait for release or expiry.'
});
// MCP tools/lifecycle adapter hosted by the App. The host supplies the trusted
// context on EVERY call. This module opens no port, reads no database and owns
// no authentication. Platform/Runtime must bind the remote transport/grants.
export function createOrchestratorMcp({service,getContext,version='0.2.0-alpha.2',
  allowedOperations=null,allowedProjectId=null,authorizeFileRead=null,afterToolInvoke=null,
  // Owner-local ingress only: the Owner sees the Forge's real rejection code
  // on their own machine. Remote/GPT callers keep the generic message.
  exposeErrorReason=false}={}) {
  if(typeof service?.invoke!=='function'||typeof getContext!=='function')
    throw Error('orchestrator_mcp_ports_required');
  if(allowedOperations!==null&&typeof allowedOperations!=='function'&&
     (!Array.isArray(allowedOperations)||
      allowedOperations.some(op=>typeof op!=='string')))
    throw Error('orchestrator_mcp_scope_invalid');
  if(allowedProjectId!==null&&(typeof allowedProjectId!=='string'||!allowedProjectId))
    throw Error('orchestrator_mcp_scope_invalid');
  if(authorizeFileRead!==null&&typeof authorizeFileRead!=='function')
    throw Error('orchestrator_mcp_file_guard_invalid');
  if(afterToolInvoke!==null&&typeof afterToolInvoke!=='function')
    throw Error('orchestrator_mcp_after_invoke_invalid');
  // Owner-scoped live capability projection. A function is supplied ONLY by
  // the trusted local Owner composition, never by JSON-RPC input. Resolve it
  // on discovery AND execution so a revoked port cannot remain callable.
  const currentAllowed=()=>{
    if(allowedOperations===null)return null;
    const ops=typeof allowedOperations==='function'
      ?allowedOperations():allowedOperations;
    if(!Array.isArray(ops)||ops.some(op=>typeof op!=='string'))
      return new Set(); // invalid live authority always fails closed
    return new Set(ops);
  };
  const scoped=allowedProjectId!==null;
  // Use the same live capability projection for discovery and MCP status.
  const visibleTools=context=>{
    const allow=currentAllowed();
    return ORCHESTRATOR_TOOLS.filter(tool=>{
      if((tool.operation==='project_command_run'&&!service.development)||
        (allow!==null&&!allow.has(tool.operation)))return false;
      try {service.requireAccess(context,tool.operation,scoped?allowedProjectId:null);return true;}catch{return false;}
    });
  };
  const resources=Object.freeze([
    {uri:'forge://app/guide',name:'OrdaX Forge — regras e operação',mimeType:'application/json',
      description:'Canonical execution and evidence rules from the Forge application, not from the model.'},
    ...(scoped?[{uri:'forge://project/current',name:'Projeto autorizado no Forge',mimeType:'application/json',
      description:'Live authorized project, workspace facts and capability limits. No external directory grants.'}]:[])
  ]);
  let phase='new';
  const supported=['2025-11-25','2025-06-18'];
  const error=(id,code,message)=>({jsonrpc:'2.0',id,error:{code,message}});
  const result=(id,value)=>({jsonrpc:'2.0',id,result:value});
  return Object.freeze({
    async handle(message,transportReceipt=null) {
      if(!message || Array.isArray(message)||message.jsonrpc!=='2.0'||
        typeof message.method!=='string'||
        (Object.hasOwn(message,'id')&&!(typeof message.id==='string'||Number.isSafeInteger(message.id))))
        return error(null,-32600,'Invalid request');
      const {id,method}=message;
      const notification=!Object.hasOwn(message,'id');
      if(notification) {
        if(method==='notifications/initialized'&&phase==='initializing')phase='ready';
        return null;
      }
      try {
        // Session discovery and authorization are host-owned, never inferred
        // from clientInfo, tool arguments or the JSON-RPC request ID.
        const context=getContext();
        await service.invoke(context,'status',{});
        if(method==='ping')return result(id,{});
        if(method==='initialize') {
          if(phase!=='new')return error(id,-32600,'Already initialized');
          const p=message.params;
          if(!p||typeof p.protocolVersion!=='string'||!p.clientInfo||
            typeof p.clientInfo.name!=='string'||typeof p.clientInfo.version!=='string'||
            !p.capabilities||typeof p.capabilities!=='object'||Array.isArray(p.capabilities))
            return error(id,-32602,'Invalid initialize parameters');
          phase='initializing';
          return result(id,{protocolVersion:supported.includes(p.protocolVersion)?p.protocolVersion:supported[0],
            capabilities:{tools:{listChanged:false},resources:{subscribe:false,listChanged:false}},
            // Protocol name is stable across the rebrand; MCP title is user-facing.
            serverInfo:{name:'ordax-forge',title:PRODUCT_NAME,version},
            instructions:ORCHESTRATOR_CONTRACT+'. '+(scoped?FORGE_SCOPED_MCP_INSTRUCTIONS:FORGE_MCP_INSTRUCTIONS)+
              (scoped?' Authorized project: '+allowedProjectId+'.':'')});
        }
        if(phase!=='ready')return error(id,-32002,'Initialization required');
        if(method==='resources/list') {
          if(message.params?.cursor!==undefined)return error(id,-32602,'Invalid cursor');
          if(scoped)service.requireAccess(context,'forge_discover',allowedProjectId);
          return result(id,{resources});
        }
        if(method==='resources/read') {
          const uri=message.params?.uri;
          if(typeof uri!=='string')return error(id,-32602,'Invalid resource URI');
          if(uri==='forge://app/guide'){
            const guide={schema:'ordax.forge.mcp-guide/1',product:PRODUCT_NAME,
              contract:ORCHESTRATOR_CONTRACT,protocol:FORGE_EXECUTOR_PROTOCOL,
              instructions:scoped?FORGE_SCOPED_MCP_INSTRUCTIONS:FORGE_MCP_INSTRUCTIONS};
            return result(id,{contents:[{uri,mimeType:'application/json',text:JSON.stringify(guide)}]});
          }
          if(uri==='forge://project/current'&&scoped){
            service.requireAccess(context,'forge_discover',allowedProjectId);
            const live=await service.invoke(context,'forge_discover',{projectId:allowedProjectId});
            return result(id,{contents:[{uri,mimeType:'application/json',text:JSON.stringify(live)}]});
          }
          return error(id,-32002,'Resource unavailable');
        }
        if(method==='tools/list') {
          if(message.params?.cursor!==undefined)return error(id,-32602,'Invalid cursor');
          const tools=visibleTools(context).map(({operation,readOnly,...tool})=>{
            if(!scoped||!Object.hasOwn(tool.inputSchema.properties,'projectId'))return tool;
            const {projectId,...properties}=tool.inputSchema.properties;
            return {...tool,
              description:tool.description+' Project is already selected and authorized by Forge.',
              inputSchema:{...tool.inputSchema,properties,
                required:tool.inputSchema.required.filter(field=>field!=='projectId')}};
          });
          return result(id,{tools});
        }
        if(method==='tools/call') {
          const tool=ORCHESTRATOR_TOOLS.find(t=>t.name===message.params?.name);
          const allow=currentAllowed();
          if(!tool||(allow!==null&&!allow.has(tool.operation)))
            return error(id,-32602,'Unknown tool');
          const supplied=message.params?.arguments??{};
          if(!supplied||typeof supplied!=='object'||Array.isArray(supplied))
            return error(id,-32602,'Invalid tool arguments');
          if(scoped&&Object.hasOwn(supplied,'projectId')&&supplied.projectId!==allowedProjectId)
            return error(id,-32602,'Project scope rejected');
          // Only project-scoped tools accept projectId. Global read-only
          // tools (status/projects_list/command_get) must not receive an
          // injected unknown field and fail their canonical input schemas.
          const args=scoped&&Object.hasOwn(tool.inputSchema.properties,'projectId')
            ?{...supplied,projectId:allowedProjectId}:supplied;
          try {
            // Use Forge's canonical verified workspace status. A broad app
            // MCP grant must not expose legacy private files to an external
            // client merely because the native UI can read them for migration.
            if(authorizeFileRead!==null&&
               ['project_file_read','project_files_list'].includes(tool.operation)&&
               authorizeFileRead(args.projectId)!==true)
              throw Error('forge_mcp_file_workspace_not_authorized');
            // F1/M2: over MCP the activity read is compact unless the caller
            // asks for view:'full'. The App reads the full projection directly.
            const callArgs=tool.operation==='project_activity'&&!Object.hasOwn(args,'view')
              ?{...args,view:'compact'}:args;
            // F1/R1-B: measure the Forge execution once, around service.invoke
            // only — not input validation nor JSON-RPC serialization.
            const callStartedAt=Date.now();
            const invoked=await service.invoke(context,tool.operation,callArgs);
            const durationMs=Math.max(0,Date.now()-callStartedAt);
            let output=afterToolInvoke
              ?await afterToolInvoke({operation:tool.operation,args,output:invoked,
                durationMs,
                // A private host argument, not JSON-RPC params or clientInfo.
                transportReceipt})
              :invoked;
            if(tool.operation==='status'&&Array.isArray(output?.tools)){
              output={...output,tools:visibleTools(context).map(entry=>entry.name)};
            }
            if(output?.image?.mimeType==='image/jpeg'&&typeof output.image.data==='string'){
              const {data,mimeType,...imageMetadata}=output.image;
              const metadata={...output,image:imageMetadata};
              return result(id,{content:[{type:'image',mimeType,data},
                {type:'text',text:JSON.stringify(metadata)}],structuredContent:metadata});
            }
            return result(id,{content:[{type:'text',text:JSON.stringify(output)}],structuredContent:output});
          } catch (cause) {
            let reason=typeof cause?.message==='string'?cause.message:'';
            // The dedicated-project guard rejects an out-of-scope project
            // before dispatch. Keep its internal scope code behind the same
            // stable, non-enumerating MCP diagnostic used for unavailable IDs.
            if(reason==='forge_dedicated_project_scope_denied')
              reason='orchestrator_project_unavailable';
            if(tool.operation==='app_view_capture'&&
               Object.hasOwn(SAFE_APP_CAPTURE_ERRORS,reason)){
              const diagnostic={
                schema:'ordax.forge.capture-error/1',status:'unavailable',
                reason,effectDispatched:false,externalEffectsVerified:false,
                recovery:SAFE_APP_CAPTURE_ERRORS[reason]
              };
              return result(id,{isError:true,
                content:[{type:'text',text:JSON.stringify(diagnostic)}],
                structuredContent:diagnostic});
            }
            if(Object.hasOwn(SAFE_WORKFLOW_REJECTION,reason)){
              const diagnostic={
                schema:'ordax.forge.mcp-workflow-rejection/1',
                status:'rejected',
                reason,
                recovery:SAFE_WORKFLOW_REJECTION[reason],
                // Known validation/stale-CAS failures happen before a write;
                // other rejected writes remain conservative until reconciled.
                requiresReconciliation:!tool.readOnly&&
                  !SAFE_NO_EFFECT_WORKFLOW_REJECTION_CODES.includes(reason)
              };
              return result(id,{isError:true,
                content:[{type:'text',text:JSON.stringify(diagnostic)}],
                structuredContent:diagnostic});
            }
            return result(id,{isError:true,content:[{type:'text',text:'Command unavailable or input rejected. Inspect authorized state; do not repeat an uncertain effect.'+
              (exposeErrorReason===true&&reason?' Reason: '+reason.replace(/[^\w .:/()-]/g,'_').slice(0,300):'')}]});
          }
        }
        return error(id,-32601,'Method not found');
      } catch {
        return error(id,-32001,'Orchestrator access unavailable');
      }
    }
  });
}

