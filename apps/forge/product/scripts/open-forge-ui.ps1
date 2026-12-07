$ErrorActionPreference='Stop'
$productRoot=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$repoRoot=(Resolve-Path (Join-Path $productRoot '..\..\..')).Path
$logsRoot=Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'GitHub\_forge-ops-logs'
[void](New-Item -ItemType Directory -Path $logsRoot -Force)
$stdoutPath=Join-Path $logsRoot 'host-startup-forge-main.out.txt'
$stderrPath=Join-Path $logsRoot 'host-startup-forge-main.err.txt'
$profileRoot=Join-Path $env:LOCALAPPDATA 'OrdaX\Forge\forge-core-ui'
[void](New-Item -ItemType Directory -Path $profileRoot -Force)
$node=(Get-Command node.exe -CommandType Application -ErrorAction Stop).Source
$chromeCandidates=@(
  (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
  (Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Google\Chrome\Application\chrome.exe'),
  (Join-Path $env:LOCALAPPDATA 'Google\Chrome\Application\chrome.exe')
)
$chrome=$chromeCandidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
$studioLauncher=Join-Path $PSScriptRoot 'launch-studio-window.ps1'
if(-not $chrome){throw 'forge_main_chrome_unavailable'}
function Get-CoreHostProcesses {
  @(Get-Process -Name node -ErrorAction SilentlyContinue | ForEach-Object {
    $p=Get-CimInstance Win32_Process -Filter ('ProcessId='+$_.Id) -ErrorAction SilentlyContinue
    if($null -eq $p){return}
    $line=[string]$p.CommandLine
    if($line -match 'scripts[\\/]+start-host\.mjs' -and
       $line -match '--forge-owner-core-approved' -and
       $line -notmatch '--forge-edition(?:=|\s)'){ $p }

  })
}
function Test-CoreHost([string]$origin){
  try{
    $page=Invoke-WebRequest -Uri ($origin+'/studio') -UseBasicParsing -TimeoutSec 3
    if($page.StatusCode -ne 200){return $false}
    $session=New-Object Microsoft.PowerShell.Commands.WebRequestSession
    $headers=@{Origin=$origin;'Content-Type'='application/json'}
    $boot=Invoke-WebRequest -Uri ($origin+'/api/session') -Method Post -Headers $headers -Body '{}' -WebSession $session -UseBasicParsing -TimeoutSec 3
    return $boot.StatusCode -eq 200
  }catch{return $false}
}
$hosts=@(Get-CoreHostProcesses)
if($hosts.Count -gt 1){throw 'forge_main_multiple_core_hosts'}
$hostProcess=$null
if($hosts.Count -eq 1){
  $hostProcess=$hosts[0]
}else{
  Remove-Item $stdoutPath,$stderrPath -Force -ErrorAction SilentlyContinue
  $hostProcess=Start-Process -FilePath $node -ArgumentList @('scripts/start-host.mjs','--forge-owner-core','--forge-owner-core-approved') -WorkingDirectory $productRoot -WindowStyle Hidden -RedirectStandardOutput $stdoutPath -RedirectStandardError $stderrPath -PassThru
}
$deadline=(Get-Date).AddSeconds(120)
$origin=$null
while((Get-Date) -lt $deadline){
  $live=Get-CimInstance Win32_Process -Filter ('ProcessId='+$hostProcess.ProcessId) -ErrorAction SilentlyContinue
  if($null -eq $live){break}
  $listeners=@(Get-NetTCPConnection -State Listen -OwningProcess $hostProcess.ProcessId -ErrorAction SilentlyContinue | Where-Object LocalAddress -eq '127.0.0.1')
  if($listeners.Count -lt 2){Start-Sleep -Seconds 2;continue}
  foreach($listener in $listeners){
    $candidate='http://127.0.0.1:'+$listener.LocalPort
    if(Test-CoreHost $candidate){$origin=$candidate;break}
  }
  if($origin){break}
  Start-Sleep -Seconds 2
}
if(-not $origin){throw 'forge_main_host_readiness_unconfirmed'}
$appUrl=$origin+'/studio'
$appArg='--app='+$appUrl
$profileArg='--user-data-dir='+$profileRoot
$chromeStdoutPath=Join-Path $logsRoot 'forge-studio-chrome.out.txt'
$chromeStderrPath=Join-Path $logsRoot 'forge-studio-chrome.err.txt'
$existing=@(Get-Process -Name chrome -ErrorAction SilentlyContinue | ForEach-Object {
  $p=Get-CimInstance Win32_Process -Filter ('ProcessId='+$_.Id) -ErrorAction SilentlyContinue
  if($null -ne $p -and ([string]$p.CommandLine).Contains($appArg) -and ([string]$p.CommandLine).Contains($profileArg)){$p}
})
if($existing.Count -gt 0){
  Write-Output ('FORGE_STUDIO_ALREADY_OPEN='+$appUrl)
}else{
  Remove-Item $chromeStdoutPath,$chromeStderrPath -Force -ErrorAction SilentlyContinue
  $powershell=(Get-Command powershell.exe -CommandType Application -ErrorAction Stop).Source
  $launcherArgs=@('-NoProfile','-ExecutionPolicy','Bypass','-File',('"'+$studioLauncher+'"'),'-AppUrl',('"'+$appUrl+'"'),'-ChromePath',('"'+$chrome+'"'),'-ProfileRoot',('"'+$profileRoot+'"'))
  [void](Start-Process -FilePath $powershell -ArgumentList $launcherArgs -WindowStyle Hidden -RedirectStandardOutput $chromeStdoutPath -RedirectStandardError $chromeStderrPath -PassThru)
  Write-Output ('FORGE_STUDIO_OPENING='+$appUrl)
}
