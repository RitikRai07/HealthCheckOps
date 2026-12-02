#!/usr/bin/env bash
# Install Nagios Core + NRPE + HealthCheckOps plugins on Ubuntu 24.04 Controller (hc-ctrl-01)
set -euo pipefail

echo "[1/4] Installing Nagios Core, NRPE plugin, and Apache CGI dependencies..."
sudo apt-get update
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y nagios4 nagios-plugins-contrib nagios-nrpe-plugin apache2-utils

echo "[2/4] Enabling Apache CGI and Nagios authentication..."
sudo a2enmod cgi rewrite
sudo systemctl enable --now apache2

echo "[3/4] Installing HealthCheckOps plugins and event handler..."
sudo mkdir -p /usr/local/lib/nagios/plugins /usr/local/lib/nagios/event_handlers /etc/nagios4/conf.d/healthcheckops
sudo cp -f nagios/plugins/* /usr/local/lib/nagios/plugins/
sudo cp -f nagios/event_handlers/* /usr/local/lib/nagios/event_handlers/
sudo chmod +x /usr/local/lib/nagios/plugins/* /usr/local/lib/nagios/event_handlers/*

echo "[4/4] Installing HealthCheckOps Nagios configuration & validating..."
sudo cp -f nagios/conf/commands.cfg /etc/nagios4/conf.d/healthcheckops/
sudo cp -f nagios/conf/hostgroups.cfg /etc/nagios4/conf.d/healthcheckops/
sudo cp -f nagios/conf/hosts/*.cfg /etc/nagios4/conf.d/healthcheckops/
sudo sed -i 's/^enable_event_handlers=.*/enable_event_handlers=1/' /etc/nagios4/nagios.cfg

sudo nagios4 -v /etc/nagios4/nagios.cfg
sudo systemctl restart nagios4
echo "Nagios Core validated and running."
