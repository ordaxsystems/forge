import path from 'node:path';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHostApplication} from '../host/host-application.mjs';
import {PRODUCT_NAME} from '../src/product-brand.mjs';
import {acquireHostProfileLock} from '../host/host-profile-lock.mjs';
import {resolveForgeNodeHostMode,resolveForgeNodeOwnerDocumentsDirectory,
  resolveForgeNodeOwnerIdentity} from '../host/host-owner-mode.mjs';
import {createForgeWindowsSafeStorage} from '../src/forge-windows-safe-storage.mjs';
import {createForgeProductSession,FORGE_NATIVE_OAUTH_CLIENT_ID} from '../src/forge-product-session.mjs';
import {ForgeMcpOwnerTrust} from '../src/forge-mcp-owner-trust.mjs';

const startupStage=stage=>process.stderr.write('FORGE_HOST_STARTUP_STAGE='+stage+'\n');
const [major,minor]=process.versions.node.split('.').map(Number);
if(major<22||(major===22&&minor<13))throw Error('node_22_13_or_newer_required');
if(process.versions.electron)throw Error('node_host_must_not_run_inside_electron');
const productRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const mode=resolveForgeNodeHostMode({productRoot});
const {dataRoot}=mode;
// Remote gateway mode reuses Electron's Windows Chromium DPAPI profile.
// Local-only Owner mode deliberately skips Product login and uses the Windows SID.
const remoteSession=mode.owner&&!mode.localOnly?createForgeProductSession({
  userRoot:mode.credentialRoot,
  safeStorage:createForgeWindowsSafeStorage({userRoot:mode.credentialRoot})
}):null;
if(mode.owner&&!mode.localOnly){
  // The same Windows profile can be temporarily unavailable while DPAPI
  // starts. Retry only storage availability, never missing/invalid identity.
  let state=remoteSession.status();
  for(let attempt=0;attempt<2&&state.sessionError==='forge_product_secure_storage_unavailable';attempt++){
    await new Promise(resolve=>setTimeout(resolve,500));
    state=remoteSession.status();
  }
  if(state.connected!==true||state.mode!=='oauth'||
      state.clientId!==FORGE_NATIVE_OAUTH_CLIENT_ID)
    throw Error(state.sessionError||'forge_node_owner_oauth_login_required');
  // Renew before claiming gateway ownership. Never start a remote gateway
  // with an expired token or silently fall back to another account.
  await remoteSession.accessToken();
  const renewed=remoteSession.status();
  if(!renewed.connected||renewed.subjectId!==state.subjectId||
     renewed.clientId!==state.clientId||renewed.mode!=='oauth'||
     renewed.expiresAt<=Date.now())
    throw Error('forge_node_owner_session_not_ready');
  startupStage('owner_session_ready');
}
// Local-only Owner mode is bound to the interactive Windows account, not a
// Product login. The SID is resolved by the native launcher process itself.
const ownerIdentity=mode.localOnly?resolveForgeNodeOwnerIdentity():null;
// Acquire the single on-disk profile lock BEFORE creating the SQLite Store.
const releaseLock=await acquireHostProfileLock(dataRoot);
startupStage('profile_lock_acquired');
// Owner-local Forge MCP connection (loopback endpoint + RAM bearer of THIS
// process). Core publishes its live endpoint in the canonical Owner profile root;
// edition endpoints remain beside their isolated profile. Shutdown removes it.
const ownerLocalFile=mode.owner&&mode.edition===null?
  path.join(mode.credentialRoot,'owner-local-mcp.json'):
  path.join(path.dirname(dataRoot),'owner-local-mcp.json');
try{fs.rmSync(ownerLocalFile,{force:true});}catch{}
let application;
let server;
let stopping=null;
const shutdown=()=>{
  if(stopping)return stopping;
  stopping=(async()=>{
    await server?.close();
    await application?.stopOwnerLocalMcp().catch(()=>{});
    try{fs.rmSync(ownerLocalFile,{force:true});}catch{}
    // When this Node process becomes the authenticated gateway owner, stop
    // remote claiming/reporting BEFORE closing the unique SQLite Core.
    await application?.stopRemoteGateway();
    application?.close();
    await releaseLock();
  })();
  return stopping;
};
try {
  startupStage('host_application_create_started');
  application=createHostApplication({productRoot,dataRoot,remoteSession,edition:mode.edition,
    editionCheckoutRoot:mode.repositoryRoot??null,unifiedEditions:mode.unifiedEditions??[],
    approveEditionRepositoryRead:mode.approveEditionRepositoryRead??false,
    approveEditionRepositoryWrite:mode.approveEditionRepositoryWrite??false,
    approveEditionRepositoryProcess:mode.approveEditionRepositoryProcess??false,
    revokeEditionRepositoryWrite:mode.revokeEditionRepositoryWrite??false,
    revokeEditionRepositoryProcess:mode.revokeEditionRepositoryProcess??false,
    nativeOwner:mode.owner&&(mode.edition===null||mode.localOnly)?{
      userRoot:mode.userRoot,dedicatedProject:false,
      approveLocalMcp:mode.edition===null||mode.approveEditionMcp,
      ownerIdentity,
      documentsDirectory:resolveForgeNodeOwnerDocumentsDirectory()
    }:null});
  startupStage('host_application_create_completed');
  // An explicit native Owner launch flag is the ONLY path to grant this
  // edition's SQLite-only MCP access. Identity alone does not imply consent.
  if(mode.owner&&mode.edition&&mode.approveEditionMcp&&!mode.localOnly){
    const trust=new ForgeMcpOwnerTrust({
      store:application.store,appIdentity:mode.userRoot,
      scopeSignature:projectId=>'app-private:'+projectId
    });
    trust.trustApp({expectedScopeHash:trust.appScopeHash()});
  }
  // Local Forge readiness must not depend on remote gateway registration.
  // The gateway owns its bounded retry/backoff and can recover in background;
  // start the authenticated Owner service only after the local Core is ready.
  startupStage('host_http_server_create_started');
  server=application.createServer({onShutdown:()=>{void shutdown();}});
  startupStage('host_http_server_create_completed');
  const configuredPort=process.env.ORDAX_FORGE_HOST_PORT;
  const preferredPort=configuredPort===undefined?47820:Number(configuredPort);
  startupStage('host_http_listen_started');
  const {url,origin,port,usedFallback}=await server.listen(preferredPort);
  startupStage('host_http_listen_completed');
  application.setCanvasParentOrigin(origin);
  application.startScheduleSweeper();
  process.stdout.write(`ORDAX_HOST_BROWSER_URL=${url}\n`);
  process.stdout.write(`ORDAX_HOST_BROWSER_PORT=${port}\n`);
  if(usedFallback)process.stderr.write(`ORDAX_HOST_BROWSER_PORT_FALLBACK=${preferredPort}->${port}\n`);
  process.stdout.write(`${PRODUCT_NAME} Node host iniciado. Core único; gateway remoto: ${remoteSession===null?'desativado':'reconectando'}. Nenhum executor GPT no App.\n`);
  process.once('SIGINT',()=>{void shutdown().finally(()=>process.exit(0));});
  process.once('SIGTERM',()=>{void shutdown().finally(()=>process.exit(0));});
  if(remoteSession!==null){
    void application.startRemoteGateway().catch(error=>{
      const reason=String(error?.message||'forge_remote_gateway_start_failed');
      const code=/^[a-z][a-z0-9_]{1,119}$/i.test(reason)
        ?reason:'forge_remote_gateway_start_failed';
      process.stderr.write(`FORGE_REMOTE_GATEWAY_START_DEFERRED=${code}\n`);
    });
  }
  if(mode.owner){
    // Owner-local Forge MCP: every action the Owner's local agent takes goes
    // through this Forge and is recorded on the Task, like the GPT gateway.
    try{
      const local=await application.startOwnerLocalMcp();
      fs.writeFileSync(ownerLocalFile,JSON.stringify({schema:'ordax.forge.owner-local-mcp/1',
        endpoint:local.endpoint,token:local.token,pid:process.pid,
        edition:mode.edition?.id??null,startedAt:new Date().toISOString()},null,2),
        {encoding:'utf8',mode:0o600});
      process.stdout.write(`FORGE_OWNER_LOCAL_MCP=${local.endpoint}\n`);
    }catch(error){
      const reason=String(error?.message||'forge_owner_local_mcp_start_failed');
      process.stderr.write(`FORGE_OWNER_LOCAL_MCP_UNAVAILABLE=${reason.replace(/[^\w .:'()-]/g,'_').slice(0,200)}\n`);
    }
  }
} catch(error) {
  await shutdown().catch(()=>{});
  throw error;
}
