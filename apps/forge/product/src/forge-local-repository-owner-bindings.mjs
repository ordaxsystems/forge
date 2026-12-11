// Explicit LOCAL Owner-selected roots for the independent Forge MCP.
// No new database, no Runtime device grant and no automatic path selection.
// bindSelected may be called ONLY from a trusted native Owner folder picker.
import fs from 'node:fs';
import path from 'node:path';
import {execFile,execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
import {forgeExternalProcessEnvironment} from './forge-external-process-environment.mjs';
import {FORGE_NATIVE_OAUTH_CLIENT_ID} from './forge-product-session.mjs';
import {canonicalForgeGitHubRepository,canonicalForgeGitHubRemote} from './forge-github-repository-identity.mjs';
import {readDedicatedForgeProject} from './forge-dedicated-project.mjs';
import {forgeCatalogUnavailableError} from './forge-edition-repository-catalog.mjs';
import {normalizeForgeWindowsPath,sameForgePhysicalPath} from './forge-path-identity.mjs';

const execFileAsync=promisify(execFile);
const GIT_IDENTITY_COMMANDS=[['rev-parse','--show-toplevel'],['remote','get-url','origin'],['rev-parse','--verify','HEAD']];
const gitOptions=()=>({encoding:'utf8',timeout:12000,maxBuffer:4096,windowsHide:true,env:{...forgeExternalProcessEnvironment(),GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0'}});
const PROJECT=/^project_[A-Za-z0-9-]{1,100}$/;
const SHA=/^[a-f0-9]{40}$/;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const WINDOWS_OWNER_IDENTITY=/^windows:S-\d-(?:\d+-){1,14}\d+$/i;
const same=sameForgePhysicalPath;
const within=(parent,child)=>{
  const normalizedParent=process.platform==='win32'?normalizeForgeWindowsPath(parent):parent;
  const normalizedChild=process.platform==='win32'?normalizeForgeWindowsPath(child):child;
  const relative=path.relative(normalizedParent,normalizedChild);
  return relative===''||(!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative));
};
const identityOf=root=>{
  const stat=fs.statSync(root,{bigint:true});
  return stat.dev.toString()+':'+stat.ino.toString();
};

export class ForgeLocalRepositoryOwnerBindings {
  constructor({store,ownerTrust,repositoryCatalog,session=null,ownerIdentity=null,
    forbiddenRoots=[],git=execFileSync,clock=Date.now}={}){
    const localIdentity=typeof ownerIdentity==='string'&&WINDOWS_OWNER_IDENTITY.test(ownerIdentity);
    const remoteIdentity=session!==null&&typeof session?.status==='function'&&
      typeof ownerTrust?.remoteOwnerIdentity==='function';
    if(!store?.db||typeof store.getWorkspaceSession!=='function'||
      typeof ownerTrust?.isAppTrusted!=='function'||
      typeof repositoryCatalog?.read!=='function'||
      (localIdentity===remoteIdentity)||
      (ownerIdentity!==null&&!localIdentity)||
      !Array.isArray(forbiddenRoots)||typeof git!=='function'||
      typeof clock!=='function')
      throw Error('forge_local_repository_owner_ports_required');
    this.store=store;
    this.db=store.db;
    this.trust=ownerTrust;
    this.catalog=repositoryCatalog;
    this.session=session;
    this.ownerIdentity=localIdentity?ownerIdentity:null;
    this.git=git;
    this.gitAsync=git===execFileSync?async (...args)=>(await execFileAsync(...args)).stdout:git;
    this.clock=clock;
    this.forbidden=forbiddenRoots.filter(p=>typeof p==='string'&&path.isAbsolute(p))
      .map(p=>path.resolve(p));
    this.db.exec('CREATE TABLE IF NOT EXISTS forge_local_repository_roots (project_id TEXT NOT NULL REFERENCES lab_projects(id) ON DELETE CASCADE, workspace_session_id TEXT NOT NULL REFERENCES workspace_sessions(id), repository TEXT NOT NULL, canonical_root TEXT NOT NULL COLLATE NOCASE UNIQUE, physical_identity TEXT NOT NULL, owner_identity TEXT NOT NULL, approved_at TEXT NOT NULL, PRIMARY KEY(project_id,repository))');
    let columns=this.db.prepare('PRAGMA table_info(forge_local_repository_roots)').all().map(column=>column.name);
    if(columns.includes('owner_subject_id')&&!columns.includes('owner_identity')){
      this.db.exec('ALTER TABLE forge_local_repository_roots RENAME COLUMN owner_subject_id TO owner_identity');
      columns=this.db.prepare('PRAGMA table_info(forge_local_repository_roots)').all().map(column=>column.name);
    }
    if(!columns.includes('owner_identity'))throw Error('forge_local_repository_identity_schema_invalid');
    // Same consent table. Existing READ grants remain READ-ONLY.
    if(!this.db.prepare('PRAGMA table_info(forge_local_repository_roots)').all()
      .some(column=>column.name==='write_approved_at'))
      this.db.exec('ALTER TABLE forge_local_repository_roots ADD COLUMN write_approved_at TEXT');
    if(!this.db.prepare('PRAGMA table_info(forge_local_repository_roots)').all()
      .some(column=>column.name==='process_approved_at'))
      this.db.exec('ALTER TABLE forge_local_repository_roots ADD COLUMN process_approved_at TEXT');
    if(this.ownerIdentity!==null)this.migrateExistingOwnerIdentity();
  }
  migrateExistingOwnerIdentity(){
    const session=this.store.getWorkspaceSession();
    const projectId=readDedicatedForgeProject(this.store)?.projectId;
    if(session?.status!=='active'||!projectId||!this.trust.isAppTrusted())return 0;
    const catalog=this.catalog.read();
    if(catalog?.available!==true||catalog.checkedOrigin!==true)return 0;
    const rows=this.db.prepare(`SELECT repository,canonical_root AS root,
      physical_identity AS identity,owner_identity AS ownerIdentity
      FROM forge_local_repository_roots WHERE project_id=? AND workspace_session_id=?
      AND owner_identity<>?`).all(projectId,session.id,this.ownerIdentity);
    let migrated=0;
    for(const row of rows){
      if(!catalog.repositories?.some(item=>item.repo===row.repository))continue;
      try{
        const current=this.verifiedRoot(row.repository,row.root);
        if(current.identity!==row.identity)continue;
        migrated+=this.db.prepare(`UPDATE forge_local_repository_roots SET owner_identity=?
          WHERE project_id=? AND workspace_session_id=? AND repository=?
          AND owner_identity=? AND physical_identity=?`)
          .run(this.ownerIdentity,projectId,session.id,row.repository,
            row.ownerIdentity,row.identity).changes;
      }catch{}
    }
    return migrated;
  }
  owner(projectId,repository){return this.ownerFromCatalog(projectId,repository,this.catalog.read());}
  async ownerForRequest(projectId,repository){
    const catalog=await (this.catalog.readAsync?.()??this.catalog.read());
    return this.ownerFromCatalog(projectId,repository,catalog);
  }
  ownerFromCatalog(projectId,repository,catalog){
    const ws=this.store.getWorkspaceSession();
    if(ws?.status!=='active'||!PROJECT.test(projectId)||canonicalForgeGitHubRepository(repository)!==repository||
       readDedicatedForgeProject(this.store)?.projectId!==projectId)
      throw Error('forge_local_repository_project_scope_denied');
    if(catalog?.available!==true||catalog.checkedOrigin!==true||
       !catalog.repositories?.some(x=>x.repo===repository))
      throw forgeCatalogUnavailableError(catalog,'forge_local_repository_catalog_unverified');
    if(this.ownerIdentity!==null){
      if(!this.trust.isAppTrusted())
        throw Error('forge_local_repository_owner_app_approval_required');
      return {sessionId:ws.id,ownerIdentity:this.ownerIdentity};
    }
    const state=this.session.status();
    if(!this.trust.isAppTrusted()||state?.connected!==true||state.mode!=='oauth'||
       state.clientId!==FORGE_NATIVE_OAUTH_CLIENT_ID)
      throw Error('forge_local_repository_owner_oauth_required');
    const owner=this.trust.remoteOwnerIdentity();
    if(!owner||!UUID.test(owner.subjectId)||
       owner.issuer!=='https://jhfphsjptrpmtnzkpwud.supabase.co/auth/v1')
      throw Error('forge_local_repository_owner_identity_required');
    return {sessionId:ws.id,ownerIdentity:owner.subjectId.toLowerCase()};
  }
  checkedPhysicalRoot(selectedRoot,access='read'){
    if(!['read','write','process'].includes(access))
      throw Error('forge_local_repository_access_denied');
    if(typeof selectedRoot!=='string'||!path.isAbsolute(selectedRoot)||
       selectedRoot.includes('\0'))throw Error('forge_local_repository_root_invalid');
    const root=path.resolve(selectedRoot),stat=fs.lstatSync(root);
    if(!stat.isDirectory()||stat.isSymbolicLink()||
       !same(fs.realpathSync.native(root),root)||
       same(root,path.parse(root).root)||
       this.forbidden.some(blocked=>within(blocked,root)||within(root,blocked)))
      throw Error('forge_local_repository_root_denied');
    return {root,identity:identityOf(root)};
  }
  verifiedGitRoot(repository,physical,outputs){
    const {root,identity}=physical;
    const [top,origin,head]=outputs.map(value=>String(value).trim());
    if(!path.isAbsolute(top)||!same(path.resolve(top),root))
      throw Error('forge_local_repository_root_not_checkout');
    if(canonicalForgeGitHubRemote(origin)!==repository)
      throw Error('forge_local_repository_origin_mismatch');
    if(!SHA.test(head))throw Error('forge_local_repository_head_invalid');
    if(this.checkedPhysicalRoot(root).identity!==identity)
      throw Error('forge_local_repository_physical_identity_changed');
    return {root,identity,head};
  }
  verifiedRoot(repository,selectedRoot,access='read'){
    const physical=this.checkedPhysicalRoot(selectedRoot,access);
    const outputs=GIT_IDENTITY_COMMANDS.map(args=>this.git('git',['-C',physical.root,...args],gitOptions()));
    return this.verifiedGitRoot(repository,physical,outputs);
  }
  async verifiedRootForRequest(repository,selectedRoot,access){
    const physical=this.checkedPhysicalRoot(selectedRoot,access);
    const outputs=[];
    for(const args of GIT_IDENTITY_COMMANDS)
      outputs.push(await this.gitAsync('git',['-C',physical.root,...args],gitOptions()));
    return this.verifiedGitRoot(repository,physical,outputs);
  }
  status({projectId,repository}={}){
    try{
      const owner=this.owner(projectId,repository);
      const row=this.db.prepare('SELECT canonical_root AS root,physical_identity AS identity,write_approved_at AS writeApprovedAt,process_approved_at AS processApprovedAt FROM forge_local_repository_roots WHERE project_id=? AND workspace_session_id=? AND repository=? AND owner_identity=?')
        .get(projectId,owner.sessionId,repository,owner.ownerIdentity);
      if(!row)return {projectId,repository,configured:false,verified:false,
        reason:'forge_local_repository_owner_binding_required'};
      try{
        const current=this.verifiedRoot(repository,row.root);
        if(current.identity!==row.identity)throw Error('forge_local_repository_physical_identity_changed');
        return {projectId,repository,configured:true,verified:true,readGranted:true,
          writeGranted:typeof row.writeApprovedAt==='string'&&
            Number.isFinite(Date.parse(row.writeApprovedAt))&&
            Date.parse(row.writeApprovedAt)<=this.clock(),
          processGranted:typeof row.processApprovedAt==='string'&&
            Number.isFinite(Date.parse(row.processApprovedAt))&&
            Date.parse(row.processApprovedAt)<=this.clock(),headSha:current.head};
      }catch{
        return {projectId,repository,configured:true,verified:false,
          readGranted:false,writeGranted:false,processGranted:false,
          reason:'forge_local_repository_grant_not_verified'};
      }
    }catch{
      return {projectId,repository,configured:false,verified:false,
        readGranted:false,writeGranted:false,processGranted:false,reason:'forge_local_repository_owner_authorization_required'};
    }
  }
  // Trusted native Owner UI only; the OS picker supplies selectedRoot.
  bindSelected({projectId,repository,selectedRoot}={}){
    const owner=this.owner(projectId,repository);
    const proof=this.verifiedRoot(repository,selectedRoot);
    if(this.db.prepare('SELECT 1 FROM forge_local_repository_roots WHERE project_id=? AND repository=?')
      .get(projectId,repository))throw Error('forge_local_repository_already_bound');
    const conflicting=this.db.prepare('SELECT canonical_root AS root FROM forge_local_repository_roots')
      .all().some(row=>within(row.root,proof.root)||within(proof.root,row.root));
    if(conflicting)throw Error('forge_local_repository_overlap_denied');
    this.db.prepare('INSERT INTO forge_local_repository_roots (project_id,workspace_session_id,repository,canonical_root,physical_identity,owner_identity,approved_at) VALUES(?,?,?,?,?,?,?)')
      .run(projectId,owner.sessionId,repository,proof.root,proof.identity,
        owner.ownerIdentity,new Date(this.clock()).toISOString());
    return {schema:'ordax.forge.local-owner-repository/1',
      projectId,repository,configured:true,originVerified:true,
      rootIdentityVerified:true,readGranted:true,writeGranted:false,processGranted:false,
      headSha:proof.head};
  }
  // Native Owner UI calls this only after a separate, explicit WRITE
  // confirmation. A prior read/root approval never escalates automatically.
  approveWrite({projectId,repository}={}) {
    const owner=this.owner(projectId,repository);
    const row=this.db.prepare('SELECT canonical_root AS root,physical_identity AS identity,write_approved_at AS approvedAt FROM forge_local_repository_roots WHERE project_id=? AND workspace_session_id=? AND repository=? AND owner_identity=?')
      .get(projectId,owner.sessionId,repository,owner.ownerIdentity);
    if(!row)throw Error('forge_local_repository_owner_binding_required');
    const current=this.verifiedRoot(repository,row.root);
    if(current.identity!==row.identity)
      throw Error('forge_local_repository_physical_identity_changed');
    if(row.approvedAt)return {projectId,repository,writeGranted:true,unchanged:true};
    const changed=this.db.prepare('UPDATE forge_local_repository_roots SET write_approved_at=? WHERE project_id=? AND workspace_session_id=? AND repository=? AND owner_identity=? AND physical_identity=? AND write_approved_at IS NULL')
      .run(new Date(this.clock()).toISOString(),projectId,owner.sessionId,
        repository,owner.ownerIdentity,row.identity).changes;
    if(changed!==1)throw Error('forge_local_repository_write_authorization_conflict');
    return {projectId,repository,writeGranted:true,headSha:current.head};
  }
  revokeWrite({projectId,repository}={}) {
    const owner=this.owner(projectId,repository);
    const changed=this.db.prepare('UPDATE forge_local_repository_roots SET write_approved_at=NULL WHERE project_id=? AND workspace_session_id=? AND repository=? AND owner_identity=? AND write_approved_at IS NOT NULL')
      .run(projectId,owner.sessionId,repository,owner.ownerIdentity).changes;
    return {projectId,repository,writeRevoked:changed===1};
  }
  // Full user-process execution is never implicitly granted by file WRITE.
  approveProcess({projectId,repository}={}){
    const owner=this.owner(projectId,repository);
    const row=this.db.prepare('SELECT canonical_root AS root,physical_identity AS identity,process_approved_at AS approvedAt FROM forge_local_repository_roots WHERE project_id=? AND workspace_session_id=? AND repository=? AND owner_identity=?')
      .get(projectId,owner.sessionId,repository,owner.ownerIdentity);
    if(!row)throw Error('forge_local_repository_owner_binding_required');
    const current=this.verifiedRoot(repository,row.root);
    if(current.identity!==row.identity)throw Error('forge_local_repository_physical_identity_changed');
    if(row.approvedAt)return {projectId,repository,processGranted:true,unchanged:true};
    const changed=this.db.prepare('UPDATE forge_local_repository_roots SET process_approved_at=? WHERE project_id=? AND workspace_session_id=? AND repository=? AND owner_identity=? AND physical_identity=? AND process_approved_at IS NULL')
      .run(new Date(this.clock()).toISOString(),projectId,owner.sessionId,
        repository,owner.ownerIdentity,row.identity).changes;
    if(changed!==1)throw Error('forge_local_repository_process_authorization_conflict');
    return {projectId,repository,processGranted:true,headSha:current.head};
  }
  revokeProcess({projectId,repository}={}){
    const owner=this.owner(projectId,repository);
    const changed=this.db.prepare('UPDATE forge_local_repository_roots SET process_approved_at=NULL WHERE project_id=? AND workspace_session_id=? AND repository=? AND owner_identity=? AND process_approved_at IS NOT NULL')
      .run(projectId,owner.sessionId,repository,owner.ownerIdentity).changes;
    return {projectId,repository,processRevoked:changed===1};
  }
  revoke({projectId,repository}={}){
    const owner=this.owner(projectId,repository);
    const changed=this.db.prepare('DELETE FROM forge_local_repository_roots WHERE project_id=? AND workspace_session_id=? AND repository=? AND owner_identity=?')
      .run(projectId,owner.sessionId,repository,owner.ownerIdentity).changes;
    return {projectId,repository,revoked:changed===1};
  }
  // Evaluate at native Host startup. A port is not advertised merely because
  // a database table or OAuth login exists; at least one live root must pass
  // the exact local Owner identity, origin and physical identity checks.
  hasApprovedRoot(projectId,{access='read'}={}){
    if(!['read','write','process'].includes(access))return false;
    try {
      const ws=this.store.getWorkspaceSession();
      if(ws?.status!=='active')return false;
      const rows=this.db.prepare(
        'SELECT repository,canonical_root AS root,physical_identity AS identity,owner_identity AS ownerIdentity,write_approved_at AS writeApprovedAt,process_approved_at AS processApprovedAt FROM forge_local_repository_roots WHERE project_id=? AND workspace_session_id=?'
      ).all(projectId,ws.id);
      for(const row of rows){
        if(access==='write'&&(!Number.isFinite(Date.parse(row.writeApprovedAt||''))||
          Date.parse(row.writeApprovedAt)>this.clock()))continue;
        if(access==='process'&&(!Number.isFinite(Date.parse(row.processApprovedAt||''))||
          Date.parse(row.processApprovedAt)>this.clock()))continue;
        try{
          const verified=this.owner(projectId,row.repository);
          if(verified.ownerIdentity!==row.ownerIdentity)continue;
          const current=this.verifiedRoot(row.repository,row.root,access);
          if(current.identity===row.identity)return true;
        }catch{}
      }
      return false;
    }catch{return false;}
  }
  async resolve({projectId,taskId,repository,access}={}){
    if(!['read','write','process'].includes(access))throw Error('forge_local_repository_access_denied');
    const owner=await this.ownerForRequest(projectId,repository);
    const row=this.db.prepare('SELECT canonical_root AS root,physical_identity AS identity,write_approved_at AS writeApprovedAt,process_approved_at AS processApprovedAt FROM forge_local_repository_roots WHERE project_id=? AND workspace_session_id=? AND repository=? AND owner_identity=?')
      .get(projectId,owner.sessionId,repository,owner.ownerIdentity);
    if(!row)throw Error('forge_local_repository_owner_binding_required');
    if(access==='write'&&(!Number.isFinite(Date.parse(row.writeApprovedAt||''))||
       Date.parse(row.writeApprovedAt)>this.clock()))
      throw Error('forge_local_repository_write_approval_required');
    if(access==='process'&&(!Number.isFinite(Date.parse(row.processApprovedAt||''))||
       Date.parse(row.processApprovedAt)>this.clock()))
      throw Error('forge_local_repository_process_approval_required');
    const current=await this.verifiedRootForRequest(repository,row.root,access);
    if(current.identity!==row.identity)throw Error('forge_local_repository_physical_identity_changed');
    // Async Git must not mint a grant if Owner consent changed while waiting.
    const freshOwner=await this.ownerForRequest(projectId,repository);
    const fresh=this.db.prepare('SELECT canonical_root AS root,physical_identity AS identity,write_approved_at AS writeApprovedAt,process_approved_at AS processApprovedAt FROM forge_local_repository_roots WHERE project_id=? AND workspace_session_id=? AND repository=? AND owner_identity=?')
      .get(projectId,freshOwner.sessionId,repository,freshOwner.ownerIdentity);
    if(freshOwner.sessionId!==owner.sessionId||freshOwner.ownerIdentity!==owner.ownerIdentity||!fresh||!same(fresh.root,row.root)||fresh.identity!==row.identity||fresh.writeApprovedAt!==row.writeApprovedAt||fresh.processApprovedAt!==row.processApprovedAt)
      throw Error('forge_local_repository_owner_binding_changed');
    const now=this.clock();
    return {projectId,taskId,repository,authority:'forge_native_owner',
      ownerApproved:true,readAuthorized:access==='read',
      writeAuthorized:access==='write',processAuthorized:access==='process',root:current.root,
      rootIdentity:current.identity,validUntil:new Date(now+60_000).toISOString(),
      attestation:{
        schema:access==='write'?'ordax.forge.owner-repository-write-attestation/1':
          access==='process'?'ordax.forge.owner-repository-process-attestation/1':
          'ordax.forge.owner-repository-read-attestation/1',
        source:'forge_native_local_owner',forgeClientId:FORGE_NATIVE_OAUTH_CLIENT_ID,
        projectId,taskId,repository,ownerConfirmed:true,ownerIdentityBound:true,
        ownerIdentity:owner.ownerIdentity,
        localHostVerified:true,deviceBindingAttested:false,
        repositoryReadGranted:access==='read',
        repositoryWriteGranted:access==='write',
        repositoryProcessGranted:access==='process',
        verifiedAt:new Date(now).toISOString()
      }};
  }
}
