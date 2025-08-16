# Uso: .\scripts\dev.ps1
# Modo desarrollo: inicia uvicorn con --reload (en Windows puede ser menos estable)
$ErrorActionPreference = 'Stop'

$ProjectRoot = (Get-Item $PSScriptRoot).Parent.FullName
$Py = Join-Path $ProjectRoot ".venv\Scripts\python.exe"
$HostIP = "127.0.0.1"
$Port = 8004

if (-not (Test-Path $Py)) { throw "No se encontró el intérprete en .venv. Instala dependencias y crea el venv." }

# Forzar polling del watcher (más estable en Windows)
$env:WATCHFILES_FORCE_POLLING = '1'

# Asegurar directorio de trabajo en la raíz del proyecto
Set-Location $ProjectRoot

Write-Output "Iniciando Uvicorn (dev) en http://${HostIP}:${Port} ..."
& $Py -m uvicorn app.main:app --host $HostIP --port $Port --reload --log-level debug
