import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHostApplication} from '../host/host-application.mjs';
import {FORGE_NATIVE_OAUTH_CLIENT_ID} from '../src/forge-product-session.mjs';
import {readDedicatedForgeProject,readUnifiedForgeProjects} from '../src/forge-dedicated-project.mjs';
import {FORGE_REMOTE_MCP_MAX_TOOLS} from '../src/forge-remote-gateway-client.mjs';
import {
  FORGE_NODE_REMOTE_MCP_OPERATIONS,FORGE_NODE_NATIVE_REMOTE_MCP_OPERATIONS
} from '../src/forge-remote-mcp-owner.mjs';

const product=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');

test('standalone Forge Core remains multi-project and does not auto-create OrdaX OS scope',{timeout:30000},async t=>{
  const folder=await fsp.mkdtemp(path.join(os.tmpdir(),'forge-standalone-core-'));
  let app=null;
  t.after(async()=>{
    app?.close();
    await fsp.rm(folder,{recursive:true,force:true,maxRetries:4,retryDelay:100});
  });
  const userRoot=path.join(folder,'profiles','forge-core');
  const dataRoot=path.join(userRoot,'data');
  const session={status:()=>({connected:true,mode:'oauth',
    clientId:FORGE_NATIVE_OAUTH_CLIENT_ID,subjectId:'synthetic-owner',
    expiresAt:Date.now()+60000}),
    accessToken:async()=> 'SYNTHETIC_TOKEN_NOT_VALID_FOR_NETWORK'};
  app=createHostApplication({productRoot:product,dataRoot,
    nativeOwner:{userRoot,documentsDirectory:path.join(folder,'Documents'),
      dedicatedProject:false,approveLocalMcp:true},remoteSession:session,environment:{}});
  assert.equal(readDedicatedForgeProject(app.store),null);
  assert.ok(app.service.repositoryCatalogPort==null);
  assert.ok(app.service.ordaxProductMcp==null);
  const projects=app.service.invoke(app.context,'projects_list',{});
  assert.ok(projects.projectScope==null);
  assert.equal(Object.hasOwn(projects,'projectScope'),false);
  const local=await app.startOwnerLocalMcp();
  assert.match(local.endpoint,/^http:\/\/127\.0\.0\.1:/);
  await app.stopOwnerLocalMcp();
});
test('unified Forge edition starts Owner-local MCP with Windows identity and no OAuth session',{timeout:60000},async t=>{
  const folder=await fsp.mkdtemp(path.join(os.tmpdir(),'forge-unified-local-owner-'));
  const userRoot=path.join(folder,'profile'),dataRoot=path.join(userRoot,'data');
  const repoRoot=path.resolve(product,'../../..');
  const editionRoot=path.join(repoRoot,'editions');
  const readEdition=id=>JSON.parse(fs.readFileSync(path.join(editionRoot,id,'edition.json'),'utf8'));
  let app=null;
  t.after(async()=>{
    await app?.stopOwnerLocalMcp().catch(()=>{});
    await app?.close();
    await fsp.rm(folder,{recursive:true,force:true,maxRetries:4,retryDelay:100});
  });
  app=createHostApplication({productRoot:product,dataRoot,remoteSession:null,
    edition:readEdition('forge'),
    unifiedEditions:['acheguese','ordax','tonart'].map(readEdition),
    editionCheckoutRoot:repoRoot,
    approveEditionRepositoryRead:true,
    approveEditionRepositoryWrite:true,
    approveEditionRepositoryProcess:true,
    nativeOwner:{userRoot,documentsDirectory:path.join(folder,'Documents'),
      dedicatedProject:false,approveLocalMcp:true,
      ownerIdentity:'windows:S-1-5-21-111111111-222222222-333333333-1001'},
    environment:{}});
  const projects=readUnifiedForgeProjects(app.store);
  assert.equal(projects.length,4);
  assert.ok(app.service.repositoryReadPort);
  assert.ok(app.service.repositoryWritePort);
  assert.ok(app.service.repositoryProcessPort);
  assert.equal(app.remoteGateway,null);
  const local=await app.startOwnerLocalMcp();
  assert.match(local.endpoint,/^http:\/\/127\.0\.0\.1:/);
  assert.equal(typeof local.token,'string');
  assert.ok(local.token.length>=32);
  await app.stopOwnerLocalMcp();
});

test('Native Node MCP exposes bounded per-repository tools, never legacy single-root operations',()=>{
  const operations=FORGE_NODE_NATIVE_REMOTE_MCP_OPERATIONS;
  assert.ok(operations.length<=FORGE_REMOTE_MCP_MAX_TOOLS,'Node native surface must fit the canonical Forge MCP tool limit');
  for(const operation of FORGE_NODE_REMOTE_MCP_OPERATIONS)
    assert.ok(operations.includes(operation),'native surface must preserve shared operation '+operation);
  for(const operation of [
    'repository_inspect','repository_files_list','repository_file_read',
    'repository_git_status','repository_git_diff','repository_git_log',
    'repository_file_write','repository_process_start','repository_process_status',
    'repository_process_logs','repository_process_list','repository_process_stop'
  ]) assert.ok(operations.includes(operation),'missing canonical per-repository operation '+operation);
  for(const operation of [
    'project_files_status','project_files_list','project_file_read','project_file_write',
    'project_development_status','project_command_run','project_worktree_prepare',
    'project_worktree_review','project_worktree_verify','project_worktree_integrate'
  ]) assert.equal(operations.includes(operation),false,
    'dedicated multi-repository Node MCP must not re-expose the legacy single-root API: '+operation);
  for(const operation of ['app_ui_click','app_ui_inspect','project_delete','workspace_bind'])
    assert.equal(operations.includes(operation),false,
      'Node MCP must not invent Electron UI/folder-picker authority: '+operation);
});

test('Node Owner only composes multi-repository reads from its private Forge OAuth grant resolver',{timeout:60000},async t=>{
  const folder=await fsp.mkdtemp(path.join(os.tmpdir(),'forge-node-repository-owner-'));
  let withResolver=null;
  // Release the Owner SQLite/Core before attempting Windows directory removal.
  t.after(async()=>{
    withResolver?.close();
    await fsp.rm(folder,{recursive:true,force:true,maxRetries:4,retryDelay:100});
  });
  let connected=true,reads=0;
  const session={status:()=>({connected,mode:'oauth',
    clientId:FORGE_NATIVE_OAUTH_CLIENT_ID}),
    accessToken:async()=> 'SYNTHETIC_TOKEN_NOT_VALID_FOR_NETWORK'};
  const create=(suffix,resolver)=>{
    const userRoot=path.join(folder,suffix,'OrdaX','Forge');
    const dataRoot=path.join(userRoot,'data');
    const documentsDirectory=path.join(folder,suffix,'Documents');
    const nativeOwner={userRoot,documentsDirectory,dedicatedProject:true,
      ...(resolver===undefined?{}:{repositoryReadGrantResolver:resolver})};
    return createHostApplication({productRoot:product,dataRoot,
      nativeOwner,remoteSession:session,environment:{}});
  };
  const without=create('no-grant');
  assert.equal(without.service.repositoryReadPort,null,
    'the Node Owner must not invent a permission from its OAuth connection');
  without.close();
  withResolver=create('trusted-resolver',async scope=>{
    reads++;
    return {observed:scope.repository};
  });
  assert.equal(typeof withResolver.service.repositoryReadPort?.read,'function');
  const argument={projectId:'project_abc',taskId:'task_abc',
    repository:'ordaxsystems/ordax-os',access:'read'};
  assert.deepEqual(await withResolver.service.repositoryReadPort.resolveOwnerBinding(argument),
    {observed:'ordaxsystems/ordax-os'});
  assert.equal(reads,1);
  connected=false;
  await assert.rejects(withResolver.service.repositoryReadPort.resolveOwnerBinding(argument),
    /forge_native_repository_oauth_unavailable/);
  assert.equal(reads,1,'revoked Forge OAuth must fail before touching the native adapter');
});
