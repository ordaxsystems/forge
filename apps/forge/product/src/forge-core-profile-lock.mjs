import {execFile} from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';

function processExists(pid) {
  try { process.kill(pid,0); return true; }
  catch(error) {
    if(error?.code==='ESRCH')return false;
    return true;
  }
}

// A lock only proves ownership while the process that wrote it is alive.
// Windows reuses PIDs, so existence alone cannot tell a live Forge Host
// from an unrelated process that inherited the number: PID 4716 was once
// recycled to Chrome and blocked every new Host until the lock was removed
// by hand. The owner therefore records when its own process started, and a
// stale lock is reclaimed only after the process at the recorded PID is
// positively identified as something else.
const PROCESS_START_TOLERANCE_MS=5000;

function ownProcessStartedAt() {
  return new Date(Date.now()-process.uptime()*1000).toISOString();
}

function processStartMatches(recorded,creationStamp) {
  if(typeof recorded!=='string'||typeof creationStamp!=='string')return false;
  const recordedMs=Date.parse(recorded);
  const liveMs=Date.parse(creationStamp);
  if(!Number.isFinite(recordedMs)||!Number.isFinite(liveMs))return false;
  return Math.abs(liveMs-recordedMs)<=PROCESS_START_TOLERANCE_MS;
}

// A lock that names this process itself — the same PID and the same process
// start — can only have been written by this process. PID recycling cannot
// produce our own PID while we are alive, and the start stamp rules out a
// stale lock left by a dead process that once held the number. Recognising
// self-ownership is a certainty, not a guess, so it needs no PowerShell
// query — and a transient WMI failure cannot turn a live owner into an
// unverifiable one. A lock without a start stamp is never treated as
// self-owned: it may be a legacy stale lock from a recycled PID.
export function isSelfOwnedLock(existing) {
  return Number.isSafeInteger(existing?.pid)&&existing.pid===process.pid&&
    typeof existing.processStartedAt==='string'&&
    processStartMatches(existing.processStartedAt,ownProcessStartedAt());
}

// The Node Host command line, matched the way the edition watchdog already
// matches it: a node process running scripts/start-host.mjs, relative or
// absolute. The packaged Electron Host is `OrdaX Forge.exe`; a development
// Electron run is electron.exe launched from inside the Forge product tree.
const NODE_HOST_COMMAND_LINE=/(?:^|[\s"\\/])scripts[\\/]start-host\.mjs(?:[\s"]|$)/;
const PACKAGED_ELECTRON_EXECUTABLE=/(?:^|\\)OrdaX Forge\.exe$/i;
const DEV_ELECTRON_EXECUTABLE=/(?:^|\\)electron\.exe$/i;
const DEV_ELECTRON_PRODUCT_PATH=/forge[\\/]product[\\/]/i;

export function isForgeHostProcess(commandLine,executablePath) {
  const line=typeof commandLine==='string'?commandLine:'';
  const exe=typeof executablePath==='string'?executablePath:'';
  if(NODE_HOST_COMMAND_LINE.test(line))return true;
  if(PACKAGED_ELECTRON_EXECUTABLE.test(exe))return true;
  if(DEV_ELECTRON_EXECUTABLE.test(exe)&&DEV_ELECTRON_PRODUCT_PATH.test(exe))return true;
  return false;
}

// One bounded PowerShell query, the same mechanism the edition watchdog
// already uses (Get-CimInstance Win32_Process). Returns null when no
// process has this PID; throws when the identity cannot be determined, so
// a stale lock is never reclaimed blindly.
//
// A single query can exceed its timeout when PowerShell is cold or the WMI
// service is slow under load on the runner: the owned-windows job saw the
// same two cross-process tests fail twice with powershell.exe killed by
// SIGTERM at 15 s, while the same tests passed on main. The query is
// therefore retried on execution failure (spawn error, timeout, non-zero
// exit): a load spike that kills one attempt is usually gone a moment
// later. The budget stays inside the suite's 90 s per-test timeout:
// 3 attempts x 20 s + 0.5 s + 1 s backoff = ~61.5 s worst case. A parse or
// shape failure is not retried — PowerShell exited cleanly with garbage,
// which is not transient — and the raw execution error still propagates
// after the last attempt, exactly as before.
const IDENTITY_QUERY_TIMEOUT_MS=20000;
const IDENTITY_QUERY_ATTEMPTS=3;
const IDENTITY_QUERY_BACKOFF_MS=[500,1000];

function runIdentityQuery(script) {
  return new Promise((resolve,reject)=>{
    execFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],
      {timeout:IDENTITY_QUERY_TIMEOUT_MS,windowsHide:true,maxBuffer:1024*1024},
      (error,stdout)=>{
        if(error)reject(error);
        else resolve(stdout);
      });
  });
}

// WMI-free process start lookup. Get-Process reads the same kernel
// creation time through native Win32/.NET APIs, so a slow or unavailable
// WMI service cannot hide a live owner. Returns null when the process
// cannot be described this way (gone, access denied, PowerShell
// unavailable): null means "unknown", never a verdict — the caller falls
// back to the CIM path below. Single attempt, 10 s: the CIM fallback is
// the retry for this lookup.
export async function readProcessCreationStamp(pid) {
  if(process.platform!=='win32')return null;
  if(!Number.isSafeInteger(pid)||pid<1)return null;
  const script=`$p = Get-Process -Id ${pid} -ErrorAction Stop; [pscustomobject]@{ creationStamp = $p.StartTime.ToUniversalTime().ToString('o'); executablePath = [string]$p.Path } | ConvertTo-Json -Compress`;
  let output;
  try {
    output=await new Promise((resolve,reject)=>{
      execFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],
        {timeout:10000,windowsHide:true,maxBuffer:1024*1024},
        (error,stdout)=>{
          if(error)reject(error);
          else resolve(stdout);
        });
    });
  } catch { return null; }
  const text=String(output??'').trim();
  if(text===''||text==='null')return null;
  let parsed;
  try { parsed=JSON.parse(text); }
  catch { return null; }
  if(typeof parsed!=='object'||parsed===null||
      typeof parsed.creationStamp!=='string'||
      typeof parsed.executablePath!=='string')return null;
  return parsed;
}

export async function readForgeHostProcessIdentity(pid) {
  if(process.platform!=='win32')throw Error('forge_core_profile_lock_identity_unsupported');
  if(!Number.isSafeInteger(pid)||pid<1)throw Error('forge_core_profile_lock_identity_unverifiable');
  const script=`$p = Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}' -ErrorAction Stop | Select-Object -First 1; if ($null -eq $p) { 'null' } else { [pscustomobject]@{ commandLine = [string]$p.CommandLine; executablePath = [string]$p.ExecutablePath; creationStamp = $p.CreationDate.ToUniversalTime().ToString('o') } | ConvertTo-Json -Compress }`;
  let output;
  for(let attempt=0;;attempt++) {
    try { output=await runIdentityQuery(script); break; }
    catch(error) {
      if(attempt+1>=IDENTITY_QUERY_ATTEMPTS)throw error;
      await new Promise(resolve=>setTimeout(resolve,IDENTITY_QUERY_BACKOFF_MS[attempt]??1000));
    }
  }
  const text=String(output??'').trim();
  if(text==='null'||text==='')return null;
  let parsed;
  try { parsed=JSON.parse(text); }
  catch { throw Error('forge_core_profile_lock_identity_unverifiable'); }
  if(typeof parsed!=='object'||parsed===null||
      typeof parsed.commandLine!=='string'||
      typeof parsed.executablePath!=='string'||
      typeof parsed.creationStamp!=='string')
    throw Error('forge_core_profile_lock_identity_unverifiable');
  return parsed;
}

// Decide whether the process at the recorded PID is the lock owner.
// 'live' keeps the current behaviour (already running); 'orphan' means the
// PID was recycled to a different process and the lock may be reclaimed.
// Any doubt throws host_profile_lock_unverifiable instead of guessing.
async function identifyLockOwner(existing) {
  if(process.platform!=='win32')return 'live';
  // Self-ownership is certain and needs no external query: the same PID and
  // the same process start can only be this process. This also keeps a
  // second acquire in the same process from depending on PowerShell/WMI,
  // whose transient failure used to surface as host_profile_lock_unverifiable
  // instead of host_profile_already_running.
  if(isSelfOwnedLock(existing))return 'live';
  if(typeof existing.processStartedAt==='string') {
    // The creation stamp is the primary identity, and Get-Process reads it
    // through native Win32 APIs without touching WMI. A slow or
    // unavailable WMI service therefore cannot turn a live owner into an
    // unverifiable one, and a stamp mismatch is the same positive
    // identification of a recycled PID the CIM path already makes. Null
    // means "unknown" and falls through to the CIM path below; it is never
    // a verdict on its own.
    const native=await readProcessCreationStamp(existing.pid);
    if(native!==null) {
      if(processStartMatches(existing.processStartedAt,native.creationStamp))return 'live';
      logOrphan(existing,native,'creation_stamp_mismatch');
      return 'orphan';
    }
  }
  let identity;
  try { identity=await readForgeHostProcessIdentity(existing.pid); }
  catch { throw Error('host_profile_lock_unverifiable'); }
  if(identity===null)return 'orphan';
  if(typeof existing.processStartedAt==='string') {
    // The creation stamp is the primary identity: it proves the process at
    // the recorded PID is the same one that wrote the lock, whatever its
    // command line looks like.
    if(processStartMatches(existing.processStartedAt,identity.creationStamp))return 'live';
    logOrphan(existing,identity,'creation_stamp_mismatch');
    return 'orphan';
  }
  // Legacy lock without a recorded start: only the live command line can
  // tell a Forge Host from a recycled PID. A live Forge Host fails closed.
  if(isForgeHostProcess(identity.commandLine,identity.executablePath))return 'live';
  logOrphan(existing,identity,'command_line_mismatch');
  return 'orphan';
}

function logOrphan(existing,identity,reason) {
  try {
    process.stderr.write(`FORGE_CORE_PROFILE_LOCK_ORPHAN_RECLAIMED pid=${existing.pid} executable=${identity.executablePath} reason=${reason}\n`);
  } catch {}
}

/** Resolve an isolated Node-host profile independently of its current directory. */
export function resolveHostProfileRoot(productRoot, configuredRoot) {
  if(typeof productRoot!=='string'||!path.isAbsolute(productRoot))
    throw Error('host_product_root_must_be_absolute');
  if(configuredRoot===undefined||configuredRoot==='')return path.join(path.resolve(productRoot),'.host-profile');
  if(typeof configuredRoot!=='string'||!path.isAbsolute(configuredRoot))
    throw Error('host_profile_root_must_be_absolute');
  return path.resolve(configuredRoot);
}

/**
 * Exclusive process ownership of the existing Forge SQLite profile, shared by
 * Electron and the Node Host. This is a lifecycle gate, NOT a second lock store
 * or an execution authority. Acquire BEFORE constructing Store.
 *
 * Keep the historical host-process.lock pathname: existing Node hosts use it,
 * A stale lock is reclaimed only after the process at the recorded PID is
 * positively identified as a different process: the lock records when the
 * owner's process started, and on Windows the live process is checked by
 * command line and creation time (Get-CimInstance, the same mechanism the
 * edition watchdog uses). A PID that merely exists proves nothing, because
 * Windows reuses PIDs. Unknown or malformed ownership always fails closed.
 * Never delete a live owner's lock or create a second database to work
 * around a conflict.
 */
export async function acquireHostProfileLock(dataRoot) {
  const root=path.resolve(dataRoot);
  await fs.mkdir(root,{recursive:true});
  const lockPath=path.join(root,'host-process.lock');
  for(let attempt=0;attempt<2;attempt++) {
    const token=randomUUID();
    let handle;
    try {
      handle=await fs.open(lockPath,'wx',0o600);
      await handle.writeFile(JSON.stringify({pid:process.pid,token,startedAt:new Date().toISOString(),processStartedAt:ownProcessStartedAt(),commandLine:process.argv.join(' ')}),'utf8');
      await handle.sync();
      let released=false;
      return async()=>{
        if(released)return;
        // Only the process with the matching token may unlink the same lock.
        // Preserve the lock if another owner replaced it.
        let current;
        try {current=JSON.parse(await fs.readFile(lockPath,'utf8'));}
        catch(error) {if(error?.code==='ENOENT'){released=true;await handle.close();return;}throw error;}
        if(current.pid!==process.pid||current.token!==token)
          throw Error('forge_core_profile_lock_ownership_changed');
        await handle.close();
        await fs.unlink(lockPath);
        released=true;
      };
    } catch(error) {
      await handle?.close().catch(()=>{});
      if(error?.code!=='EEXIST')throw error;
      let existing;
      try {existing=JSON.parse(await fs.readFile(lockPath,'utf8'));}
      catch {throw Error('host_profile_lock_unverifiable');}
      if(!Number.isSafeInteger(existing?.pid)||existing.pid<1||typeof existing.token!=='string')
        throw Error('host_profile_lock_unverifiable');
      if(processExists(existing.pid)) {
        const owner=await identifyLockOwner(existing);
        if(owner==='live')throw Error('host_profile_already_running');
      }
      if(attempt!==0)throw Error('host_profile_lock_race');
      const latest=JSON.parse(await fs.readFile(lockPath,'utf8').catch(()=>'{"pid":-1}'));
      if(latest.pid!==existing.pid||latest.token!==existing.token)throw Error('host_profile_lock_race');
      await fs.unlink(lockPath);
    }
  }
  throw Error('host_profile_lock_unavailable');
}
