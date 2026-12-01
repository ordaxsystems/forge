# Windows DEV launcher for the existing Forge Node Host and shared UI.
# Owner grants require native confirmation unless the Owner's own launcher passes
# -OwnerPreApproved; no path or manifest ever implies consent.
param(
  [ValidatePattern('^[a-z][a-z0-9-]{1,39}$')]
  [string]$Edition = 'acheguese',
  [string]$RepositoryRoot = '',
  [switch]$AuthorizeRepositoryRead,
  [switch]$ApproveRepositoryWrite,
  [switch]$ApproveRepositoryProcess,
  [switch]$RevokeRepositoryWrite,
  [switch]$RevokeRepositoryProcess,
  [switch]$NoHostStart,
  # Owner pre-approval: passing this switch from the Owner's own launcher IS the
  # consent for the READ/WRITE/PROCESS flags also passed, so the native Windows
  # Yes/No box is skipped. Host-side checks (Git root + origin identity, Task
  # scope, CAS, receipts) are unchanged. Never set by default.
  [switch]$OwnerPreApproved
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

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
$chromeExecutable = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
if (-not (Test-Path -LiteralPath $chromeExecutable -PathType Leaf)) {
  throw 'forge_edition_chromium_view_unavailable'
}
$expectedEditionArg = '--forge-edition=' + $Edition
$expectedProjectName = [string]$editionManifest.project.name
function Get-ForgeEditionHostProcesses {
  @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
    Where-Object {
      $line = [string]$_.CommandLine
      # Only the canonical product-root scripts/start-host.mjs entrypoint is owned here.
      $line -match '(?:^|[\s"])scripts[\\/]start-host\.mjs(?:[\s"]|$)' -and
      $line -match ('(?:^|[\s"])' + [regex]::Escape($expectedEditionArg) + '(?:[\s"]|$)') -and
      $line -match '(?:^|[\s"])--forge-owner-core-approved(?:[\s"]|$)'
    })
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
      $session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
      $headers = @{ Origin = $base; 'Content-Type' = 'application/json' }
      try {
        $boot = Invoke-WebRequest -Uri ($base + '/api/session') -Method Post -Headers $headers -Body '{}' -WebSession $session -UseBasicParsing -TimeoutSec 3
        if ($boot.StatusCode -ne 200) { continue }
        $projects = Invoke-RestMethod -Uri ($base + '/api/invoke') -Method Post -Headers $headers -Body '{"method":"orchestratorInvoke","args":["projects_list",{}]}' -WebSession $session -TimeoutSec 3
        if (@($projects.projects).Count -ne 1 -or
            $projects.projects[0].name -cne $expectedProjectName) { continue }
        $matched += $base
      } catch { continue }
    }
  }
  if ($matched.Count -gt 1) { throw 'forge_edition_multiple_host_candidates' }
  if ($matched.Count -eq 1) { return [string]$matched[0] }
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
    '--forge-owner-core', '--forge-owner-core-approved', $expectedEditionArg)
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
  if ($pending.Count -eq 0) {
    $started = Start-Process -FilePath $nodeExecutable -ArgumentList $argv -WorkingDirectory $productRoot -WindowStyle Hidden -PassThru
  }
  for ($attempt = 0; $attempt -lt 30 -and $null -eq $origin; $attempt++) {
    if ($null -ne $started -and $started.HasExited) {
      throw ('forge_edition_host_start_exited:' + $started.ExitCode)
    }
    Start-Sleep -Milliseconds 400
    $origin = Find-ForgeEditionHost
  }
}
if ($null -eq $origin) { throw 'forge_edition_host_start_unconfirmed' }

$profileRoot = Join-Path $env:LOCALAPPDATA ('OrdaX\Forge\editions\' +
  $editionManifest.profile.key + '\chrome-ui-profile')
[void](New-Item -ItemType Directory -Path $profileRoot -Force)
# A single Chrome app window is attached to the one edition Host.
# Reopening the desktop shortcut must focus this window, not spawn a second.
$expectedAppArg = '--app=' + $origin + '/'
$expectedProfileArg = '--user-data-dir=' + $profileRoot
# Match this edition's app identity even when the Host's ephemeral port
# changed after an update. Never close the ordinary user's Chrome profile.
$editionBrowsers = @(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" |
  Where-Object {
    $line = [string]$_.CommandLine
    $unquoted = $line.Replace('"', '')
    $unquoted.Contains('--app=http://127.0.0.1:') -and
      $unquoted.Contains($expectedProfileArg)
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
}
'@
  }
  $existingCommand = [string]$editionBrowsers[0].CommandLine
  if ($existingCommand.Replace('"', '').Contains($expectedAppArg)) {
    [void][ForgeEditionWindow]::ShowWindowAsync($existing.MainWindowHandle, 3)
    [void][ForgeEditionWindow]::SetForegroundWindow($existing.MainWindowHandle)
    Write-Output ('FORGE_EDITION_UI_REUSED=' + $origin)
    exit 0
  }
  # The same edition profile points at a retired Host port. Close only that
  # identified app window gracefully, and refuse to spawn on uncertain exit.
  if (-not $existing.CloseMainWindow()) {
    throw 'forge_edition_stale_ui_close_rejected'
  }
  # The dedicated Chrome process may keep flushing its profile after the
  # window closes. Wait on that exact process, not another launcher invocation.
  if (-not $existing.WaitForExit(30000)) {
    throw 'forge_edition_stale_ui_close_unconfirmed'
  }
  Write-Output 'FORGE_EDITION_STALE_UI_CLOSED=True'
}
$arguments = @('--app=' + $origin + '/',
  '--user-data-dir=' + $profileRoot, '--start-maximized', '--no-first-run')
[void](Start-Process -FilePath $chromeExecutable -ArgumentList $arguments -PassThru)
Write-Output ('FORGE_EDITION_UI_OPENED=' + $origin)
