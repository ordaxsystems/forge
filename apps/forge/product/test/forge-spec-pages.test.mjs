import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';
import {ORCHESTRATOR_TOOLS} from '../src/forge-contract.mjs';

function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-spec-'));
  const dbFile=path.join(dir,'forge.sqlite');
  const store=new Store(dbFile);
  const service=new OrchestratorService({store,authorize:()=>true});
  const context={actorId:'owner',clientId:'gpt',workspaceSessionId:store.getWorkspaceSession().id};
  let n=0;
  const invoke=(operation,input={})=>service.invoke(context,operation,{
    ...(!ORCHESTRATOR_TOOLS.find(tool=>tool.operation===operation)?.readOnly
      ?{requestId:'forge_spec_operation_'+(++n)}:{}),...input});
  t.after(()=>{store.close();fs.rmSync(dir,{recursive:true,force:true})});
  return {invoke,store};
}

test('Page kind defaults to note, accepts spec, filters the list and rejects unknown kinds',async t=>{
  const f=fixture(t);
  const projectId=(await f.invoke('project_create',{name:'Forge',objective:'F3'})).result.projectId;
  const note=(await f.invoke('project_page_create',{projectId,title:'Nota',content:'texto'})).result;
  const spec=(await f.invoke('project_page_create',{projectId,title:'Spec F4',kind:'spec',
    content:'# Objetivo\n- [ ] Reservar abre worktree'})).result;
  assert.equal(note.kind,'note');
  assert.equal(spec.kind,'spec');
  const all=await f.invoke('project_pages_list',{projectId});
  assert.equal(all.pages.length,2);
  const specs=await f.invoke('project_pages_list',{projectId,kind:'spec'});
  assert.deepEqual(specs.pages.map(p=>p.pageId),[spec.pageId]);
  assert.equal(specs.pages[0].kind,'spec');
  assert.equal((await f.invoke('project_pages_list',{projectId,kind:'note'})).pages[0].pageId,note.pageId);
  await assert.rejects(()=>f.invoke('project_page_create',{projectId,title:'X',kind:'other'}));
  assert.equal((await f.invoke('project_page_read',{projectId,pageId:spec.pageId})).kind,'spec');
});

test('Existing Pages without kind column migrate to note',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-spec-mig-'));
  const dbFile=path.join(dir,'forge.sqlite');
  let store=new Store(dbFile);
  const service=new OrchestratorService({store,authorize:()=>true});
  const context={actorId:'owner',clientId:'gpt',workspaceSessionId:store.getWorkspaceSession().id};
  const projectId=(await service.invoke(context,'project_create',{requestId:'m1',name:'P',objective:'o'})).result.projectId;
  const page=(await service.invoke(context,'project_page_create',{requestId:'m2',projectId,title:'Velha',content:'c'})).result;
  store.close();
  // Rebuild the legacy shape: drop the kind column, as in a pre-F3 database.
  const {DatabaseSync}=await import('node:sqlite');
  const raw=new DatabaseSync(dbFile);
  raw.exec('DROP TRIGGER IF EXISTS forge_page_fts_insert;DROP TRIGGER IF EXISTS forge_page_fts_delete;DROP TRIGGER IF EXISTS forge_page_fts_update;');
  raw.exec('ALTER TABLE forge_project_pages DROP COLUMN kind');
  raw.close();
  store=new Store(dbFile);
  t.after(()=>{store.close();fs.rmSync(dir,{recursive:true,force:true});});
  const svc=new OrchestratorService({store,authorize:()=>true});
  const ctx={actorId:'owner',clientId:'gpt',workspaceSessionId:store.getWorkspaceSession().id};
  const read=await svc.invoke(ctx,'project_page_read',{projectId,pageId:page.pageId});
  assert.equal(read.kind,'note');
});
