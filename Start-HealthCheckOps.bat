@echo off
cd /d "%~dp0"
echo Starting HealthCheckOps (Docker containers + 1s Live Laptop Telemetry)...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start.ps1"
start "" "http://localhost:5173/dashboard/monitoring"
