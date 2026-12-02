# HealthCheckOps — Check Container & Endpoint Health
Write-Host "=== Docker Compose Services ===" -ForegroundColor Cyan
docker compose ps

$endpoints = @(
    @{ Name = "Frontend UI"; Url = "http://127.0.0.1:5173/" },
    @{ Name = "Backend API"; Url = "http://127.0.0.1:8000/api/health" },
    @{ Name = "Nagios Core"; Url = "http://127.0.0.1:8082/nagios4/" },
    @{ Name = "Managed Apache"; Url = "http://127.0.0.1:8081/healthz" }
)

Write-Host "`n=== HTTP Endpoint Probes ===" -ForegroundColor Cyan
foreach ($ep in $endpoints) {
    try {
        $resp = Invoke-WebRequest -Uri $ep.Url -UseBasicParsing -TimeoutSec 5
        Write-Host ("  [OK {0}] {1} ({2})" -f $resp.StatusCode, $ep.Name, $ep.Url) -ForegroundColor Green
    } catch {
        Write-Host ("  [FAIL] {0} ({1}): {2}" -f $ep.Name, $ep.Url, $_.Exception.Message) -ForegroundColor Red
    }
}
