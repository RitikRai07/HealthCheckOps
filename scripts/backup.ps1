# HealthCheckOps — Backup Persistent Docker Volumes
$ErrorActionPreference = "Stop"
$stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backupDir = Join-Path (Get-Location) "backups\$stamp"
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null

$volumes = @(
    @{ Vol = "devops_sqlite_data"; File = "sqlite_data.tar.gz" },
    @{ Vol = "devops_nagios_config"; File = "nagios_config.tar.gz" },
    @{ Vol = "devops_nagios_logs"; File = "nagios_logs.tar.gz" },
    @{ Vol = "devops_puppet_ssl"; File = "puppet_ssl.tar.gz" },
    @{ Vol = "devops_puppet_code"; File = "puppet_code.tar.gz" },
    @{ Vol = "devops_recovery_logs"; File = "recovery_logs.tar.gz" },
    @{ Vol = "devops_terraform_state"; File = "terraform_state.tar.gz" }
)

foreach ($item in $volumes) {
    $exists = docker volume ls --format "{{.Name}}" | Where-Object { $_ -eq $item.Vol }
    if ($exists) {
        Write-Host "Backing up $($item.Vol) -> backups\$stamp\$($item.File)" -ForegroundColor Cyan
        docker run --rm -v "$($item.Vol):/source:ro" -v "${backupDir}:/backup" alpine:3.20 tar czf "/backup/$($item.File)" -C /source .
    } else {
        Write-Host "Skipping $($item.Vol) (not created yet)" -ForegroundColor DarkGray
    }
}
Write-Host "Backup complete: $backupDir" -ForegroundColor Green
