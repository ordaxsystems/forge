# Supervisor do servidor DEV (preview) da edicao, atraves do Forge.
#
# Nao sobe nem mata nada fora do Forge: apenas chama `forge-pen preview ensure`,
# que confirma o listener pela observacao de socket do proprio Forge e, quando
# necessario, pede ao Forge um processo novo.
#
# Existe porque um processo do Forge tem teto de 6 h: mesmo sem falha, a preview
# precisa ser relancada varias vezes por dia.
param(
  [Parameter(Mandatory = $true)]
  [ValidatePattern('^[a-z][a-z0-9-]{1,39}$')]
  [string]$Edition,
  [int]$Port = 5181,
  [ValidateRange(15, 300)]
  [int]$PenTimeoutSeconds = 120
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$pen = Join-Path $PSScriptRoot 'forge-pen.mjs'
if (-not (Test-Path -LiteralPath $pen -PathType Leaf)) { throw 'forge_preview_pen_missing' }

$logDir = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'GitHub\_forge-ops-logs'
[void](New-Item -ItemType Directory -Path $logDir -Force)
$logFile = Join-Path $logDir ('preview-' + $Edition + '-' + (Get-Date).ToString('yyyyMMdd') + '.log')
function Write-PreviewLog {
  param([string]$Detail)
  $line = (Get-Date).ToString('o') + ' ' + $Detail
  Add-Content -LiteralPath $logFile -Value $line -Encoding UTF8
  Write-Output $line
}

$nodeCommand = Get-Command node.exe -CommandType Application -ErrorAction Stop
# Identifica estas chamadas como manutencao do Forge: aparecem na atividade do
# Forge, nao na do projeto. Nao muda claim, permissao nem efeito.
$env:FORGE_PEN_CLIENT = 'forge-preview-supervisor'
$penArgs = @(
  $pen, '--edition', $Edition, 'preview', 'ensure', '--port', [string]$Port, '--',
  'node', 'node_modules\vite\bin\vite.js', '--port', [string]$Port, '--strictPort'
)

# forge-pen escreve diagnostico em stderr em situacoes normais (retry de HEAD,
# Host fechado). Com ErrorActionPreference=Stop, capturar stderr de um comando
# nativo vira erro terminante e mata o supervisor antes de registrar qualquer
# coisa: foi o que aconteceu as 23:29 de 01/12. Por isso a saida vai para arquivo.
$outFile = Join-Path $logDir ('pen-' + $Edition + '.out.txt')
$errFile = Join-Path $logDir ('pen-' + $Edition + '.err.txt')
$previous = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
$code = 1
try {
  $proc = Start-Process -FilePath $nodeCommand.Source -ArgumentList $penArgs -NoNewWindow -PassThru `
    -RedirectStandardOutput $outFile -RedirectStandardError $errFile
  if (-not $proc.WaitForExit($PenTimeoutSeconds * 1000)) {
    $penPid = $proc.Id
    $proc.Refresh()
    if (-not $proc.HasExited) {
      Write-PreviewLog ('pen_timeout pid=' + $penPid + ' seconds=' + $PenTimeoutSeconds)
      try {
        # forge-pen is only an RPC client; killing this helper never kills the
        # Host-owned Vite process or any user-owned application.
        Stop-Process -Id $penPid -Force -ErrorAction Stop
      } catch {
        Write-PreviewLog ('pen_timeout_stop_failed pid=' + $penPid)
      }
    }
    [void]$proc.WaitForExit(5000)
    $proc.Refresh()
    if ($proc.HasExited) {
      Write-PreviewLog ('pen_timeout_stopped pid=' + $penPid)
    } else {
      Write-PreviewLog ('pen_timeout_unconfirmed pid=' + $penPid)
    }
    exit 0
  }
  $code = $proc.ExitCode
} catch {
  Write-PreviewLog ('pen_falhou ' + ($_.Exception.Message -replace '\s+', ' '))
  exit 0
} finally {
  $ErrorActionPreference = $previous
}
$text = ''
foreach ($file in @($outFile, $errFile)) {
  if (Test-Path -LiteralPath $file) {
    $text += (Get-Content -LiteralPath $file -Raw -ErrorAction SilentlyContinue)
  }
}
$text = $text.Trim()

# Host fechado nao e falha do supervisor: o watchdog do Host cuida disso.
if ($text -match 'forge_pen_host_not_running') {
  Write-PreviewLog 'host_down (watchdog do Host e responsavel)'
  exit 0
}

$state = 'desconhecido'
foreach ($key in @('alive', 'started', 'starting', 'hung', 'absent')) {
  if ($text -match ('"preview":\s*"' + $key + '"')) { $state = $key; break }
}
Write-PreviewLog ($state + ' exit=' + $code + ' ' + ($text -replace '\s+', ' '))
exit 0
