# Uso: .\scripts\restart.ps1
# Reinicia el servidor: stop + start
$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
& (Join-Path $ScriptDir 'stop.ps1') | Out-Null
Start-Sleep -Milliseconds 500
& (Join-Path $ScriptDir 'start.ps1')
