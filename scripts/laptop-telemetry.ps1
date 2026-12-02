# HealthCheckOps — Zero-Install 1-Second Windows Laptop + Task Manager + Docker Telemetry Reporter
# Uses only built-in Windows .NET, PowerShell, and Docker CLI on host (no Docker socket mounted in containers).
param(
    [switch]$Once,
    [int]$IntervalSeconds = 1,
    [int]$SpeedProbeIntervalSeconds = 10,
    [int]$DockerProbeIntervalSeconds = 5,
    [string]$IngestUrl = "http://127.0.0.1:8000/api/integrations/host/ingest"
)

$ErrorActionPreference = "SilentlyContinue"
Add-Type -AssemblyName Microsoft.VisualBasic
Add-Type -AssemblyName System.Net.Http
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class WinHostMetrics {
    [DllImport("kernel32.dll", SetLastError = true)]
    public static extern bool GetSystemTimes(out long idle, out long kernel, out long user);
    [DllImport("kernel32.dll")]
    public static extern ulong GetTickCount64();
}
"@

$repoRoot = Split-Path -Parent $PSScriptRoot
$pidFile = Join-Path $PSScriptRoot ".laptop-telemetry.pid"
$agentKey = if ($env:HEALTHCHECKOPS_AGENT_KEY) { $env:HEALTHCHECKOPS_AGENT_KEY } else { "hcops-agent-shared-key" }
$envFile = Join-Path $repoRoot ".env"
if (Test-Path $envFile) {
    foreach ($line in Get-Content $envFile) {
        if ($line -match '^HEALTHCHECKOPS_AGENT_KEY=(.+)$') {
            $agentKey = $Matches[1].Trim()
        }
    }
}

if (-not $Once) {
    Set-Content -Path $pidFile -Value $PID -Encoding ASCII
}

function Get-ActivePhysicalNics {
    return [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() |
        Where-Object {
            $_.OperationalStatus -eq 'Up' -and
            $_.NetworkInterfaceType -ne 'Loopback' -and
            $_.Name -notmatch 'vEthernet'
        }
}

function Get-NetSnapshot {
    $rx = 0L; $tx = 0L; $linkMbps = 0.0; $adapterName = ""
    foreach ($nic in (Get-ActivePhysicalNics)) {
        $st = $nic.GetIPv4Statistics()
        $rx += $st.BytesReceived
        $tx += $st.BytesSent
        if ($nic.Speed -gt 0 -and ($nic.Speed / 1000000.0) -gt $linkMbps) {
            $linkMbps = [math]::Round($nic.Speed / 1000000.0, 0)
            $adapterName = $nic.Name
        }
    }
    return @{ rx = $rx; tx = $tx; linkMbps = $linkMbps; adapter = $adapterName }
}

function Get-PrimaryIp {
    foreach ($nic in (Get-ActivePhysicalNics)) {
        foreach ($ua in $nic.GetIPProperties().UnicastAddresses) {
            if ($ua.Address.AddressFamily -eq 'InterNetwork') {
                return $ua.Address.IPAddressToString
            }
        }
    }
    return "127.0.0.1"
}

function Get-TopTaskManagerProcesses {
    $all = Get-Process
    $cnt = $all.Count
    $top = $all | Sort-Object WorkingSet64 -Descending | Select-Object -First 8 | ForEach-Object {
        @{
            pid    = [int]$_.Id
            name   = [string]$_.ProcessName
            mem_mb = [math]::Round($_.WorkingSet64 / 1MB, 1)
            cpu_s  = [math]::Round($(if ($null -ne $_.CPU) { $_.CPU } else { 0 }), 1)
            threads = [int]$_.Threads.Count
        }
    }
    return @{ count = $cnt; top = @($top) }
}

$dockerScriptBlock = {
    $psLines = docker ps -a --format "{{.Names}}|{{.Image}}|{{.Status}}|{{.Ports}}" 2>$null
    $statLines = docker stats --no-stream --format "{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}|{{.MemPerc}}|{{.NetIO}}|{{.PIDs}}" 2>$null
    $statsMap = @{}
    foreach ($line in $statLines) {
        $parts = $line -split '\|'
        if ($parts.Length -ge 6) {
            $statsMap[$parts[0]] = @{
                cpu_pct   = $parts[1]
                mem_usage = $parts[2]
                mem_pct   = $parts[3]
                net_io    = $parts[4]
                pids      = $parts[5]
            }
        }
    }
    $list = @()
    foreach ($line in $psLines) {
        $parts = $line -split '\|', 4
        if ($parts.Length -ge 3) {
            $name = $parts[0]
            $st = $statsMap[$name]
            $list += @{
                name      = $name
                image     = $parts[1]
                status    = $parts[2]
                ports     = $(if ($parts.Length -ge 4) { $parts[3] } else { "" })
                running   = ($parts[2] -match '^Up')
                cpu_pct   = $(if ($st) { $st.cpu_pct } else { "0.00%" })
                mem_usage = $(if ($st) { $st.mem_usage } else { "0B / 0B" })
                mem_pct   = $(if ($st) { $st.mem_pct } else { "0.00%" })
                net_io    = $(if ($st) { $st.net_io } else { "0B / 0B" })
                pids      = $(if ($st) { $st.pids } else { "0" })
            }
        }
    }
    return @($list)
}

$osVer = [Environment]::OSVersion.Version
$osLabel = if ($osVer.Build -ge 22000) { "Windows 11 (Build $($osVer.Build))" } else { "Windows 10 (Build $($osVer.Build))" }
$cores = [Environment]::ProcessorCount
$hostname = $env:COMPUTERNAME
$ci = New-Object Microsoft.VisualBasic.Devices.ComputerInfo

$httpClient = New-Object System.Net.Http.HttpClient
$httpClient.Timeout = [TimeSpan]::FromSeconds(4)
$ingestClient = New-Object System.Net.Http.HttpClient
$ingestClient.Timeout = [TimeSpan]::FromSeconds(2)
$ingestClient.DefaultRequestHeaders.Add("X-HealthCheckOps-Agent-Key", $agentKey)

$speedTestDlMbps = 0.0
$speedTestLatencyMs = 0.0
$speedTestUpdatedAt = ""
$speedTestSource = "pending"
$speedTask = $null
$speedTaskStart = [DateTime]::MinValue
$lastSpeedProbeStart = [DateTime]::MinValue

$containersList = @()
$dockerPs = $null
$dockerHandle = $null
$lastDockerProbeStart = [DateTime]::MinValue

$idle1 = 0L; $kern1 = 0L; $user1 = 0L
[WinHostMetrics]::GetSystemTimes([ref]$idle1, [ref]$kern1, [ref]$user1) | Out-Null
$net1 = Get-NetSnapshot
$prevTime = [DateTime]::UtcNow

if ($Once) {
    $containersList = & $dockerScriptBlock
    try {
        $sw = [System.Diagnostics.Stopwatch]::StartNew()
        $bytes = $httpClient.GetByteArrayAsync("https://speed.cloudflare.com/__down?bytes=150000").GetAwaiter().GetResult()
        $sw.Stop()
        $speedTestDlMbps = [math]::Round(($bytes.Length * 8.0) / ($sw.Elapsed.TotalSeconds * 1000000.0), 2)
        $speedTestLatencyMs = [math]::Round($sw.Elapsed.TotalMilliseconds, 0)
        $speedTestUpdatedAt = (Get-Date).ToString("HH:mm:ss")
        $speedTestSource = "internet"
    } catch {
        $speedTestSource = "local"
    }
    Start-Sleep -Milliseconds 400
}

while ($true) {
    $tickStart = [DateTime]::UtcNow

    if ($null -ne $speedTask -and $speedTask.IsCompleted) {
        if (-not $speedTask.IsFaulted -and -not $speedTask.IsCanceled) {
            try {
                $dlBytes = $speedTask.Result
                $elapsedSec = [math]::Max(0.05, ([DateTime]::UtcNow - $speedTaskStart).TotalSeconds)
                $speedTestDlMbps = [math]::Round(($dlBytes.Length * 8.0) / ($elapsedSec * 1000000.0), 2)
                $speedTestLatencyMs = [math]::Round($elapsedSec * 1000.0, 0)
                $speedTestUpdatedAt = (Get-Date).ToString("HH:mm:ss")
                $speedTestSource = "internet"
            } catch {}
        } else {
            $speedTestUpdatedAt = (Get-Date).ToString("HH:mm:ss")
            $speedTestSource = "offline"
        }
        $speedTask.Dispose()
        $speedTask = $null
    }

    if (-not $Once -and $null -eq $speedTask -and (([DateTime]::UtcNow - $lastSpeedProbeStart).TotalSeconds -ge $SpeedProbeIntervalSeconds)) {
        $lastSpeedProbeStart = [DateTime]::UtcNow
        $speedTaskStart = [DateTime]::UtcNow
        try {
            $speedTask = $httpClient.GetByteArrayAsync("https://speed.cloudflare.com/__down?bytes=150000")
        } catch {
            $speedTask = $null
        }
    }

    if ($null -ne $dockerHandle -and $dockerHandle.IsCompleted) {
        try {
            $resList = $dockerPs.EndInvoke($dockerHandle)
            if ($resList -and $resList.Count -gt 0) {
                $containersList = @($resList)
            }
        } catch {}
        $dockerPs.Dispose()
        $dockerPs = $null
        $dockerHandle = $null
    }

    if (-not $Once -and $null -eq $dockerHandle -and (([DateTime]::UtcNow - $lastDockerProbeStart).TotalSeconds -ge $DockerProbeIntervalSeconds)) {
        $lastDockerProbeStart = [DateTime]::UtcNow
        try {
            $dockerPs = [powershell]::Create().AddScript($dockerScriptBlock)
            $dockerHandle = $dockerPs.BeginInvoke()
        } catch {
            $dockerPs = $null
            $dockerHandle = $null
        }
    }

    $nowUtc = [DateTime]::UtcNow
    $dtSec = [math]::Max(0.2, ($nowUtc - $prevTime).TotalSeconds)

    $idle2 = 0L; $kern2 = 0L; $user2 = 0L
    [WinHostMetrics]::GetSystemTimes([ref]$idle2, [ref]$kern2, [ref]$user2) | Out-Null
    $net2 = Get-NetSnapshot

    $tot = ($kern2 - $kern1) + ($user2 - $user1)
    $busy = $tot - ($idle2 - $idle1)
    $cpuPct = if ($tot -gt 0) { [math]::Round([math]::Max(0.0, [math]::Min(100.0, ($busy / $tot) * 100.0)), 1) } else { 0.0 }

    $netInMbps = [math]::Round(([math]::Max(0L, $net2.rx - $net1.rx) * 8.0) / ($dtSec * 1000000.0), 2)
    $netOutMbps = [math]::Round(([math]::Max(0L, $net2.tx - $net1.tx) * 8.0) / ($dtSec * 1000000.0), 2)

    $idle1 = $idle2; $kern1 = $kern2; $user1 = $user2
    $net1 = $net2; $prevTime = $nowUtc

    $ramTotalGb = [math]::Round($ci.TotalPhysicalMemory / 1GB, 2)
    $ramAvailGb = [math]::Round($ci.AvailablePhysicalMemory / 1GB, 2)
    $ramUsedGb = [math]::Round([math]::Max(0.0, $ramTotalGb - $ramAvailGb), 2)

    $drives = [System.IO.DriveInfo]::GetDrives() | Where-Object { $_.DriveType -eq 'Fixed' -and $_.IsReady }
    $diskTotalGb = 0.0
    $diskUsedGb = 0.0
    $driveParts = @()
    foreach ($d in $drives) {
        $dTot = [math]::Round($d.TotalSize / 1GB, 1)
        $dUsed = [math]::Round(($d.TotalSize - $d.AvailableFreeSpace) / 1GB, 1)
        $dPct = if ($dTot -gt 0) { [math]::Round(($dUsed / $dTot) * 100.0, 0) } else { 0 }
        $diskTotalGb += $dTot
        $diskUsedGb += $dUsed
        $driveParts += "$($d.Name.TrimEnd('\')) $dUsed/$dTot GB ($dPct%)"
    }

    $httpMs = 0.0
    try {
        $sw = [System.Diagnostics.Stopwatch]::StartNew()
        $null = $ingestClient.GetAsync("http://127.0.0.1:8081/healthz").GetAwaiter().GetResult()
        $sw.Stop()
        $httpMs = [math]::Round($sw.Elapsed.TotalMilliseconds, 1)
    } catch {
        $httpMs = 0.0
    }

    $uptimeSec = [int]([WinHostMetrics]::GetTickCount64() / 1000)
    $procInfo = Get-TopTaskManagerProcesses

    $payloadObj = @{
        hostname             = $hostname
        display_name         = "$hostname (Windows Laptop)"
        os                   = $osLabel
        role                 = "Physical Windows Laptop"
        ip_address           = (Get-PrimaryIp)
        cpu_pct              = $cpuPct
        cpu_cores            = $cores
        ram_used_gb          = $ramUsedGb
        ram_total_gb         = $ramTotalGb
        disk_used_gb         = [math]::Round($diskUsedGb, 2)
        disk_total_gb        = [math]::Round($diskTotalGb, 2)
        disk_details         = ($driveParts -join " | ")
        network_in_mbps      = $netInMbps
        network_out_mbps     = $netOutMbps
        http_response_ms     = $httpMs
        uptime_seconds       = $uptimeSec
        load_avg             = "$cpuPct% • $cores cores • $($procInfo.count) procs"
        speedtest_dl_mbps    = $speedTestDlMbps
        speedtest_latency_ms = $speedTestLatencyMs
        link_speed_mbps      = $net2.linkMbps
        adapter_name         = $net2.adapter
        speedtest_updated_at = $speedTestUpdatedAt
        speedtest_source     = $speedTestSource
        process_count        = $procInfo.count
        top_processes        = $procInfo.top
        containers           = $containersList
        per_core             = @()
    }
    $payload = $payloadObj | ConvertTo-Json -Depth 5 -Compress

    try {
        $content = New-Object System.Net.Http.StringContent($payload, [System.Text.Encoding]::UTF8, "application/json")
        $resp = $ingestClient.PostAsync($IngestUrl, $content).GetAwaiter().GetResult()
        $content.Dispose()
        if ($Once) {
            if ($resp.IsSuccessStatusCode) {
                Write-Host "INGESTED $($hostname): CPU=$($cpuPct)% RAM=$($ramUsedGb)/$($ramTotalGb)GB PROCS=$($procInfo.count) CONTAINERS=$($containersList.Count) SPEED=$($speedTestDlMbps)Mbps"
            } else {
                Write-Host "INGEST HTTP $($resp.StatusCode)"
                exit 1
            }
        }
        $resp.Dispose()
    } catch {
        if ($Once) {
            Write-Host "INGEST FAILED: $($_.Exception.Message)"
            exit 1
        }
    }

    if ($Once) {
        break
    }

    $elapsedMs = ([DateTime]::UtcNow - $tickStart).TotalMilliseconds
    $sleepMs = [math]::Max(150, [int](($IntervalSeconds * 1000) - $elapsedMs))
    Start-Sleep -Milliseconds $sleepMs
}
