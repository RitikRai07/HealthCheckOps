# HealthCheckOps — Windows DevOps CLI Installer (Run only with user approval)
# Installs AWS CLI v2 and HashiCorp Terraform on Windows using winget.

Write-Host "Checking winget availability..." -ForegroundColor Cyan
if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    Write-Error "winget is not installed. Install App Installer from Microsoft Store or install tools manually."
    exit 1
}

Write-Host "`n[1/2] Installing AWS CLI v2..." -ForegroundColor Yellow
winget install --id Amazon.AWSCLI -e --accept-package-agreements --accept-source-agreements

Write-Host "`n[2/2] Installing HashiCorp Terraform..." -ForegroundColor Yellow
winget install --id Hashicorp.Terraform -e --accept-package-agreements --accept-source-agreements

Write-Host "`nDone! Restart your PowerShell terminal and verify with: aws --version; terraform -version" -ForegroundColor Green
