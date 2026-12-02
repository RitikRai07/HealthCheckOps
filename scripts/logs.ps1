# HealthCheckOps — Stream Container Logs
param(
    [string]$Service = ""
)
if ($Service) {
    docker compose logs -f $Service
} else {
    docker compose logs -f
}
