#!/usr/bin/env bash
set -euo pipefail

SSH_DIR="/etc/healthcheckops/ssh"
KEY_PATH="${SSH_DIR}/id_ed25519"

mkdir -p "${SSH_DIR}" /root/.ssh /var/log/healthcheckops-ansible
chmod 700 /root/.ssh

if [ ! -f "${KEY_PATH}" ]; then
  echo "[ansible-init] Generating ed25519 SSH keypair for controlled node access..."
  ssh-keygen -t ed25519 -N "" -f "${KEY_PATH}" -C "hc-ansible@healthcheckops"
fi

chmod 600 "${KEY_PATH}"
chmod 644 "${KEY_PATH}.pub"

exec uvicorn worker:app --host 0.0.0.0 --port 8090
