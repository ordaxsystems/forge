# Windows DEV launcher for the existing Forge Node Host and shared UI.
# Never creates OAuth credentials, Owner consent or repository grants.
param(
  [ValidatePattern('^[a-z][a-z0-9-]{1,39}$')]
  [string]$Edition = 'acheguese',
  [string]$RepositoryRoot = '',
  [switch]$AuthorizeRepositoryRead,
  [switch]$NoHostStart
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
      $line -match '(?:^|[\s"])(?:[^"\s]*[\\/])?product[\\/]scripts[\\/]start-host\.mjs(?:[\s"]|$)' -and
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

$origin = Find-ForgeEditionHost
$pending = @(Get-ForgeEditionHostProcesses)
if ($AuthorizeRepositoryRead.IsPresent) {
  # Repository permissions are chosen by the native Windows Owner before the
  # dedicated Host starts. Never pass a browser/MCP path or infer consent.
  if ($null -ne $origin -or $pending.Count -gt 0) {
    throw 'forge_edition_owner_read_requires_host_stopped'
  }
  if ($NoHostStart.IsPresent) {
    throw 'forge_edition_owner_read_requires_host_start'
  }
  if ($RepositoryRoot -eq '') {
    Add-Type -AssemblyName System.Windows.Forms
    $picker = New-Object System.Windows.Forms.FolderBrowserDialog
    $picker.Description = 'Selecione o checkout local de ' + [string]$editionManifest.primaryRepository
    $picker.ShowNewFolderButton = $false
    $picker.SelectedPath = [Environment]::GetFolderPath([Environment+SpecialFolder]::MyDocuments)
    if ($picker.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) {
      Write-Output 'FORGE_EDITION_OWNER_READ_CANCELLED=True'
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
  $consent = [System.Windows.Forms.MessageBox]::Show(
    ('Autorizar somente leitura do checkout selecionado pelo Forge MCP?' +
      $lineBreak + $lineBreak +
      'Repositório: ' + $editionManifest.primaryRepository + $lineBreak +
      'Pasta: ' + $RepositoryRoot + $lineBreak + $lineBreak +
      'O Forge verificará a raiz Git e a origem antes de gravar o vínculo. ' +
      'Esta autorização não permite escrita nem execução de processos.'),
    'Consentimento Owner · Forge MCP',
    [System.Windows.Forms.MessageBoxButtons]::YesNo,
    [System.Windows.Forms.MessageBoxIcon]::Warning)
  if ($consent -ne [System.Windows.Forms.DialogResult]::Yes) {
    Write-Output 'FORGE_EDITION_OWNER_READ_CANCELLED=True'
    exit 0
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
  $forgeApps = (Resolve-Path (Join-Path $productRoot '..')).Path
  $argv = @('product/scripts/start-host.mjs',
    '--forge-owner-core', '--forge-owner-core-approved', $expectedEditionArg)
  if ($RepositoryRoot -ne '') {
    # Quote the selected path as one Windows argv item, including spaces.
    $argv += '--forge-edition-repository-root="' + $RepositoryRoot + '"'
  }
  if ($AuthorizeRepositoryRead.IsPresent) {
    $argv += '--forge-edition-repository-read-approve'
  }
  # A live process without a verified listener can be booting. Never spawn
  # another Core merely because its HTTP readiness check is not ready.
  $pending = @(Get-ForgeEditionHostProcesses)
  if ($pending.Count -gt 1) { throw 'forge_edition_multiple_host_candidates' }
  $started = $null
  if ($pending.Count -eq 0) {
    $started = Start-Process -FilePath $nodeExecutable -ArgumentList $argv -WorkingDirectory $forgeApps -WindowStyle Hidden -PassThru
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
