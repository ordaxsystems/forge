import path from 'node:path';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';

import {resolveLabUserRoot} from '../src/lab-profile-binding.mjs';
import {resolveHostProfileRoot} from './host-profile-lock.mjs';
import {resolveEdition} from '../src/forge-edition-config.mjs';

const OWNER='--forge-owner-core',APPROVED='--forge-owner-core-approved';
const LOCAL_ONLY='--forge-local-only';
const EDITION_APPROVAL='--forge-edition-mcp-approve';
const REPO_PREFIX='--forge-edition-repository-root=';
const REPO_READ_APPROVAL='--forge-edition-repository-read-approve';
const REPO_WRITE_APPROVAL='--forge-edition-repository-write-approve';
const REPO_PROCESS_APPROVAL='--forge-edition-repository-process-approve';
const REPO_WRITE_REVOKE='--forge-edition-repository-write-revoke';
const REPO_PROCESS_REVOKE='--forge-edition-repository-process-revoke';

/**
 * Switch the existing Node Host from its isolated test profile to the
 * canonical Windows Owner profile. Never derive authority from environment
 * variables or a browser request. Owner's consent and the active Windows
 * session are checked again by the SQLite trust and sealed OAuth ports.
 */

/** Ask Windows for the actual Documents known folder, not USERPROFILE/Documents:
 * the Owner may have redirected it to OneDrive or another authorized volume. */
export function resolveForgeNodeOwnerDocumentsDirectory({
  platform=process.platform,run=spawnSync
}={}){
  if(platform!=='win32')throw Error('forge_node_documents_windows_required');
  const result=run('powershell.exe',['-NoLogo','-NoProfile','-NonInteractive',
    '-Command',"[Environment]::GetFolderPath([Environment+SpecialFolder]::MyDocuments)"],
    {windowsHide:true,timeout:10000,encoding:'utf8',maxBuffer:4096,
      stdio:['ignore','pipe','pipe']});
  const value=String(result?.stdout||'').trim();
  if(result?.status!==0||result?.error||!value||value.includes('\n')||
    value.includes('\r')||value.includes('\0')||!path.isAbsolute(value))
    throw Error('forge_node_documents_known_folder_unavailable');
  const root=path.resolve(value);
  try{
    const stat=fs.lstatSync(root);
    if(!stat.isDirectory()||stat.isSymbolicLink())
      throw Error('forge_node_documents_known_folder_unavailable');
  }catch{throw Error('forge_node_documents_known_folder_unavailable');}
  return root;
}

export function resolveForgeNodeOwnerIdentity({platform=process.platform,run=spawnSync}={}){
  if(platform!=='win32')throw Error('forge_node_owner_identity_windows_required');
  const result=run('whoami.exe',['/user','/fo','csv','/nh'],
    {windowsHide:true,timeout:10000,encoding:'utf8',maxBuffer:4096,
      stdio:['ignore','pipe','pipe']});
  const matches=String(result?.stdout||'').match(/S-1-(?:5-21|12-1)-\d+(?:-\d+){2,14}/gi)||[];
  if(result?.status!==0||result?.error||matches.length!==1)
    throw Error('forge_node_owner_identity_unavailable');
  return 'windows:'+matches[0].toLowerCase();
}

export function resolveForgeNodeHostMode({
  argv=process.argv,environment=process.env,productRoot,platform=process.platform
}={}){
  if(!Array.isArray(argv)||typeof productRoot!=='string'||!path.isAbsolute(productRoot))
    throw Error('forge_node_host_mode_invalid');
  const selected=argv.filter(arg=>arg===OWNER).length;
  const approved=argv.filter(arg=>arg===APPROVED).length;
  const localOnly=argv.filter(arg=>arg===LOCAL_ONLY).length;
  const editionApproval=argv.filter(arg=>arg===EDITION_APPROVAL).length;
  if(localOnly>1)throw Error('forge_node_local_mode_ambiguous');
  if(editionApproval>1)throw Error('forge_edition_mcp_approval_ambiguous');
  const editions=argv.filter(arg=>typeof arg==='string'&&arg.startsWith('--forge-edition='));
  if(editions.length>1)throw Error('forge_edition_selection_ambiguous');
  const edition=editions.length===1?
    resolveEdition(path.resolve(productRoot,'../../..'),editions[0].slice('--forge-edition='.length)):null;
  // F2: extra edition projects registered in this edition's single Store.
  const unifiedArgs=argv.filter(arg=>typeof arg==='string'&&arg.startsWith('--forge-unified-editions='));
  if(unifiedArgs.length>1)throw Error('forge_unified_selection_ambiguous');
  if(unifiedArgs.length===1&&edition===null)throw Error('forge_unified_requires_edition');
  const unifiedEditions=unifiedArgs.length===0?[]:
    unifiedArgs[0].slice('--forge-unified-editions='.length).split(',').filter(Boolean)
      .map(id=>resolveEdition(path.resolve(productRoot,'../../..'),id));
  if(unifiedArgs.length===1&&(unifiedEditions.length===0||
     unifiedEditions.some(e=>e.id===edition.id)||
     new Set(unifiedEditions.map(e=>e.id)).size!==unifiedEditions.length))
    throw Error('forge_unified_selection_invalid');
  const selectedRoots=argv.filter(arg=>typeof arg==='string'&&arg.startsWith(REPO_PREFIX));
  const readApprovals=argv.filter(arg=>arg===REPO_READ_APPROVAL);
  const writeApprovals=argv.filter(arg=>arg===REPO_WRITE_APPROVAL);
  const processApprovals=argv.filter(arg=>arg===REPO_PROCESS_APPROVAL);
  const writeRevocations=argv.filter(arg=>arg===REPO_WRITE_REVOKE);
  const processRevocations=argv.filter(arg=>arg===REPO_PROCESS_REVOKE);
  if(selectedRoots.length>1||readApprovals.length>1||writeApprovals.length>1||
     processApprovals.length>1||writeRevocations.length>1||processRevocations.length>1||
     (writeApprovals.length&&writeRevocations.length)||
     (processApprovals.length&&processRevocations.length))
    throw Error('forge_edition_repository_selection_ambiguous');
  const repositoryRoot=selectedRoots.length===1?selectedRoots[0].slice(REPO_PREFIX.length):null;
  if((repositoryRoot!==null&&(!path.isAbsolute(repositoryRoot)||
      repositoryRoot.includes('\0')||path.resolve(repositoryRoot)!==repositoryRoot))||
     ((readApprovals.length===1||writeApprovals.length===1||processApprovals.length===1||
        writeRevocations.length===1||processRevocations.length===1)&&
      repositoryRoot===null))
    throw Error('forge_edition_repository_root_invalid');
  if((repositoryRoot!==null||readApprovals.length>0||writeApprovals.length>0||
      processApprovals.length>0||writeRevocations.length>0||
      processRevocations.length>0)&&edition===null)
    throw Error('forge_edition_repository_requires_edition');
  if(selected===0&&approved===0){
    if(localOnly!==0||editionApproval!==0||repositoryRoot!==null||readApprovals.length!==0||
       writeApprovals.length!==0||processApprovals.length!==0||
       writeRevocations.length!==0||processRevocations.length!==0)
      throw Error('forge_edition_repository_requires_native_owner');
    if(edition&&environment.ORDAX_ORCHESTRATOR_HOST_PROFILE_DIR)
      throw Error('forge_edition_profile_override_forbidden');
    return Object.freeze({owner:false,edition,unifiedEditions,
      dataRoot:edition?path.join(resolveHostProfileRoot(productRoot),edition.id):
        resolveHostProfileRoot(productRoot,environment.ORDAX_ORCHESTRATOR_HOST_PROFILE_DIR),
      userRoot:null});
  }
  if(platform!=='win32'||selected!==1||approved!==1||
     (edition===null&&editionApproval!==0)||
     (localOnly===1&&edition!==null&&editionApproval!==1)||
     environment.ORDAX_ORCHESTRATOR_HOST_PROFILE_DIR||
     argv.some(arg=>typeof arg==='string'&&(
       arg.startsWith('--ordax-lab-staged-')||
       arg.startsWith('--remote-debugging-port='))))
    throw Error('forge_node_owner_explicit_windows_profile_required');
  const localAppData=environment.LOCALAPPDATA;
  if(typeof localAppData!=='string'||!path.win32.isAbsolute(localAppData))
    throw Error('forge_node_owner_localappdata_unavailable');
  const {userRoot,staged}=resolveLabUserRoot({argv:[],localAppData});
  if(staged)throw Error('forge_node_owner_staged_profile_forbidden');
  // Remote mode reuses the DPAPI-sealed Product identity. Local-only mode
  // uses the interactive Windows SID; repository grants remain independent.
  const editionRoot=edition===null?path.join(userRoot,'profiles','forge-core'):
    path.join(userRoot,'editions',edition.profile.key);
  return Object.freeze({owner:true,localOnly:localOnly===1,edition,unifiedEditions,userRoot:editionRoot,
    credentialRoot:userRoot,dataRoot:path.join(editionRoot,'data'),
    approveEditionMcp:editionApproval===1,approveEditionRemoteMcp:editionApproval===1,
    repositoryRoot,approveEditionRepositoryRead:readApprovals.length===1,
    approveEditionRepositoryWrite:writeApprovals.length===1,
    approveEditionRepositoryProcess:processApprovals.length===1,
    revokeEditionRepositoryWrite:writeRevocations.length===1,
    revokeEditionRepositoryProcess:processRevocations.length===1});
}
