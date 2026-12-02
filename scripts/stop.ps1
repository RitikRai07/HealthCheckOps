# HealthCheckOps — Stop Containers & Laptop Telemetry Agent (Preserves Volumes & Unrelated Projects)
$pidFile = Join-Path $PSScriptRoot ".laptop-telemetry.pid"
if (Test-Path $pidFile) {
    $agentPid = (Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
    if ($agentPid) {
        Stop-Process -Id $agentPid -Force -ErrorAction SilentlyContinue
    }
    Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
}
docker compose stop
docker compose ps
