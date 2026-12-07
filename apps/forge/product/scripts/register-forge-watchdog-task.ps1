# Registra a Tarefa Agendada do watchdog da edicao Forge.
# Idempotente: reescreve a tarefa se ela ja existir.
# Para desativar:  Unregister-ScheduledTask -TaskName 'ForgeEditionWatchdog-acheguese' -Confirm:$false
param(
  [Parameter(Mandatory = $true)]
  [ValidatePattern('^[a-z][a-z0-9-]{1,39}$')]
  [string]$Edition,
  [Parameter(Mandatory = $true)]
  [string]$RepositoryRoot,
  [int]$IntervalMinutes = 5
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$watchdog = Join-Path $PSScriptRoot 'forge-edition-watchdog.ps1'
if (-not (Test-Path -LiteralPath $watchdog -PathType Leaf)) { throw 'forge_watchdog_script_missing' }

$taskName = 'ForgeEditionWatchdog-' + $Edition
$argumentList = '-NoLogo -NoProfile -ExecutionPolicy Bypass -File "' + $watchdog +
  '" -Edition ' + $Edition + ' -RepositoryRoot "' + $RepositoryRoot + '"'

$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $argumentList
$logonTrigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$repeatTrigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) `
  -RepetitionInterval (New-TimeSpan -Minutes $IntervalMinutes)
$principal = New-ScheduledTaskPrincipal -UserId ($env:USERDOMAIN + '\' + $env:USERNAME) -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 10)

if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
  Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
}
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger @($logonTrigger, $repeatTrigger) `
  -Principal $principal -Settings $settings `
  -Description 'Mantem o Host da edicao Forge vivo. Nao foca a janela quando o Host ja esta rodando.' | Out-Null

$registered = Get-ScheduledTask -TaskName $taskName
'registrada: ' + $registered.TaskName + ' estado=' + $registered.State
'acao: powershell.exe ' + $argumentList
'gatilhos: logon + a cada ' + $IntervalMinutes + ' min'
