#!/usr/bin/env bash
# Custom Nagios Plugin: check_puppet_agent.sh
# Checks Puppet Agent last_run_summary.yaml for sync staleness and resource failures.

set -euo pipefail

WARN_AGE=2400
CRIT_AGE=5400
if [ -f "/opt/puppetlabs/puppet/public/last_run_summary.yaml" ]; then
  SUMMARY_FILE="/opt/puppetlabs/puppet/public/last_run_summary.yaml"
else
  SUMMARY_FILE="/opt/puppetlabs/puppet/cache/state/last_run_summary.yaml"
fi

while getopts "w:c:f:" opt; do
  case "$opt" in
    w) WARN_AGE="$OPTARG" ;;
    c) CRIT_AGE="$OPTARG" ;;
    f) SUMMARY_FILE="$OPTARG" ;;
    *) echo "UNKNOWN: Invalid option"; exit 3 ;;
  esac
done

if [ ! -f "$SUMMARY_FILE" ] || [ ! -r "$SUMMARY_FILE" ]; then
  echo "PUPPET UNKNOWN: $SUMMARY_FILE not readable or not yet synchronized"
  exit 3
fi

LAST_RUN=$(awk '/^[[:space:]]*last_run:/ {print int($2); exit}' "$SUMMARY_FILE" || echo "0")
FAILED=$(awk '/^[[:space:]]*failed:/ {print int($2); exit}' "$SUMMARY_FILE" || echo "0")
CHANGED=$(awk '/^[[:space:]]*changed:/ {print int($2); exit}' "$SUMMARY_FILE" || echo "0")
NOW=$(date +%s)
AGE=$((NOW - LAST_RUN))

if [ "${FAILED:-0}" -gt 0 ]; then
  echo "PUPPET CRITICAL: ${FAILED} failed resources in last catalog run (age=${AGE}s) | age=${AGE}s failed=${FAILED} changed=${CHANGED:-0}"
  exit 2
fi

if [ "$AGE" -ge "$CRIT_AGE" ]; then
  echo "PUPPET CRITICAL: Last sync ${AGE}s ago (>= ${CRIT_AGE}s) | age=${AGE}s failed=0 changed=${CHANGED:-0}"
  exit 2
fi

if [ "$AGE" -ge "$WARN_AGE" ]; then
  echo "PUPPET WARNING: Last sync ${AGE}s ago (>= ${WARN_AGE}s) | age=${AGE}s failed=0 changed=${CHANGED:-0}"
  exit 1
fi

echo "PUPPET OK: Last sync ${AGE}s ago (changed=${CHANGED:-0}, failed=0) | age=${AGE}s failed=0 changed=${CHANGED:-0}"
exit 0
