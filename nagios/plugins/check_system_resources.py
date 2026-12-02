#!/usr/bin/env python3
"""Custom Nagios Plugin: check_system_resources.py

Reads CPU %, RAM %, Disk /, Uptime, and Network RX/TX availability on Linux
(with safe fallback on non-Linux hosts for local plugin testing).
Outputs Nagios status + perfdata for HealthCheckOps ingestion.
"""

import argparse
import os
import shutil
import sys
import time


def read_cpu_and_net() -> tuple[float, bool, int, int, float, float]:
    def _sample_cpu():
        if not os.path.exists("/proc/stat"):
            return 0, 0
        with open("/proc/stat", "r", encoding="utf-8") as f:
            parts = f.readline().split()[1:]
        nums = [int(x) for x in parts]
        idle = nums[3] + (nums[4] if len(nums) > 4 else 0)
        return sum(nums), idle

    def _sample_net():
        if not os.path.exists("/proc/net/dev"):
            return 0, 0
        rx_total, tx_total = 0, 0
        with open("/proc/net/dev", "r", encoding="utf-8") as f:
            for line in f.readlines()[2:]:
                iface, data = line.split(":", 1)
                if iface.strip() == "lo":
                    continue
                cols = data.split()
                rx_total += int(cols[0])
                tx_total += int(cols[8])
        return rx_total, tx_total

    if not os.path.exists("/proc/stat"):
        return 12.0, True, 0, 0, 0.0, 0.0

    t1, i1 = _sample_cpu()
    rx1, tx1 = _sample_net()
    interval = 0.25
    time.sleep(interval)
    t2, i2 = _sample_cpu()
    rx2, tx2 = _sample_net()

    dt = max(1, t2 - t1)
    di = max(0, i2 - i1)
    cpu_pct = round((1.0 - (di / dt)) * 100.0, 1)
    net_in_mbps = round(max(0, rx2 - rx1) * 8.0 / (interval * 1_000_000.0), 2)
    net_out_mbps = round(max(0, tx2 - tx1) * 8.0 / (interval * 1_000_000.0), 2)
    return cpu_pct, (rx2 + tx2) > 0, rx2, tx2, net_in_mbps, net_out_mbps


def read_mem_pct() -> tuple[float, float, float]:
    if not os.path.exists("/proc/meminfo"):
        return 35.0, 2.8, 8.0
    info = {}
    with open("/proc/meminfo", "r", encoding="utf-8") as f:
        for line in f:
            k, v = line.split(":", 1)
            info[k.strip()] = int(v.strip().split()[0])
    total_kb = info.get("MemTotal", 1)
    avail_kb = info.get("MemAvailable", info.get("MemFree", 0))
    used_kb = max(0, total_kb - avail_kb)
    total_gb = round(total_kb / (1024 * 1024), 2)
    used_gb = round(used_kb / (1024 * 1024), 2)
    pct = round((used_kb / total_kb) * 100.0, 1)
    return pct, used_gb, total_gb


def read_uptime_sec() -> int:
    if not os.path.exists("/proc/uptime"):
        return 3600
    with open("/proc/uptime", "r", encoding="utf-8") as f:
        return int(float(f.read().split()[0]))


def main():
    parser = argparse.ArgumentParser(description="HealthCheckOps system resources Nagios plugin")
    parser.add_argument("-w", "--warning", default="75,80,80", help="Warning thresholds cpu,ram,disk")
    parser.add_argument("-c", "--critical", default="90,92,90", help="Critical thresholds cpu,ram,disk")
    parser.add_argument("-d", "--disk-path", default="/", help="Filesystem path to check")
    args = parser.parse_args()

    w_cpu, w_ram, w_disk = [float(x) for x in args.warning.split(",")]
    c_cpu, c_ram, c_disk = [float(x) for x in args.critical.split(",")]

    cpu_pct, net_ok, rx_bytes, tx_bytes, net_in_mbps, net_out_mbps = read_cpu_and_net()
    ram_pct, ram_used_gb, ram_total_gb = read_mem_pct()
    disk = shutil.disk_usage(args.disk_path if os.path.exists(args.disk_path) else ".")
    disk_used_gb = round(disk.used / (1024 ** 3), 2)
    disk_total_gb = round(disk.total / (1024 ** 3), 2)
    disk_pct = round((disk.used / disk.total) * 100.0, 1)
    uptime_s = read_uptime_sec()

    state = 0
    label = "OK"
    if cpu_pct >= c_cpu or ram_pct >= c_ram or disk_pct >= c_disk or not net_ok:
        state = 2
        label = "CRITICAL"
    elif cpu_pct >= w_cpu or ram_pct >= w_ram or disk_pct >= w_disk:
        state = 1
        label = "WARNING"

    perf = (
        f"cpu={cpu_pct}%;{w_cpu};{c_cpu};0;100 "
        f"ram={ram_pct}%;{w_ram};{c_ram};0;100 "
        f"ram_used_gb={ram_used_gb}GB ram_total_gb={ram_total_gb}GB "
        f"disk={disk_pct}%;{w_disk};{c_disk};0;100 "
        f"disk_used_gb={disk_used_gb}GB disk_total_gb={disk_total_gb}GB "
        f"net_in={net_in_mbps}Mbps net_out={net_out_mbps}Mbps "
        f"uptime_s={uptime_s}s net_rx={rx_bytes}B net_tx={tx_bytes}B"
    )
    print(
        f"RESOURCES {label}: CPU={cpu_pct}%, RAM={ram_pct}% ({ram_used_gb}/{ram_total_gb}GB), "
        f"Disk={disk_pct}%, Uptime={uptime_s}s, Net={'UP' if net_ok else 'DOWN'} | {perf}"
    )
    sys.exit(state)


if __name__ == "__main__":
    main()
