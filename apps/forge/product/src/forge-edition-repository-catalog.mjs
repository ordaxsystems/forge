// Generic Forge edition repository catalogue: one Owner-selected physical
// checkout, one expected GitHub repo, zero inferred permissions.
// The edition declaration cannot pick a directory or mint any Owner grant.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {parseEditionManifest} from './forge-edition-config.mjs';
import {canonicalForgeGitHubRemote} from './forge-github-repository-identity.mjs';
import {forgeExternalProcessEnvironment} from './forge-external-process-environment.mjs';

const SHA=/^[a-f0-9]{40}$/;
const same=(a,b)=>process.platform==='win32'
  ?path.resolve(a).toLowerCase()===path.resolve(b).toLowerCase()
  :path.resolve(a)===path.resolve(b);

export function createForgeEditionRepositoryCatalog({
  edition,selectedRoot=null,git=execFileSync
}={}){
  const manifest=parseEditionManifest(edition);
  if(selectedRoot!==null&&(typeof selectedRoot!=='string'||!path.isAbsolute(selectedRoot)))
    throw Error('forge_edition_catalog_selected_root_invalid');
  if(typeof git!=='function')throw Error('forge_edition_catalog_git_port_required');

  const unavailable=reason=>Object.freeze({
    schema:'forge.edition.repository-catalog/1',editionId:manifest.id,
    available:false,reason,checkedOrigin:false,
    mainCommitVerified:false,externalGrantsVerified:false,
    executionAuthorized:false,repositories:[]
  });

  function read(){
    if(selectedRoot===null)return unavailable('forge_edition_repository_root_not_selected');
    try{
      const root=path.resolve(selectedRoot);
      const stat=fs.lstatSync(root);
      if(!stat.isDirectory()||stat.isSymbolicLink()||
         !same(fs.realpathSync.native(root),root)||
         same(root,path.parse(root).root))
        return unavailable('forge_edition_repository_root_unverified');
      const run=argv=>String(git('git',['-C',root,...argv],{
        encoding:'utf8',timeout:5000,maxBuffer:4096,windowsHide:true,
        env:{...forgeExternalProcessEnvironment(),GIT_OPTIONAL_LOCKS:'0',
          GIT_TERMINAL_PROMPT:'0'}
      })).trim();
      if(!same(path.resolve(run(['rev-parse','--show-toplevel'])),root))
        return unavailable('forge_edition_repository_not_checkout_root');
      if(canonicalForgeGitHubRemote(run(['remote','get-url','origin']))!==
         manifest.primaryRepository)
        return unavailable('forge_edition_repository_origin_mismatch');
      const head=run(['rev-parse','--verify','HEAD']);
      if(!SHA.test(head))return unavailable('forge_edition_repository_head_invalid');
      return Object.freeze({
        schema:'forge.edition.repository-catalog/1',editionId:manifest.id,
        available:true,checkedOrigin:true,mainCommitVerified:false,
        externalGrantsVerified:false,executionAuthorized:false,
        // Git identity is a prerequisite for consent, not proof of write access.
        repositories:[Object.freeze({
          repo:manifest.primaryRepository,capability:'catalog_only',
          ownerVerified:false,repositoryAccessGranted:false,
          localGitReadGranted:false,headSha:head
        })]
      });
    }catch{return unavailable('forge_edition_repository_not_verified');}
  }
  return Object.freeze({read});
}
