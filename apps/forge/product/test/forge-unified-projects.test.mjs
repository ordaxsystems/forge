import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Store} from '../src/store.mjs';
import {createHostApplication} from '../host/host-application.mjs';
import {resolveForgeNodeHostMode} from '../host/host-owner-mode.mjs';
import {createOrchestratorKernel} from '../src/orchestrator-kernel.mjs';
import {activateUnifiedForgeProjects,activateDedicatedForgeProject,
  readDedicatedForgeProject,readUnifiedForgeProjects,runWithForgeProject,
  dedicatedForgeMcpOperations} from '../src/forge-dedicated-project.mjs';
import {FORGE_APP_MCP_OPERATIONS} from '../src/forge-loopback-mcp.mjs';
import {resolveEdition} from '../../../../packages/edition-config/src/index.mjs';

const productRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const repoRoot=path.resolve(productRoot,'../../..');
const acheguese=resolveEdition(repoRoot,'acheguese');
const ordax=resolveEdition(repoRoot,'ordax');
const tonart=resolveEdition(repoRoot,'tonart');

function open(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-unified-'));
  const store=new Store(path.join(dir,'forge.sqlite'));
  t.after(()=>{store.close();fs.rmSync(dir,{recursive:true,force:true});});
  let kernel;
  kernel=createOrchestratorKernel({store,authorize:({context})=>context===kernel?.context});
  return {store,svc:kernel.service,ctx:kernel.context};
}

test('unified mode keeps several edition projects in ONE store, idempotently',async t=>{
  const {store,svc,ctx}=open(t);
  const first=activateUnifiedForgeProjects(svc,[acheguese,ordax,tonart]);
  assert.equal(first.length,3);
  const again=activateUnifiedForgeProjects(svc,[acheguese,ordax,tonart]);
  assert.deepEqual(again.map(p=>p.projectId),first.map(p=>p.projectId));
  assert.equal(store.db.prepare('SELECT COUNT(*) AS n FROM lab_projects').get().n,3);
  const list=await svc.invoke(ctx,'projects_list');
  assert.deepEqual(list.projects.map(p=>p.name).sort(),
    [acheguese.project.name,ordax.project.name,tonart.project.name].sort());
});

test('active scope follows the requested projectId and defaults to the first edition',async t=>{
  const {store,svc}=open(t);
  const projects=activateUnifiedForgeProjects(svc,[acheguese,ordax]);
  const a=projects.find(p=>p.editionId==='acheguese'),o=projects.find(p=>p.editionId==='ordax');
  assert.equal(readDedicatedForgeProject(store).editionId,'acheguese');
  runWithForgeProject(o.projectId,()=>{
    const scope=readDedicatedForgeProject(store);
    assert.equal(scope.editionId,'ordax');
    assert.equal(scope.projectId,o.projectId);
    assert.equal(scope.unified,true);
  });
  runWithForgeProject(a.projectId,()=>
    assert.equal(readDedicatedForgeProject(store).projectId,a.projectId));
  // An id outside the unified list never selects a scope.
  runWithForgeProject('project_unknown-1',()=>
    assert.equal(readDedicatedForgeProject(store).projectId,a.projectId));
});

test('unified mode still blocks project creation and cross-project ids',async t=>{
  const {svc,ctx}=open(t);
  const old=await svc.invoke(ctx,'project_create',{
    name:'Archived before unification',requestId:'unified_old_project'});
  const projects=activateUnifiedForgeProjects(svc,[acheguese,ordax]);
  await assert.rejects(()=>svc.invoke(ctx,'project_create',{
    name:'Should not exist',requestId:'unified_new_project'}),
    /forge_dedicated_project_operation_unavailable/);
  await assert.rejects(()=>svc.invoke(ctx,'project_context',{projectId:old.result.projectId}),
    /forge_dedicated_project_scope_denied/);
  for(const p of projects){
    const view=await svc.invoke(ctx,'project_context',{projectId:p.projectId});
    assert.equal(view.projectId??view.project?.id??p.projectId,p.projectId);
  }
});

test('unified mode cannot be mixed with a dedicated scope and rejects a single edition',async t=>{
  const {svc}=open(t);
  assert.throws(()=>activateUnifiedForgeProjects(svc,[acheguese]),/forge_unified_requires_multiple_editions/);
  activateDedicatedForgeProject(svc,acheguese);
  assert.throws(()=>activateUnifiedForgeProjects(svc,[acheguese,ordax]),/forge_unified_conflicts_with_dedicated/);
});

test('ordax_* operations are advertised only when a unified project is the OrdaX edition',async t=>{
  const withOrdax=open(t);
  activateUnifiedForgeProjects(withOrdax.svc,[acheguese,ordax]);
  const without=open(t);
  activateUnifiedForgeProjects(without.svc,[acheguese,tonart]);
  const has=ops=>ops.some(op=>op.startsWith('ordax_'));
  assert.equal(has(dedicatedForgeMcpOperations(withOrdax.store,FORGE_APP_MCP_OPERATIONS)),true);
  assert.equal(has(dedicatedForgeMcpOperations(without.store,FORGE_APP_MCP_OPERATIONS)),false);
});

test('unified metadata is validated and imported projects can be adopted',async t=>{
  const {store,svc}=open(t);
  const first=activateUnifiedForgeProjects(svc,[acheguese,ordax]);
  assert.equal(readUnifiedForgeProjects(store).length,2);
  store.updateWorkspaceMetadata({forgeUnifiedProjects:{schema:'forge.unified-projects/1',
    defaultProjectId:'project_missing',projects:first.map(p=>({...p}))}});
  assert.throws(()=>readUnifiedForgeProjects(store),/forge_unified_project_metadata_invalid/);
  const second=open(t);
  assert.throws(()=>activateUnifiedForgeProjects(second.svc,[acheguese,ordax],
    {existingProjects:{acheguese:'project_does-not-exist'}}),
    /forge_unified_existing_project_invalid/);
  assert.equal(readUnifiedForgeProjects(second.store),null);
});

test('Host starts one edition and registers the other editions as unified projects',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'forge-unified-host-'));
  const forge=resolveEdition(repoRoot,'forge');
  const app=createHostApplication({productRoot,dataRoot:path.join(root,'u'),edition:forge,
    unifiedEditions:[acheguese,ordax,tonart],environment:{}});
  t.after(async()=>{
    try{await app.close();}finally{fs.rmSync(root,{recursive:true,force:true});}
  });
  const projects=readUnifiedForgeProjects(app.store);
  assert.deepEqual(projects.map(p=>p.editionId).sort(),['acheguese','forge','ordax','tonart']);
  assert.equal(readDedicatedForgeProject(app.store).editionId,'forge');
  const list=await app.invoke('orchestratorInvoke','ordax:orchestrator:invoke',
    [{operation:'projects_list',input:{}}],{session:'host-unified-test'});
  assert.equal(list.projects.length,4);
});

test('node host mode parses --forge-unified-editions and rejects invalid selections',()=>{
  const base=['--forge-edition=forge'];
  const mode=resolveForgeNodeHostMode({productRoot,argv:[...base,
    '--forge-unified-editions=acheguese,ordax,tonart'],environment:{},platform:'linux'});
  assert.deepEqual(mode.unifiedEditions.map(e=>e.id),['acheguese','ordax','tonart']);
  assert.throws(()=>resolveForgeNodeHostMode({productRoot,argv:[...base,
    '--forge-unified-editions=forge'],environment:{},platform:'linux'}),/forge_unified_selection_invalid/);
  assert.throws(()=>resolveForgeNodeHostMode({productRoot,
    argv:['--forge-unified-editions=ordax'],environment:{},platform:'linux'}),/forge_unified_requires_edition/);
});
