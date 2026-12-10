import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {acquireHostProfileLock,isForgeHostProcess,isSelfOwnedLock,readForgeHostProcessIdentity,readProcessCreationStamp} from '../src/forge-core-profile-lock.mjs';
import {acquireHostProfileLock as hostLock} from '../host/host-profile-lock.mjs';

async function temporaryProfile(t) {
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'ordax-forge-core-owner-'));
  t.after(async()=>{await fs.rm(root,{recursive:true,force:true})});
  return root;
}
function spawnOwner(profile) {
  const moduleUrl=new URL('../src/forge-core-profile-lock.mjs',import.meta.url).href;
  const code=`import {acquireHostProfileLock} from ${JSON.stringify(moduleUrl)};
    const release=await acquireHostProfileLock(process.argv[1]);
    process.stdout.write('OWNER_READY\\n');
    process.stdin.resume();
    process.stdin.once('end',async()=>{await release();process.exit(0)});
  `;
  return spawn(process.execPath,['--input-type=module','-e',code,profile],{
    stdio:['pipe','pipe','pipe'],windowsHide:true
  });
}
async function awaitReady(child) {
  let data='';
  for await(const chunk of child.stdout){
    data+=chunk.toString('utf8');
    if(data.includes('OWNER_READY'))return;
  }
  throw Error('forge_core_child_failed_before_ready');
}
function spawnSleeper(t) {
  const child=spawn(process.execPath,['-e','setTimeout(()=>{},60000);'],{
    stdio:['pipe','pipe','pipe'],windowsHide:true
  });
  t.after(()=>{if(!child.killed)child.kill()});
  return child;
}
async function spawnHostLikeChild(t) {
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ordax-forge-host-like-'));
  t.after(async()=>{await fs.rm(dir,{recursive:true,force:true})});
  const scriptDir=path.join(dir,'scripts');
  await fs.mkdir(scriptDir,{recursive:true});
  const script=path.join(scriptDir,'start-host.mjs');
  await fs.writeFile(script,'process.stdout.write("HOST_LIKE_READY\\n"); process.stdin.resume();\n','utf8');
  const child=spawn(process.execPath,[script],{stdio:['pipe','pipe','pipe'],windowsHide:true});
  t.after(()=>{if(!child.killed)child.kill()});
  let data='';
  for await(const chunk of child.stdout){
    data+=chunk.toString('utf8');
    if(data.includes('HOST_LIKE_READY'))return {child,script};
  }
  throw Error('forge_core_host_like_child_failed_before_ready');
}
function processAlive(pid) {
  try { process.kill(pid,0); return true; }
  catch { return false; }
}

test('the Node Host and packaged Electron import the same canonical owner gate',()=>{
  assert.equal(hostLock,acquireHostProfileLock);
  const desktopSource=fileURLToPath(new URL('../desktop/main.mjs',import.meta.url));
  return fs.readFile(desktopSource,'utf8').then(source=>{
    assert.match(source,/acquireHostProfileLock\(dataRoot\)/);
    assert.match(source,/const store = new Store\(path.join\(dataRoot, 'ordax-forge.sqlite'\)\)/);
    assert.ok(source.indexOf('await acquireHostProfileLock(dataRoot)')<
      source.indexOf('const store = new Store('),'lock must precede SQLite');
    assert.ok(source.indexOf('store.close();')<
      source.lastIndexOf('await releaseForgeProfileLock()'),'Core must close before unlocking');
  });
});

test('isSelfOwnedLock recognises only this process, by PID and start stamp',async t=>{
  const root=await temporaryProfile(t);
  const release=await acquireHostProfileLock(root);
  const lock=JSON.parse(await fs.readFile(path.join(root,'host-process.lock'),'utf8'));
  // The lock this process just wrote names itself: same PID, same start.
  assert.equal(isSelfOwnedLock(lock),true);
  // A stale stamp means a dead process that once held this PID: not self.
  assert.equal(isSelfOwnedLock({...lock,processStartedAt:new Date(Date.now()-3600000).toISOString()}),false);
  // A legacy lock without a stamp is never treated as self-owned.
  const {processStartedAt:_,...legacy}=lock;
  assert.equal(isSelfOwnedLock(legacy),false);
  // Another PID is never self-owned, even with our own start stamp.
  assert.equal(isSelfOwnedLock({...lock,pid:lock.pid+1}),false);
  // Malformed input stays fail-closed.
  assert.equal(isSelfOwnedLock(null),false);
  assert.equal(isSelfOwnedLock({}),false);
  assert.equal(isSelfOwnedLock({pid:'x',processStartedAt:lock.processStartedAt}),false);
  await release();
});

test('same profile cannot be acquired twice and owner releases idempotently',async t=>{
  const root=await temporaryProfile(t);
  const release=await acquireHostProfileLock(root);
  await assert.rejects(acquireHostProfileLock(root),/host_profile_already_running/);
  await release();
  await release();
  const next=await acquireHostProfileLock(root);
  await next();
});

test('a separate Node process cannot claim a live owner SQLite profile',async t=>{
  const root=await temporaryProfile(t);
  const child=spawnOwner(root);
  t.after(()=>{if(!child.killed)child.kill()});
  await awaitReady(child);
  await assert.rejects(acquireHostProfileLock(root),/host_profile_already_running/);
  child.stdin.end();
  const [code]=await once(child,'exit');
  assert.equal(code,0);
  const release=await acquireHostProfileLock(root);
  await release();
});

test('crashed child owner permits verified dead-PID recovery',async t=>{
  const root=await temporaryProfile(t);
  const child=spawnOwner(root);
  t.after(()=>{if(!child.killed)child.kill()});
  await awaitReady(child);
  child.kill();
  await once(child,'exit');
  const release=await acquireHostProfileLock(root);
  await release();
});

test('malformed lock stays fail-closed and never silently overwrites ownership',async t=>{
  const root=await temporaryProfile(t);
  const file=path.join(root,'host-process.lock');
  await fs.writeFile(file,'{"pid":"unknown","token":"invalid"}','utf8');
  await assert.rejects(acquireHostProfileLock(root),/host_profile_lock_unverifiable/);
  assert.equal(await fs.readFile(file,'utf8'),'{"pid":"unknown","token":"invalid"}');
});

test('different profiles remain independently usable without a global singleton',async t=>{
  const a=await temporaryProfile(t),b=await temporaryProfile(t);
  const releaseA=await acquireHostProfileLock(a);
  const releaseB=await acquireHostProfileLock(b);
  await releaseB();
  await releaseA();
});

test('lock records the owner process start and command line',async t=>{
  const root=await temporaryProfile(t);
  const release=await acquireHostProfileLock(root);
  const lock=JSON.parse(await fs.readFile(path.join(root,'host-process.lock'),'utf8'));
  assert.equal(lock.pid,process.pid);
  assert.equal(typeof lock.token,'string');
  assert.equal(typeof lock.processStartedAt,'string');
  assert.ok(Math.abs(Date.parse(lock.processStartedAt)-Date.now())<60000,'process start is recent');
  assert.equal(typeof lock.commandLine,'string');
  assert.ok(lock.commandLine.length>0);
  await release();
});

test('isForgeHostProcess recognises only Forge Host command lines',()=>{
  const nodeExe='C:\\Program Files\\nodejs\\node.exe';
  assert.equal(isForgeHostProcess('node.exe scripts/start-host.mjs --forge-owner-core --forge-edition=acheguese',nodeExe),true);
  assert.equal(isForgeHostProcess('"C:\\Program Files\\nodejs\\node.exe" C:\\work\\forge\\apps\\forge\\product\\scripts\\start-host.mjs --forge-edition=acheguese',nodeExe),true);
  assert.equal(isForgeHostProcess('"C:\\Program Files\\OrdaX Forge\\OrdaX Forge.exe"','C:\\Program Files\\OrdaX Forge\\OrdaX Forge.exe'),true);
  assert.equal(isForgeHostProcess('"C:\\work\\forge\\product\\node_modules\\electron\\dist\\electron.exe" .','C:\\work\\forge\\product\\node_modules\\electron\\dist\\electron.exe'),true);
  assert.equal(isForgeHostProcess('"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --type=utility','C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'),false);
  assert.equal(isForgeHostProcess('node -e "setTimeout(()=>{},30000)"',nodeExe),false);
  assert.equal(isForgeHostProcess('"C:\\other\\app\\node_modules\\electron\\dist\\electron.exe" .','C:\\other\\app\\node_modules\\electron\\dist\\electron.exe'),false);
  assert.equal(isForgeHostProcess('',''),false);
  assert.equal(isForgeHostProcess(null,null),false);
});

test('readProcessCreationStamp describes a real process without WMI',{skip:process.platform!=='win32'},async t=>{
  const child=spawnSleeper(t);
  const native=await readProcessCreationStamp(child.pid);
  assert.equal(typeof native.creationStamp,'string');
  assert.ok(Math.abs(Date.parse(native.creationStamp)-Date.now())<60000,'creation stamp is recent');
  assert.match(native.executablePath,/node\.exe$/i);
  child.kill();
  await once(child,'exit');
});

test('readForgeHostProcessIdentity describes a real non-Host process',async t=>{
  const child=spawnSleeper(t);
  const identity=await readForgeHostProcessIdentity(child.pid);
  assert.equal(typeof identity.commandLine,'string');
  assert.match(identity.commandLine,/-e/);
  assert.match(identity.executablePath,/node\.exe$/i);
  assert.ok(Math.abs(Date.parse(identity.creationStamp)-Date.now())<60000,'creation stamp is recent');
  child.kill();
  await once(child,'exit');
});

test('legacy lock of a recycled PID is reclaimed when the process is not a Forge Host',async t=>{
  const root=await temporaryProfile(t);
  const sleeper=spawnSleeper(t);
  const file=path.join(root,'host-process.lock');
  await fs.writeFile(file,JSON.stringify({pid:sleeper.pid,token:'legacy-test-token',startedAt:new Date(Date.now()-3600000).toISOString()}),'utf8');
  const release=await acquireHostProfileLock(root);
  assert.equal(processAlive(sleeper.pid),true,'reclaim must not kill the other process');
  await release();
  sleeper.kill();
  await once(sleeper,'exit');
});

test('lock with a stale creation stamp is reclaimed even when the process looks like a Host',async t=>{
  const root=await temporaryProfile(t);
  const {child}=await spawnHostLikeChild(t);
  const file=path.join(root,'host-process.lock');
  await fs.writeFile(file,JSON.stringify({pid:child.pid,token:'stale-stamp-token',startedAt:new Date(Date.now()-3600000).toISOString(),processStartedAt:new Date(Date.now()-3600000).toISOString()}),'utf8');
  const release=await acquireHostProfileLock(root);
  assert.equal(processAlive(child.pid),true,'reclaim must not kill the other process');
  await release();
  child.kill();
  await once(child,'exit');
});

test('live Host-like process still blocks a second acquire, with or without a stamp',async t=>{
  const root=await temporaryProfile(t);
  const {child}=await spawnHostLikeChild(t);
  const identity=await readForgeHostProcessIdentity(child.pid);
  const file=path.join(root,'host-process.lock');
  await fs.writeFile(file,JSON.stringify({pid:child.pid,token:'live-stamp-token',startedAt:new Date().toISOString(),processStartedAt:identity.creationStamp}),'utf8');
  await assert.rejects(acquireHostProfileLock(root),/host_profile_already_running/);
  await fs.writeFile(file,JSON.stringify({pid:child.pid,token:'live-legacy-token',startedAt:new Date().toISOString()}),'utf8');
  await assert.rejects(acquireHostProfileLock(root),/host_profile_already_running/);
  child.kill();
  await once(child,'exit');
});
