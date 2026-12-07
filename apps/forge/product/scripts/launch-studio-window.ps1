param(
  [Parameter(Mandatory)][string]$AppUrl,
  [Parameter(Mandatory)][string]$ChromePath,
  [Parameter(Mandatory)][string]$ProfileRoot
)
$ErrorActionPreference='Stop'
if($AppUrl -notmatch '^http://127\.0\.0\.1:\d+/studio$'){throw 'forge_studio_url_rejected'}
if(-not(Test-Path -LiteralPath $ChromePath)){throw 'forge_studio_chrome_unavailable'}
[void](New-Item -ItemType Directory -Path $ProfileRoot -Force)
$appArg='--app='+$AppUrl
$profileArg='--user-data-dir='+$ProfileRoot
$existing=@(Get-Process -Name chrome -ErrorAction SilentlyContinue | ForEach-Object {
  $p=Get-CimInstance Win32_Process -Filter ('ProcessId='+$_.Id) -ErrorAction SilentlyContinue
  if($null -ne $p -and ([string]$p.CommandLine).Contains($appArg) -and ([string]$p.CommandLine).Contains($profileArg)){$p}
})
if($existing.Count -gt 0){
  Write-Output ('FORGE_STUDIO_ALREADY_OPEN='+$AppUrl)
  exit 0
}
[void](Start-Process -FilePath $ChromePath -ArgumentList @($appArg,$profileArg,'--start-maximized','--no-first-run') -PassThru)
Write-Output ('FORGE_STUDIO_OPENED='+$AppUrl)
