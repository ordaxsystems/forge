import {createHash} from 'node:crypto';
import {FORGE_INTEGRATION_MAX_PATHS} from './forge-contract.mjs';
import {forgeMcpWorkObservation} from './forge-mcp-observation.mjs';

// Evidence-backed Task acceptance from the canonical Forge command ledger.
// A past native Git/test proof never asserts current GitHub HEAD or publication.
const SHA=/^[a-f0-9]{40}$/;
const HEX=/^[a-f0-9]{64}$/;
const parse=row=>{try{return row?.result?JSON.parse(row.result):null;}catch{return null;}};

// One acceptance ledger. The bounded native variant is only for Tasks
// explicitly declared as repository validation at creation, not implementation.
export const NATIVE_VALIDATION_SCOPE='verified_repository_validation_milestone';
export const NATIVE_INTEGRATION_SCOPE='verified_local_integrated_repository_milestone';
export const isNativeAcceptanceScope=scope=>[NATIVE_VALIDATION_SCOPE,NATIVE_INTEGRATION_SCOPE].includes(scope);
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
  if(!isNativeAcceptanceScope(v?.scope)||(v.scope===NATIVE_VALIDATION_SCOPE?!SHA.test(v.headSha||''):
    !SHA.test(v.baseSha||'')||!Array.isArray(v.paths)||v.paths.length<1||v.paths.length>FORGE_INTEGRATION_MAX_PATHS||
    (Object.hasOwn(v,'requireRemoteMain')&&v.requireRemoteMain!==true))||
    !HEX.test(v.commandSha256||'')||typeof v.repository!=='string'||!v.repository||
    v.productCriteriaCertified!==false)return null;
  return {...v,creationReceiptId:rows[0].id};
}
// Only exact, successful Owner file writes from this Task at the declared
// base can attest its local integration. Read the latest receipt for every
// path, never accept an unrelated commit or a model-supplied hash.
export function forgeNativeIntegrationWrites(db,{projectId,sessionId,taskId,contract}){
  if(contract?.scope!==NATIVE_INTEGRATION_SCOPE)return null;
  const rows=db.prepare(`SELECT id,result FROM lab_command_receipts
    WHERE project_id=? AND workspace_session_id=? AND operation IN ('repository_file_write','repository_document_remove','repository_document_move')
      AND status='succeeded' AND json_valid(result)
      AND json_extract(result,'$.taskId')=? ORDER BY rowid DESC LIMIT 257`)
    .all(projectId,sessionId,taskId);
  if(rows.length>256)return null;
  const latest=new Map();
  for(const row of rows){
    const v=parse(row);
    if(v?.schema==='ordax.forge.repository-file-move/1'){
      if(v.projectId!==projectId||v.taskId!==taskId||v.repository!==contract.repository||
         !contract.paths.includes(v.path)||!contract.paths.includes(v.destination)||
         v.path.toLowerCase()===v.destination.toLowerCase()||v.verified!==true||
         v.ownerGrantVerified!==true||v.verification!=='move_readback'||v.absent!==true||
         !HEX.test(v.previousSha256||'')||v.sha256!==v.previousSha256||
         v.gitHeadSha!==contract.baseSha||!HEX.test(v.rootIdentitySha256||''))return null;
      const common={rootIdentitySha256:v.rootIdentitySha256,receiptId:row.id};
      if(!latest.has(v.path))latest.set(v.path,{path:v.path,absent:true,previousSha256:v.previousSha256,...common});
      if(!latest.has(v.destination))latest.set(v.destination,{path:v.destination,sha256:v.sha256,...common});
      continue;
    }
    const removed=v?.schema==='ordax.forge.repository-file-remove/1';
    if((!removed&&v?.schema!=='ordax.forge.repository-file-write/1')||v.projectId!==projectId||
       v.taskId!==taskId||v.repository!==contract.repository||!contract.paths.includes(v.path)||
       v.verified!==true||v.ownerGrantVerified!==true||
       (removed?(v.verification!=='absence_readback'||v.absent!==true||!HEX.test(v.previousSha256||'')):
         (v.verification!=='sha256_readback'||!HEX.test(v.sha256||'')))||
       v.gitHeadSha!==contract.baseSha||!HEX.test(v.rootIdentitySha256||''))return null;
    if(!latest.has(v.path))latest.set(v.path,{path:v.path,
      ...(removed?{absent:true,previousSha256:v.previousSha256}:{sha256:v.sha256}),
      rootIdentitySha256:v.rootIdentitySha256,receiptId:row.id});
  }
  return latest.size===contract.paths.length?contract.paths.map(p=>latest.get(p)):null;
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
  const integrated=contract.scope===NATIVE_INTEGRATION_SCOPE;
  const writes=integrated?forgeNativeIntegrationWrites(db,{projectId,sessionId,taskId,contract}):null;
  if(integrated&&(!writes||!SHA.test(start?.gitHeadSha||'')||start.gitHeadSha===contract.baseSha||
    v?.baseSha!==contract.baseSha||JSON.stringify(v?.writes)!==JSON.stringify(writes)||
    writes.some(w=>w.rootIdentitySha256!==v?.rootIdentitySha256)))return null;
  if(start?.schema!=='ordax.forge.repository-process-start/1'||start.processId!==p.id||
    start.commandId!==p.command_id||start.taskId!==taskId||start.repository!==contract.repository||
    (!integrated&&start.gitHeadSha!==contract.headSha)||start.ownerProcessGrantVerified!==true||
    start.processExecutionAccepted!==true||start.previewRequested===true||
    v?.scope!==contract.scope||v.creationReceiptId!==contract.creationReceiptId||
    v.commandSha256!==contract.commandSha256||v.cleanBeforeStart!==true||!HEX.test(v.rootIdentitySha256||'')||
    !Number.isSafeInteger(v.claimGeneration)||v.claimGeneration<1)return null;
  return {scope:contract.scope,taskId,repository:contract.repository,
    headSha:start.gitHeadSha,commandSha256:contract.commandSha256,
    ...(integrated?{baseSha:contract.baseSha,writes,localBranch:'main',
      ...(contract.requireRemoteMain===true?{remoteMainRequired:true}:{remotePublicationVerified:false})}:{}),
    creationReceiptId:contract.creationReceiptId,processId:p.id,
    processStartReceiptId:p.command_id,processEndedAt:p.ended_at,
    sourceClaimGeneration:v.claimGeneration,rootIdentitySha256:v.rootIdentitySha256};
}
// The observation is created by the Owner Git port, never passed by GPT.
export function forgeRemoteMainObservationMatches(observation,proof){
  return observation?.schema==='ordax.forge.remote-main-observation/1'&&
    observation.repository===proof.repository&&observation.ref==='refs/heads/main'&&
    observation.headSha===proof.headSha&&observation.source==='forge_native_owner_git_ls_remote'&&
    observation.ownerReadAndProcessGrantsVerified===true&&
    Number.isFinite(Date.parse(observation.observedAt))&&
    Date.parse(observation.observedAt)>=Date.parse(proof.processEndedAt);
}
function nativeAcceptances(db,projectId,sessionId){
  const accepted=new Map(),ambiguous=new Set();
  const rows=db.prepare(`SELECT c.id,c.result,t.id AS taskId,t.status AS taskStatus
    FROM lab_command_receipts c JOIN lab_task_bindings b ON b.project_id=c.project_id AND b.kind='work'
    JOIN tasks t ON t.id=b.task_id AND t.workspace_session_id=?
    WHERE c.project_id=? AND c.workspace_session_id=? AND c.operation='work_accept'
      AND c.status='succeeded' AND json_valid(c.result)
      AND json_extract(c.result,'$.taskId')=t.id
      AND json_extract(c.result,'$.acceptanceScope') IN (?,?) LIMIT 257`)
    .all(sessionId,projectId,sessionId,NATIVE_VALIDATION_SCOPE,NATIVE_INTEGRATION_SCOPE);
  if(rows.length>256)return accepted;
  for(const row of rows){
    if(ambiguous.has(row.taskId))continue;
    if(accepted.has(row.taskId)){accepted.delete(row.taskId);ambiguous.add(row.taskId);continue;}
    const a=parse(row);
    if(row.taskStatus!=='completed'||a.accepted!==true||a.verified!==true||
      a.cleanAtAcceptance!==true||a.productCriteriaCertified!==false||a.websitePublished!==false||
      db.prepare('SELECT 1 FROM runs WHERE task_id=? LIMIT 1').get(row.taskId))continue;
    const proof=forgeNativeValidationProof(db,{projectId,sessionId,taskId:row.taskId,processId:a.processId});
    if(!proof||Object.entries(proof).some(([k,v])=>JSON.stringify(a[k])!==JSON.stringify(v)))continue;
    const remote=proof.remoteMainRequired===true;
    if(remote?(a.remotePublicationVerified!==true||!forgeRemoteMainObservationMatches(a.remoteMainObservation,proof)):
       (a.remotePublicationVerified===true||Object.hasOwn(a,'remoteMainObservation')))continue;
    accepted.set(row.taskId,Object.freeze({
      schema:'ordax.forge.work-acceptance-evidence/1',...proof,receiptId:row.id,
      ...(remote?{remotePublicationVerified:true,remoteMainObservation:a.remoteMainObservation,currentRemoteHeadVerified:false}:{}),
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
