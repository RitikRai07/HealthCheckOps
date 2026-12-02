@echo off
cd /d "%~dp0"
echo Stopping HealthCheckOps (preserving volumes)...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\stop.ps1"
