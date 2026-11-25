import {createHash} from 'node:crypto';
import {forgeMcpWorkObservation} from './forge-mcp-observation.mjs';

// Evidence-backed Task acceptance from the canonical Forge command ledger.
// A past native Git/test proof never asserts current GitHub HEAD or publication.
const SHA=/^[a-f0-9]{40}$/;
const HEX=/^[a-f0-9]{64}$/;
const parse=row=>{try{return row?.result?JSON.parse(row.result):null;}catch{return null;}};

// One acceptance ledger. The bounded native variant is only for Tasks
// explicitly declared as repository validation at creation, not implementation.
export const NATIVE_VALIDATION_SCOPE='verified_repository_validation_milestone';
export function forgeValidationCommandDigest(argv,directory=''){
  return createHash('sha256').update(JSON.stringify([argv,directory])).digest('hex');
}
export function forgeValidationContract(db,projectId,sessionId,taskId){
  const rows=db.prepare(`SELECT id,result FROM lab_command_receipts
    WHERE project_id=? AND workspace_session_id=? AND operation='work_create'
      AND status='succeeded' AND json_valid(result)
      AND json_extract(result,'$.taskId')=? LIMIT 2`).all(projectId,sessionId,taskId);
  if(rows.length!==1)return null;
  const v=parse(rows[0])?.validationContract;
  if(v?.scope!==NATIVE_VALIDATION_SCOPE||!SHA.test(v.headSha||'')||
    !HEX.test(v.commandSha256||'')||typeof v.repository!=='string'||!v.repository||
    v.productCriteriaCertified!==false)return null;
  return {...v,creationReceiptId:rows[0].id};
}
export function forgeNativeValidationProof(db,{projectId,sessionId,taskId,processId}){
  const contract=forgeValidationContract(db,projectId,sessionId,taskId);
  if(!contract||!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='forge_repository_process_runs'").get())return null;
  const p=db.prepare(`SELECT * FROM forge_repository_process_runs
    WHERE workspace_session_id=? AND project_id=? AND task_id=?
    ORDER BY rowid DESC LIMIT 1`).get(sessionId,projectId,taskId);
  if(p?.id!==processId||p.repository!==contract.repository||
    p.state!=='exited'||p.exit_code!==0||!Number.isInteger(p.pid)||p.pid<=0||
    p.reason!==null||!p.ended_at)return null;
  if(db.prepare(`SELECT 1 FROM forge_repository_process_runs WHERE workspace_session_id=?
    AND project_id=? AND task_id=? AND state IN ('starting','running','uncertain') LIMIT 1`)
    .get(sessionId,projectId,taskId))return null;
  const start=parse(db.prepare(`SELECT result FROM lab_command_receipts
    WHERE id=? AND project_id=? AND workspace_session_id=? AND operation='repository_process_start'
    AND status='succeeded'`).get(p.command_id,projectId,sessionId));
  const v=start?.validation;
  if(start?.schema!=='ordax.forge.repository-process-start/1'||start.processId!==p.id||
    start.commandId!==p.command_id||start.taskId!==taskId||start.repository!==contract.repository||
    start.gitHeadSha!==contract.headSha||start.ownerProcessGrantVerified!==true||
    start.processExecutionAccepted!==true||start.previewRequested===true||
    v?.scope!==NATIVE_VALIDATION_SCOPE||v.creationReceiptId!==contract.creationReceiptId||
    v.commandSha256!==contract.commandSha256||v.cleanBeforeStart!==true||!HEX.test(v.rootIdentitySha256||'')||
    !Number.isSafeInteger(v.claimGeneration)||v.claimGeneration<1)return null;
  return {scope:NATIVE_VALIDATION_SCOPE,taskId,repository:contract.repository,
    headSha:contract.headSha,commandSha256:contract.commandSha256,
    creationReceiptId:contract.creationReceiptId,processId:p.id,
    processStartReceiptId:p.command_id,processEndedAt:p.ended_at,
    sourceClaimGeneration:v.claimGeneration,rootIdentitySha256:v.rootIdentitySha256};
}
function nativeAcceptances(db,projectId,sessionId){
  const accepted=new Map(),ambiguous=new Set();
  const rows=db.prepare(`SELECT c.id,c.result,t.id AS taskId,t.status AS taskStatus
    FROM lab_command_receipts c JOIN lab_task_bindings b ON b.project_id=c.project_id AND b.kind='work'
    JOIN tasks t ON t.id=b.task_id AND t.workspace_session_id=?
    WHERE c.project_id=? AND c.workspace_session_id=? AND c.operation='work_accept'
      AND c.status='succeeded' AND json_valid(c.result)
      AND json_extract(c.result,'$.taskId')=t.id
      AND json_extract(c.result,'$.acceptanceScope')=? LIMIT 257`)
    .all(sessionId,projectId,sessionId,NATIVE_VALIDATION_SCOPE);
  if(rows.length>256)return accepted;
  for(const row of rows){
    if(ambiguous.has(row.taskId))continue;
    if(accepted.has(row.taskId)){accepted.delete(row.taskId);ambiguous.add(row.taskId);continue;}
    const a=parse(row);
    if(row.taskStatus!=='completed'||a.accepted!==true||a.verified!==true||
      a.cleanAtAcceptance!==true||a.productCriteriaCertified!==false||a.websitePublished!==false||
      db.prepare('SELECT 1 FROM runs WHERE task_id=? LIMIT 1').get(row.taskId))continue;
    const proof=forgeNativeValidationProof(db,{projectId,sessionId,taskId:row.taskId,processId:a.processId});
    if(!proof||Object.entries(proof).some(([k,v])=>a[k]!==v))continue;
    accepted.set(row.taskId,Object.freeze({
      schema:'ordax.forge.work-acceptance-evidence/1',...proof,receiptId:row.id,
      historical:true,currentGitHeadVerified:false,productCriteriaCertified:false,
      websitePublished:false,providerMessagesSent:0,
      ...(forgeMcpWorkObservation(db,{projectId,taskId:row.taskId,operation:'work_accept',commandId:row.id})||{})
    }));
  }
  return accepted;
}
export function forgeVerifiedWorkAcceptances(db,projectId,sessionId){
  const accepted=nativeAcceptances(db,projectId,sessionId);
  if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='forge_task_worktrees'").get())
    return accepted;
  const sql=[
    'SELECT c.id,c.result,t.id AS taskId,t.status AS taskStatus,',
    'w.status AS worktreeStatus,w.integrated_head_sha AS integratedHeadSha,',
    '(SELECT r.id FROM runs r WHERE r.task_id=t.id ORDER BY r.rowid DESC LIMIT 1) AS latestRunId,',
    '(SELECT r.status FROM runs r WHERE r.task_id=t.id ORDER BY r.rowid DESC LIMIT 1) AS latestRunStatus',
    'FROM lab_command_receipts c JOIN lab_task_bindings b ON b.project_id=c.project_id AND b.kind=\'work\'',
    'JOIN tasks t ON t.id=b.task_id AND t.workspace_session_id=?',
    'JOIN forge_task_worktrees w ON w.task_id=t.id AND w.project_id=b.project_id',
    'WHERE c.project_id=? AND c.workspace_session_id=? AND c.operation=\'work_accept\'',
    'AND c.status=\'succeeded\' AND json_valid(c.result)',
    'AND json_extract(c.result,\'$.taskId\')=t.id',
    'AND json_extract(c.result,\'$.acceptanceScope\')=\'verified_integrated_git_milestone\'',
    'ORDER BY c.created_at,c.id LIMIT 257'
  ].join(' ');
  const rows=db.prepare(sql).all(sessionId,projectId,sessionId);
  if(rows.length>256)return accepted; // Reject a truncated acceptance picture.
  for(const row of rows){
    const proof=parse(row);
    if(row.taskStatus!=='completed'||row.latestRunStatus!=='succeeded'||
      row.worktreeStatus!=='integrated'||proof?.taskId!==row.taskId||
      proof.accepted!==true||proof.verified!==true||
      proof.acceptanceScope!=='verified_integrated_git_milestone'||
      proof.sourceRunId!==row.latestRunId||
      proof.integratedHeadSha!==row.integratedHeadSha||
      !SHA.test(proof.integratedHeadSha||'')||
      !SHA.test(proof.testedMainHeadSha||'')||
      !HEX.test(proof.testCommandSha256||''))continue;
    const receipt=db.prepare(
      'SELECT result FROM lab_command_receipts WHERE id=? AND project_id=? AND workspace_session_id=? '+
      "AND operation='project_worktree_integrate' AND status='succeeded'")
      .get(proof.integrationReceiptId,projectId,sessionId);
    const integration=parse(receipt);
    if(integration?.taskId!==row.taskId||integration.status!=='integrated'||
      integration.integratedHeadSha!==proof.integratedHeadSha||
      !SHA.test(integration.branchHeadSha||'')||
      !Array.isArray(integration.verificationReceiptIds)||
      integration.verificationReceiptIds.length<1||
      integration.verificationReceiptIds.length>16||
      new Set(integration.verificationReceiptIds).size!==integration.verificationReceiptIds.length)
      continue;
    if(!integration.verificationReceiptIds.every(id=>{
      const prior=parse(db.prepare(
        'SELECT result FROM lab_command_receipts WHERE id=? AND project_id=? AND workspace_session_id=? '+
        "AND operation='project_worktree_verify' AND status='succeeded'")
        .get(id,projectId,sessionId));
      return prior?.taskId===row.taskId&&prior.verified===true&&
        prior.exitCode===0&&prior.completed===true&&
        prior.verifiedBranchHeadSha===integration.branchHeadSha;
    }))continue;
    if(accepted.has(row.taskId)){accepted.delete(row.taskId);continue;}
    const observed=forgeMcpWorkObservation(db,{projectId,taskId:row.taskId,
      operation:'work_accept',commandId:row.id});
    accepted.set(row.taskId,Object.freeze({
      schema:'ordax.forge.work-acceptance-evidence/1',
      scope:'verified_integrated_git_milestone',
      receiptId:row.id,integratedHeadSha:proof.integratedHeadSha,
      testedMainHeadSha:proof.testedMainHeadSha,
      sourceRunId:row.latestRunId,
      historical:true,currentGitHeadVerified:false,
      productCriteriaCertified:false,websitePublished:false,
      providerMessagesSent:0,
      ...(observed||{mcpToolCallObserved:false,mcpIngress:null,
        gatewayLeaseStartObserved:false,gatewayRequestId:null,gatewayAttemptId:null,
        gatewayAgentInstanceId:null,gptRunIdentityVerified:false,chatIdentityVerified:false})
    }));
  }
  return accepted;
}
