import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';
import {ORCHESTRATOR_TOOLS} from '../src/forge-contract.mjs';

function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-search-pages-'));
  const dbFile=path.join(dir,'forge.sqlite');
  let store=new Store(dbFile);
  let service=new OrchestratorService({store,authorize:()=>true});
  const context={actorId:'owner',clientId:'test',workspaceSessionId:store.getWorkspaceSession().id};
  let serial=0;
  const invoke=(operation,input={})=>service.invoke(context,operation,{
    ...(!ORCHESTRATOR_TOOLS.find(x=>x.operation===operation)?.readOnly
      ?{requestId:'search_'+(++serial)}:{}),...input});
  t.after(()=>{store.close();fs.rmSync(dir,{recursive:true,force:true})});
  return {invoke,get store(){return store;},get pages(){return service.projectPages;},
    restart(){
      store.close();store=new Store(dbFile);
      service=new OrchestratorService({store,authorize:()=>true});
      context.workspaceSessionId=store.getWorkspaceSession().id;
    }};
}
async function project(f,name){
  return (await f.invoke('mission_create',{name,mission:'Pages e busca'})).result.projectId;
}

test('an isolated empty project returns a complete empty first page',async t=>{
  const f=fixture(t),projectId=await project(f,'Empty pages');
  const result=await f.invoke('project_pages_list',{projectId,limit:1});
  assert.equal(result.schema,'forge.project-page-list/1');
  assert.equal(result.projectId,projectId);
  assert.deepEqual(result.pages,[]);
  assert.equal(result.hasMore,false);
  assert.equal(result.nextCursor,null);
});

test('Keyset cursor traverses 137 real Pages without duplicates or unbounded batch',async t=>{
  const f=fixture(t),projectId=await project(f,'Pesquisa');
  for(let i=0;i<137;i++)
    f.pages.create({projectId,title:'Galeria '+String(i).padStart(3,'0'),
      content:i%10===0?'Foto do estúdio Wicked':'Fotografia de modelo'});
  const ids=new Set();
  let cursor,iterations=0,last;
  do{
    const input={projectId,limit:23,...(cursor?{cursor}:{})};
    const result=await f.invoke('project_pages_list',input);
    assert.equal(result.schema,'forge.project-page-list/1');
    assert.equal(result.projectId,projectId);
    assert.equal(result.query,'');
    assert.ok(result.pages.length<=23);
    for(const page of result.pages){
      assert.ok(!ids.has(page.pageId),'duplicate in cursor traversal');
      ids.add(page.pageId);
    }
    assert.equal(result.hasMore,Boolean(result.nextCursor));
    cursor=result.nextCursor;last=result;
    iterations++;
    assert.ok(iterations<=7,'cursor must advance');
  }while(cursor);
  assert.equal(ids.size,137);
  assert.equal(iterations,6);
  assert.equal(last.pages.length,22);
  assert.equal(f.store.db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
});

test('Page edits do not move unseen Pages behind an active listing cursor',async t=>{
  const f=fixture(t),projectId=await project(f,'Stable pagination');
  for(let i=0;i<5;i++)
    f.pages.create({projectId,title:'Stable '+i,content:'Original content'});
  const first=await f.invoke('project_pages_list',{projectId,limit:1});
  const initial=await f.invoke('project_pages_list',{projectId,limit:20});
  const target=initial.pages.find(page=>page.pageId!==first.pages[0].pageId);
  assert.ok(target);
  await f.invoke('project_page_update',{projectId,pageId:target.pageId,
    expectedRevision:target.revision,content:'Edited while the listing is in progress'});

  const seen=first.pages.map(page=>page.pageId);
  let cursor=first.nextCursor;
  while(cursor){
    const next=await f.invoke('project_pages_list',{projectId,limit:1,cursor});
    seen.push(...next.pages.map(page=>page.pageId));
    cursor=next.nextCursor;
  }
  assert.deepEqual(seen,initial.pages.map(page=>page.pageId));
  assert.equal(seen.length,new Set(seen).size,'cursor traversal must not duplicate Pages');
  assert.equal((await f.invoke('project_page_read',{projectId,pageId:target.pageId})).revision,2,
    'the edit remains visible after stable pagination');
});

test('FTS5 searches existing content, title, updates, accents; rejects cursor scope and syntax tampering',async t=>{
  const f=fixture(t),a=await project(f,'A'),b=await project(f,'B');
  const first=f.pages.create({projectId:a,title:'Plano Curadoria',content:'Esta é a galeria Wicked'});
  f.pages.create({projectId:a,title:'Rascunho foto',content:'peças do estúdio'});
  f.pages.create({projectId:b,title:'Galeria Wicked confidencial',content:'outro projeto'});
  const matches=await f.invoke('project_pages_list',{projectId:a,query:'wicked',limit:1});
  assert.deepEqual(matches.pages.map(x=>x.pageId),[first.pageId]);
  assert.equal(matches.hasMore,false);
  assert.equal(matches.searchIndex,'sqlite_fts5');
  const accents=await f.invoke('project_pages_list',{projectId:a,query:'estudio'});
  assert.equal(accents.pages.length,1,'unicode61 removes accents in search');
  const before=await f.invoke('project_pages_list',{projectId:a,limit:1});
  assert.equal(before.hasMore,true);
  await assert.rejects(f.invoke('project_pages_list',{projectId:b,
    limit:1,cursor:before.nextCursor}),/forge_page_cursor_invalid/);
  await assert.rejects(f.invoke('project_pages_list',{projectId:a,
    query:'wicked',limit:1,cursor:before.nextCursor}),/forge_page_cursor_invalid/);
  const legacyCursor=Buffer.from(JSON.stringify({version:1,projectId:a,
    queryHash:'legacy',updatedAt:'2026-01-01T00:00:00.000Z',pageId:first.pageId}))
    .toString('base64url');
  await assert.rejects(f.invoke('project_pages_list',{projectId:a,
    limit:1,cursor:legacyCursor}),/forge_page_cursor_invalid/);
  await assert.rejects(f.invoke('project_pages_list',{projectId:a,query:'*'}),
    /forge_page_query_invalid/);
  await assert.rejects(f.invoke('project_pages_list',{projectId:a,limit:101}),
    /orchestrator_invalid_input/);
  const updated=await f.invoke('project_page_update',{
    projectId:a,pageId:first.pageId,expectedRevision:1,content:'Pintura em coral'});
  assert.equal(updated.result.revision,2);
  assert.equal((await f.invoke('project_pages_list',{projectId:a,query:'wicked'})).pages.length,0,
    'update removes stale FTS terms');
  assert.equal((await f.invoke('project_pages_list',{projectId:a,query:'coral'})).pages.length,1);
  const injection=await f.invoke('project_pages_list',{projectId:a,
    query:'wicked" OR coral'});
  assert.equal(injection.pages.length,0,'input is quoted terms, never FTS boolean query');
});

test('FTS index migration backfills existing Pages atomically and restart keeps search results',async t=>{
  const f=fixture(t),projectId=await project(f,'Legacy Index');
  const page=f.pages.create({projectId,title:'Arquivo do catálogo',content:'Personagem mágico'});
  f.store.db.exec(`
    DROP TRIGGER forge_page_fts_insert;
    DROP TRIGGER forge_page_fts_delete;
    DROP TRIGGER forge_page_fts_update;
    DROP TABLE forge_project_page_fts;
    DROP INDEX forge_project_pages_created;
    CREATE INDEX forge_project_pages_project
      ON forge_project_pages(project_id,updated_at DESC,id);
  `);
  f.restart();
  const indexes=f.store.db.prepare(`SELECT name FROM sqlite_master
    WHERE type='index' AND name LIKE 'forge_project_pages_%'`).all().map(row=>row.name);
  assert.ok(indexes.includes('forge_project_pages_created'));
  assert.ok(!indexes.includes('forge_project_pages_project'));
  const result=await f.invoke('project_pages_list',{projectId,query:'magico'});
  assert.equal(result.pages.length,1);
  assert.equal(result.pages[0].pageId,page.pageId);
  assert.equal(result.hasMore,false);
  f.restart();
  assert.equal((await f.invoke('project_pages_list',{projectId,query:'catálogo'})).pages.length,1);
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});
