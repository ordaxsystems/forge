import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const here=path.dirname(fileURLToPath(import.meta.url));
const productRoot=path.resolve(here,'..');
const watchdog=fs.readFileSync(path.join(productRoot,'scripts','forge-edition-watchdog.ps1'),'utf8');
const launcher=fs.readFileSync(path.join(productRoot,'scripts','open-edition-ui.ps1'),'utf8');
const hostEntry=fs.readFileSync(path.join(productRoot,'scripts','start-host.mjs'),'utf8');
const hostApplication=fs.readFileSync(path.join(productRoot,'host','host-application.mjs'),'utf8');
const previewSupervisor=fs.readFileSync(path.join(productRoot,'scripts','forge-preview-supervisor.ps1'),'utf8');

test('Forge main launcher starts the standalone Core and opens Studio, never an edition',()=>{
  const launcher=fs.readFileSync(path.join(productRoot,'scripts','open-forge-ui.ps1'),'utf8');
  assert.match(launcher,/scripts\/start-host\.mjs/);
  assert.match(launcher,/--forge-owner-core-approved/);
  assert.match(launcher,/\/studio/);
  assert.match(launcher,/forge-core-ui/);
  assert.match(launcher,/GitHub\\_forge-ops-logs/);
  assert.match(launcher,/RedirectStandardOutput\s+\$chromeStdoutPath/);
  assert.match(launcher,/RedirectStandardError\s+\$chromeStderrPath/);
  assert.match(launcher,/launch-studio-window\.ps1/);
  assert.match(launcher,/Start-Process -FilePath \$powershell/);
  assert.doesNotMatch(launcher,/Start-Process -FilePath \$chrome -ArgumentList/);
  const studioLauncher=fs.readFileSync(path.join(productRoot,'scripts','launch-studio-window.ps1'),'utf8');
  assert.match(studioLauncher,/Start-Process -FilePath \$ChromePath/);
  assert.doesNotMatch(launcher,/Join-Path \$repoRoot '_forge-ops-logs'/);
  assert.match(launcher,/listeners\.Count -lt 2/);
  assert.match(launcher,/--forge-edition/);
  assert.match(launcher,/line -notmatch/);
  assert.doesNotMatch(launcher,/acheguese/i);
});
test('edition tooling requires an explicit project and never defaults Forge to Achegue-se',()=>{
  const scripts=[
    'open-edition-ui.ps1','forge-edition-watchdog.ps1',
    'forge-preview-supervisor.ps1','register-forge-watchdog-task.ps1',
    'register-forge-preview-task.ps1'
  ];
  for(const name of scripts){
    const source=fs.readFileSync(path.join(productRoot,'scripts',name),'utf8');
    assert.match(source,/\[Parameter\(Mandatory = \$true\)\]\s*\[ValidatePattern\('\^\[a-z\]\[a-z0-9-\]\{1,39\}\$'\)\]\s*\[string\]\$Edition,/);
    assert.doesNotMatch(source,/\[string\]\$Edition\s*=\s*'acheguese'/);
  }
  const register=fs.readFileSync(path.join(productRoot,'scripts','register-forge-watchdog-task.ps1'),'utf8');
  assert.match(register,/\[Parameter\(Mandatory = \$true\)\]\s*\[string\]\$RepositoryRoot,/);
  assert.doesNotMatch(register,/RepositoryRoot\s*=\s*'[^']*acheguese/);
});
test('Host readiness is the canonical HTTP identity check, not a TCP listener check',()=>{
  assert.match(launcher,/\/api\/session/);
  assert.match(launcher,/orchestratorInvoke/);
  assert.match(launcher,/projects_list/);
  assert.match(launcher,/FORGE_EDITION_HOST_VERIFIED=/);
  assert.match(launcher,/projects\[0\]\.name -cne \$expectedProjectName/);
  assert.match(watchdog,/FORGE_EDITION_HOST_VERIFIED=http/);
  assert.match(watchdog,/\$hostReady = \[bool\]\(Confirm-EditionHostHealth\)/);
  assert.match(watchdog,/if \(\$hostReady\) \{[\s\S]*?Write-WatchdogLog 'alive'/);
  assert.doesNotMatch(watchdog,/if \(\$ports\.Count -gt 0\) \{\s*Write-WatchdogLog 'alive'/);
});

test('readiness-only mode cannot start a Host or change Owner grants',()=>{
  assert.match(launcher,/ReadinessOnly\.IsPresent -and -not \$NoHostStart\.IsPresent/);
  assert.match(launcher,/ReadinessOnly\.IsPresent -and \$ownerAuthorizationRequested/);
  assert.match(launcher,/if \(\$ReadinessOnly\.IsPresent\) \{[\s\S]*?FORGE_EDITION_READINESS_ONLY=True[\s\S]*?exit 0/);
  assert.match(watchdog,/Invoke-EditionHostAndWindowReconcile -ReadinessOnly/);
});

test('stale dedicated window is reconciled without stealing focus or reopening a closed window',()=>{
  assert.match(launcher,/\[switch\]\$NoFocus/);
  assert.match(launcher,/\[switch\]\$ExistingWindowOnly/);
  assert.match(launcher,/FORGE_EDITION_UI_NOT_OPEN=True/);
  assert.match(launcher,/GetForegroundWindow/);
  assert.match(launcher,/SetForegroundWindow/);
  assert.match(launcher,/previousForeground -eq \$existing\.MainWindowHandle/);
  assert.match(launcher,/FORGE_EDITION_UI_RECONCILE_DEFERRED_FOREGROUND=True/);
  assert.match(watchdog,/'-NoHostStart', '-NoFocus', '-ExistingWindowOnly'/);
  assert.match(watchdog,/'-Edition', \$Edition, '-NoFocus', '-ExistingWindowOnly'/);
  assert.doesNotMatch(watchdog,/Get-EditionBrowserProcesses|chrome-ui-profile|--user-data-dir=/);
});

test('persistent failure is bounded by grace and recovery terminates only the verified edition process tree',()=>{
  assert.match(watchdog,/\[int\]\$GraceSeconds = 1800/);
  assert.match(watchdog,/\[ValidateRange\(2, 7\)\]\s*\[int\]\$HealthProbeAttempts = 4/);
  assert.match(watchdog,/\[ValidateRange\(1, 30\)\]\s*\[int\]\$HealthProbeRetryDelaySeconds = 10/);
  assert.match(watchdog,/\[ValidateRange\(5, 60\)\]\s*\[int\]\$CheapProbeTimeoutSeconds = 20/);
  assert.match(watchdog,/\[ValidateRange\(10, 300\)\]\s*\[int\]\$KillConfirmDelaySeconds = 60/);
  assert.match(watchdog,/function Test-EditionHostHttpCheap/);
  assert.match(watchdog,/function Get-EditionHostLock/);
  assert.match(watchdog,/function Get-EditionHostProcessesViaLock/);
  assert.match(watchdog,/host_found_via_lock/);
  assert.match(watchdog,/cheap_probe_ready/);
  assert.match(watchdog,/host_probe_kill_confirmed/);
  assert.match(watchdog,/host_probe_kill_aborted_pid_gone/);
  assert.match(watchdog,/host_probe_transient_recovered_after_delay/);
  assert.match(watchdog,/would_restart_confirmed/);
  assert.match(watchdog,/would_keep_alive_after_delay/);
  assert.match(watchdog,/HTTP verificado \(sonda barata\)/);
  assert.match(watchdog,/Test-EditionHostHttpCheap -Ports \$ports[\s\S]*?\$hostReady = \[bool\]\(Confirm-EditionHostHealth/);
  assert.match(watchdog,/Start-Sleep -Seconds \$KillConfirmDelaySeconds[\s\S]*?host_probe_kill_confirmed/);
  assert.match(watchdog,/function Confirm-EditionHostHealth/);
  assert.match(watchdog,/for \(\$attempt = 1; \$attempt -le \$HealthProbeAttempts; \$attempt\+\+\)/);
  assert.match(watchdog,/Start-Sleep -Seconds \$HealthProbeRetryDelaySeconds/);
  assert.match(watchdog,/host_probe_retry/);
  assert.match(watchdog,/host_probe_transient_recovered/);
  assert.match(watchdog,/host_probe_failed_confirmed/);
  assert.match(watchdog,/function Get-VerifiedEditionHostPorts/);
  assert.match(watchdog,/Get-TrackedProcessMatches -Tracked \$tracked/);
  assert.match(watchdog,/would_keep_probe_inconclusive/);
  assert.match(watchdog,/would_restart_unresponsive_after_grace/);
  assert.match(watchdog,/host_probe_inconclusive_keep_alive/);
  assert.match(watchdog,/host_probe_unresponsive_after_grace/);
  assert.match(watchdog,/\$verifiedPorts\.Count -gt 0 -and \$ageSeconds -lt \$GraceSeconds/);
  assert.match(watchdog,/\$hostReady = \[bool\]\(Confirm-EditionHostHealth -ReadinessOnly\)/);
  assert.match(watchdog,/if \(\$ageSeconds -lt \$GraceSeconds\)/);
  assert.match(watchdog,/Get-EditionHostDescendants -RootProcessId \$hostProcess\.ProcessId/);
  assert.match(watchdog,/\$trackedTree = @\(\$hostProcess\)/);
  assert.match(watchdog,/\$taskkill = Join-Path \$env:SystemRoot 'System32\\taskkill\.exe'/);
  assert.match(watchdog,/function Stop-TrackedProcessTree/);
  assert.match(watchdog,/\& \$taskkill \/PID \(\[string\]\$entry\.processId\) \/T \/F/);
  assert.match(watchdog,/Stop-TrackedProcessTree -Tracked \$journalProcesses/);
  assert.match(watchdog,/\$remainingTree\.Count -gt 0/);
  assert.match(watchdog,/tree_stop_unconfirmed/);
  assert.match(watchdog,/\$pendingTreeFile = Join-Path \$logDir/);
  assert.match(watchdog,/Set-Content -LiteralPath \$pendingTreeFile/);
  assert.match(watchdog,/Test-Path -LiteralPath \$pendingTreeFile/);
  assert.match(watchdog,/pending_tree_cleanup_blocking_start/);
  assert.match(watchdog,/would_block_pending_tree/);
  assert.match(watchdog,/\$verified = \(\$detail -match 'FORGE_EDITION_HOST_VERIFIED/);
  assert.match(watchdog,/\$hostVerified = \(\$detail -match 'FORGE_EDITION_HOST_VERIFIED/);
  assert.doesNotMatch(watchdog,/Stop-Process -Name|Stop-Process -Id \$PID/);
});

test('watchdog probe is cheap-first: lock PID, direct HTTP GET, launcher only on failure',()=>{
  assert.match(watchdog,/function Get-EditionHostLock/);
  assert.match(watchdog,/host-process\.lock/);
  assert.match(watchdog,/\$running = @\(Get-EditionHostProcessesViaLock\)/);
  assert.match(watchdog,/if \(\$running\.Count -eq 0\) \{ \$running = @\(Get-EditionHostProcesses\) \}/);
  assert.match(watchdog,/Test-EditionHostHttpCheap -Ports \$ports/);
  assert.match(watchdog,/Invoke-WebRequest -Uri \$url -UseBasicParsing -TimeoutSec \$CheapProbeTimeoutSeconds/);
});

test('failed Node Host startup preserves stdout and stderr in the canonical operations log directory',()=>{
  assert.ok(launcher.includes("('host-startup-' + $Edition + '-' + $launchStamp + '.out.txt')"));
  assert.ok(launcher.includes("('host-startup-' + $Edition + '-' + $launchStamp + '.err.txt')"));
  assert.match(launcher,/RedirectStandardOutput \$hostStdoutFile/);
  assert.match(launcher,/RedirectStandardError \$hostStderrFile/);
  assert.match(launcher,/FORGE_EDITION_HOST_STARTUP_STDOUT=/);
  assert.match(launcher,/FORGE_EDITION_HOST_STARTUP_STDERR=/);
  assert.match(launcher,/FORGE_EDITION_HOST_STARTUP_STDERR_TAIL_BEGIN/);
  assert.match(launcher,/FORGE_EDITION_HOST_STARTUP_STDERR_TAIL_END/);
  assert.match(launcher,/Select-Object -Skip \$forgeEditionStartupLogRetention/);
});

test('Node Host startup emits bounded stage markers around application creation and HTTP listen',()=>{
  assert.ok(hostEntry.includes("const startupStage=stage=>process.stderr.write('FORGE_HOST_STARTUP_STAGE='+stage"));
  for(const stage of [
    'owner_session_ready','profile_lock_acquired','host_application_create_started',
    'host_application_create_completed','host_http_server_create_started',
    'host_http_server_create_completed','host_http_listen_started','host_http_listen_completed'
  ])assert.ok(hostEntry.includes("startupStage('"+stage+"')"));
});

test('Host composition marks synchronous startup seams without recording private data',()=>{
  assert.ok(hostApplication.includes("if(editionHasCapability('remoteMcp')&&remoteSession!==null)"));
  for(const stage of [
    'store_create_started','store_create_completed',
    'kernel_create_started','kernel_create_completed',
    'dedicated_project_activation_started','dedicated_project_activation_completed',
    'edition_owner_bindings_create_started','edition_owner_bindings_create_completed',
    'interrupted_command_recovery_started','interrupted_command_recovery_completed',
    'task_ui_handlers_create_started','task_ui_handlers_create_completed',
    'remote_owner_trust_create_started','remote_owner_trust_create_completed',
    'remote_mcp_owner_create_started','remote_mcp_owner_create_completed',
    'owner_local_loopback_create_started','owner_local_loopback_create_completed',
    'host_handler_registration_started','host_handler_registration_completed',
    'host_application_composition_completed'
  ])assert.ok(hostApplication.includes("startupStage('"+stage+"')"));
  assert.doesNotMatch(hostApplication,/FORGE_HOST_COMPOSITION_STAGE=.*(?:token|email|subject|root|path)/i);
});

test('preview supervisor bounds the Forge pen RPC and stops only its helper on timeout',()=>{
  assert.match(previewSupervisor,/\[ValidateRange\(15, 300\)\]\s*\[int\]\$PenTimeoutSeconds = 120/);
  assert.match(previewSupervisor,/Start-Process -FilePath \$nodeCommand\.Source -ArgumentList \$penArgs -NoNewWindow -PassThru/);
  assert.doesNotMatch(previewSupervisor,/-NoNewWindow -Wait -PassThru/);
  assert.match(previewSupervisor,/\$proc\.WaitForExit\(\$PenTimeoutSeconds \* 1000\)/);
  assert.match(previewSupervisor,/Stop-Process -Id \$penPid -Force/);
  assert.match(previewSupervisor,/pen_timeout pid=/);
  assert.match(previewSupervisor,/pen_timeout_stopped pid=/);
  assert.match(previewSupervisor,/pen_timeout_unconfirmed pid=/);
  assert.doesNotMatch(previewSupervisor,/Stop-Process -Name|Stop-Process -Id \$PID|taskkill\.exe/);
});

test('edition launcher waits for bounded cold Store initialization instead of failing after four seconds',()=>{
  assert.ok(launcher.includes('[ValidateRange(5, 180)]'));
  assert.ok(launcher.includes('[int]$HostStartTimeoutSeconds = 180'));
  assert.ok(launcher.includes('$hostStartDeadline = $hostStartStartedAt.AddSeconds($HostStartTimeoutSeconds)'));
  assert.ok(launcher.includes('while ($null -eq $origin -and [DateTime]::UtcNow -lt $hostStartDeadline)'));
  assert.ok(launcher.includes('FORGE_EDITION_HOST_START_WAITING_SECONDS='));
  assert.ok(!launcher.includes('attempt -lt 8'));
  assert.ok(hostApplication.includes('elapsed_ms='));
});

test('edition launcher probes a known Host PID cheaply and dumps stderr on early exit',()=>{
  assert.ok(launcher.includes('function Test-ForgeEditionHostOrigin'));
  assert.ok(launcher.includes('function Find-ForgeEditionHostByProcessId'));
  assert.ok(launcher.includes('$forgeEditionHostProbeTimeoutSeconds = 15'));
  assert.ok(launcher.includes('TimeoutSec $forgeEditionHostProbeTimeoutSeconds'));
  assert.ok(!launcher.includes('TimeoutSec 2'));
  assert.ok(launcher.includes('Get-NetTCPConnection -State Listen -OwningProcess $ProcessId'));
  assert.ok(launcher.includes("Invoke-WebRequest -Uri ($base + '/')"));
  assert.ok(launcher.includes('forgeEditionHostPortByPid'));
  assert.ok(launcher.includes('Find-ForgeEditionHostByProcessId -ProcessId $started.Id'));
  assert.match(launcher,/Get-Content -LiteralPath \$hostStderrFile -Tail 40/);
});

test('Host measures event-loop lag, logs stalls and exposes them in status',()=>{
  assert.ok(hostApplication.includes("from '../src/forge-event-loop-monitor.mjs'"));
  assert.ok(hostApplication.includes('createEventLoopLagMonitor({'));
  assert.ok(hostApplication.includes('FORGE_HOST_EVENT_LOOP_LAG lag_ms='));
  assert.ok(hostApplication.includes('eventLoopMonitor.start()'));
  assert.ok(hostApplication.includes('eventLoop:eventLoopMonitor.status()'));
  assert.ok(hostApplication.includes('eventLoopLagStatus(){return eventLoopMonitor.status();}'));
  assert.ok(hostApplication.includes('eventLoopMonitor.stop()'));
});