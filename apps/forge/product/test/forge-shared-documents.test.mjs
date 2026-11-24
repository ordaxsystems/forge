import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';
import {ForgeSharedDocuments} from '../src/forge-shared-documents.mjs';
import {ORCHESTRATOR_TOOLS} from '../src/forge-contract.mjs';

const sha=value=>createHash('sha256').update(value).digest('hex');
const repo='washingtonmsdj/acheguese',file='src/modules/business/Gallery.tsx';
const head='a'.repeat(40);
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-shared-doc-'));
  const filePath=path.join(dir,'forge.sqlite');
  const store=new Store(filePath);
  let disk='first photo';
  let writeCalls=0;
  const source=()=>({repository:repo,path:file,content:disk,sha256:sha(disk),
    gitHeadSha:head,ownerGrantVerified:true,source:'forge_native_owner_read_port'});
  const service=new OrchestratorService({store,authorize:()=>true,
    repositoryReadPort:{read:async()=>source()},
    repositoryWritePort:{write:async input=>{
      if(input.expectedHeadSha!==head||input.expectedSha256!==sha(disk))
        throw Error('forge_file_version_conflict');
      disk=input.content;writeCalls++;
      return {verified:true,externalEffectVerified:true,
        repository:repo,path:file,sha256:sha(disk),gitHeadSha:head};
    }}});
  let seq=0;
  const context={actorId:'local-owner',clientId:'gpt',workspaceSessionId:store.getWorkspaceSession().id};
  const run=(operation,input)=>{
    const tool=ORCHESTRATOR_TOOLS.find(t=>t.operation===operation);
    // Read-only document tools intentionally do not accept mutation claim
    // fields; send the exact public MCP schema rather than a superset.
    const args={...input};
    if(['repository_document_snapshot','repository_document_events'].includes(operation)){
      delete args.claimToken;
      delete args.claimGeneration;
    }
    return service.invoke(context,operation,{
      ...(!tool.readOnly?{requestId:'shared_doc_request_'+(++seq)}:{}),...args});
  };
  t.after(()=>{store.close();fs.rmSync(dir,{recursive:true,force:true})});
  return {store,filePath,service,run,source,changeDisk:v=>{disk=v},get disk(){return disk},
    get writes(){return writeCalls}};
}
async function setup(f){
  const projectId=(await f.run('project_create',{name:'Achegue-se',objective:'Galeria'})).result.projectId;
  const orchestratorId=(await f.run('orchestrator_create',
    {projectId,name:'GPT',mission:'Usar Forge MCP'})).result.orchestratorId;
  const taskId=(await f.run('work_create',
    {projectId,orchestratorId,title:'Galeria compartilhada'})).result.taskId;
  const claimed=await f.run('work_claim',{projectId,taskId,action:'acquire',chatLabel:'GPT Test'});
  const claimToken=claimed.result.claimToken,claimGeneration=claimed.result.claim.generation;
  return {projectId,taskId,claimToken,claimGeneration,repository:repo,path:file};
}
test('Two Forge MCP text batches are observable before the same canonical file save',async t=>{
  const f=fixture(t),id=await setup(f);
  const opened=await f.run('repository_document_open',id);
  assert.equal(opened.result.content,'first photo');
  const a=await f.run('repository_document_apply',
    {...id,expectedRevision:0,start:0,end:5,text:'gallery'});
  assert.equal(a.result.content,'gallery photo');
  const watched=await f.run('repository_document_snapshot',id);
  assert.equal(watched.content,'gallery photo');
  assert.equal(f.disk,'first photo','draft must precede filesystem mutation');
  const b=await f.run('repository_document_apply',
    {...id,expectedRevision:1,start:8,end:13,text:'slides'});
  assert.equal(b.result.content,'gallery slides');
  assert.equal(f.disk,'first photo');
  const events=await f.run('repository_document_events',{...id,afterRevision:0});
  assert.deepEqual(events.events.map(e=>e.revision),[1,2]);
  assert.deepEqual(events.events.map(e=>e.text),['gallery','slides']);
  const saved=await f.run('repository_document_save',{...id,expectedRevision:2});
  assert.equal(saved.document.dirty,false);
  assert.equal(saved.externalEffectVerified,true);
  assert.equal(f.disk,'gallery slides');
  assert.equal(f.writes,1);
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});
test('Concurrent edits are rejected by revision CAS; repeated requestId is idempotent',async t=>{
  const f=fixture(t),id=await setup(f);
  await f.run('repository_document_open',id);
  const input={...id,expectedRevision:0,start:0,end:5,text:'second',requestId:'same_edit_request'};
  const first=await f.run('repository_document_apply',input);
  const again=await f.run('repository_document_apply',input);
  assert.deepEqual(again,first);
  await assert.rejects(f.run('repository_document_apply',{
    ...id,expectedRevision:0,start:0,end:6,text:'third'
  }),/forge_document_revision_conflict/);
  assert.equal((await f.run('repository_document_snapshot',id)).content,'second photo');
  assert.equal(f.disk,'first photo');
});
test('External file drift is reported and canonical writer refuses stale source',async t=>{
  const f=fixture(t),id=await setup(f);
  await f.run('repository_document_open',id);
  await f.run('repository_document_apply',{
    ...id,expectedRevision:0,start:0,end:0,text:'Changed: '
  });
  f.changeDisk('independent update');
  const reopened=await f.run('repository_document_open',id);
  assert.equal(reopened.result.sourceConflict,true);
  assert.equal(reopened.result.content,'Changed: first photo');
  await assert.rejects(f.run('repository_document_save',{...id,expectedRevision:1}),
    /forge_document_source_conflict/);
  assert.equal(f.disk,'independent update');
  assert.equal(f.writes,0);
});
test('Draft and event history survive Forge restart with one SQLite SSOT',async t=>{
  const f=fixture(t),id=await setup(f);
  await f.run('repository_document_open',id);
  await f.run('repository_document_apply',{...id,expectedRevision:0,start:0,end:0,text:'A '});
  const secondStore=new Store(f.filePath);
  try {
    const reopened=new ForgeSharedDocuments(secondStore);
    const snap=reopened.snapshot(id);
    assert.equal(snap.revision,1);
    assert.equal(snap.content,'A first photo');
    assert.equal(reopened.events({...id,afterRevision:0}).events.length,1);
    assert.equal(f.disk,'first photo');
  } finally {
    // Close the second SQLite handle before fixture cleanup on Windows.
    secondStore.close();
  }
});
