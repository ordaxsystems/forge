// One read-only continuation admission view over the existing Forge Store
// projections. This is not a lease, a second planner or permission to send.
const unique=values=>[...new Set(values)];

export function forgeContinuationDecision({handoff,plan,taskId=null}={}) {
  if(handoff?.schema!=='ordax.forge.project-handoff/1'||
     typeof handoff.project?.id!=='string'||
     !plan||plan.projectId!==handoff.project.id||
     !Array.isArray(plan.workers)||!Array.isArray(plan.claimCandidates))
    throw Error('forge_continuation_evidence_invalid');
  const projectId=handoff.project.id;
  const workers=plan.workers;
  const selected=taskId===null?null:workers.find(item=>item.taskId===taskId);
  if(taskId!==null&&handoff.selectedTask?.taskId!==taskId)
    throw Error('forge_continuation_task_scope_invalid');
  const blockers=[];
  // Coordinator chat is a valid handoff scope, but not an executable Work.
  if(taskId!==null&&!selected)blockers.push('selected_task_not_work');
  // Project-level uncertainty is a quarantine for unowned effects, not for
  // unrelated Tasks that have a complete, Task-scoped receipt. Require the
  // independent full-ledger aggregate; a missing or inconsistent projection
  // can never silently downgrade a project-wide block.
  const globalUnresolved=handoff.counts?.unresolvedCommands;
  const receiptAdmission=handoff.receiptAdmission;
  const scopedReceiptEvidence=taskId!==null&&
    Number.isSafeInteger(globalUnresolved)&&globalUnresolved>=0&&
    receiptAdmission?.schema==='ordax.forge.receipt-admission/1'&&
    receiptAdmission.projectId===projectId&&receiptAdmission.taskId===taskId&&
    receiptAdmission.source==='canonical_app_sqlite_lab_command_receipt_scope'&&
    Number.isSafeInteger(receiptAdmission.totalUnresolvedCommands)&&
    receiptAdmission.totalUnresolvedCommands===globalUnresolved&&
    Number.isSafeInteger(receiptAdmission.blockingUnresolvedCommands)&&
    receiptAdmission.blockingUnresolvedCommands>=0&&
    receiptAdmission.blockingUnresolvedCommands<=globalUnresolved&&
    Number.isSafeInteger(receiptAdmission.unrelatedTaskWorkReceipts)&&
    receiptAdmission.unrelatedTaskWorkReceipts>=0&&
    receiptAdmission.blockingUnresolvedCommands+
      receiptAdmission.unrelatedTaskWorkReceipts===globalUnresolved;
  // A proven pre-spawn failure can be non-blocking for claim admission
  // without resolving or replaying the immutable historical receipt.
  const admission=handoff.taskClaimAdmission;
  const scopedClaimEvidence=taskId!==null&&
    admission?.schema==='ordax.forge.task-claim-admission/1'&&
    admission.source==='canonical_sqlite_task_claim_policy'&&
    admission.projectId===projectId&&admission.taskId===taskId&&
    admission.taskLeaseGranted===false&&typeof admission.activeRun==='boolean'&&
    typeof admission.blockingUnresolvedReceipt==='boolean'&&
    admission.blocked===(admission.activeRun||admission.blockingUnresolvedReceipt);
  const historicalReceiptReviewRequired=Boolean(scopedReceiptEvidence&&scopedClaimEvidence&&
    receiptAdmission.blockingUnresolvedCommands>0&&!admission.blockingUnresolvedReceipt);
  if((!Number.isSafeInteger(globalUnresolved)||globalUnresolved<0)||
     (globalUnresolved>0&&(taskId===null||!scopedReceiptEvidence||
       (scopedClaimEvidence?admission.blockingUnresolvedReceipt:receiptAdmission.blockingUnresolvedCommands>0))))
    blockers.push('unresolved_command_receipts');
  if(plan.workCount===0)blockers.push('plan_needs_reconciliation');
  if(taskId!==null&&selected){
    // The handoff is read-only: even if a chat label resembles the caller,
    // a live claim belongs to the holder of its secret token, never a label.
    // Another conversation must not infer dispatch rights from an idle plan.
    const claim=handoff.selectedTask?.claim;
    if(claim!==null&&claim!==undefined){
      if(claim.state==='occupied')blockers.push('selected_task_claim_occupied');
      else if(!['released','expired'].includes(claim.state))
        blockers.push('selected_task_claim_state_unverified');
    }
    if(selected.state==='running'||(scopedClaimEvidence&&admission.activeRun))blockers.push('selected_task_occupied');
    if(selected.state==='succeeded')blockers.push('selected_task_already_accepted');
    if(selected.state==='uncertain')blockers.push('selected_task_uncertain');
    if(selected.state==='failed')blockers.push('selected_task_failed_needs_review');
    if(selected.verificationRequired)blockers.push('selected_task_acceptance_unverified');
    if(selected.state==='blocked'&&!selected.verificationRequired)
      blockers.push('selected_task_dependencies_or_scope_blocked');
  }
  // A candidate is only a scheduling suggestion; it is never a lease.
  // Check the chosen Task against the *whole* dependency graph, not a
  // truncated list of recent work or the last provider message.
  const candidates=plan.claimCandidates.filter(id=>
    typeof id==='string'&&workers.some(w=>w.taskId===id));
  if(taskId!==null&&!candidates.includes(taskId)&&!blockers.length)
    blockers.push('selected_task_not_dispatchable');
  const requiresSelection=taskId===null&&candidates.length>0;
  if(taskId===null&&!requiresSelection&&!blockers.length)blockers.push('no_claim_candidate');
  return Object.freeze({
    schema:'ordax.forge.continuation-decision/1',
    projectId,taskId,
    source:'canonical_app_sqlite_work_plan_and_handoff',
    candidateTaskIds:Object.freeze([...candidates]),
    blockedReasons:Object.freeze(unique(blockers)),
    requiresTaskSelection:requiresSelection,
    requiresReceiptReconciliation:blocksOnReceipts(blockers),
    historicalReceiptReviewRequired,
    historicalReceiptReplayAllowed:false,
    unrelatedTaskWorkReceipts:scopedReceiptEvidence
      ?receiptAdmission.unrelatedTaskWorkReceipts:0,
    activeRuns:Number(plan.inFlight)||0,
    uncertainTaskIds:Object.freeze(workers.filter(w=>w.state==='uncertain').map(w=>w.taskId)),
    needsAcceptanceTaskIds:Object.freeze(workers.filter(w=>w.verificationRequired).map(w=>w.taskId)),
    // Read-only admission never grants an execution slot. Dispatch must use
    // the existing Forge receipts and live provider/session admission.
    automaticDispatchAllowed:false,
    taskLeaseGranted:false,
    // No identity proof or claim token is carried by a handoff. Acquisition
    // or renewal must still happen through the existing atomic work_claim.
    taskClaimRequired:taskId!==null,
    claimOwnershipVerified:false,
    githubLiveVerified:false,
    providerMessagesSent:0,
    nextStep:requiresSelection?'select_canonical_task':blockers.length?'reconcile_blockers':'request_task_claim'
  });
}
const blocksOnReceipts=blockers=>blockers.includes('unresolved_command_receipts')||
  blockers.includes('selected_task_uncertain');
