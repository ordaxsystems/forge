import test from 'node:test';
import assert from 'node:assert/strict';
import {forgeContinuationDecision} from '../src/forge-continuation-decision.mjs';

const projectId='project_123';
const handoff=(overrides={})=>({
  schema:'ordax.forge.project-handoff/1',
  project:{id:projectId},counts:{unresolvedCommands:0},
  selectedTask:{taskId:'task_alpha'},
  ...overrides
});
const plan=(overrides={})=>({
  projectId,workCount:2,inFlight:0,
  claimCandidates:['task_alpha','task_beta'],
  workers:[
    {taskId:'task_alpha',state:'pending',verificationRequired:false},
    {taskId:'task_beta',state:'pending',verificationRequired:false}
  ],
  executor:{availableSlots:2},
  ...overrides
});

test('handoff read-only never turns a scheduling candidate into a lease',()=>{
  const result=forgeContinuationDecision({handoff:handoff(),plan:plan(),taskId:'task_alpha'});
  assert.deepEqual(result.blockedReasons,[]);
  assert.equal(result.nextStep,'request_task_claim');
  assert.equal(result.taskLeaseGranted,false);
  assert.equal(result.automaticDispatchAllowed,false);
  assert.equal(result.providerMessagesSent,0);
});

test('unscoped continuation requires task selection, never guesses another agent',()=>{
  const result=forgeContinuationDecision({handoff:handoff({selectedTask:null}),plan:plan()});
  assert.equal(result.requiresTaskSelection,true);
  assert.deepEqual(result.candidateTaskIds,['task_alpha','task_beta']);
  assert.equal(result.nextStep,'select_canonical_task');
});

test('uncertain command receipt blocks the chosen Task without blind retry',()=>{
  const result=forgeContinuationDecision({
    handoff:handoff({counts:{unresolvedCommands:15}}),
    plan:plan(),taskId:'task_alpha'
  });
  assert.deepEqual(result.blockedReasons,['unresolved_command_receipts']);
  assert.equal(result.requiresReceiptReconciliation,true);
});

test('scoped receipt admission releases only an unrelated Task and fails closed on inconsistent evidence',()=>{
  const receiptAdmission={
    schema:'ordax.forge.receipt-admission/1',
    source:'canonical_app_sqlite_lab_command_receipt_scope',
    projectId,taskId:'task_alpha',
    totalUnresolvedCommands:2,blockingUnresolvedCommands:0,
    unrelatedTaskWorkReceipts:2,taskLeaseGranted:false,providerMessagesSent:0
  };
  const h=handoff({counts:{unresolvedCommands:2},receiptAdmission});
  const independent=forgeContinuationDecision({handoff:h,plan:plan(),taskId:'task_alpha'});
  assert.deepEqual(independent.blockedReasons,[]);
  assert.equal(independent.unrelatedTaskWorkReceipts,2);
  assert.equal(independent.requiresReceiptReconciliation,false);
  assert.equal(independent.automaticDispatchAllowed,false);
  assert.equal(independent.taskLeaseGranted,false);
  const unscoped=forgeContinuationDecision({handoff:{...h,selectedTask:null},
    plan:plan()});
  assert.equal(unscoped.requiresReceiptReconciliation,true);
  for(const altered of [
    {...receiptAdmission,taskId:'task_beta'},
    {...receiptAdmission,totalUnresolvedCommands:1},
    {...receiptAdmission,unrelatedTaskWorkReceipts:1},
    {...receiptAdmission,source:'external'},
    null
  ]){
    const blocked=forgeContinuationDecision({
      handoff:handoff({counts:{unresolvedCommands:2},receiptAdmission:altered}),
      plan:plan(),taskId:'task_alpha'
    });
    assert.equal(blocked.requiresReceiptReconciliation,true,'invalid scope must fail closed');
  }
});

test('another active agent does not automatically occupy an independent candidate',()=>{
  const result=forgeContinuationDecision({handoff:handoff(),taskId:'task_alpha',
    plan:plan({inFlight:1,claimCandidates:['task_alpha'],
      workers:[
        {taskId:'task_alpha',state:'pending',verificationRequired:false},
        {taskId:'task_beta',state:'running',verificationRequired:false}
      ]})
  });
  assert.deepEqual(result.blockedReasons,[]);
  assert.equal(result.activeRuns,1);
});

test('selected running, uncertain or unverified Task cannot be assumed free',()=>{
  for(const [state,verificationRequired,reason] of [
    ['running',false,'selected_task_occupied'],
    ['uncertain',false,'selected_task_uncertain'],
    ['blocked',true,'selected_task_acceptance_unverified']
  ]){
    const result=forgeContinuationDecision({handoff:handoff(),taskId:'task_alpha',
      plan:plan({claimCandidates:[],workers:[
        {taskId:'task_alpha',state,verificationRequired},
        {taskId:'task_beta',state:'pending',verificationRequired:false}
      ]})});
    assert.ok(result.blockedReasons.includes(reason));
    assert.equal(result.automaticDispatchAllowed,false);
  }
});

test('rejects mismatched project, spoofed Task and incomplete evidence',()=>{
  assert.throws(()=>forgeContinuationDecision({handoff:handoff(),plan:plan({projectId:'project_other'})}),
    /forge_continuation_evidence_invalid/);
  assert.throws(()=>forgeContinuationDecision({handoff:handoff(),plan:plan(),taskId:'task_beta'}),
    /forge_continuation_task_scope_invalid/);
  assert.throws(()=>forgeContinuationDecision({handoff:handoff(),plan:plan({workers:null})}),
    /forge_continuation_evidence_invalid/);
});

test('coordinator handoff is readable but cannot masquerade as a Work',()=>{
  const result=forgeContinuationDecision({
    handoff:handoff({selectedTask:{taskId:'task_coordinator',kind:'coordinator'}}),
    plan:plan(),taskId:'task_coordinator'
  });
  assert.ok(result.blockedReasons.includes('selected_task_not_work'));
  assert.equal(result.taskLeaseGranted,false);
});

test('a live claim blocks a second chat even when Work appears dispatchable',()=>{
  const selected={taskId:'task_alpha',kind:'work',
    claim:{state:'occupied',chatLabel:'first conversation',generation:4}};
  const occupied=forgeContinuationDecision({
    handoff:handoff({selectedTask:selected}),plan:plan(),taskId:'task_alpha'});
  assert.ok(occupied.blockedReasons.includes('selected_task_claim_occupied'));
  assert.equal(occupied.taskClaimRequired,true);
  assert.equal(occupied.claimOwnershipVerified,false);
  assert.equal(occupied.taskLeaseGranted,false);
  assert.equal(occupied.automaticDispatchAllowed,false);
  assert.equal(occupied.nextStep,'reconcile_blockers');
  const expired=forgeContinuationDecision({
    handoff:handoff({selectedTask:{...selected,claim:{state:'expired'}}}),
    plan:plan(),taskId:'task_alpha'});
  assert.ok(!expired.blockedReasons.includes('selected_task_claim_occupied'));
  assert.equal(expired.taskClaimRequired,true,
    'expired claims still require an explicit, atomic acquisition');
  const malformed=forgeContinuationDecision({
    handoff:handoff({selectedTask:{...selected,claim:{state:'unknown'}}}),
    plan:plan(),taskId:'task_alpha'});
  assert.ok(malformed.blockedReasons.includes('selected_task_claim_state_unverified'));
});

test('no registered work requires canonical plan reconciliation',()=>{
  const result=forgeContinuationDecision({
    handoff:handoff({selectedTask:null}),plan:plan({workCount:0,workers:[],claimCandidates:[]})
  });
  assert.deepEqual(result.blockedReasons,['plan_needs_reconciliation']);
  assert.equal(result.nextStep,'reconcile_blockers');
});


test('canonical admission distinguishes historical nonblocking receipts from a blocked claim',()=>{
 const receiptAdmission={schema:'ordax.forge.receipt-admission/1',source:'canonical_app_sqlite_lab_command_receipt_scope',
   projectId,taskId:'task_alpha',totalUnresolvedCommands:1,blockingUnresolvedCommands:1,unrelatedTaskWorkReceipts:0};
 const taskClaimAdmission={schema:'ordax.forge.task-claim-admission/1',source:'canonical_sqlite_task_claim_policy',
   projectId,taskId:'task_alpha',activeRun:false,blockingUnresolvedReceipt:false,blocked:false,taskLeaseGranted:false};
 const h=handoff({counts:{unresolvedCommands:1},receiptAdmission,taskClaimAdmission});
 const result=forgeContinuationDecision({handoff:h,plan:plan(),taskId:'task_alpha'});
 assert.equal(result.nextStep,'request_task_claim');
 assert.equal(result.requiresReceiptReconciliation,false);
 assert.equal(result.historicalReceiptReviewRequired,true);
 assert.equal(result.historicalReceiptReplayAllowed,false);
 for(const bad of [{...taskClaimAdmission,taskId:'task_beta'},{...taskClaimAdmission,blocked:true},null]){
  const r=forgeContinuationDecision({handoff:{...h,taskClaimAdmission:bad},plan:plan(),taskId:'task_alpha'});
  assert.equal(r.requiresReceiptReconciliation,true);
 }
 const noCandidates=forgeContinuationDecision({handoff:handoff({selectedTask:null}),plan:plan({claimCandidates:[]})});
 assert.equal(noCandidates.nextStep,'reconcile_blockers');
 assert.deepEqual(noCandidates.blockedReasons,['no_claim_candidate']);
});
