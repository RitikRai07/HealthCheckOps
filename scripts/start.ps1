# HealthCheckOps — Start Complete Dockerized Platform
$ErrorActionPreference = "Stop"

if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
    Write-Host "Created .env from .env.example" -ForegroundColor Cyan
}

Write-Host "Building and starting HealthCheckOps containers..." -ForegroundColor Green
docker compose up -d --build

$pidFile = Join-Path $PSScriptRoot ".laptop-telemetry.pid"
$laptopRunning = $false
if (Test-Path $pidFile) {
    $oldPid = (Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
    if ($oldPid -and (Get-Process -Id $oldPid -ErrorAction SilentlyContinue)) {
        $laptopRunning = $true
    }
}
if (-not $laptopRunning) {
    $agentScript = Join-Path $PSScriptRoot "laptop-telemetry.ps1"
    Start-Process powershell.exe -WindowStyle Hidden -ArgumentList "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", $agentScript
    Write-Host "Started Windows laptop live telemetry reporter." -ForegroundColor Green
}

Write-Host "`nContainer Status:" -ForegroundColor Cyan
docker compose ps

Write-Host "`nAccess URLs:" -ForegroundColor Yellow
Write-Host "  HealthCheckOps Website : http://localhost:5173"
Write-Host "  FastAPI Backend        : http://localhost:8000"
Write-Host "  API Documentation      : http://localhost:8000/docs"
Write-Host "  Nagios Dashboard       : http://localhost:8082"
Write-Host "  Apache Test Website    : http://localhost:8081"
