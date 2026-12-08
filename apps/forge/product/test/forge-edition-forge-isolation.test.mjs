import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHostApplication} from '../host/host-application.mjs';
import {readDedicatedForgeProject} from '../src/forge-dedicated-project.mjs';
import {recordOwnerAction} from '../src/forge-owner-action-log.mjs';
import {resolveEdition,loadEditionRegistry} from '../../../../packages/edition-config/src/index.mjs';

const productRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const repoRoot=path.resolve(productRoot,'../../..');

test('the Forge has its own edition: own database, own project, own activity',async t=>{
  const forge=resolveEdition(repoRoot,'forge');
  const acheguese=resolveEdition(repoRoot,'acheguese');
  assert.equal(forge.primaryRepository,'ordaxsystems/forge');
  assert.equal(forge.project.name,'Forge');
  const registry=loadEditionRegistry(repoRoot);
  assert.equal(new Set(registry.map(e=>e.profile.databaseFile)).size,registry.length,'every edition has its own SQLite');
  assert.notEqual(forge.profile.key,acheguese.profile.key);

  const root=fs.mkdtempSync(path.join(os.tmpdir(),'forge-own-edition-'));
  const f=createHostApplication({productRoot,dataRoot:path.join(root,'f'),edition:forge,environment:{}});
  const a=createHostApplication({productRoot,dataRoot:path.join(root,'a'),edition:acheguese,environment:{}});
  t.after(async()=>{
    try{await f.close();await a.close();}
    finally{fs.rmSync(root,{recursive:true,force:true});}
  });
  const fp=readDedicatedForgeProject(f.store),ap=readDedicatedForgeProject(a.store);
  assert.equal(fp.name,'Forge');
  assert.equal(fp.editionId,'forge');
  assert.equal(ap.name,'Achegue-se');
  assert.notEqual(f.store.db,a.store.db);

  const fw=(await f.service.invoke(f.context,'work_list',{projectId:fp.projectId})).works??[];
  const aw=(await a.service.invoke(a.context,'work_list',{projectId:ap.projectId})).works??[];
  // Work on the Forge is recorded only in the Forge edition.
  const taskOf=async(app,projectId,title)=>{
    const orchestratorId=app.store.db.prepare('SELECT id FROM lab_orchestrators WHERE project_id=? LIMIT 1').get(projectId)?.id;
    const created=await app.service.invoke(app.context,'work_create',{requestId:'edition_task_'+title.length,
      projectId,orchestratorId,title});
    return created?.result?.taskId??created?.taskId;
  };
  const fTask=await taskOf(f,fp.projectId,'Evolução do Forge');
  const aTask=await taskOf(a,ap.projectId,'Evolução do Achegue-se');
  assert.ok(fTask&&aTask,'each dedicated project starts with its own work Task');
  {
    recordOwnerAction(f.store,{operation:'repository_document_apply',
      args:{projectId:fp.projectId,taskId:fTask,path:'apps/forge/product/desktop/studio.mjs',start:1,end:1,expectedRevision:1,text:'x'}});
    const fAct=await f.service.invoke(f.context,'project_activity',{projectId:fp.projectId});
    const aAct=await a.service.invoke(a.context,'project_activity',{projectId:ap.projectId});
    assert.ok(fAct.workUpdates.entries.some(x=>x.target==='apps/forge/product/desktop/studio.mjs'));
    assert.ok(!aAct.workUpdates.entries.some(x=>x.target==='apps/forge/product/desktop/studio.mjs'));
  }
  assert.ok(Array.isArray(fw)&&Array.isArray(aw));
});
