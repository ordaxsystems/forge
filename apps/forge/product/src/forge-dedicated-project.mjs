import {AsyncLocalStorage} from 'node:async_hooks';
import {parseEditionManifest} from './forge-edition-config.mjs';

// F2: in `unified` mode the active project scope is resolved per operation
// from this async context, so every readDedicatedForgeProject() call site
// keeps its meaning.
const forgeScopeContext=new AsyncLocalStorage();

// Dedicated deployment scope stored in the SAME Forge workspace-session
// metadata as every other process-local product setting. No second Store,
// per-repository project records or parallel coordination DB.
export const ORDAX_FORGE_PROJECT_KEY='ordax-os';
export const ORDAX_FORGE_PROJECT_NAME='OrdaX OS';
const SCHEMA='ordax.forge.dedicated-project/1';
const EDITION_SCHEMA='forge.dedicated-project/2';
const PROJECT_ID=/^project_[A-Za-z0-9-]{1,100}$/;
const EDITION_ID=/^[a-z][a-z0-9-]{1,39}$/;
const REPOSITORY=/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/;
const EDITION_CAPABILITIES=['workbench','remoteMcp','localUserNotes','remoteFileWrite','appUiInspect'];
function validEditionCapabilities(value){
  return Boolean(value)&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).sort().join('|')===EDITION_CAPABILITIES.slice().sort().join('|')&&
    Object.values(value).every(flag=>typeof flag==='boolean');
}

const FORBIDDEN=new Set([
  'project_create','project_quick_create','mission_create',
  'project_delete','project_rename','project_auto_title',
  'project_repository_set','project_observation_set',
  // Provider proposal and autonomous dialogue controls are historical in
  // dedicated MCP-first editions. Task claims and activity are authoritative.
  'proposals_list','autonomous_dialogue_status'
]);
// The original Forge native development port is scoped to exactly one
// project root. It CANNOT claim the eight independent OrdaX repository
// owners merely because they share a single project/Task coordinator.
// Execution stays with authorized OrdaX MCP tools until a per-repository
// owner-verified port and receipt contract exists. Do not route a Task to
// whichever unrelated Git root happens to be selected in the native UI.
const SINGLE_REPOSITORY_PORTS=new Set([
  'project_files_list','project_file_read','project_file_write',
  'project_worktree_prepare','project_worktree_review',
  'project_worktree_verify','project_worktree_integrate',
  'project_command_run','repository_observe'
]);
export function readDedicatedForgeProject(store){
  const session=store?.getWorkspaceSession?.();
  const unified=session?.metadata?.forgeUnifiedProjects;
  if(unified!==undefined)return readUnifiedScope(store,session,unified);
  const state=session?.metadata?.forgeDedicatedProject;
  if(state===undefined)return null;
  if(!state||typeof state!=='object'||!PROJECT_ID.test(state.projectId||''))
    throw Error('forge_dedicated_project_metadata_invalid');
  const previous=state.schema===SCHEMA;
  if(previous && state.key!==ORDAX_FORGE_PROJECT_KEY)
    throw Error('forge_dedicated_project_metadata_invalid');
  if(!previous && (state.schema!==EDITION_SCHEMA||!EDITION_ID.test(state.editionId||'')||
      !REPOSITORY.test(state.primaryRepository||'')||
      typeof state.name!=='string'||state.name.length<3||state.name.length>70||
      state.name.trim()!==state.name||state.key!==state.editionId))
    throw Error('forge_dedicated_project_metadata_invalid');
  let capabilities=null;
  if(!previous&&state.capabilities!==undefined){
    if(!validEditionCapabilities(state.capabilities))
      throw Error('forge_dedicated_project_metadata_invalid');
    capabilities=Object.freeze({...state.capabilities});
  }
  const name=previous?ORDAX_FORGE_PROJECT_NAME:state.name;
  const row=store.db.prepare(
    'SELECT id,name FROM lab_projects WHERE id=? AND workspace_session_id=?'
  ).get(state.projectId,session.id);
  if(!row||row.name!==name)
    throw Error('forge_dedicated_project_binding_invalid');
  return Object.freeze({schema:state.schema,key:state.key,mode:'dedicated',
    projectId:state.projectId,name:row.name,editionId:previous?'ordax':state.editionId,
    primaryRepository:previous?'ordaxsystems/ordax-os':state.primaryRepository,
    repositoryAuthority:previous?'ordax_os_ownership_contract':'edition_manifest_no_grant',
    ...(capabilities?{capabilities}:{})});
}

const UNIFIED_SCHEMA='forge.unified-projects/1';
export function runWithForgeProject(projectId,fn){
  if(typeof projectId!=='string'||!PROJECT_ID.test(projectId))return fn();
  return forgeScopeContext.run({projectId},fn);
}
function validUnifiedState(state){
  return Boolean(state)&&typeof state==='object'&&state.schema===UNIFIED_SCHEMA&&
    PROJECT_ID.test(state.defaultProjectId||'')&&Array.isArray(state.projects)&&
    state.projects.length>0&&state.projects.every(p=>Boolean(p)&&PROJECT_ID.test(p.projectId||'')&&
      EDITION_ID.test(p.editionId||'')&&REPOSITORY.test(p.primaryRepository||'')&&
      typeof p.name==='string'&&p.name.length>=3&&p.name.length<=70&&
      (p.capabilities===undefined||validEditionCapabilities(p.capabilities)))&&
    new Set(state.projects.map(p=>p.projectId)).size===state.projects.length&&
    new Set(state.projects.map(p=>p.editionId)).size===state.projects.length&&
    state.projects.some(p=>p.projectId===state.defaultProjectId);
}
export function readUnifiedForgeProjects(store){
  const state=store?.getWorkspaceSession?.()?.metadata?.forgeUnifiedProjects;
  if(state===undefined)return null;
  if(!validUnifiedState(state))throw Error('forge_unified_project_metadata_invalid');
  return Object.freeze(state.projects.map(p=>Object.freeze({...p})));
}
function readUnifiedScope(store,session,state){
  if(!validUnifiedState(state))throw Error('forge_unified_project_metadata_invalid');
  const active=forgeScopeContext.getStore()?.projectId;
  const entry=state.projects.find(p=>p.projectId===active)??
    state.projects.find(p=>p.projectId===state.defaultProjectId);
  const row=store.db.prepare(
    'SELECT id,name FROM lab_projects WHERE id=? AND workspace_session_id=?'
  ).get(entry.projectId,session.id);
  if(!row||row.name!==entry.name)
    throw Error('forge_dedicated_project_binding_invalid');
  return Object.freeze({schema:UNIFIED_SCHEMA,key:entry.editionId,mode:'dedicated',unified:true,
    unifiedHasOrdax:state.projects.some(p=>p.editionId==='ordax'),
    projectId:entry.projectId,name:row.name,editionId:entry.editionId,
    primaryRepository:entry.primaryRepository,repositoryAuthority:'edition_manifest_no_grant',
    ...(entry.capabilities?{capabilities:Object.freeze({...entry.capabilities})}:{})});
}
// Additive: registers several edition projects in ONE Store. existingProjects
// maps editionId -> an already imported lab_projects id (F2 importer).
export function activateUnifiedForgeProjects(service,editions,
  {existingProjects={},defaultEditionId=null}={}){
  const store=service?.store;
  if(!store?.db||typeof service.transaction!=='function'||typeof service.createProjectRecord!=='function')
    throw Error('forge_dedicated_project_owner_required');
  if(!Array.isArray(editions)||editions.length<2)throw Error('forge_unified_requires_multiple_editions');
  const verified=editions.map(parseEditionManifest);
  if(new Set(verified.map(e=>e.id)).size!==verified.length)throw Error('forge_unified_edition_duplicate');
  const defaultId=defaultEditionId??verified[0].id;
  if(!verified.some(e=>e.id===defaultId))throw Error('forge_unified_default_unknown');
  return service.transaction(()=>{
    const session=store.getWorkspaceSession();
    if(session?.metadata?.forgeDedicatedProject!==undefined)
      throw Error('forge_unified_conflicts_with_dedicated');
    store.db.exec('CREATE TABLE IF NOT EXISTS forge_work_repository_scope('+
      'task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,'+
      'project_id TEXT NOT NULL REFERENCES lab_projects(id) ON DELETE CASCADE,'+
      'repository TEXT NOT NULL,PRIMARY KEY(task_id,repository))');
    const current=readUnifiedForgeProjects(store);
    const projects=[];
    for(const edition of verified){
      const known=current?.find(p=>p.editionId===edition.id);
      if(known){
        if(known.primaryRepository!==edition.primaryRepository||known.name!==edition.project.name)
          throw Error('forge_edition_profile_mismatch');
        projects.push({...known,capabilities:{...edition.capabilities}});
        continue;
      }
      let projectId=existingProjects[edition.id];
      if(projectId!==undefined){
        const row=store.db.prepare(
          'SELECT id,name FROM lab_projects WHERE id=? AND workspace_session_id=?'
        ).get(projectId,session.id);
        if(!row||row.name!==edition.project.name)throw Error('forge_unified_existing_project_invalid');
      }else{
        projectId=service.createProjectRecord(edition.project.name,edition.project.description,null,store.now());
        service.mutate('orchestrator_create',{
          projectId,name:edition.project.coordinator,mission:edition.project.mission});
      }
      projects.push({projectId,editionId:edition.id,name:edition.project.name,
        primaryRepository:edition.primaryRepository,capabilities:{...edition.capabilities}});
    }
    const defaultProjectId=projects.find(p=>p.editionId===defaultId).projectId;
    store.updateWorkspaceMetadata({forgeUnifiedProjects:
      {schema:UNIFIED_SCHEMA,defaultProjectId,projects}});
    return readUnifiedForgeProjects(store);
  });
}
export function activateDedicatedForgeProject(service,edition=null){
  const store=service?.store;
  if(!store?.db||typeof service.transaction!=='function'||typeof service.createProjectRecord!=='function')
    throw Error('forge_dedicated_project_owner_required');
  const verified=edition===null?null:parseEditionManifest(edition);
  const project=verified?.project??{
    name:ORDAX_FORGE_PROJECT_NAME,
    coordinator:'Administrador OrdaX OS',
    description:'Evolução integrada do OrdaX OS e seus repositórios canônicos, com SSOT, claims, evidências e MCP-First.',
    mission:'Coordenar o desenvolvimento dos repositórios OrdaX por Tasks, claims e evidências; não inferir permissões ou concluir efeitos sem recibo.'
  };
  const editionId=verified?.id??'ordax';
  const repository=verified?.primaryRepository??'ordaxsystems/ordax-os';
  return service.transaction(()=>{
    // One existing Task/repository membership table; no new ledger or scheduler.
    store.db.exec(`CREATE TABLE IF NOT EXISTS forge_work_repository_scope(
      task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      project_id TEXT NOT NULL REFERENCES lab_projects(id) ON DELETE CASCADE,
      repository TEXT NOT NULL,
      PRIMARY KEY(task_id,repository)
    )`);
    const existing=readDedicatedForgeProject(store);
    if(existing){
      if(existing.editionId!==editionId||existing.name!==project.name||
         existing.primaryRepository!==repository)
        throw Error('forge_edition_profile_mismatch');
      // Metadata written before capabilities existed gains them on the next
      // Host start; the manifest stays the source of truth.
      if(verified!==null&&!(existing.capabilities&&
         EDITION_CAPABILITIES.every(key=>existing.capabilities[key]===verified.capabilities[key]))){
        store.updateWorkspaceMetadata({forgeDedicatedProject:
          {schema:EDITION_SCHEMA,key:editionId,editionId,projectId:existing.projectId,
           name:project.name,primaryRepository:repository,
           capabilities:{...verified.capabilities}}});
        return readDedicatedForgeProject(store);
      }
      return existing;
    }
    const projectId=service.createProjectRecord(project.name,project.description,null,store.now());
    service.mutate('orchestrator_create',{
      projectId,name:project.coordinator,mission:project.mission
    });
    store.updateWorkspaceMetadata({forgeDedicatedProject:verified===null?
      {schema:SCHEMA,key:ORDAX_FORGE_PROJECT_KEY,projectId}:
      {schema:EDITION_SCHEMA,key:editionId,editionId,projectId,
       name:project.name,primaryRepository:repository,
       capabilities:{...verified.capabilities}}});
    return readDedicatedForgeProject(store);
  });
}
// Canonical migration from the former product-level OrdaX OS scope.
// Remove only the scope metadata; keep project history intact.
export function retireDedicatedForgeProject(store){
  if(typeof store?.updateWorkspaceMetadata!=='function')
    throw Error('forge_dedicated_project_store_required');
  const scope=readDedicatedForgeProject(store);
  if(!scope)return Object.freeze({retired:false});
  store.updateWorkspaceMetadata({forgeDedicatedProject:undefined});
  return Object.freeze({retired:true,projectId:scope.projectId,projectPreserved:true});
}
export function enforceDedicatedForgeProject(store,operation,input){
  const scope=readDedicatedForgeProject(store);
  if(!scope)return null;
  if(scope.editionId!=='ordax'&&operation.startsWith('ordax_'))
    throw Error('forge_edition_specific_operation_unavailable');
  if(FORBIDDEN.has(operation))
    throw Error('forge_dedicated_project_operation_unavailable');
  if(operation==='work_accept'&&!input?.processId)throw Error('forge_dedicated_repository_executor_required');
  if(SINGLE_REPOSITORY_PORTS.has(operation))
    throw Error('forge_dedicated_repository_executor_required');
  if(input?.projectId!=null&&input.projectId!==scope.projectId)
    throw Error('forge_dedicated_project_scope_denied');
  return scope;
}
const REPOSITORY_READ_PORTS=new Set(['repository_inspect','repository_files_list',
  'repository_file_read','repository_document_open','repository_document_apply','repository_git_status','repository_git_diff',
  'repository_git_log','repository_git_branches']);
const REPOSITORY_WRITE_PORTS=new Set(['repository_file_write','repository_document_save']);
const REPOSITORY_PROCESS_PORTS=new Set(['repository_process_start',
  'repository_process_status','repository_process_logs',
  'repository_process_list','repository_process_stop']);
export function dedicatedForgeMcpOperations(store,operations,
  {repositoryReadPortAvailable=false,repositoryWritePortAvailable=false,
    repositoryProcessPortAvailable=false}={}){
  const scope=readDedicatedForgeProject(store);
  // New tools cannot be discovered merely because they have JSON schemas.
  // They require a real, trusted Forge-native Owner port in this process.
  return operations.filter(op=>
    (scope?(!FORBIDDEN.has(op)&&!SINGLE_REPOSITORY_PORTS.has(op)&&
      (scope.editionId==='ordax'||scope.unifiedHasOrdax===true||!op.startsWith('ordax_'))):true)&&
    (op!=='work_accept'||scope===null||(repositoryReadPortAvailable===true&&repositoryProcessPortAvailable===true))&&
    (!REPOSITORY_READ_PORTS.has(op)||
      (scope!==null&&repositoryReadPortAvailable===true))&&
    (!REPOSITORY_WRITE_PORTS.has(op)||
      (scope!==null&&repositoryWritePortAvailable===true))&&
    (!REPOSITORY_PROCESS_PORTS.has(op)||
      (scope!==null&&repositoryProcessPortAvailable===true)));
}
