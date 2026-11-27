// Generic Forge edition repository catalogue: one Owner-selected physical
// checkout, one expected GitHub repo, zero inferred permissions.
// The edition declaration cannot pick a directory or mint any Owner grant.
import fs from 'node:fs';
import path from 'node:path';
import {execFile,execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
const execFileAsync=promisify(execFile);
import {parseEditionManifest} from './forge-edition-config.mjs';
import {canonicalForgeGitHubRemote} from './forge-github-repository-identity.mjs';
import {forgeExternalProcessEnvironment} from './forge-external-process-environment.mjs';

const SHA=/^[a-f0-9]{40}$/;
const GIT_PROOF_TIMEOUT_MS=12000;
const gitTimedOut=error=>error?.code==='ETIMEDOUT'||(error?.killed===true&&error?.signal==='SIGTERM');
// No raw error text, command output or local pathname leaves the catalog.
export function forgeCatalogUnavailableError(catalog,message){
  const error=Error(message);
  if(catalog?.reason==='forge_edition_repository_git_timeout')error.code='ETIMEDOUT';
  return error;
}
const same=(a,b)=>process.platform==='win32'
  ?path.resolve(a).toLowerCase()===path.resolve(b).toLowerCase()
  :path.resolve(a)===path.resolve(b);

export function createForgeEditionRepositoryCatalog({
  edition,selectedRoot=null,git=execFileSync,
  gitAsync=git===execFileSync?async (...args)=>(await execFileAsync(...args)).stdout:git
}={}){
  const manifest=parseEditionManifest(edition);
  if(selectedRoot!==null&&(typeof selectedRoot!=='string'||!path.isAbsolute(selectedRoot)))
    throw Error('forge_edition_catalog_selected_root_invalid');
  if(typeof git!=='function'||typeof gitAsync!=='function')throw Error('forge_edition_catalog_git_port_required');

  const unavailable=(reason,proofStage)=>Object.freeze({
    schema:'forge.edition.repository-catalog/1',editionId:manifest.id,
    available:false,reason,checkedOrigin:false,
    mainCommitVerified:false,externalGrantsVerified:false,
    executionAuthorized:false,repositories:[],...(proofStage?{proofStage}:{})
  });

  // Shared proof steps for synchronous startup/native consent and async requests.
  function* verify(){
    if(selectedRoot===null)return unavailable('forge_edition_repository_root_not_selected');
    try{
      const root=path.resolve(selectedRoot);
      const stat=fs.lstatSync(root);
      if(!stat.isDirectory()||stat.isSymbolicLink()||
         !same(fs.realpathSync.native(root),root)||
         same(root,path.parse(root).root))
        return unavailable('forge_edition_repository_root_unverified');
      const command=(stage,argv)=>({stage,args:['git',['-C',root,...argv],{
        encoding:'utf8',timeout:GIT_PROOF_TIMEOUT_MS,maxBuffer:4096,windowsHide:true,
        env:{...forgeExternalProcessEnvironment(),GIT_OPTIONAL_LOCKS:'0',
          GIT_TERMINAL_PROMPT:'0'}
      }]});
      const top=String(yield command('checkout_root',['rev-parse','--show-toplevel'])).trim();
      if(!same(path.resolve(top),root))
        return unavailable('forge_edition_repository_not_checkout_root');
      const remote=String(yield command('origin',['remote','get-url','origin'])).trim();
      if(canonicalForgeGitHubRemote(remote)!==
         manifest.primaryRepository)
        return unavailable('forge_edition_repository_origin_mismatch');
      const head=String(yield command('head',['rev-parse','--verify','HEAD'])).trim();
      if(!SHA.test(head))return unavailable('forge_edition_repository_head_invalid');
      const fresh=fs.lstatSync(root);
      if(!fresh.isDirectory()||fresh.isSymbolicLink()||fresh.dev!==stat.dev||fresh.ino!==stat.ino||!same(fs.realpathSync.native(root),root))
        return unavailable('forge_edition_repository_root_unverified');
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
  const gitFailure=(error,stage)=>unavailable(gitTimedOut(error)?'forge_edition_repository_git_timeout':'forge_edition_repository_git_failed',stage);
  function read(){
    let stage;
    try{const steps=verify();let next=steps.next();while(!next.done){stage=next.value.stage;next=steps.next(git(...next.value.args));}return next.value;}
    catch(error){return gitFailure(error,stage);}
  }
  async function runAsyncProof(){
    let stage;
    try{const steps=verify();let next=steps.next();while(!next.done){stage=next.value.stage;next=steps.next(await gitAsync(...next.value.args));}return next.value;}
    catch(error){return gitFailure(error,stage);}
  }
  async function verifyAsyncWithRetry(){
    const first=await runAsyncProof();
    // A timeout is not proof of a different checkout. Re-run every check once;
    // the retry itself must succeed and no previous result grants access.
    return first.reason==='forge_edition_repository_git_timeout'?runAsyncProof():first;
  }
  // Share only concurrent catalogue discovery, never an Owner grant or a completed proof.
  // Every caller still performs its own live Owner and physical-root checks.
  let inFlight=null;
  function readAsync(){
    if(inFlight)return inFlight;
    const pending=verifyAsyncWithRetry().finally(()=>{if(inFlight===pending)inFlight=null;});
    inFlight=pending;return pending;
  }
  return Object.freeze({read,readAsync});
}
