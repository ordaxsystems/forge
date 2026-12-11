import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {resolveForgeNodeHostMode,resolveForgeNodeOwnerDocumentsDirectory,
  resolveForgeNodeOwnerIdentity} from '../host/host-owner-mode.mjs';

const product=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const local='C:\\Users\\dev\\AppData\\Local';
const env={LOCALAPPDATA:local};
const argv=(...flags)=>['node','scripts/start-host.mjs',...flags];
const selected=['--forge-owner-core','--forge-owner-core-approved'];
test('plain Host keeps original isolated profile, no authorization inferred',()=>{
  const profile=resolveForgeNodeHostMode({productRoot:product,argv:argv(),
    environment:env,platform:'win32'});
  assert.equal(profile.owner,false);
  assert.equal(profile.dataRoot,path.join(product,'.host-profile'));
  assert.equal(profile.userRoot,null);
});
test('explicit Windows owner mode derives a separate Forge Core SQLite profile and shared OAuth identity',()=>{
  const profile=resolveForgeNodeHostMode({productRoot:product,argv:argv(...selected),
    environment:env,platform:'win32'});
  assert.equal(profile.owner,true);
  assert.equal(profile.userRoot,path.join(local,'OrdaX','Forge','profiles','forge-core'));
  assert.equal(profile.credentialRoot,path.join(local,'OrdaX','Forge'));
  assert.equal(profile.dataRoot,path.join(profile.userRoot,'data'));
});
test('owner mode rejects ambiguous flags, staged builds, override dirs and non-Windows',()=>{
  for(const args of [
    ['--forge-owner-core'],['--forge-owner-core-approved'],
    [...selected,'--forge-owner-core'],[...selected,'--forge-owner-core-approved'],
    [...selected,'--remote-debugging-port=9445'],
    [...selected,'--ordax-lab-staged-approved']
  ])assert.throws(()=>resolveForgeNodeHostMode({productRoot:product,
    argv:argv(...args),environment:env,platform:'win32'}),
    /forge_node_owner_explicit_windows_profile_required/);
  assert.throws(()=>resolveForgeNodeHostMode({productRoot:product,
    argv:argv(...selected),environment:env,platform:'linux'}),
    /forge_node_owner_explicit_windows_profile_required/);
  assert.throws(()=>resolveForgeNodeHostMode({productRoot:product,
    argv:argv(...selected),
    environment:{...env,ORDAX_ORCHESTRATOR_HOST_PROFILE_DIR:path.join(product,'elsewhere')},
    platform:'win32'}),/forge_node_owner_explicit_windows_profile_required/);
  assert.throws(()=>resolveForgeNodeHostMode({productRoot:product,
    argv:argv(...selected),environment:{LOCALAPPDATA:'relative'},platform:'win32'}),
    /forge_node_owner_localappdata_unavailable/);
});
test('Node owner resolves actual Windows Known Documents folder and rejects invalid paths',()=>{
  const target=fs.mkdtempSync(path.join(os.tmpdir(),'forge-known-docs-'));
  try{
    assert.equal(resolveForgeNodeOwnerDocumentsDirectory({platform:'win32',
      run:()=>({status:0,stdout:target})}),path.resolve(target));
    for(const bad of [null,'not-absolute','C:\\wrong\\nextra']){
      assert.throws(()=>resolveForgeNodeOwnerDocumentsDirectory({platform:'win32',
        run:()=>({status:0,stdout:bad})}),/forge_node_documents_known_folder_unavailable/);
    }
    assert.throws(()=>resolveForgeNodeOwnerDocumentsDirectory({platform:'linux'}),
      /forge_node_documents_windows_required/);
  }finally{fs.rmSync(target,{recursive:true,force:true})}
});
test('local-only Owner edition uses the Windows profile and requires explicit local MCP approval',()=>{
  const args=[...selected,'--forge-local-only','--forge-edition=forge'];
  assert.throws(()=>resolveForgeNodeHostMode({productRoot:product,
    argv:argv(...args),environment:env,platform:'win32'}),
    /forge_node_owner_explicit_windows_profile_required/);
  const mode=resolveForgeNodeHostMode({productRoot:product,
    argv:argv(...args,'--forge-edition-mcp-approve'),environment:env,platform:'win32'});
  assert.equal(mode.owner,true);
  assert.equal(mode.localOnly,true);
  assert.equal(mode.approveEditionMcp,true);
  assert.equal(mode.edition.id,'forge');
  assert.throws(()=>resolveForgeNodeHostMode({productRoot:product,
    argv:argv('--forge-local-only','--forge-edition=forge','--forge-edition-mcp-approve'),
    environment:env,platform:'win32'}),/forge_edition_repository_requires_native_owner/);
});
test('local Owner identity comes from the interactive Windows SID, not Product OAuth',()=>{
  const identity=resolveForgeNodeOwnerIdentity({platform:'win32',run:()=>({
    status:0,stdout:'"DESKTOP\\\\Owner","S-1-5-21-111111111-222222222-333333333-1001"'
  })});
  assert.equal(identity,'windows:s-1-5-21-111111111-222222222-333333333-1001');
  assert.throws(()=>resolveForgeNodeOwnerIdentity({platform:'linux'}),
    /forge_node_owner_identity_windows_required/);
  assert.throws(()=>resolveForgeNodeOwnerIdentity({platform:'win32',run:()=>({status:1,stdout:''})}),
    /forge_node_owner_identity_unavailable/);
});

test('Node edition repository permissions remain distinct explicit Owner approvals',()=>{
  const root=path.resolve(product,'../../..');
  const base=[...selected,'--forge-edition=acheguese',
    '--forge-edition-repository-root='+root];
  const read=resolveForgeNodeHostMode({productRoot:product,
    argv:argv(...base,'--forge-edition-repository-read-approve'),
    environment:env,platform:'win32'});
  assert.equal(read.approveEditionRepositoryRead,true);
  assert.equal(read.approveEditionRepositoryWrite,false);
  assert.equal(read.approveEditionRepositoryProcess,false);

  const write=resolveForgeNodeHostMode({productRoot:product,
    argv:argv(...base,'--forge-edition-repository-write-approve'),
    environment:env,platform:'win32'});
  assert.equal(write.approveEditionRepositoryRead,false);
  assert.equal(write.approveEditionRepositoryWrite,true);
  assert.equal(write.approveEditionRepositoryProcess,false);

  const process=resolveForgeNodeHostMode({productRoot:product,
    argv:argv(...base,'--forge-edition-repository-process-approve'),
    environment:env,platform:'win32'});
  assert.equal(process.approveEditionRepositoryRead,false);
  assert.equal(process.approveEditionRepositoryWrite,false);
  assert.equal(process.approveEditionRepositoryProcess,true);

  for(const [approve,revoke] of [
    ['--forge-edition-repository-write-approve','--forge-edition-repository-write-revoke'],
    ['--forge-edition-repository-process-approve','--forge-edition-repository-process-revoke']
  ])assert.throws(()=>resolveForgeNodeHostMode({productRoot:product,
    argv:argv(...base,approve,revoke),environment:env,platform:'win32'}),
    /forge_edition_repository_selection_ambiguous/);

  const writeRevoke=resolveForgeNodeHostMode({productRoot:product,
    argv:argv(...base,'--forge-edition-repository-write-revoke'),
    environment:env,platform:'win32'});
  assert.equal(writeRevoke.revokeEditionRepositoryWrite,true);
  const processRevoke=resolveForgeNodeHostMode({productRoot:product,
    argv:argv(...base,'--forge-edition-repository-process-revoke'),
    environment:env,platform:'win32'});
  assert.equal(processRevoke.revokeEditionRepositoryProcess,true);
});

test('standalone Core profile is isolated from edition data and has no dedicated OrdaX OS project',()=>{
  const mode=fs.readFileSync(path.join(product,'host','host-owner-mode.mjs'),'utf8');
  const launcher=fs.readFileSync(path.join(product,'scripts','start-host.mjs'),'utf8');
  assert.ok(mode.includes("path.join(userRoot,'profiles','forge-core')"));
  assert.match(launcher,/dedicatedProject:false/);
  assert.ok(launcher.includes("path.join(mode.credentialRoot,'owner-local-mcp.json')"));
  assert.doesNotMatch(launcher,/dedicatedProject:true/);
});
test('Node Owner starts with existing sealed session; never embeds bearer in argv or env',()=>{
  const source=fs.readFileSync(path.join(product,'scripts/start-host.mjs'),'utf8');
  assert.match(source,/createForgeWindowsSafeStorage\(\{userRoot:mode\.credentialRoot\}\)/);
  assert.match(source,/createForgeProductSession\(\{/);
  assert.match(source,/acquireHostProfileLock\(dataRoot\)/);
  assert.ok(source.indexOf('await server.listen()')<
    source.indexOf('application.startRemoteGateway()'),
    'local Host readiness must not wait for remote gateway registration');
  assert.match(source,/void application\.startRemoteGateway\(\)\.catch\(error=>\{/);
  assert.match(source,/FORGE_REMOTE_GATEWAY_START_DEFERRED=/);
  assert.ok(source.indexOf('await acquireHostProfileLock(dataRoot)')<
    source.indexOf('createHostApplication({productRoot,dataRoot,remoteSession,'));
  assert.doesNotMatch(source,/ORDAX_FORGE_HOST_REMOTE_BEARER|AUTH_TOKEN|ACCESS_TOKEN/);
});
