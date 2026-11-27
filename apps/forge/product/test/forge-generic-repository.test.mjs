import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {Store} from '../src/store.mjs';
import {createOrchestratorKernel} from '../src/orchestrator-kernel.mjs';
import {activateDedicatedForgeProject,dedicatedForgeMcpOperations} from '../src/forge-dedicated-project.mjs';
import {resolveEdition} from '../src/forge-edition-config.mjs';
import {createForgeEditionRepositoryCatalog,forgeCatalogUnavailableError} from '../src/forge-edition-repository-catalog.mjs';
import {canonicalForgeGitHubRepository,canonicalForgeGitHubRemote} from '../src/forge-github-repository-identity.mjs';
import {ForgeMcpOwnerTrust} from '../src/forge-mcp-owner-trust.mjs';
import {ForgeLocalRepositoryOwnerBindings} from '../src/forge-local-repository-owner-bindings.mjs';
import {ForgeRepositoryOwnerReadPort} from '../src/forge-repository-owner-read-port.mjs';
import {createOrchestratorMcp} from '../src/orchestrator-mcp.mjs';
import {FORGE_APP_MCP_OPERATIONS} from '../src/forge-loopback-mcp.mjs';
import {FORGE_NATIVE_OAUTH_CLIENT_ID} from '../src/forge-product-session.mjs';

const repoRoot=path.resolve(import.meta.dirname,'../../../..');
const edition=resolveEdition(repoRoot,'acheguese');
const REPO='washingtonmsdj/acheguese';
const SUBJECT='11111111-2222-4333-8444-555555555555';
const ISSUER='https://jhfphsjptrpmtnzkpwud.supabase.co/auth/v1';
const git=(cwd,...args)=>execFileSync('git',args,{
  cwd,windowsHide:true,encoding:'utf8',timeout:10000
}).trim();

test('universal GitHub identity accepts Achegue-se, rejects lookalikes and unsafe remotes',()=>{
  for(const origin of [
    'https://github.com/washingtonmsdj/acheguese',
    'https://github.com/washingtonmsdj/acheguese.git',
    'git@github.com:washingtonmsdj/acheguese.git',
    'ssh://git@github.com/washingtonmsdj/acheguese.git',
    'https://GitHub.com/WashingtonMSDJ/AchegueSe.git'
  ])assert.equal(canonicalForgeGitHubRemote(origin),REPO);
  assert.equal(canonicalForgeGitHubRepository(REPO),REPO);
  for(const origin of [
    'https://github.com/other/acheguese.git',
    'https://github.com.evil.example/washingtonmsdj/acheguese',
    'https://github.com/washingtonmsdj/acheguese/extra',
    'https://github.com/washingtonmsdj/acheguese?ref=main',
    'https://login:password@github.com/washingtonmsdj/acheguese',
    'https://github.com/washingtonmsdj/%61cheguese',
    'file:///C:/workspace/acheguese',
    'git@evil.example:washingtonmsdj/acheguese.git'
  ])assert.notEqual(canonicalForgeGitHubRemote(origin),REPO);
  for(const id of ['../acheguese','washingtonmsdj/../acheguese',
     'washingtonmsdj/.git','washingtonmsdj/.private','WashingtonMSDJ/acheguese'])
    assert.equal(canonicalForgeGitHubRepository(id),null);
});

test('edition catalogue verifies the selected physical Git origin; it grants nothing',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-edition-git-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const checkout=fs.realpathSync.native(dir);
  git(checkout,'init','-q');
  git(checkout,'config','user.name','Forge Test');
  git(checkout,'config','user.email','forge-test@example.invalid');
  git(checkout,'remote','add','origin','https://github.com/washingtonmsdj/acheguese.git');
  fs.writeFileSync(path.join(checkout,'README.md'),'Achegue-se fixture\n');
  git(checkout,'add','README.md');
  git(checkout,'commit','-qm','start');
  const unavailable=createForgeEditionRepositoryCatalog({edition}).read();
  assert.equal(unavailable.available,false);
  const catalog=createForgeEditionRepositoryCatalog({edition,selectedRoot:checkout});
  const status=catalog.read();
  assert.equal(status.checkedOrigin,true);
  assert.equal(status.repositories[0].repo,REPO);
  assert.equal(status.executionAuthorized,false);
  assert.equal(status.repositories[0].repositoryAccessGranted,false);
  assert.equal(JSON.stringify(status).includes(checkout),false);
  git(checkout,'remote','set-url','origin','https://github.com/other/project.git');
  assert.equal(catalog.read().available,false);
  assert.equal(catalog.read().reason,'forge_edition_repository_origin_mismatch');
});

test('async edition catalogue shares the fresh physical proof and does not block the event loop',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-async-catalog-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const root=fs.realpathSync.native(dir);
  let origin='https://github.com/washingtonmsdj/acheguese.git';
  const proof=(_binary,args)=>args.includes('--show-toplevel')?root:args.includes('get-url')?origin:'a'.repeat(40);
  const catalog=createForgeEditionRepositoryCatalog({edition,selectedRoot:root,git:proof,
    gitAsync:async (...args)=>{await new Promise(resolve=>setImmediate(resolve));return proof(...args);}});
  const pending=catalog.readAsync();
  assert.equal(await Promise.race([pending.then(()=>false),new Promise(resolve=>setImmediate(()=>resolve(true)))]),true);
  assert.deepEqual(await pending,catalog.read());
  origin='https://github.com/other/project.git';
  assert.equal((await catalog.readAsync()).reason,'forge_edition_repository_origin_mismatch');
  assert.equal((await catalog.readAsync()).executionAuthorized,false);
});

test('concurrent catalogue discovery shares only the pending proof, never stale results',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-catalog-coalesce-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const root=fs.realpathSync.native(dir);
  let calls=0,origin='https://github.com/washingtonmsdj/acheguese.git',fail=false;
  const catalog=createForgeEditionRepositoryCatalog({edition,selectedRoot:root,
    gitAsync:async (_binary,args,options)=>{
      calls++;assert.equal(options.timeout,12000);
      await new Promise(resolve=>setImmediate(resolve));
      if(fail)throw Object.assign(Error('timeout'),{code:'ETIMEDOUT'});
      return args.includes('--show-toplevel')?root:args.includes('get-url')?origin:'a'.repeat(40);
    }});
  const answers=await Promise.all(Array.from({length:20},()=>catalog.readAsync()));
  assert.equal(calls,3);
  assert.ok(answers.every(x=>x.available&&x.executionAuthorized===false));
  origin='https://github.com/other/project.git';
  assert.equal((await catalog.readAsync()).reason,'forge_edition_repository_origin_mismatch');
  assert.equal(calls,5);
  fail=true;
  const denied=await Promise.all([catalog.readAsync(),catalog.readAsync()]);
  assert.ok(denied.every(x=>!x.available&&!x.executionAuthorized));
  assert.equal(calls,7);
  assert.ok(denied.every(x=>x.reason==='forge_edition_repository_git_timeout'&&x.proofStage==='checkout_root'));
  assert.equal(forgeCatalogUnavailableError(denied[0],'unverified').code,'ETIMEDOUT');
  fail=false;origin='https://github.com/washingtonmsdj/acheguese.git';
  assert.equal((await catalog.readAsync()).available,true);
  assert.equal(calls,10);
});

test('same Forge MCP reads Achegue-se via real Git and existing Owner claim/grant ports',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-generic-mcp-'));
  const rawCheckout=path.join(dir,'checkout');fs.mkdirSync(rawCheckout);
  const checkout=fs.realpathSync.native(rawCheckout);
  git(checkout,'init','-q');git(checkout,'config','user.name','Forge Test');
  git(checkout,'config','user.email','forge-test@example.invalid');
  git(checkout,'remote','add','origin','https://github.com/washingtonmsdj/acheguese.git');
  fs.writeFileSync(path.join(checkout,'README.md'),'Achegue-se physical Git fixture\n');
  git(checkout,'add','README.md');git(checkout,'commit','-qm','fixture');
  const store=new Store(path.join(dir,'forge.sqlite'));
  t.after(()=>{store.close();fs.rmSync(dir,{recursive:true,force:true});});
  let kernel;
  kernel=createOrchestratorKernel({store,authorize:({context})=>context===kernel?.context});
  const svc=kernel.service,ctx=kernel.context;
  const project=activateDedicatedForgeProject(svc,edition);
  const catalog=createForgeEditionRepositoryCatalog({edition,selectedRoot:checkout});
  svc.repositoryCatalogPort=catalog;
  assert.equal(catalog.read().available,true,catalog.read().reason);
  const administrators=(await svc.invoke(ctx,'orchestrators_list',{projectId:project.projectId})).orchestrators;
  const work=await svc.invoke(ctx,'work_create',{projectId:project.projectId,
    orchestratorId:administrators[0].id,title:'Verificar código Achegue-se',requestId:'ache_work_1'});
  const taskId=work.result.taskId;
  const claim=(await svc.invoke(ctx,'work_claim',{
    projectId:project.projectId,taskId,action:'acquire',chatLabel:'generic-proof',
    requestId:'ache_claim_1'})).result;
  const assigned=await svc.invoke(ctx,'work_repositories_set',{
    projectId:project.projectId,taskId,claimToken:claim.claimToken,
    claimGeneration:claim.claim.generation,repositories:[REPO],requestId:'ache_assignment_1'});
  assert.equal(assigned.status,'succeeded');
  assert.deepEqual(assigned.result.repositories,[REPO]);
  const trust=new ForgeMcpOwnerTrust({store,
    appIdentity:path.join(dir,'trusted-owner'),
    scopeSignature:projectId=>'app-private:'+projectId});
  const session={status:()=>({connected:true,mode:'oauth',clientId:FORGE_NATIVE_OAUTH_CLIENT_ID})};
  const binding=new ForgeLocalRepositoryOwnerBindings({store,ownerTrust:trust,
    repositoryCatalog:catalog,session});
  const args={projectId:project.projectId,repository:REPO,selectedRoot:checkout};
  assert.throws(()=>binding.bindSelected(args),/forge_local_repository_owner_oauth_required/);
  trust.trustApp({expectedScopeHash:trust.appScopeHash()});
  assert.throws(()=>binding.bindSelected(args),/forge_local_repository_owner_identity_required/);
  trust.bindRemoteOwnerIdentity({subjectId:SUBJECT,issuer:ISSUER});
  const approved=binding.bindSelected(args);
  assert.equal(approved.readGranted,true);
  assert.equal(approved.writeGranted,false);
  assert.equal(approved.processGranted,false);
  const port=new ForgeRepositoryOwnerReadPort({store,repositoryCatalog:catalog,
    resolveOwnerBinding:scope=>binding.resolve(scope)});
  svc.repositoryReadPort=port;
  const tools=dedicatedForgeMcpOperations(store,FORGE_APP_MCP_OPERATIONS,
    {repositoryReadPortAvailable:true});
  assert.ok(tools.includes('repository_file_read'));
  assert.ok(!tools.includes('ordax_devices'));
  assert.ok(!tools.some(operation=>operation.startsWith('ordax_')));
  const mcp=createOrchestratorMcp({service:svc,getContext:()=>ctx,allowedOperations:tools});
  assert.ok((await mcp.handle({jsonrpc:'2.0',id:1,method:'initialize',
    params:{protocolVersion:'2025-06-18',capabilities:{},
      clientInfo:{name:'acheguese-test',version:'1'}}})).result);
  await mcp.handle({jsonrpc:'2.0',method:'notifications/initialized'});
  const list=await mcp.handle({jsonrpc:'2.0',id:2,method:'tools/list'});
  const fileTool=list.result.tools.find(x=>x.name==='forge_repository_file_read');
  assert.ok(fileTool);
  assert.ok(!list.result.tools.some(tool=>tool.name.startsWith('forge_ordax_')));
  assert.ok(new RegExp(fileTool.inputSchema.properties.repository.pattern).test(REPO));
  const input={projectId:project.projectId,taskId,repository:REPO,
    claimToken:claim.claimToken,claimGeneration:claim.claim.generation,path:'README.md'};
  const rpc=await mcp.handle({jsonrpc:'2.0',id:3,method:'tools/call',
    params:{name:'forge_repository_file_read',arguments:input}});
  assert.match(rpc.result.structuredContent.content,/^Achegue-se physical Git fixture/);
  assert.equal(rpc.result.structuredContent.rootPathExposed,false);
  const file=await svc.invoke(ctx,'repository_file_read',input);
  assert.equal(file.content,'Achegue-se physical Git fixture\n');
  assert.equal(file.rootPathExposed,false);
  assert.equal(file.ownerGrantVerified,true);
  await assert.rejects(svc.invoke(ctx,'repository_file_write',{
    ...input,content:'must not write',expectedHeadSha:git(checkout,'rev-parse','HEAD'),
    requestId:'ache_write_without_grant'
  }),/forge_repository_write_owner_grant_required/);
  git(checkout,'remote','set-url','origin','https://github.com/attacker/repository.git');
  assert.equal(binding.hasApprovedRoot(project.projectId),false);
  await assert.rejects(svc.invoke(ctx,'repository_file_read',input));
});

test('catalogue timeout retries a complete proof once and rejects changed origin',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-catalog-retry-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const root=fs.realpathSync.native(dir);
  let calls=[],fail=true,origin='https://github.com/washingtonmsdj/acheguese.git';
  const catalog=createForgeEditionRepositoryCatalog({edition,selectedRoot:root,gitAsync:async(_bin,args)=>{
    const stage=args.includes('--show-toplevel')?'root':args.includes('get-url')?'origin':'head';calls.push(stage);
    if(stage==='head'&&fail){fail=false;throw Object.assign(Error('private details'),{killed:true,signal:'SIGTERM'});}
    return stage==='root'?root:stage==='origin'?origin:'a'.repeat(40);
  }});
  const result=await catalog.readAsync();assert.equal(result.available,true);assert.equal(result.executionAuthorized,false);
  assert.deepEqual(calls,['root','origin','head','root','origin','head']);
  calls=[];origin='https://github.com/other/project.git';
  assert.equal((await catalog.readAsync()).reason,'forge_edition_repository_origin_mismatch');
  assert.deepEqual(calls,['root','origin']);
  let failures=0;const broken=createForgeEditionRepositoryCatalog({edition,selectedRoot:root,gitAsync:async()=>{failures++;throw Error('private path');}});
  const denied=await broken.readAsync();assert.equal(failures,1);assert.equal(denied.available,false);assert.equal(denied.reason,'forge_edition_repository_git_failed');assert.equal(JSON.stringify(denied).includes('private path'),false);
});
