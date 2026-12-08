# Watchdog da edicao Forge. O launcher canonico valida HTTP, identidade do
# projeto e reconcilia a janela dedicada sem roubar foco. Listener TCP isolado
# nunca significa Host saudavel. Uma janela fechada pelo usuario fica fechada;
# falha HTTP persistente pode recuperar somente o PID exato desta edicao.
# Ordem de sonda (endurecida apos o falso positivo de 07/12/2026, quando o
# watchdog matou o Host saudavel PID 12700 sob CPU ~98%): primeiro um GET /
# barato e direto na porta do Host, com timeout generoso; so se ele falhar o
# launcher canonico e chamado. Matar a arvore exige duas rodadas de
# confirmacao separadas por um atraso: sonda lenta sob carga nunca e, sozinha,
# evidencia de morte.
param(
  [Parameter(Mandatory = $true)]
  [ValidatePattern('^[a-z][a-z0-9-]{1,39}$')]
  [string]$Edition,
  [string]$RepositoryRoot = '',
  # Store startup previously needed over ten minutes; allow a full recovery window.
  [int]$GraceSeconds = 1800,
  [ValidateRange(2, 7)]
  [int]$HealthProbeAttempts = 4,
  [ValidateRange(1, 30)]
  [int]$HealthProbeRetryDelaySeconds = 10,
  # GET / direto no Host, sem WMI nem launcher. Sob carga o Host ja levou mais
  # de 2 s para responder; 20 s por porta da margem sem estourar o ciclo.
  [ValidateRange(5, 60)]
  [int]$CheapProbeTimeoutSeconds = 20,
  # Atraso entre a primeira confirmacao de falha e a segunda rodada barata.
  # So apos as duas rodadas falharem o kill e autorizado.
  [ValidateRange(10, 300)]
  [int]$KillConfirmDelaySeconds = 60,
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
function Test-EditionHostCommandLine {
  param([object]$Process)
  $line = [string]$Process.CommandLine
  return ($line -match '(?:^|[\s\"])scripts[\/]start-host\.mjs(?:[\s\"]|$)' -and
    $line -match ('(?:^|[\s\"])' + [regex]::Escape($expectedEditionArg) + '(?:[\s\"]|$)') -and
    $line -match '(?:^|[\s\"])--forge-owner-core-approved(?:[\s\"]|$)')
}
# O Host grava seu PID no lock do perfil (%LOCALAPPDATA%\OrdaX\Forge\
# editions\<profile.key>\data\host-process.lock). Ler o lock evita enumerar
# todos os processos Node por WMI (~70 s sob CPU saturada) so para achar o
# PID. O PID do lock so vale depois de confirmado por uma consulta CIM
# direcionada e pela linha de comando canonica; lock ausente, orfao ou
# divergente cai na enumeracao completa. O lock do perfil ja e o mutex de
# instancia unica do Host, entao um PID verificado por ele dispensa o caso
# 'ambiguous' da enumeracao.
function Get-EditionHostLock {
  $lockPath = Join-Path $env:LOCALAPPDATA ('OrdaX\Forge\editions\' + $Edition + '-forge\data\host-process.lock')
  if (-not (Test-Path -LiteralPath $lockPath -PathType Leaf)) { return $null }
  try {
    $lock = Get-Content -LiteralPath $lockPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($null -eq $lock.pid -or [int]$lock.pid -le 0) { return $null }
    return [pscustomobject]@{ processId = [int]$lock.pid; startedAt = [string]$lock.startedAt }
  } catch { return $null }
}
function Get-EditionHostProcessesViaLock {
  $lock = Get-EditionHostLock
  if ($null -eq $lock) { return @() }
  $candidate = Get-CimInstance Win32_Process -Filter ('ProcessId=' + $lock.processId) -ErrorAction SilentlyContinue
  if ($null -ne $candidate -and (Test-EditionHostCommandLine -Process $candidate)) {
    [void](Write-WatchdogLog 'host_found_via_lock' ('pid=' + $lock.processId))
    return @($candidate)
  }
  [void](Write-WatchdogLog 'host_lock_unusable' ('pid=' + $lock.processId))
  return @()
}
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

# Uma unica sonda HTTP lenta ou com timeout nao e evidencia para matar um
# Host estabelecido. Exigem-se varias rodadas independentes (sonda barata,
# launcher canonico e segunda sonda barata apos atraso); retries sao
# read-only e nao reabrem uma UI fechada de proposito nem mudam grants.
function Get-VerifiedEditionHostPorts {
  param([object]$HostProcess)
  $tracked = @([pscustomobject]@{
    processId = [int]$HostProcess.ProcessId
    creationStamp = $HostProcess.CreationDate.ToUniversalTime().ToString('o')
  })
  if (@(Get-TrackedProcessMatches -Tracked $tracked).Count -eq 0) { return @() }
  return @(Get-LoopbackPorts -ProcessId ([int]$HostProcess.ProcessId))
}

# Sonda barata: GET / direto em cada porta loopback do PID exato, sem
# enumerar processos e sem subir o launcher. Um 200 prova que o servidor
# HTTP do Host responde; sob carga ele pode levar segundos, por isso o
# timeout e generoso. Uma sonda lenta ou com timeout nao prova morte:
# so autoriza o caminho de confirmacao, nunca o kill direto.
function Test-EditionHostHttpCheap {
  param([int[]]$Ports)
  foreach ($port in $Ports) {
    $url = 'http://127.0.0.1:' + $port + '/'
    $started = Get-Date
    try {
      $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec $CheapProbeTimeoutSeconds
      $elapsed = [int]((Get-Date) - $started).TotalSeconds
      if ([int]$response.StatusCode -eq 200) {
        [void](Write-WatchdogLog 'cheap_probe_ready' ('port=' + $port + ' status=200 segundos=' + $elapsed))
        return $true
      }
      [void](Write-WatchdogLog 'cheap_probe_status' ('port=' + $port + ' status=' + [int]$response.StatusCode + ' segundos=' + $elapsed))
    } catch {
      $elapsed = [int]((Get-Date) - $started).TotalSeconds
      [void](Write-WatchdogLog 'cheap_probe_failed' ('port=' + $port + ' segundos=' + $elapsed + ' ' + ($_.Exception.Message -replace '\s+', ' ')))
    }
  }
  return $false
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

$running = @(Get-EditionHostProcessesViaLock)
if ($running.Count -eq 0) { $running = @(Get-EditionHostProcesses) }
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
      if ([bool](Test-EditionHostHttpCheap -Ports $ports)) {
        Write-WatchdogLog 'would_keep_alive' ('pid=' + $hostProcess.ProcessId + ' HTTP verificado (sonda barata); sem alteracao')
        exit 0
      }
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
        Start-Sleep -Seconds $KillConfirmDelaySeconds
        $confirmPorts = @(Get-VerifiedEditionHostPorts -HostProcess $hostProcess)
        if ($confirmPorts.Count -eq 0) {
          Write-WatchdogLog 'would_keep_pid_gone' ('pid=' + $hostProcess.ProcessId + '; PID sumiu ou foi substituido durante a confirmacao')
          exit 0
        }
        if ([bool](Test-EditionHostHttpCheap -Ports $confirmPorts)) {
          Write-WatchdogLog 'would_keep_alive_after_delay' ('pid=' + $hostProcess.ProcessId + '; Host respondeu na segunda rodada')
          exit 0
        }
        Write-WatchdogLog 'would_restart_confirmed' ('pid=' + $hostProcess.ProcessId + ' listeners=' + ($confirmPorts -join ',') + ' sem resposta apos ' + $KillConfirmDelaySeconds + 's')
        exit 0
      }
      if ($ageSeconds -lt $GraceSeconds) {
        Write-WatchdogLog 'would_wait' ('pid=' + $hostProcess.ProcessId + ' idade=' + $ageSeconds + 's; ' + $healthReason)
        exit 0
      }
      Write-WatchdogLog 'would_restart' ('pid=' + $hostProcess.ProcessId + ' motivo=' + $healthReason + ' idade=' + $ageSeconds + 's')
      exit 0
    }
    # Sonda barata primeiro: um GET / direto com timeout generoso. Se o Host
    # responde, esta vivo e o ciclo termina aqui, sem subir o launcher e sem
    # enumeracao WMI adicional. Em 07/12/2026 o launcher (WMI + HTTP com
    # timeout de 2 s) falhou 3 vezes contra um Host saudavel sob CPU ~98%.
    if ([bool](Test-EditionHostHttpCheap -Ports $ports)) {
      Write-WatchdogLog 'alive' ('pid=' + $hostProcess.ProcessId + ' HTTP verificado (sonda barata)')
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
    # bounded startup grace. After grace, failed cheap probes plus failed
    # launcher identity probes plus a second failed cheap round after a
    # delay prove that this edition Host is unresponsive; recover its exact
    # process tree using PID + creation stamps, never a name-wide Node kill.
    $verifiedPorts = @(Get-VerifiedEditionHostPorts -HostProcess $hostProcess)
    if ($verifiedPorts.Count -gt 0 -and $ageSeconds -lt $GraceSeconds) {
      Write-WatchdogLog 'host_probe_inconclusive_keep_alive' ('pid=' + $hostProcess.ProcessId + ' listeners=' + ($verifiedPorts -join ',') + ' idade=' + $ageSeconds + 's; janela de inicializacao')
      exit 0
    }
    if ($verifiedPorts.Count -gt 0) {
      [void](Write-WatchdogLog 'host_probe_unresponsive_after_grace' ('pid=' + $hostProcess.ProcessId + ' listeners=' + ($verifiedPorts -join ',') + ' falhas HTTP confirmadas'))
      # Segunda rodada de confirmacao: espera e sonda barato de novo o MESMO
      # PID (revalidado por PID + creation stamp). O kill so acontece se o
      # Host continuar sem responder depois do atraso. Se o PID sumiu ou foi
      # substituido no meio, nada e morto: o proximo ciclo ve o estado novo.
      Start-Sleep -Seconds $KillConfirmDelaySeconds
      $confirmPorts = @(Get-VerifiedEditionHostPorts -HostProcess $hostProcess)
      if ($confirmPorts.Count -eq 0) {
        Write-WatchdogLog 'host_probe_kill_aborted_pid_gone' ('pid=' + $hostProcess.ProcessId + '; PID sumiu ou foi substituido durante a confirmacao')
        exit 0
      }
      if ([bool](Test-EditionHostHttpCheap -Ports $confirmPorts)) {
        Write-WatchdogLog 'host_probe_transient_recovered_after_delay' ('pid=' + $hostProcess.ProcessId + '; Host respondeu na segunda rodada')
        exit 0
      }
      [void](Write-WatchdogLog 'host_probe_kill_confirmed' ('pid=' + $hostProcess.ProcessId + ' listeners=' + ($confirmPorts -join ',') + ' sem resposta apos ' + $KillConfirmDelaySeconds + 's; kill autorizado'))
    }
  }
  if ($ageSeconds -lt $GraceSeconds) {
    Write-WatchdogLog 'booting' ('pid=' + $hostProcess.ProcessId + ' idade=' + $ageSeconds + 's; ' + $healthReason)
    exit 0
  }
  if ($ports.Count -eq 0 -and -not $WhatIfOnly.IsPresent) {
    # Sem listener: confirma apos o atraso que o MESMO PID continua sem
    # listener antes de matar. Se o PID sumiu, nada e morto.
    Start-Sleep -Seconds $KillConfirmDelaySeconds
    $confirmPorts = @(Get-VerifiedEditionHostPorts -HostProcess $hostProcess)
    if ($confirmPorts.Count -gt 0) {
      if ([bool](Test-EditionHostHttpCheap -Ports $confirmPorts)) {
        Write-WatchdogLog 'host_probe_transient_recovered_after_delay' ('pid=' + $hostProcess.ProcessId + '; listener surgiu durante a confirmacao')
        exit 0
      }
      [void](Write-WatchdogLog 'host_probe_kill_confirmed' ('pid=' + $hostProcess.ProcessId + ' listeners=' + ($confirmPorts -join ',') + ' sem resposta apos ' + $KillConfirmDelaySeconds + 's; kill autorizado'))
    } else {
      $confirmProcess = @(Get-TrackedProcessMatches -Tracked @([pscustomobject]@{ processId = [int]$hostProcess.ProcessId; creationStamp = $hostProcess.CreationDate.ToUniversalTime().ToString('o') }))
      if ($confirmProcess.Count -eq 0) {
        Write-WatchdogLog 'host_probe_kill_aborted_pid_gone' ('pid=' + $hostProcess.ProcessId + '; PID sumiu durante a confirmacao')
        exit 0
      }
      [void](Write-WatchdogLog 'host_probe_kill_confirmed' ('pid=' + $hostProcess.ProcessId + ' sem listener apos ' + $KillConfirmDelaySeconds + 's; kill autorizado'))
    }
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
