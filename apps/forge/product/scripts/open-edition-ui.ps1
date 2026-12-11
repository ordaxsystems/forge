# Windows DEV launcher for the existing Forge Node Host and shared UI.
# Owner grants require native confirmation unless the Owner's own launcher passes
# -OwnerPreApproved; no path or manifest ever implies consent.
param(
  [Parameter(Mandatory = $true)]
  [ValidatePattern('^[a-z][a-z0-9-]{1,39}$')]
  [string]$Edition,
  [string]$RepositoryRoot = '',
  [switch]$AuthorizeRepositoryRead,
  [switch]$ApproveRepositoryWrite,
  [switch]$ApproveRepositoryProcess,
  [switch]$RevokeRepositoryWrite,
  [switch]$RevokeRepositoryProcess,
  [switch]$NoHostStart,
  [switch]$NoFocus,
  [switch]$ExistingWindowOnly,
  [switch]$ReadinessOnly,
  [ValidateRange(5, 180)]
  [int]$HostStartTimeoutSeconds = 180,
  # Owner pre-approval: passing this switch from the Owner's own launcher IS the
  # consent for the READ/WRITE/PROCESS flags also passed, so the native Windows
  # Yes/No box is skipped. Host-side checks (Git root + origin identity, Task
  # scope, CAS, receipts) are unchanged. Never set by default.
  [switch]$OwnerPreApproved
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if ($ReadinessOnly.IsPresent -and -not $NoHostStart.IsPresent) {
  throw 'forge_edition_readiness_requires_no_host_start'
}

$productRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$repoRoot = (Resolve-Path (Join-Path $productRoot '..\..\..')).Path
$manifestPath = Join-Path $repoRoot ('editions\' + $Edition + '\edition.json')
if (-not (Test-Path -LiteralPath $manifestPath -PathType Leaf)) {
  throw 'forge_edition_manifest_missing'
}
$editionManifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
if ($editionManifest.id -cne $Edition -or [string]::IsNullOrWhiteSpace($editionManifest.project.name) -or
    $editionManifest.profile.key -notmatch '^[a-z][a-z0-9-]{1,50}$') {
  throw 'forge_edition_manifest_invalid'
}
$nodeCommands = @(Get-Command node.exe -CommandType Application -ErrorAction Stop)
if ($nodeCommands.Count -eq 0 -or [string]::IsNullOrWhiteSpace([string]$nodeCommands[0].Source)) {
  throw 'forge_edition_node_unavailable'
}
$nodeExecutable = [string]$nodeCommands[0].Source
$expectedEditionArg = '--forge-edition=' + $Edition
$expectedProjectName = [string]$editionManifest.project.name
# Timeout das sondas HTTP de prontidao. Era 2 s: sob CPU saturada o Host
# saudavel ja levou mais de 2 s para responder e o watchdog o declarou morto
# em 07/12/2026 (PID 12700). 15 s da margem sem estourar o ciclo do watchdog.
$forgeEditionHostProbeTimeoutSeconds = 15
function Get-ForgeEditionHostProcesses {
  @(Get-Process -Name 'node' -ErrorAction SilentlyContinue |
    ForEach-Object {
      $candidate = Get-CimInstance Win32_Process -Filter ('ProcessId=' + $_.Id) -ErrorAction SilentlyContinue
      if ($null -ne $candidate) {
        $line = [string]$candidate.CommandLine
        # Only the canonical product-root scripts/start-host.mjs entrypoint is owned here.
        if ($line -match '(?:^|[\s"])scripts[\\/]start-host\.mjs(?:[\s"]|$)' -and
            $line -match ('(?:^|[\s"])' + [regex]::Escape($expectedEditionArg) + '(?:[\s"]|$)') -and
            $line -match '(?:^|[\s"])--forge-owner-core-approved(?:[\s"]|$)') {
          $candidate
        }
      }
    })
}
# Listener port remembered per Host PID while this script runs: once the
# Host has opened its loopback listener, later readiness polls probe that
# port directly instead of re-enumerating every Node process through WMI.
$script:forgeEditionHostPortByPid = @{}

function Test-ForgeEditionHostOrigin {
  param([string]$BaseUrl)
  $session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
  $headers = @{ Origin = $BaseUrl; 'Content-Type' = 'application/json' }
  try {
    $boot = Invoke-WebRequest -Uri ($BaseUrl + '/api/session') -Method Post -Headers $headers -Body '{}' -WebSession $session -UseBasicParsing -TimeoutSec $forgeEditionHostProbeTimeoutSeconds
    if ($boot.StatusCode -ne 200) { return $false }
    $projects = Invoke-RestMethod -Uri ($BaseUrl + '/api/invoke') -Method Post -Headers $headers -Body '{"method":"orchestratorInvoke","args":["projects_list",{}]}' -WebSession $session -TimeoutSec $forgeEditionHostProbeTimeoutSeconds
    if (@($projects.projects).Count -ne 1 -or
        $projects.projects[0].name -cne $expectedProjectName) { return $false }
    return $true
  } catch { return $false }
}

function Find-ForgeEditionHost {
  $nodes = @(Get-ForgeEditionHostProcesses)
  if ($nodes.Count -gt 1) { throw 'forge_edition_multiple_host_candidates' }
  $matched = @()
  foreach ($node in $nodes) {
    $listeners = @(Get-NetTCPConnection -State Listen -OwningProcess $node.ProcessId -ErrorAction SilentlyContinue |
      Where-Object { $_.LocalAddress -eq '127.0.0.1' -and $_.LocalPort -ge 1024 })
    foreach ($listener in $listeners) {
      $base = 'http://127.0.0.1:' + $listener.LocalPort
      $script:forgeEditionHostPortByPid[$node.ProcessId] = $listener.LocalPort
      try {
        $probe = Invoke-WebRequest -Uri ($base + '/') -UseBasicParsing -TimeoutSec $forgeEditionHostProbeTimeoutSeconds
        if ($probe.StatusCode -ne 200) { continue }
      } catch { continue }
      if (Test-ForgeEditionHostOrigin -BaseUrl $base) { $matched += $base }
    }
  }
  if ($matched.Count -gt 1) { throw 'forge_edition_multiple_host_candidates' }
  if ($matched.Count -eq 1) { return [string]$matched[0] }
  return $null
}

function Find-ForgeEditionHostByProcessId {
  param([int]$ProcessId)
  # A Host keeps its loopback port for its whole lifetime, so a port found
  # once is probed directly on later polls. Only when no port is known yet
  # is the listener list read, and only for this one PID.
  $bases = @()
  $cachedPort = $script:forgeEditionHostPortByPid[$ProcessId]
  if ($null -ne $cachedPort) {
    $bases += ('http://127.0.0.1:' + $cachedPort)
  } else {
    $listeners = @(Get-NetTCPConnection -State Listen -OwningProcess $ProcessId -ErrorAction SilentlyContinue |
      Where-Object { $_.LocalAddress -eq '127.0.0.1' -and $_.LocalPort -ge 1024 })
    foreach ($listener in $listeners) {
      $script:forgeEditionHostPortByPid[$ProcessId] = $listener.LocalPort
      $bases += ('http://127.0.0.1:' + $listener.LocalPort)
    }
  }
  foreach ($base in $bases) {
    # Cheap probe first: GET / only answers once the Host HTTP server is
    # listening. The two session POSTs run only after that, so a booting
    # Host costs one fast probe per poll instead of two timed-out calls.
    try {
      $probe = Invoke-WebRequest -Uri ($base + '/') -UseBasicParsing -TimeoutSec $forgeEditionHostProbeTimeoutSeconds
      if ($probe.StatusCode -ne 200) { continue }
    } catch { continue }
    if (Test-ForgeEditionHostOrigin -BaseUrl $base) { return $base }
  }
  return $null
}

function Confirm-ForgeRepositoryOwnerGrant {
  param([string]$Message, [string]$Title = 'Consentimento Owner · Forge MCP')
  if ($OwnerPreApproved.IsPresent) { return $true }
  $result = [System.Windows.Forms.MessageBox]::Show(
    $Message, $Title,
    [System.Windows.Forms.MessageBoxButtons]::YesNo,
    [System.Windows.Forms.MessageBoxIcon]::Warning)
  return $result -eq [System.Windows.Forms.DialogResult]::Yes
}

if (($ApproveRepositoryWrite.IsPresent -and $RevokeRepositoryWrite.IsPresent) -or
    ($ApproveRepositoryProcess.IsPresent -and $RevokeRepositoryProcess.IsPresent)) {
  throw 'forge_edition_repository_owner_action_ambiguous'
}
$ownerAuthorizationRequested = $AuthorizeRepositoryRead.IsPresent -or
  $ApproveRepositoryWrite.IsPresent -or $ApproveRepositoryProcess.IsPresent -or
  $RevokeRepositoryWrite.IsPresent -or $RevokeRepositoryProcess.IsPresent
if ($ReadinessOnly.IsPresent -and $ownerAuthorizationRequested) {
  throw 'forge_edition_readiness_cannot_change_owner_grants'
}
$origin = Find-ForgeEditionHost
$pending = @(Get-ForgeEditionHostProcesses)
if ($ownerAuthorizationRequested) {
  # Repository permissions are chosen by the native Windows Owner before the
  # dedicated Host starts. Never pass a browser/MCP path or infer consent.
  if ($null -ne $origin -or $pending.Count -gt 0) {
    if ($AuthorizeRepositoryRead.IsPresent) {
      throw 'forge_edition_owner_read_requires_host_stopped'
    }
    throw 'forge_edition_owner_approval_requires_host_stopped'
  }
  if ($NoHostStart.IsPresent) {
    if ($AuthorizeRepositoryRead.IsPresent) {
      throw 'forge_edition_owner_read_requires_host_start'
    }
    throw 'forge_edition_owner_approval_requires_host_start'
  }
  if ($RepositoryRoot -eq '') {
    Add-Type -AssemblyName System.Windows.Forms
    $picker = New-Object System.Windows.Forms.FolderBrowserDialog
    $picker.Description = 'Selecione o checkout local de ' + [string]$editionManifest.primaryRepository
    $picker.ShowNewFolderButton = $false
    $picker.SelectedPath = [Environment]::GetFolderPath([Environment+SpecialFolder]::MyDocuments)
    if ($picker.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) {
      if ($AuthorizeRepositoryRead.IsPresent) {
        Write-Output 'FORGE_EDITION_OWNER_READ_CANCELLED=True'
      } else {
        Write-Output 'FORGE_EDITION_OWNER_APPROVAL_CANCELLED=True'
      }
      exit 0
    }
    $RepositoryRoot = $picker.SelectedPath
  }
  if ([string]::IsNullOrWhiteSpace([string]$editionManifest.primaryRepository) -or
      $editionManifest.primaryRepository -notmatch '^[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9_.-]{1,100}$') {
    throw 'forge_edition_repository_identity_invalid'
  }
  if (-not [IO.Path]::IsPathRooted($RepositoryRoot) -or
      -not (Test-Path -LiteralPath $RepositoryRoot -PathType Container)) {
    throw 'forge_edition_repository_root_invalid'
  }
  $RepositoryRoot = (Resolve-Path -LiteralPath $RepositoryRoot).Path
  Add-Type -AssemblyName System.Windows.Forms
  $lineBreak = [Environment]::NewLine
  $target = 'Repositório: ' + $editionManifest.primaryRepository + $lineBreak +
    'Pasta: ' + $RepositoryRoot + $lineBreak + $lineBreak
  if ($AuthorizeRepositoryRead.IsPresent) {
    $message = 'Autorizar somente leitura do checkout selecionado pelo Forge MCP?' +
      $lineBreak + $lineBreak + $target +
      'O Forge verificará a raiz Git e a origem antes de gravar o vínculo. ' +
      'Esta autorização não permite escrita nem execução de processos.'
    if (-not (Confirm-ForgeRepositoryOwnerGrant -Message $message)) {
      Write-Output 'FORGE_EDITION_OWNER_READ_CANCELLED=True'
      exit 0
    }
  }
  if ($ApproveRepositoryWrite.IsPresent) {
    $message = 'Autorizar escrita de arquivos pelo Forge MCP neste checkout?' +
      $lineBreak + $lineBreak + $target +
      'Permite criar e atualizar arquivos pelas portas Owner WRITE, sob escopo da Task e recibos. ' +
      'Não autoriza execução de processos.'
    if (-not (Confirm-ForgeRepositoryOwnerGrant -Message $message)) {
      Write-Output 'FORGE_EDITION_OWNER_WRITE_CANCELLED=True'
      exit 0
    }
  }
  if ($ApproveRepositoryProcess.IsPresent) {
    $message = 'Autorizar execução de processos pelo Forge MCP neste checkout?' +
      $lineBreak + $lineBreak + $target +
      'Comandos nativos podem usar os privilégios da conta Windows. O escopo Task/repositório e os recibos são verificados, mas isso não é um sandbox do Windows.'
    if (-not (Confirm-ForgeRepositoryOwnerGrant -Message $message)) {
      Write-Output 'FORGE_EDITION_OWNER_PROCESS_CANCELLED=True'
      exit 0
    }
  }
  if ($RevokeRepositoryWrite.IsPresent) {
    $message = 'Revogar a autorização de escrita do Forge MCP neste checkout?' +
      $lineBreak + $lineBreak + $target +
      'A revogação impede novas operações Owner WRITE após a reinicialização do Host.'
    if (-not (Confirm-ForgeRepositoryOwnerGrant -Message $message)) {
      Write-Output 'FORGE_EDITION_OWNER_WRITE_REVOCATION_CANCELLED=True'
      exit 0
    }
  }
  if ($RevokeRepositoryProcess.IsPresent) {
    $message = 'Revogar a autorização de execução de processos do Forge MCP neste checkout?' +
      $lineBreak + $lineBreak + $target +
      'A revogação impede novas operações Owner PROCESS após a reinicialização do Host.'
    if (-not (Confirm-ForgeRepositoryOwnerGrant -Message $message)) {
      Write-Output 'FORGE_EDITION_OWNER_PROCESS_REVOCATION_CANCELLED=True'
      exit 0
    }
  }
} elseif ($RepositoryRoot -ne '') {
  if (-not [IO.Path]::IsPathRooted($RepositoryRoot) -or
      -not (Test-Path -LiteralPath $RepositoryRoot -PathType Container)) {
    throw 'forge_edition_repository_root_invalid'
  }
  $RepositoryRoot = (Resolve-Path -LiteralPath $RepositoryRoot).Path
}
if ($null -eq $origin) {
  if ($NoHostStart.IsPresent) { throw 'forge_edition_host_not_running' }
  $argv = @('scripts/start-host.mjs',
    '--forge-owner-core', '--forge-owner-core-approved', '--forge-local-only',
    '--forge-edition-mcp-approve', $expectedEditionArg)
  if ($RepositoryRoot -ne '') {
    # Quote the selected path as one Windows argv item, including spaces.
    $argv += '--forge-edition-repository-root="' + $RepositoryRoot + '"'
  }
  if ($AuthorizeRepositoryRead.IsPresent) {
    $argv += '--forge-edition-repository-read-approve'
  }
  if ($ApproveRepositoryWrite.IsPresent) {
    $argv += '--forge-edition-repository-write-approve'
  }
  if ($ApproveRepositoryProcess.IsPresent) {
    $argv += '--forge-edition-repository-process-approve'
  }
  if ($RevokeRepositoryWrite.IsPresent) {
    $argv += '--forge-edition-repository-write-revoke'
  }
  if ($RevokeRepositoryProcess.IsPresent) {
    $argv += '--forge-edition-repository-process-revoke'
  }
  # A live process without a verified listener can be booting. Never spawn
  # another Core merely because its HTTP readiness check is not ready.
  $pending = @(Get-ForgeEditionHostProcesses)
  if ($pending.Count -gt 1) { throw 'forge_edition_multiple_host_candidates' }
  $started = $null
  $hostStdoutFile = $null
  $hostStderrFile = $null
  if ($pending.Count -eq 0) {
    $launchLogDir = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'GitHub\_forge-ops-logs'
    [void](New-Item -ItemType Directory -Path $launchLogDir -Force)
    # One log pair per launch, stamped to the millisecond: a retry never
    # truncates the evidence of the launch that just failed.
    $launchStamp = [DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss-fff')
    $hostStdoutFile = Join-Path $launchLogDir ('host-startup-' + $Edition + '-' + $launchStamp + '.out.txt')
    $hostStderrFile = Join-Path $launchLogDir ('host-startup-' + $Edition + '-' + $launchStamp + '.err.txt')
    $started = Start-Process -FilePath $nodeExecutable -ArgumentList $argv -WorkingDirectory $productRoot -WindowStyle Hidden -RedirectStandardOutput $hostStdoutFile -RedirectStandardError $hostStderrFile -PassThru
    Write-Output ('FORGE_EDITION_HOST_STARTUP_STDOUT=' + $hostStdoutFile)
    Write-Output ('FORGE_EDITION_HOST_STARTUP_STDERR=' + $hostStderrFile)
    # Keep the newest startup logs; prune older launches so the directory
    # does not grow without bound. The files of this launch were just
    # created, so they are the newest and are never pruned here.
    $forgeEditionStartupLogRetention = 5
    foreach ($stream in @('out', 'err')) {
      $staleLogs = @(Get-ChildItem -LiteralPath $launchLogDir -Filter ('host-startup-' + $Edition + '-*.' + $stream + '.txt') -File -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTime -Descending |
        Select-Object -Skip $forgeEditionStartupLogRetention)
      foreach ($staleLog in $staleLogs) {
        Remove-Item -LiteralPath $staleLog.FullName -Force -ErrorAction SilentlyContinue
      }
    }
  }
  $hostStartStartedAt = [DateTime]::UtcNow
  $hostStartDeadline = $hostStartStartedAt.AddSeconds($HostStartTimeoutSeconds)
  $nextHostStartProgress = $hostStartStartedAt.AddSeconds(5)
  while ($null -eq $origin -and [DateTime]::UtcNow -lt $hostStartDeadline) {
    if ($null -ne $started -and $started.HasExited) {
      # The child is gone: surface the tail of its stderr before failing so
      # the next launch cannot destroy the only copy of the failure.
      if ($null -ne $hostStderrFile -and (Test-Path -LiteralPath $hostStderrFile -PathType Leaf)) {
        $stderrTail = @(Get-Content -LiteralPath $hostStderrFile -Tail 40 -ErrorAction SilentlyContinue)
        if ($stderrTail.Count -gt 0) {
          Write-Output 'FORGE_EDITION_HOST_STARTUP_STDERR_TAIL_BEGIN'
          $stderrTail | ForEach-Object { Write-Output $_ }
          Write-Output 'FORGE_EDITION_HOST_STARTUP_STDERR_TAIL_END'
        }
      }
      throw ('forge_edition_host_start_exited:' + $started.ExitCode)
    }
    Start-Sleep -Milliseconds 500
    # When this script launched the Host itself, its PID is known: probe only
    # that process instead of re-enumerating every Node process through WMI
    # on every poll. A pre-existing booting Core still takes the full path.
    if ($null -ne $started) {
      $origin = Find-ForgeEditionHostByProcessId -ProcessId $started.Id
    } else {
      $origin = Find-ForgeEditionHost
    }
    if ($null -eq $origin -and [DateTime]::UtcNow -ge $nextHostStartProgress) {
      $elapsed = [int][Math]::Floor(([DateTime]::UtcNow - $hostStartStartedAt).TotalSeconds)
      Write-Output ('FORGE_EDITION_HOST_START_WAITING_SECONDS=' + $elapsed)
      $nextHostStartProgress = [DateTime]::UtcNow.AddSeconds(5)
    }
  }
}
if ($null -eq $origin) { throw 'forge_edition_host_start_unconfirmed' }
Write-Output ('FORGE_EDITION_HOST_VERIFIED=' + $origin)
if ($ReadinessOnly.IsPresent) {
  if (-not $NoHostStart.IsPresent) { throw 'forge_edition_readiness_requires_no_host_start' }
  Write-Output 'FORGE_EDITION_READINESS_ONLY=True'
  exit 0
}
$chromeExecutable = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
if (-not (Test-Path -LiteralPath $chromeExecutable -PathType Leaf)) {
  throw 'forge_edition_chromium_view_unavailable'
}

$profileRoot = Join-Path $env:LOCALAPPDATA ('OrdaX\Forge\editions\' +
  $editionManifest.profile.key + '\chrome-ui-profile')
[void](New-Item -ItemType Directory -Path $profileRoot -Force)
# A single Chrome app window is attached to the one edition Host.
# Reopening the desktop shortcut must focus this window, not spawn a second.
# Every Forge edition opens the project-first Studio. The classic UI is
# retained only as a compatibility surface, not the default entrypoint.
$editionAppPath = '/studio'
$expectedAppArg = '--app=' + $origin + $editionAppPath
$expectedProfileArg = '--user-data-dir=' + $profileRoot
$previousForeground = [IntPtr]::Zero
if ($NoFocus.IsPresent) {
  # Preserve the current desktop window even when this edition has no app
  # window yet; opening the dedicated Studio must not steal user focus.
  if (-not ('ForgeEditionWindow' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class ForgeEditionWindow {
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr window, int command);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr window);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
}
'@
  }
  $previousForeground = [ForgeEditionWindow]::GetForegroundWindow()
}
# Match this edition's app identity even when the Host's ephemeral port
# changed after an update. Never close the ordinary user's Chrome profile.
$editionBrowsers = @(
  Get-Process -Name 'chrome' -ErrorAction SilentlyContinue |
    Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero } |
    ForEach-Object {
      $candidate = Get-CimInstance Win32_Process -Filter ('ProcessId=' + $_.Id) -ErrorAction SilentlyContinue
      if ($null -ne $candidate) {
        $unquoted = ([string]$candidate.CommandLine).Replace('"', '')
        if ($unquoted.Contains('--app=http://127.0.0.1:') -and $unquoted.Contains($expectedProfileArg)) {
          $candidate
        }
      }
    })
if ($editionBrowsers.Count -gt 1) {
  throw 'forge_edition_multiple_ui_instances_detected'
}
if ($editionBrowsers.Count -eq 1) {
  $existing = Get-Process -Id $editionBrowsers[0].ProcessId -ErrorAction Stop
  if ($existing.MainWindowHandle -eq [IntPtr]::Zero) {
    throw 'forge_edition_existing_ui_window_unverified'
  }
  if (-not ('ForgeEditionWindow' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class ForgeEditionWindow {
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr window, int command);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr window);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
}
'@
  }
  $existingCommand = [string]$editionBrowsers[0].CommandLine
  if ($existingCommand.Replace('"', '').Contains($expectedAppArg)) {
    if (-not $NoFocus.IsPresent) {
      [void][ForgeEditionWindow]::ShowWindowAsync($existing.MainWindowHandle, 3)
      [void][ForgeEditionWindow]::SetForegroundWindow($existing.MainWindowHandle)
    }
    Write-Output ('FORGE_EDITION_UI_REUSED=' + $origin)
    exit 0
  }
  # The same edition profile points at a retired Host port. Close only that
  # identified app window gracefully, and refuse to spawn on uncertain exit.
  $previousForeground = [IntPtr]::Zero
  if ($NoFocus.IsPresent) {
    $previousForeground = [ForgeEditionWindow]::GetForegroundWindow()
    if ($previousForeground -eq $existing.MainWindowHandle) {
      Write-Output 'FORGE_EDITION_UI_RECONCILE_DEFERRED_FOREGROUND=True'
      exit 0
    }
  }
  if (-not $existing.CloseMainWindow()) {
    throw 'forge_edition_stale_ui_close_rejected'
  }
  # Chrome may keep a background process after its app window closes. Wait for
  # the exact HWND to disappear; never kill the process or ordinary Chrome.
  $staleWindow = $existing.MainWindowHandle
  $deadline = [DateTime]::UtcNow.AddSeconds(30)
  $windowClosed = $false
  while ([DateTime]::UtcNow -lt $deadline) {
    if (-not [ForgeEditionWindow]::IsWindow($staleWindow)) {
      $windowClosed = $true
      break
    }
    $existing.Refresh()
    if (-not $existing.Responding) {
      Write-Output 'FORGE_EDITION_UI_RECONCILE_DEFERRED_UNRESPONSIVE=True'
      return
    }
    Start-Sleep -Milliseconds 250
  }
  if (-not $windowClosed) { throw 'forge_edition_stale_ui_close_unconfirmed' }
  Write-Output 'FORGE_EDITION_STALE_UI_WINDOW_CLOSED=True'
}
if ($editionBrowsers.Count -eq 0 -and $ExistingWindowOnly.IsPresent) {
  Write-Output 'FORGE_EDITION_UI_NOT_OPEN=True'
  exit 0
}
$arguments = @('--app=' + $origin + $editionAppPath,
  '--user-data-dir=' + $profileRoot, '--start-maximized', '--no-first-run')
[void](Start-Process -FilePath $chromeExecutable -ArgumentList $arguments -PassThru)
if ($NoFocus.IsPresent -and $previousForeground -ne [IntPtr]::Zero) {
  # Chrome may briefly activate its new app window. Restore the exact foreground
  # window captured before replacing the stale edition window.
  Start-Sleep -Milliseconds 750
  [void][ForgeEditionWindow]::SetForegroundWindow($previousForeground)
}
Write-Output ('FORGE_EDITION_UI_OPENED=' + $origin)
