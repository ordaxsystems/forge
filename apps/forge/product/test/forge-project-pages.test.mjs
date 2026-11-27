import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';
import {ORCHESTRATOR_TOOLS} from '../src/forge-contract.mjs';

function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-pages-'));
  const dbFile=path.join(dir,'forge.sqlite');
  let store=new Store(dbFile);
  let service=new OrchestratorService({store,authorize:()=>true});
  const context={actorId:'owner',clientId:'gpt',workspaceSessionId:store.getWorkspaceSession().id};
  let n=0;
  const invoke=(operation,input={})=>service.invoke(context,operation,{
    ...(!ORCHESTRATOR_TOOLS.find(tool=>tool.operation===operation)?.readOnly
      ?{requestId:'forge_page_operation_'+(++n)}:{}),...input});
  t.after(()=>{store.close();fs.rmSync(dir,{recursive:true,force:true})});
  return {invoke,get store(){return store},restart(){
    store.close();
    store=new Store(dbFile);
    service=new OrchestratorService({store,authorize:()=>true});
    context.workspaceSessionId=store.getWorkspaceSession().id;
  }};
}

test('Page tools disclose their UTF-8 byte limit alongside the character schema limit',()=>{
  for(const operation of ['project_page_create','project_page_update']){
    const tool=ORCHESTRATOR_TOOLS.find(item=>item.operation===operation);
    assert.equal(tool.inputSchema.properties.content.maxLength,65536);
    assert.match(tool.inputSchema.properties.content.description,/64 KiB of UTF-8 bytes/);
    assert.match(tool.description,/64 KiB encoded as UTF-8 bytes/);
  }
});

test('Page is persisted in canonical Forge project SQLite and survives restart',async t=>{
  const f=fixture(t);
  const projectId=(await f.invoke('project_create',{name:'Achegue-se',objective:'Galeria'})).result.projectId;
  const created=await f.invoke('project_page_create',{
    projectId,title:'Progresso da galeria',content:'# Revisão 1\n- [ ] Teste real'});
  assert.equal(created.status,'succeeded');
  const page=created.result;
  assert.equal(page.revision,1);
  assert.match(page.pageId,/^page_/);
  const pageIdSchema=ORCHESTRATOR_TOOLS.find(tool=>tool.operation==='project_page_read').inputSchema.properties.pageId;
  assert.equal(pageIdSchema.minLength,41);
  assert.equal(pageIdSchema.maxLength,41);
  assert.match(page.pageId,new RegExp(pageIdSchema.pattern));
  assert.equal(new RegExp(pageIdSchema.pattern).test('page_malformed'),false);
  assert.equal((await f.invoke('project_pages_list',{projectId})).pages[0].title,page.title);
  assert.equal((await f.invoke('project_page_read',{projectId,pageId:page.pageId})).content,page.content);
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
  f.restart();
  const resumed=await f.invoke('project_page_read',{projectId,pageId:page.pageId});
  assert.equal(resumed.sha256,page.sha256);
  assert.equal(resumed.revision,1);
  assert.equal(resumed.content,page.content);
});

test('CAS, idempotency and revision trace cannot silently overwrite Pages',async t=>{
  const f=fixture(t);
  const projectId=(await f.invoke('project_create',{name:'Projeto',objective:'Spaces'})).result.projectId;
  const first=await f.invoke('project_page_create',{projectId,title:'Plano',content:'A'});
  const pageId=first.result.pageId;
  const patch={projectId,pageId,expectedRevision:1,content:'A\nB',requestId:'page_change_same_id'};
  const changed=await f.invoke('project_page_update',patch);
  const replay=await f.invoke('project_page_update',patch);
  assert.deepEqual(changed,replay);
  assert.equal(changed.result.revision,2);
  await assert.rejects(f.invoke('project_page_update',{
    projectId,pageId,expectedRevision:1,content:'perda'}),/forge_page_revision_conflict/);
  await assert.rejects(f.invoke('project_page_update',{
    projectId,pageId,expectedRevision:2,content:'A\nB'}),/forge_page_no_change/);
  const history=await f.invoke('project_page_revisions',{projectId,pageId});
  assert.deepEqual(history.revisions.map(row=>row.revision),[2,1]);
  assert.equal((await f.invoke('project_page_read',{projectId,pageId})).content,'A\nB');
  assert.equal(f.store.db.prepare('SELECT count(*) AS n FROM forge_project_page_revisions WHERE page_id=?')
    .get(pageId).n,2);
});

test('Pages cannot cross project boundaries and reject oversized input',async t=>{
  const f=fixture(t);
  const a=(await f.invoke('project_create',{name:'A'})).result.projectId;
  const b=(await f.invoke('project_create',{name:'B'})).result.projectId;
  const pageId=(await f.invoke('project_page_create',{projectId:a,title:'Confidencial',content:'a'})).result.pageId;
  assert.deepEqual((await f.invoke('project_pages_list',{projectId:b})).pages,[]);
  await assert.rejects(f.invoke('project_page_read',{projectId:b,pageId}),/forge_page_unavailable/);
  await assert.rejects(f.invoke('project_page_create',{projectId:a,title:'Invalido',content:'x'.repeat(65537)}),
    /orchestrator_invalid_input/);
  const normalized=await f.invoke('project_page_create',{projectId:a,title:' Ruim ',content:'a'});
  assert.equal(normalized.result.title,'Ruim','titles are normalized by the Forge contract');
  const whitespace='  # Cabeçalho\\n\\n';
  const literal=await f.invoke('project_page_create',{projectId:a,title:'Com espaços',content:whitespace});
  assert.equal((await f.invoke('project_page_read',{projectId:a,pageId:literal.result.pageId})).content,whitespace);
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});
