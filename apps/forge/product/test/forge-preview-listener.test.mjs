import test from 'node:test';
import assert from 'node:assert/strict';
import {forgePreviewListenerMatches,forgePreviewListenerRowsFromNetstat} from '../src/forge-repository-owner-process-port.mjs';
import {ORCHESTRATOR_TOOLS} from '../src/forge-contract.mjs';
const row={LocalAddress:'127.0.0.1',LocalPort:5175,OwningProcess:123};
test('preview requires one exact loopback socket owned by the direct supervised process',()=>{
  assert.equal(forgePreviewListenerMatches([row],5175,123),true);
  for(const rows of [[],[row,row],[{...row,LocalAddress:'0.0.0.0'}],[{...row,LocalAddress:'::'}],[{...row,OwningProcess:124}],[{...row,LocalPort:5176}],[{...row,OwningProcess:'123'}],null])
    assert.equal(forgePreviewListenerMatches(rows,5175,123),false);
  assert.equal(forgePreviewListenerMatches([row],80,123),false);
  assert.equal(forgePreviewListenerMatches([row],5175,0),false);
});
test('netstat fallback preserves exact IPv4 loopback, port and process ownership',()=>{
  const output=[
    '  TCP    127.0.0.1:5175       0.0.0.0:0              LISTENING       123',
    '  TCP    0.0.0.0:5175         0.0.0.0:0              LISTENING       123',
    '  TCP    [::1]:5175           [::]:0                 LISTENING       123',
    '  TCP    127.0.0.1:5176       0.0.0.0:0              LISTENING       123',
    '  TCP    127.0.0.1:5175       0.0.0.0:0              ESTABLISHED     123'
  ].join('\n');
  const rows=forgePreviewListenerRowsFromNetstat(output,5175);
  assert.deepEqual(rows,[{LocalAddress:'127.0.0.1',LocalPort:5175,OwningProcess:123}]);
  assert.equal(forgePreviewListenerMatches(rows,5175,123),true);
  assert.deepEqual(forgePreviewListenerRowsFromNetstat(output,80),[]);
});

test('preview proof reuses read-only process status with bounded port and existing claim',()=>{
  const tool=ORCHESTRATOR_TOOLS.find(t=>t.operation==='repository_process_status');
  assert.equal(tool.readOnly,true);
  assert.deepEqual(tool.inputSchema.properties.previewPort,{type:'integer',minimum:1024,maximum:65535});
  assert.ok(tool.inputSchema.required.includes('claimToken'));
  assert.ok(!tool.inputSchema.required.includes('previewPort'));
  assert.equal(Object.hasOwn(tool.inputSchema.properties,'url'),false);
});
