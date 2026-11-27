import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=relative=>fs.readFileSync(path.join(root,relative),'utf8');

test('retired external-model Run review controls and renderer helper are absent',()=>{
  const html=read('desktop/ui.html');
  const ui=read('desktop/ui.js');
  const orchestration=read('desktop/orchestrator-ui.mjs');
  const host=read('host/host-browser-server.mjs');
  assert.doesNotMatch(html,/id="reviewLatestRun"/);
  assert.doesNotMatch(ui,/runReviewAttempted|reviewGptRun|syncRunReviewAction|getRunReviewStatus/);
  assert.doesNotMatch(orchestration,/reviewGptRun|getRunReviewStatus|runReviewButtonState/);
  assert.doesNotMatch(host,/run-review-eligibility/);
  assert.equal(fs.existsSync(path.join(root,'src/run-review-eligibility.mjs')),false);
});

test('historical Run review receipt remains a read-only Forge MCP projection',()=>{
  const contract=read('src/forge-contract.mjs');
  const service=read('src/orchestrator-service.mjs');
  assert.match(contract,/\['work_get',[^\n]+,true\]/,
    'work_get remains a read-only operation');
  assert.match(service,/latestRunReview:task\.kind==='work'&&runs\[0\]\?\.status==='succeeded'/);
  assert.match(service,/this\.runReviewReceipt\(context,input\.projectId,runs\[0\]\.id\)/);
  assert.match(service,/runReviewReceipt\(context,projectId,runId\)/,
    'Forge MCP keeps the historic receipt projection without an App-owned review action');
});
