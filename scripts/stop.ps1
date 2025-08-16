# Uso: .\scripts\stop.ps1 [-Port 8004]
# Detiene el proceso que usa el puerto indicado (por defecto 8004)
param(
  [int]$Port = 8004
)

$ErrorActionPreference = 'Stop'

function Kill-PortProcess([int]$p){
  $killed = $false
  $conns = Get-NetTCPConnection -LocalPort $p -ErrorAction SilentlyContinue
  if ($conns) {
    $pids = $conns | Select-Object -ExpandProperty OwningProcess -Unique
    foreach ($procId in $pids) {
      try {
        Stop-Process -Id $procId -Force -ErrorAction Stop
        Write-Host "Killed PID ${procId} on port $p" -ForegroundColor Yellow
        $killed = $true
      } catch {
        Write-Warning "No se pudo terminar PID ${procId}: $_"
      }
    }
  }
  if (-not $killed) { Write-Host "No process on port $p" -ForegroundColor Cyan }
}

Kill-PortProcess -p $Port
