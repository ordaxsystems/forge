# Registra a Tarefa Agendada do supervisor de preview da edicao.
# Idempotente. Para desativar:
#   Unregister-ScheduledTask -TaskName 'ForgePreviewSupervisor-acheguese' -Confirm:$false
param(
  [Parameter(Mandatory = $true)]
  [ValidatePattern('^[a-z][a-z0-9-]{1,39}$')]
  [string]$Edition,
  [int]$Port = 5181,
  [int]$IntervalMinutes = 5
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$supervisor = Join-Path $PSScriptRoot 'forge-preview-supervisor.ps1'
if (-not (Test-Path -LiteralPath $supervisor -PathType Leaf)) { throw 'forge_preview_supervisor_missing' }

$taskName = 'ForgePreviewSupervisor-' + $Edition
$argumentList = '-NoLogo -NoProfile -ExecutionPolicy Bypass -File "' + $supervisor +
  '" -Edition ' + $Edition + ' -Port ' + $Port

$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $argumentList
# Dois minutos depois do logon: o Host precisa estar de pe antes.
$logonTrigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$logonTrigger.Delay = 'PT2M'
$repeatTrigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) `
  -RepetitionInterval (New-TimeSpan -Minutes $IntervalMinutes)
$principal = New-ScheduledTaskPrincipal -UserId ($env:USERDOMAIN + '\' + $env:USERNAME) -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 10)

if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
  Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
}
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger @($logonTrigger, $repeatTrigger) `
  -Principal $principal -Settings $settings `
  -Description 'Mantem o servidor DEV da edicao vivo atraves do Forge (processo do Forge expira em 6 h).' | Out-Null

$registered = Get-ScheduledTask -TaskName $taskName
'registrada: ' + $registered.TaskName + ' estado=' + $registered.State
'acao: powershell.exe ' + $argumentList
'gatilhos: logon+2min e a cada ' + $IntervalMinutes + ' min'
