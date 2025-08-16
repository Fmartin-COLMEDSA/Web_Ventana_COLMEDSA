# Uso: .\scripts\start.ps1
# Arranca Uvicorn en 127.0.0.1:8004 (modo normal)
$ErrorActionPreference = 'Stop'

$ProjectRoot = (Get-Item $PSScriptRoot).Parent.FullName
$Py = Join-Path $ProjectRoot ".venv\Scripts\python.exe"
$HostIP = "127.0.0.1"
$Port = 8004

if (-not (Test-Path $Py)) { throw "No se encontró el intérprete en .venv. Instala dependencias y crea el venv." }

Write-Host "Iniciando Uvicorn en http://${HostIP}:${Port} ..." -ForegroundColor Green
Start-Process -FilePath $Py -ArgumentList @("-m","uvicorn","app.main:app","--host",$HostIP,"--port",$Port,"--log-level","info") -WorkingDirectory $ProjectRoot
