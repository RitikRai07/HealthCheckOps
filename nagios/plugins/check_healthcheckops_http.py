#!/usr/bin/env python3
"""Custom Nagios Plugin: check_healthcheckops_http.py

Checks HTTP status, /healthz JSON health payload, and response time (ms).
Exit codes: 0=OK, 1=WARNING, 2=CRITICAL, 3=UNKNOWN
"""

import argparse
import json
import sys
import time
import urllib.error
import urllib.request


def check_http(host: str, port: int, path: str, warn_ms: float, crit_ms: float, timeout: float):
    url = f"http://{host}:{port}{path}"
    start = time.perf_counter()
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "HealthCheckOps-Nagios/1.0"})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = resp.read().decode("utf-8", errors="replace")
            elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
            code = resp.status
    except urllib.error.HTTPError as e:
        elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
        print(f"HTTP CRITICAL: {url} returned HTTP {e.code} in {elapsed_ms}ms | response_ms={elapsed_ms};{warn_ms};{crit_ms};0")
        return 2
    except Exception as e:
        elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
        print(f"HTTP CRITICAL: Connection to {url} failed ({e}) | response_ms={elapsed_ms};{warn_ms};{crit_ms};0")
        return 2

    if code != 200:
        print(f"HTTP CRITICAL: Unexpected status {code} on {url} | response_ms={elapsed_ms};{warn_ms};{crit_ms};0")
        return 2

    # Optional JSON healthz validation
    if path.endswith("healthz"):
        try:
            payload = json.loads(body)
            if payload.get("status") not in ("healthy", "ok"):
                print(f"HTTP WARNING: /healthz reported status={payload.get('status')} | response_ms={elapsed_ms};{warn_ms};{crit_ms};0")
                return 1
        except json.JSONDecodeError:
            print(f"HTTP WARNING: Invalid JSON from {path} | response_ms={elapsed_ms};{warn_ms};{crit_ms};0")
            return 1

    perf = f"response_ms={elapsed_ms};{warn_ms};{crit_ms};0"
    if elapsed_ms >= crit_ms:
        print(f"HTTP CRITICAL: {url} slow ({elapsed_ms}ms >= {crit_ms}ms) | {perf}")
        return 2
    if elapsed_ms >= warn_ms:
        print(f"HTTP WARNING: {url} elevated latency ({elapsed_ms}ms >= {warn_ms}ms) | {perf}")
        return 1

    print(f"HTTP OK: HTTP/1.1 {code} OK - {len(body)} bytes in {elapsed_ms}ms | {perf}")
    return 0


def main():
    parser = argparse.ArgumentParser(description="HealthCheckOps Nagios HTTP health plugin")
    parser.add_argument("-H", "--host", default="127.0.0.1", help="Target hostname or IP")
    parser.add_argument("-p", "--port", type=int, default=80, help="HTTP port")
    parser.add_argument("-u", "--uri", default="/healthz", help="Health check URI path")
    parser.add_argument("-w", "--warning", type=float, default=400.0, help="Warning latency (ms)")
    parser.add_argument("-c", "--critical", type=float, default=1500.0, help="Critical latency (ms)")
    parser.add_argument("-t", "--timeout", type=float, default=5.0, help="Socket timeout (s)")
    args = parser.parse_args()
    sys.exit(check_http(args.host, args.port, args.uri, args.warning, args.critical, args.timeout))


if __name__ == "__main__":
    main()
