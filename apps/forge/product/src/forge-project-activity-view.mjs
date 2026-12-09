import {readForgeProjectPresentation} from './forge-project-presentation.mjs';
import {forgeMcpWorkObservation} from './forge-mcp-observation.mjs';
import {ownerActionScopeSql} from './forge-activity-scope.mjs';

// Scope of each recorded action (see forge-activity-scope.mjs). Old events
// without a stored scope are classified by operation; nothing is rewritten.
const ACTION_SCOPE=ownerActionScopeSql('e.payload');

const PROJECT=/^project_[A-Za-z0-9-]+$/;
const CLAIM_OUTCOMES=new Set(['acquired','renewed','released','occupied','blocked_unreconciled_effects']);

const latest=(pairs)=>{
  let best=null;
  for(const [source,value] of pairs){
    if(typeof value!=='string'||!value)continue;
    const ms=Date.parse(value);
    if(!Number.isFinite(ms))continue;
    if(!best||ms>best.ms)best={source,value,ms};
  }
  return best;
};

// Read-only projection over existing canonical SQLite activity sources.
// No second activity store, timer, notification scheduler or GPT wake path.
// One recorded Forge action, as shown by the App. A Forge-side record of the
// tool call, not a GPT transcript.
function actionEntry(row,payload,scope){
  if(payload.taskId!==row.taskId||payload.source!=='forge_owner_local_mcp'||
    typeof payload.operation!=='string'||!/^[a-z_]{2,80}$/.test(payload.operation))return [];
  const detail=typeof payload.detail==='string'?payload.detail.slice(0,2000):'';
  return [{seq:row.seq,taskId:row.taskId,taskTitle:row.title,
    createdAt:row.createdAt,kind:'action',content:detail||payload.operation,
    operation:payload.operation,
    target:typeof payload.target==='string'?payload.target.slice(0,300):'',
    outcome:typeof payload.outcome==='string'?payload.outcome.slice(0,40):'ok',
    commandId:typeof payload.commandId==='string'?payload.commandId:null,
    ingress:payload.ingress==='remote_gateway'?'remote_gateway':'owner_loopback',
    scope,client:typeof payload.client==='string'&&/^[A-Za-z0-9._-]{1,60}$/.test(payload.client)?payload.client:null,
    source:'forge_owner_local_mcp',isChatGptTranscript:false,
    providerReplyVerified:false,externalEffectVerified:false}];
}

// F1/M2 (Forge unico): the compact projection an AI reads by default over
// MCP. Same canonical data, no new store: live Tasks, the pending user-note
// inbox and clipped update texts. The full projection stays one argument
// away (view:'full') and is what the App reads.
const COMPACT_TEXT_MAX=280;
function compactEntry(entry){
  const text=typeof entry?.content==='string'?entry.content:'';
  const clipped=text.length>COMPACT_TEXT_MAX;
  return {seq:entry.seq,taskId:entry.taskId,createdAt:entry.createdAt,kind:entry.kind,
    ...(entry.operation?{operation:entry.operation,target:entry.target,outcome:entry.outcome}:{}),
    content:clipped?text.slice(0,COMPACT_TEXT_MAX)+'…':text,
    ...(clipped?{contentTruncated:true}:{}),
    ...(entry.replyState?{replyState:entry.replyState}:{}),
    ...(Number.isSafeInteger(entry.replyToSeq)?{replyToSeq:entry.replyToSeq}:{})};
}
export function compactProjectActivityView(view){
  const tasks=Array.isArray(view?.tasks)?view.tasks:[];
  const live=tasks.filter(task=>task.state!=='idle');
  const shown=(live.length?live:tasks.slice(0,5)).slice(0,20);
  const inbox=view?.userNoteInbox??null;
  const updates=view?.workUpdates??null;
  const forge=view?.forgeActivity??null;
  return {
    schema:view?.schema,view:'compact',project:view?.project,observedAt:view?.observedAt,
    counts:view?.counts,
    tasks:shown.map(task=>({taskId:task.taskId,title:task.title,state:task.state,
      lastActivityAt:task.lastActivityAt,
      ...(task.claim?{claim:{chatLabel:task.claim.chatLabel,generation:task.claim.generation,
        state:task.claim.state,leaseUntil:task.claim.leaseUntil}}:{})})),
    tasksOmitted:tasks.length-shown.length,
    userNoteInbox:inbox?{pendingCount:inbox.pendingCount,pending:inbox.pending,hasMore:inbox.hasMore}:null,
    workUpdates:updates?{entries:(updates.entries??[]).map(compactEntry),
      hasEarlier:updates.hasEarlier,nextBeforeSeq:updates.nextBeforeSeq}:null,
    ...(forge?{forgeActivity:{entries:(forge.entries??[]).slice(0,5).map(compactEntry)}}:{}),
    limits:view?.limits,
    readOnly:true,
    detail:"Compact view. Pass view:'full' for claims, coordination identities, recent events and full texts."
  };
}

export function forgeProjectActivityView(store,projectId,{maxEvents=40,beforeUpdateSeq,maxUpdates=30,maxForgeUpdates=20}={}) {
  if(typeof projectId!=='string'||!PROJECT.test(projectId))
    throw Error('forge_project_activity_scope_invalid');
  const db=store.db,session=store.getWorkspaceSession().id;
  const project=db.prepare('SELECT id,name FROM lab_projects WHERE id=? AND workspace_session_id=?')
    .get(projectId,session);
  if(!project)throw Error('orchestrator_project_unavailable');
  const limit=Math.min(80,Math.max(1,Number(maxEvents)||40));
  const rows=db.prepare(`SELECT t.id AS taskId,t.title,t.status AS localStatus,
      b.kind,t.updated_at AS taskUpdatedAt,
      c.status AS claimStatus,c.generation AS claimGeneration,
      c.chat_label AS chatLabel,c.lease_until AS leaseUntil,
      c.heartbeat_at AS claimHeartbeatAt,c.updated_at AS claimUpdatedAt,
      c.last_progress AS lastProgress,
      (SELECT e.created_at FROM events e WHERE e.task_id=t.id
        AND (e.kind<>'forge.owner_action.recorded' OR ${ACTION_SCOPE}='project')
        ORDER BY e.seq DESC LIMIT 1) AS lastEventAt,
      (SELECT m.created_at FROM messages m WHERE m.task_id=t.id ORDER BY m.rowid DESC LIMIT 1) AS lastMessageAt,
      (SELECT COALESCE(r.heartbeat_at,r.completed_at,r.started_at)
        FROM runs r WHERE r.task_id=t.id ORDER BY r.rowid DESC LIMIT 1) AS lastRunAt
    FROM lab_task_bindings b JOIN tasks t ON t.id=b.task_id
    LEFT JOIN lab_work_claims c ON c.task_id=t.id AND c.project_id=b.project_id
      AND c.workspace_session_id=t.workspace_session_id
    WHERE b.project_id=? AND t.workspace_session_id=?
    ORDER BY t.updated_at DESC,t.rowid DESC LIMIT 256`).all(projectId,session);
  const nowMs=Date.now();
  const tasks=rows.map(row=>{
    const expired=row.claimStatus==='active'&&Date.parse(row.leaseUntil)<=nowMs;
    const claimState=row.claimStatus==='released'?'released':
      row.claimStatus==='active'?(expired?'expired':'occupied'):null;
    const state=claimState==='occupied'?'active':claimState==='expired'?'expired':'idle';
    const observed=row.claimGeneration?forgeMcpWorkObservation(db,{
      projectId,taskId:row.taskId,operation:'work_claim',claimGeneration:row.claimGeneration
    }):null;
    const coordinationIdentity=observed?{
      kind:observed.gatewayAgentInstanceId?'gateway_agent_instance':'mcp_ingress_only',
      mcpToolCallObserved:observed.mcpToolCallObserved,
      mcpIngress:observed.mcpIngress,
      gatewayLeaseStartObserved:observed.gatewayLeaseStartObserved,
      gatewayRequestId:observed.gatewayRequestId,
      gatewayAttemptId:observed.gatewayAttemptId,
      gatewayAgentInstanceId:observed.gatewayAgentInstanceId,
      // The gateway worker identity distinguishes observed MCP coordination
      // sessions. It is not a trusted ChatGPT conversation or Run identity.
      gptRunIdentityVerified:false,chatIdentityVerified:false
    }:null;
    const last=latest([
      ['claim',row.claimUpdatedAt],['event',row.lastEventAt],['message',row.lastMessageAt],
      ['run',row.lastRunAt],['task',row.taskUpdatedAt]
    ]);
    return {
      taskId:row.taskId,title:row.title,kind:row.kind,localStatus:row.localStatus,
      state,claimState,
      lastActivityAt:last?.value||null,lastActivitySource:last?.source||null,
      idleSince:state==='active'?null:last?.value||null,
      claim:row.claimStatus==null?null:{
        chatLabel:row.chatLabel,generation:row.claimGeneration,
        state:claimState,leaseUntil:row.leaseUntil,heartbeatAt:row.claimHeartbeatAt,
        lastProgress:row.lastProgress,chatIdentityVerified:false,
        coordinationIdentity
      }
    };
  });
  const totalEvents=db.prepare(`SELECT COUNT(*) AS n FROM events e
    JOIN lab_task_bindings b ON b.task_id=e.task_id
    JOIN tasks t ON t.id=e.task_id
    WHERE b.project_id=? AND t.workspace_session_id=?`).get(projectId,session).n;
  const events=db.prepare(`SELECT e.seq,e.task_id AS taskId,e.kind,e.created_at AS createdAt,
      e.payload AS observationPayload
    FROM events e JOIN lab_task_bindings b ON b.task_id=e.task_id
    JOIN tasks t ON t.id=e.task_id
    WHERE b.project_id=? AND t.workspace_session_id=?
    ORDER BY e.seq DESC LIMIT ?`).all(projectId,session,limit).reverse()
    .map(({observationPayload,...event})=>{
      // Reveal only a bounded claim outcome. The original event may contain
      // gateway IDs/receipt metadata; never expose its raw payload to the App.
      if(event.kind!=='forge.mcp.work_tool_observed')return event;
      let payload;
      try{payload=JSON.parse(observationPayload)}catch{return event}
      if(payload?.operation!=='work_claim'||!CLAIM_OUTCOMES.has(payload?.outcome))
        return event;
      return {...event,operation:'work_claim',outcome:payload.outcome};
    });
  // This is NOT a new conversation store. Work progress text already lives in
  // the immutable events table, written only by the owner of the Task claim.
  // Expose a strict, project-scoped, bounded projection without claim tokens
  // or raw gateway payloads. A tool-submitted claim is NOT a verified GPT Run.
  const pageSize=Math.min(150,Math.max(1,Number(maxUpdates)||30));
  if(beforeUpdateSeq!==undefined&&(!Number.isSafeInteger(beforeUpdateSeq)||beforeUpdateSeq<1))
    throw Error('forge_activity_cursor_invalid');
  const progressRows=db.prepare(`SELECT e.seq,e.kind AS eventKind,e.task_id AS taskId,t.title,
      e.created_at AS createdAt,e.payload AS payload,
      CASE WHEN e.kind='forge.user_note.recorded' THEN
        (SELECT reply.seq FROM events reply
          WHERE reply.task_id=e.task_id AND reply.kind='forge.work_progress.recorded'
            AND reply.seq>e.seq AND json_extract(reply.payload,'$.replyToSeq')=e.seq
            AND json_extract(reply.payload,'$.kind')='result'
          ORDER BY reply.seq LIMIT 1) ELSE NULL END AS replySeq
    FROM events e JOIN lab_task_bindings b ON b.task_id=e.task_id
    JOIN tasks t ON t.id=e.task_id
    WHERE b.project_id=? AND t.workspace_session_id=?
      AND b.kind='work' AND e.kind IN ('forge.work_progress.recorded','forge.user_note.recorded',
        'forge.owner_action.recorded')
      AND (e.kind<>'forge.owner_action.recorded' OR ${ACTION_SCOPE}='project')
      AND (? IS NULL OR e.seq<?)
    ORDER BY e.seq DESC LIMIT ?`)
    .all(projectId,session,beforeUpdateSeq??null,beforeUpdateSeq??null,pageSize+1);
  const hasEarlier=progressRows.length>pageSize;
  const workUpdates=progressRows.slice(0,pageSize).flatMap(row=>{
    let payload;try{payload=JSON.parse(row.payload)}catch{return []}
    if(payload?.projectId!==projectId)return [];
    // Owner-local MCP ingress: every tool call made through the Forge (the
    // "pen"), including terminal output and file edits. A Forge-side record
    // of the tool call, not a GPT transcript.
    if(row.eventKind==='forge.owner_action.recorded')return actionEntry(row,payload,'project');
    if(row.eventKind==='forge.user_note.recorded'){
      if(payload.taskId!==row.taskId||payload.source!=='forge_local_user_note'||
        payload.authorSource!=='local_app_user'||payload.kind!=='request'||
        typeof payload.content!=='string'||payload.content.length<1||
        payload.content.length>2000)return [];
      return [{seq:row.seq,taskId:row.taskId,taskTitle:row.title,
        createdAt:row.createdAt,kind:'request',content:payload.content,
        source:'forge_local_user_note',isChatGptTranscript:false,
        replyState:row.replySeq?'answered':'pending',replySeq:row.replySeq??null,
        providerReplyVerified:false,externalEffectVerified:false}];
    }
    if(typeof payload.summary!=='string'||payload.summary.length<1||
      payload.summary.length>2000||
      !['progress','checkpoint','blocked','result'].includes(payload.kind)||
      !Number.isSafeInteger(payload.generation)||payload.generation<1)return [];
    return [{seq:row.seq,taskId:row.taskId,taskTitle:row.title,
      createdAt:row.createdAt,kind:payload.kind,content:payload.summary,
      source:'forge_mcp_claimed_work_progress',isChatGptTranscript:false,
      replyToSeq:Number.isSafeInteger(payload.replyToSeq)?payload.replyToSeq:null,
      providerReplyVerified:false,externalEffectVerified:false}];
  });
  // The Forge's own work recorded in this edition (instance operations and
  // scheduled maintenance): kept apart from the project's timeline, never
  // deleted, and returned separately so the App can show it as the Forge's.
  const forgeLimit=Math.min(60,Math.max(1,Number(maxForgeUpdates)||20));
  const forgeRows=db.prepare(`SELECT e.seq,e.task_id AS taskId,t.title,
      e.created_at AS createdAt,e.payload AS payload
    FROM events e JOIN lab_task_bindings b ON b.task_id=e.task_id
    JOIN tasks t ON t.id=e.task_id
    WHERE b.project_id=? AND t.workspace_session_id=? AND b.kind='work'
      AND e.kind='forge.owner_action.recorded' AND ${ACTION_SCOPE}='forge'
    ORDER BY e.seq DESC LIMIT ?`).all(projectId,session,forgeLimit);
  const forgeEntries=forgeRows.flatMap(row=>{
    let payload;try{payload=JSON.parse(row.payload)}catch{return []}
    if(payload?.projectId!==projectId)return [];
    return actionEntry(row,payload,'forge');
  });
  const updateCursor=hasEarlier&&workUpdates.length
    ?workUpdates[workUpdates.length-1].seq:null;
  // Only an explicit, Task-scoped final MCP result with replyToSeq closes
  // a user request. A newer generic checkpoint must never impersonate an answer.
  // No scheduler, extra table or catalog tool: derive one bounded inbox read.
  const pendingNotes=db.prepare(`SELECT e.seq,e.task_id AS taskId,
      t.title AS taskTitle,e.created_at AS createdAt,
      COUNT(*) OVER() AS pendingCount
    FROM events e JOIN lab_task_bindings b ON b.task_id=e.task_id
      JOIN tasks t ON t.id=e.task_id
    WHERE b.project_id=? AND t.workspace_session_id=?
      AND b.kind='work' AND e.kind='forge.user_note.recorded'
      AND json_extract(e.payload,'$.projectId')=?
      AND json_extract(e.payload,'$.source')='forge_local_user_note'
      AND NOT EXISTS (
        SELECT 1 FROM events reply
          WHERE reply.task_id=e.task_id AND reply.seq>e.seq
            AND reply.kind='forge.work_progress.recorded'
            AND json_extract(reply.payload,'$.replyToSeq')=e.seq
            AND json_extract(reply.payload,'$.kind')='result')
    ORDER BY e.seq DESC LIMIT 12`).all(projectId,session,projectId);
  const userNoteInbox={schema:'forge.user-note-inbox/1',projectId,
    pendingCount:pendingNotes[0]?.pendingCount??0,
    pending:pendingNotes.map(({pendingCount,...note})=>note),
    hasMore:pendingNotes.length<(pendingNotes[0]?.pendingCount??0),
    source:'canonical_forge_sqlite_events',
    automaticNotificationEnabled:false,providerMessagesSent:0,
    readOnly:true};
  const coordinationSessions=tasks.filter(x=>x.claim).map(x=>({
    taskId:x.taskId,chatLabel:x.claim.chatLabel,generation:x.claim.generation,
    claimState:x.claim.state,coordinationIdentity:x.claim.coordinationIdentity,
    // Caller labels aid humans but do not attest a ChatGPT conversation.
    chatIdentityVerified:false
  }));
  // Presentation is one small SQLite projection on an existing read tool.
  // Do NOT add another remote catalog slot just to poll the same cursor.
  const presentation=readForgeProjectPresentation(db,projectId);
  const counts={
    tasks:tasks.length,
    active:tasks.filter(x=>x.state==='active').length,
    idle:tasks.filter(x=>x.state==='idle').length,
    expired:tasks.filter(x=>x.state==='expired').length,
    recentEvents:events.length
  };
  return {
    schema:'ordax.forge.project-activity/1',
    project,
    observedAt:new Date().toISOString(),
    counts,
    tasks,
    coordinationSessions,
    userNoteInbox,
    recentActivity:events,
    workUpdates:{schema:'forge.work-updates/1',projectId,entries:workUpdates,
      hasEarlier,nextBeforeSeq:updateCursor,source:'canonical_forge_sqlite_events',
      isChatGptTranscript:false,readOnly:true},
    forgeActivity:{schema:'forge.instance-activity/1',entries:forgeEntries,
      scope:'forge',source:'canonical_forge_sqlite_events',
      note:'Operações do próprio Forge e manutenção automática; não fazem parte do trabalho do projeto.',
      readOnly:true},
    presentation,
    limits:{tasksTruncated:rows.length>=256,eventsTruncated:Number(totalEvents)>events.length},
    notificationPreparation:{
      storageReady:true,
      automaticWakeEnabled:false,
      notificationsEnabled:false,
      backgroundSchedulerEnabled:false,
      idleDerivedAtReadTime:true,
      authoritativeSources:['events','lab_work_claims','runs','messages','tasks']
    }
  };
}
