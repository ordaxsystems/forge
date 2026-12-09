import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Store} from '../src/store.mjs';
import {createOrchestratorKernel} from '../src/orchestrator-kernel.mjs';
import {activateDedicatedForgeProject,activateUnifiedForgeProjects,
  readDedicatedForgeProject,runWithForgeProject} from '../src/forge-dedicated-project.mjs';
import {importEditionDatabase} from '../src/forge-import-edition.mjs';
import {resolveEdition} from '../../../../packages/edition-config/src/index.mjs';

const productRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const repoRoot=path.resolve(productRoot,'../../..');
const acheguese=resolveEdition(repoRoot,'acheguese');
const ordax=resolveEdition(repoRoot,'ordax');
const sha=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function kernelFor(store){
  let kernel;
  kernel=createOrchestratorKernel({store,authorize:({context})=>context===kernel?.context});
  return kernel;
}
function seedEdition(dir,edition,{tasks,events,messages}){
  const file=path.join(dir,`${edition.id}.sqlite`);
  const store=new Store(file);
  const kernel=kernelFor(store);
  const scope=activateDedicatedForgeProject(kernel.service,edition);
  const session=store.getWorkspaceSession().id;
  const now=new Date().toISOString();
  for(let t=0;t<tasks;t++){
    const id=`task_${edition.id}_${t}`;
    store.db.prepare('INSERT INTO tasks(id,title,status,created_at,updated_at,workspace_session_id) VALUES(?,?,?,?,?,?)')
      .run(id,`Tarefa ${t}`,'idle',now,now,session);
    store.db.prepare('INSERT INTO forge_work_repository_scope(task_id,project_id,repository) VALUES(?,?,?)')
      .run(id,scope.projectId,edition.primaryRepository);
    for(let e=0;e<events;e++)
      store.db.prepare('INSERT INTO events(task_id,kind,payload,created_at) VALUES(?,?,?,?)')
        .run(id,'fixture.event',JSON.stringify({e}),now);
    for(let m=0;m<messages;m++)
      store.db.prepare('INSERT INTO messages(id,task_id,role,content,created_at) VALUES(?,?,?,?,?)')
        .run(`msg_${edition.id}_${t}_${m}`,id,'user',`mensagem ${edition.id} ${m}`,now);
  }
  const counts={
    tasks:store.db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n,
    events:store.db.prepare('SELECT COUNT(*) AS n FROM events').get().n,
    messages:store.db.prepare('SELECT COUNT(*) AS n FROM messages').get().n
  };
  store.close();
  return {file,projectId:scope.projectId,counts};
}

test('import copies an edition into a unified store without touching the source',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-import-test-'));
  const a=seedEdition(dir,acheguese,{tasks:2,events:3,messages:2});
  const o=seedEdition(dir,ordax,{tasks:1,events:4,messages:1});
  const aHash=sha(a.file),oHash=sha(o.file);

  const dest=new Store(path.join(dir,'unico.sqlite'));
  t.after(()=>{dest.close();fs.rmSync(dir,{recursive:true,force:true});});
  const kernel=kernelFor(dest);

  // Dry run: full report, destination unchanged.
  const dry=importEditionDatabase({destStore:dest,sourceFile:a.file,dryRun:true});
  assert.equal(dry.dryRun,true);
  assert.equal(dry.tables.events.copied,a.counts.events);
  assert.equal(dest.db.prepare('SELECT COUNT(*) AS n FROM events').get().n,0);
  assert.equal(dest.db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n,0);

  const ra=importEditionDatabase({destStore:dest,sourceFile:a.file});
  const ro=importEditionDatabase({destStore:dest,sourceFile:o.file});
  assert.deepEqual(ra.projectIds,[a.projectId]);
  assert.deepEqual(ro.projectIds,[o.projectId]);
  assert.equal(ro.eventSeqOffset,a.counts.events);

  for(const key of ['tasks','events','messages'])
    assert.equal(dest.db.prepare(`SELECT COUNT(*) AS n FROM ${key}`).get().n,
      a.counts[key]+o.counts[key]);
  // Lazily created feature tables are created in the destination from the source DDL.
  assert.equal(dest.db.prepare('SELECT COUNT(*) AS n FROM forge_work_repository_scope').get().n,3);
  // Event order inside one task is preserved after the seq shift.
  const seqs=dest.db.prepare('SELECT seq FROM events WHERE task_id=? ORDER BY seq')
    .all(`task_${ordax.id}_0`).map(r=>r.seq);
  assert.equal(seqs.length,4);
  assert.deepEqual(seqs,[...seqs].sort((x,y)=>x-y));
  assert.ok(seqs[0]>a.counts.events);
  // Imported tasks belong to the destination workspace session.
  const session=dest.getWorkspaceSession().id;
  assert.equal(dest.db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE workspace_session_id=?').get(session).n,
    a.counts.tasks+o.counts.tasks);
  // FTS triggers indexed the imported messages.
  assert.equal(dest.db.prepare("SELECT COUNT(*) AS n FROM task_message_search WHERE task_message_search MATCH 'mensagem'").get().n,
    a.counts.messages+o.counts.messages);

  const unified=activateUnifiedForgeProjects(kernel.service,[acheguese,ordax],
    {existingProjects:{acheguese:a.projectId,ordax:o.projectId}});
  assert.deepEqual(unified.map(p=>p.projectId).sort(),[a.projectId,o.projectId].sort());
  assert.equal(dest.db.prepare('SELECT COUNT(*) AS n FROM lab_projects').get().n,2);
  runWithForgeProject(o.projectId,()=>
    assert.equal(readDedicatedForgeProject(dest).editionId,'ordax'));
  const list=await kernel.service.invoke(kernel.context,'projects_list');
  assert.equal(list.projects.length,2);

  // Sources are byte-identical: copy, not move.
  assert.equal(sha(a.file),aHash);
  assert.equal(sha(o.file),oHash);
});

test('import aborts atomically when an id collides',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-import-collision-'));
  const a=seedEdition(dir,acheguese,{tasks:1,events:2,messages:1});
  const dest=new Store(path.join(dir,'unico.sqlite'));
  t.after(()=>{dest.close();fs.rmSync(dir,{recursive:true,force:true});});
  kernelFor(dest);
  importEditionDatabase({destStore:dest,sourceFile:a.file});
  const before=dest.db.prepare('SELECT COUNT(*) AS n FROM events').get().n;
  assert.throws(()=>importEditionDatabase({destStore:dest,sourceFile:a.file}));
  assert.equal(dest.db.prepare('SELECT COUNT(*) AS n FROM events').get().n,before);
  assert.throws(()=>importEditionDatabase({destStore:dest,sourceFile:path.join(dir,'missing.sqlite')}),
    /forge_import_source_missing/);
});
