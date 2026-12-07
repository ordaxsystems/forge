# Watchdog da edicao Forge. O launcher canonico valida HTTP, identidade do
# projeto e reconcilia a janela dedicada sem roubar foco. Listener TCP isolado
# nunca significa Host saudavel. Uma janela fechada pelo usuario fica fechada;
# falha HTTP persistente pode recuperar somente o PID exato desta edicao.
param(
  [Parameter(Mandatory = $true)]
  [ValidatePattern('^[a-z][a-z0-9-]{1,39}$')]
  [string]$Edition,
  [string]$RepositoryRoot = '',
  # Store startup previously needed over ten minutes; allow a full recovery window.
  [int]$GraceSeconds = 900,
  [ValidateRange(2, 5)]
  [int]$HealthProbeAttempts = 3,
  [ValidateRange(1, 15)]
  [int]$HealthProbeRetryDelaySeconds = 4,
  [switch]$WhatIfOnly
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$launcher = Join-Path $PSScriptRoot 'open-edition-ui.ps1'
if (-not (Test-Path -LiteralPath $launcher -PathType Leaf)) { throw 'forge_watchdog_launcher_missing' }

$logDir = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'GitHub\_forge-ops-logs'
[void](New-Item -ItemType Directory -Path $logDir -Force)
$logFile = Join-Path $logDir ('watchdog-' + $Edition + '-' + (Get-Date).ToString('yyyyMMdd') + '.log')
# One bounded recovery journal per edition prevents a later cycle from starting
# a new Host while a descendant of an already-terminated Host is still alive.
$pendingTreeFile = Join-Path $logDir ('watchdog-' + $Edition + '-pending-tree.json')
function Write-WatchdogLog {
  param([string]$State, [string]$Detail = '')
  $line = (Get-Date).ToString('o') + ' ' + $State + ' ' + $Detail
  Add-Content -LiteralPath $logFile -Value $line -Encoding UTF8
  Write-Output $line
}

$expectedEditionArg = '--forge-edition=' + $Edition
function Get-EditionHostProcesses {
  @(Get-Process -Name 'node' -ErrorAction SilentlyContinue |
    ForEach-Object {
      $candidate = Get-CimInstance Win32_Process -Filter ('ProcessId=' + $_.Id) -ErrorAction SilentlyContinue
      if ($null -ne $candidate) {
        $line = [string]$candidate.CommandLine
        if ($line -match '(?:^|[\s"])scripts[\\/]start-host\.mjs(?:[\s"]|$)' -and
            $line -match ('(?:^|[\s"])' + [regex]::Escape($expectedEditionArg) + '(?:[\s"]|$)') -and
            $line -match '(?:^|[\s"])--forge-owner-core-approved(?:[\s"]|$)') {
          $candidate
        }
      }
    })
}
function Get-LoopbackPorts {
  param([int]$ProcessId)
  @(Get-NetTCPConnection -State Listen -OwningProcess $ProcessId -ErrorAction SilentlyContinue |
    Where-Object { $_.LocalAddress -eq '127.0.0.1' -and $_.LocalPort -ge 1024 } |
    ForEach-Object { $_.LocalPort })
}
function Get-EditionHostDescendants {
  param([int]$RootProcessId)
  $processes = @(Get-CimInstance Win32_Process -ErrorAction Stop)
  $known = @{}
  $known[$RootProcessId] = $true
  $descendants = @()
  do {
    $next = @($processes | Where-Object {
      $known.ContainsKey([int]$_.ParentProcessId) -and
      -not $known.ContainsKey([int]$_.ProcessId)
    })
    foreach ($candidate in $next) {
      $known[[int]$candidate.ProcessId] = $true
    }
    $descendants += $next
  } while ($next.Count -gt 0)
  return @($descendants)
}
function Get-TrackedProcessMatches {
  param([object[]]$Tracked)
  $matches = @()
  foreach ($entry in $Tracked) {
    $pidValue = [int]$entry.processId
    $stamp = [string]$entry.creationStamp
    if ($pidValue -le 0 -or [string]::IsNullOrWhiteSpace($stamp)) {
      throw 'forge_watchdog_process_tree_journal_invalid'
    }
    $current = Get-CimInstance Win32_Process -Filter ('ProcessId=' + $pidValue) -ErrorAction SilentlyContinue
    if ($null -ne $current -and $null -ne $current.CreationDate -and
        $current.CreationDate.ToUniversalTime().ToString('o') -ceq $stamp) {
      $matches += $current
    }
  }
  return @($matches)
}
function Stop-TrackedProcessTree {
  param([object[]]$Tracked)
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $taskkill = Join-Path $env:SystemRoot 'System32\taskkill.exe'
    foreach ($entry in $Tracked) {
      $current = @(Get-TrackedProcessMatches -Tracked @($entry))
      if ($current.Count -eq 0) { continue }
      $output = & $taskkill /PID ([string]$entry.processId) /T /F 2>&1
      foreach ($line in @($output)) {
        if (-not [string]::IsNullOrWhiteSpace([string]$line)) {
          [void](Write-WatchdogLog 'tree_stop_output' (([string]$line) -replace '\s+', ' '))
        }
      }
    }
  } finally {
    $ErrorActionPreference = $previous
  }
  Start-Sleep -Seconds 1
  return @(Get-TrackedProcessMatches -Tracked $Tracked)
}

function Invoke-EditionHostAndWindowReconcile {
  param([switch]$ReadinessOnly)
  $arguments = @('-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $launcher,
    '-Edition', $Edition, '-NoHostStart', '-NoFocus', '-ExistingWindowOnly')
  if ($ReadinessOnly.IsPresent) { $arguments += '-ReadinessOnly' }
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $stdoutFile = Join-Path $logDir ('host-probe-' + $Edition + '.out.txt')
  $stderrFile = Join-Path $logDir ('host-probe-' + $Edition + '.err.txt')
  $code = 1
  try {
    $proc = Start-Process -FilePath 'powershell.exe' -ArgumentList $arguments -NoNewWindow -Wait -PassThru `
      -RedirectStandardOutput $stdoutFile -RedirectStandardError $stderrFile
    $code = $proc.ExitCode
  } catch {
    [void](Write-WatchdogLog 'host_probe_failed' ($_.Exception.Message -replace '\s+', ' '))
  } finally {
    $ErrorActionPreference = $previous
  }
  $detail = ''
  foreach ($file in @($stdoutFile, $stderrFile)) {
    if (Test-Path -LiteralPath $file) {
      $detail += ((Get-Content -LiteralPath $file -Raw -ErrorAction SilentlyContinue) -replace '\s+', ' ')
    }
  }
  $verified = ($detail -match 'FORGE_EDITION_HOST_VERIFIED=http://127\.0\.0\.1:\d+')
  [void](Write-WatchdogLog ('host_probe=' + $(if ($verified) { 'ready' } else { 'unavailable' })) ('exit=' + $code + ' ' + $detail.Trim()))
  return [bool]$verified
}

# A single failed HTTP identity probe is not sufficient evidence to kill an
# established Host. Require three consecutive failures; retries are read-only
# and cannot reopen a deliberately closed UI or change Owner authorization.
function Get-VerifiedEditionHostPorts {
  param([object]$HostProcess)
  $tracked = @([pscustomobject]@{
    processId = [int]$HostProcess.ProcessId
    creationStamp = $HostProcess.CreationDate.ToUniversalTime().ToString('o')
  })
  if (@(Get-TrackedProcessMatches -Tracked $tracked).Count -eq 0) { return @() }
  return @(Get-LoopbackPorts -ProcessId ([int]$HostProcess.ProcessId))
}

function Confirm-EditionHostHealth {
  param([switch]$ReadinessOnly)
  for ($attempt = 1; $attempt -le $HealthProbeAttempts; $attempt++) {
    if ($attempt -gt 1) {
      [void](Write-WatchdogLog 'host_probe_retry' ('tentativa=' + $attempt + '/' + $HealthProbeAttempts))
      Start-Sleep -Seconds $HealthProbeRetryDelaySeconds
    }
    $probeReadinessOnly = $ReadinessOnly.IsPresent -or ($attempt -gt 1)
    $ready = if ($probeReadinessOnly) {
      [bool](Invoke-EditionHostAndWindowReconcile -ReadinessOnly)
    } else {
      [bool](Invoke-EditionHostAndWindowReconcile)
    }
    if ($ready) {
      if ($attempt -gt 1) {
        [void](Write-WatchdogLog 'host_probe_transient_recovered' ('tentativa=' + $attempt + '/' + $HealthProbeAttempts))
      }
      return $true
    }
  }
  [void](Write-WatchdogLog 'host_probe_failed_confirmed' ('tentativas=' + $HealthProbeAttempts))
  return $false
}

if (Test-Path -LiteralPath $pendingTreeFile) {
  try {
    $journal = Get-Content -LiteralPath $pendingTreeFile -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($journal.schema -cne 'ordax.forge.host-process-tree/1' -or
        $journal.edition -cne $Edition) {
      throw 'forge_watchdog_process_tree_journal_identity_invalid'
    }
    $pendingTracked = @($journal.processes | ForEach-Object {
      [pscustomobject]@{
        processId = [int]$_.processId
        creationStamp = [string]$_.creationStamp
      }
    })
    if ($pendingTracked.Count -eq 0) {
      throw 'forge_watchdog_process_tree_journal_empty'
    }
    $remainingTree = @(Get-TrackedProcessMatches -Tracked $pendingTracked)
  } catch {
    [void](Write-WatchdogLog 'pending_tree_journal_invalid' ($_.Exception.Message -replace '\s+', ' '))
    exit 0
  }
  if ($WhatIfOnly.IsPresent) {
    $previewState = if ($remainingTree.Count -gt 0) { 'would_block_pending_tree' } else { 'would_clear_pending_tree' }
    Write-WatchdogLog $previewState ('pids=' + (($remainingTree | ForEach-Object { $_.ProcessId }) -join ','))
    exit 0
  }
  if ($remainingTree.Count -gt 0) {
    [void](Write-WatchdogLog 'pending_tree_cleanup_retry' ('pids=' + (($remainingTree | ForEach-Object { $_.ProcessId }) -join ',')))
    $remainingTree = @(Stop-TrackedProcessTree -Tracked $pendingTracked)
  }
  if ($remainingTree.Count -gt 0) {
    Write-WatchdogLog 'pending_tree_cleanup_blocking_start' ('pids=' + (($remainingTree | ForEach-Object { $_.ProcessId }) -join ','))
    exit 0
  }
  Remove-Item -LiteralPath $pendingTreeFile -Force
  [void](Write-WatchdogLog 'pending_tree_cleanup_complete' 'nenhum PID original permanece')
}

$running = @(Get-EditionHostProcesses)
if ($running.Count -gt 1) {
  Write-WatchdogLog 'ambiguous' ('candidatos=' + $running.Count + ' pids=' + (($running | ForEach-Object { $_.ProcessId }) -join ','))
  exit 0
}

if ($running.Count -eq 1) {
  $hostProcess = $running[0]
  $ports = @(Get-LoopbackPorts -ProcessId $hostProcess.ProcessId)
  $startedAt = $hostProcess.CreationDate
  $ageSeconds = if ($null -ne $startedAt) { [int]((Get-Date) - $startedAt).TotalSeconds } else { 0 }
  $healthReason = if ($ports.Count -gt 0) { 'HTTP sem resposta' } else { 'sem listener loopback' }
  if ($ports.Count -gt 0) {
    if ($WhatIfOnly.IsPresent) {
      $hostReady = [bool](Confirm-EditionHostHealth -ReadinessOnly)
      if ($hostReady) {
        Write-WatchdogLog 'would_keep_alive' ('pid=' + $hostProcess.ProcessId + ' HTTP verificado; sem alteracao')
        exit 0
      }
      $verifiedPorts = @(Get-VerifiedEditionHostPorts -HostProcess $hostProcess)
      if ($verifiedPorts.Count -gt 0 -and $ageSeconds -lt $GraceSeconds) {
        Write-WatchdogLog 'would_keep_probe_inconclusive' ('pid=' + $hostProcess.ProcessId + ' listeners=' + ($verifiedPorts -join ',') + ' idade=' + $ageSeconds + 's; janela de inicializacao')
        exit 0
      }
      if ($verifiedPorts.Count -gt 0) {
        Write-WatchdogLog 'would_restart_unresponsive_after_grace' ('pid=' + $hostProcess.ProcessId + ' listeners=' + ($verifiedPorts -join ',') + ' falhas HTTP confirmadas')
        exit 0
      }
      if ($ageSeconds -lt $GraceSeconds) {
        Write-WatchdogLog 'would_wait' ('pid=' + $hostProcess.ProcessId + ' idade=' + $ageSeconds + 's; ' + $healthReason)
        exit 0
      }
      Write-WatchdogLog 'would_restart' ('pid=' + $hostProcess.ProcessId + ' motivo=' + $healthReason + ' idade=' + $ageSeconds + 's')
      exit 0
    }
    # One canonical launcher call checks HTTP identity and repairs only a stale
    # dedicated app window. It never opens a deliberately closed user window.
    $hostReady = [bool](Confirm-EditionHostHealth)
    if ($hostReady) {
      Write-WatchdogLog 'alive' ('pid=' + $hostProcess.ProcessId + ' HTTP verificado')
      exit 0
    }
    # A listener owned by the exact Host PID protects it only during the
    # bounded startup grace. After grace, three failed HTTP identity probes
    # prove that this edition Host is unresponsive; recover its exact process
    # tree using PID + creation stamps, never a name-wide Node kill.
    $verifiedPorts = @(Get-VerifiedEditionHostPorts -HostProcess $hostProcess)
    if ($verifiedPorts.Count -gt 0 -and $ageSeconds -lt $GraceSeconds) {
      Write-WatchdogLog 'host_probe_inconclusive_keep_alive' ('pid=' + $hostProcess.ProcessId + ' listeners=' + ($verifiedPorts -join ',') + ' idade=' + $ageSeconds + 's; janela de inicializacao')
      exit 0
    }
    if ($verifiedPorts.Count -gt 0) {
      [void](Write-WatchdogLog 'host_probe_unresponsive_after_grace' ('pid=' + $hostProcess.ProcessId + ' listeners=' + ($verifiedPorts -join ',') + ' falhas HTTP confirmadas'))
    }
  }
  if ($ageSeconds -lt $GraceSeconds) {
    Write-WatchdogLog 'booting' ('pid=' + $hostProcess.ProcessId + ' idade=' + $ageSeconds + 's; ' + $healthReason)
    exit 0
  }
  if ($WhatIfOnly.IsPresent) {
    Write-WatchdogLog 'would_restart' ('pid=' + $hostProcess.ProcessId + ' motivo=' + $healthReason + ' idade=' + $ageSeconds + 's')
    exit 0
  }
  Write-WatchdogLog 'unhealthy' ('pid=' + $hostProcess.ProcessId + ' motivo=' + $healthReason + '; encerrando a arvore deste PID')
  $trackedTree = @($hostProcess) + @(Get-EditionHostDescendants -RootProcessId $hostProcess.ProcessId)
  $journalProcesses = @($trackedTree | ForEach-Object {
    [pscustomobject]@{
      processId = [int]$_.ProcessId
      creationStamp = $_.CreationDate.ToUniversalTime().ToString('o')
    }
  })
  $journal = @{
    schema = 'ordax.forge.host-process-tree/1'
    edition = $Edition
    createdAt = (Get-Date).ToString('o')
    processes = $journalProcesses
  }
  $journal | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $pendingTreeFile -Encoding UTF8
  $remainingTree = @(Stop-TrackedProcessTree -Tracked $journalProcesses)
  if ($remainingTree.Count -gt 0) {
    Write-WatchdogLog 'tree_stop_unconfirmed' ('pid=' + $hostProcess.ProcessId + ' restantes=' + (($remainingTree | ForEach-Object { $_.ProcessId }) -join ','))
    exit 0
  }
  Remove-Item -LiteralPath $pendingTreeFile -Force
  Write-WatchdogLog 'tree_stopped' ('pid=' + $hostProcess.ProcessId + ' descendentes=' + ($journalProcesses.Count - 1))
  Start-Sleep -Seconds 2
}

if ($WhatIfOnly.IsPresent) {
  Write-WatchdogLog 'would_start' 'Host ausente'
  exit 0
}

$arguments = @('-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $launcher,
  '-Edition', $Edition, '-NoFocus', '-ExistingWindowOnly')
if ($RepositoryRoot -ne '') { $arguments += @('-RepositoryRoot', $RepositoryRoot) }
Write-WatchdogLog 'starting' 'Host ausente; chamando launcher canonico'

# O launcher escreve em stderr em situacoes normais (janela obsoleta, Host ainda
# subindo). Com ErrorActionPreference=Stop, capturar stderr de um comando nativo
# vira erro terminante e mata o watchdog antes de registrar o que aconteceu, que
# foi exatamente a falha observada em 01/12. Por isso stderr vai para arquivo.
$previous = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
$stdoutFile = Join-Path $logDir ('launcher-' + $Edition + '.out.txt')
$stderrFile = Join-Path $logDir ('launcher-' + $Edition + '.err.txt')
$code = 1
try {
  $proc = Start-Process -FilePath 'powershell.exe' -ArgumentList $arguments -NoNewWindow -Wait -PassThru `
    -RedirectStandardOutput $stdoutFile -RedirectStandardError $stderrFile
  $code = $proc.ExitCode
} catch {
  Write-WatchdogLog 'launcher_falhou' ($_.Exception.Message -replace '\s+', ' ')
} finally {
  $ErrorActionPreference = $previous
}
$detail = ''
foreach ($file in @($stdoutFile, $stderrFile)) {
  if (Test-Path -LiteralPath $file) {
    $detail += ((Get-Content -LiteralPath $file -Raw -ErrorAction SilentlyContinue) -replace '\s+', ' ')
  }
}
Write-WatchdogLog ('launcher_exit=' + $code) $detail.Trim()

# O launcher so retorna marcador de sucesso depois de confirmar sessao HTTP
# e o projeto desta edicao; listener TCP, sozinho, nao e prova de prontidao.
$hostVerified = ($detail -match 'FORGE_EDITION_HOST_VERIFIED=http://127\.0\.0\.1:\d+')
if ($hostVerified) {
  Write-WatchdogLog 'started' 'Host HTTP verificado pelo launcher canonico'
  exit 0
}
Write-WatchdogLog 'start_unconfirmed' 'Host sem confirmacao HTTP; proxima execucao verificara novamente'
exit 0
