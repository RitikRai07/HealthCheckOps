from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from .database import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    full_name = Column(String(120), nullable=False)
    role = Column(String(32), default="viewer", nullable=False)  # admin | viewer
    hashed_password = Column(String(255), nullable=False)
    avatar_color = Column(String(32), default="#3B82F6")
    reset_token = Column(String(128), nullable=True)
    reset_token_expires = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Server(Base):
    __tablename__ = "servers"

    id = Column(Integer, primary_key=True, index=True)
    hostname = Column(String(120), unique=True, index=True, nullable=False)
    display_name = Column(String(120), nullable=False)
    ip_address = Column(String(64), nullable=False)
    private_ip = Column(String(64), nullable=False)
    region = Column(String(64), default="ap-south-1")
    instance_id = Column(String(64), nullable=False)
    instance_type = Column(String(32), default="t3.medium")
    os = Column(String(120), default="Ubuntu 24.04 LTS")
    role = Column(String(64), default="Managed Node")
    status = Column(String(32), default="online")  # online | degraded | offline | recovering | maintenance
    cpu_pct = Column(Float, default=28.0)
    ram_used_gb = Column(Float, default=4.2)
    ram_total_gb = Column(Float, default=8.0)
    disk_used_gb = Column(Float, default=38.0)
    disk_total_gb = Column(Float, default=100.0)
    network_in_mbps = Column(Float, default=14.2)
    network_out_mbps = Column(Float, default=9.8)
    http_response_ms = Column(Float, default=42.0)
    uptime_seconds = Column(Integer, default=1296000)
    load_avg = Column(String(32), default="0.48, 0.52, 0.45")
    apache_status = Column(String(32), default="active")  # active | stopped | degraded | restarting
    ssh_status = Column(String(32), default="active")
    puppet_env = Column(String(64), default="production")
    puppet_last_run = Column(String(64), default="4m ago")
    maintenance_mode = Column(Boolean, default=False)
    is_simulated = Column(Boolean, default=True)
    data_source = Column(String(24), default="simulated")  # live | stale | unavailable | simulated
    last_live_report_at = Column(DateTime(timezone=True), nullable=True)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    services = relationship("ServiceCheck", back_populates="server", cascade="all, delete-orphan")


class ServiceCheck(Base):
    __tablename__ = "service_checks"

    id = Column(Integer, primary_key=True, index=True)
    server_id = Column(Integer, ForeignKey("servers.id"), nullable=False)
    service_name = Column(String(100), nullable=False)
    plugin_name = Column(String(100), nullable=False)
    state = Column(String(32), default="OK")  # OK | WARNING | CRITICAL | UNKNOWN
    output = Column(String(255), nullable=False)
    response_ms = Column(Float, default=18.5)
    check_interval_sec = Column(Integer, default=60)
    last_check = Column(DateTime(timezone=True), default=utcnow)
    is_simulated = Column(Boolean, default=True)

    server = relationship("Server", back_populates="services")


class Incident(Base):
    __tablename__ = "incidents"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(32), unique=True, index=True, nullable=False)
    server_id = Column(Integer, ForeignKey("servers.id"), nullable=True)
    server_hostname = Column(String(120), nullable=False)
    service_name = Column(String(100), nullable=False)
    severity = Column(String(32), default="CRITICAL")  # CRITICAL | WARNING | INFO
    status = Column(String(32), default="RESOLVED")  # TRIGGERED | ACKNOWLEDGED | RECOVERING | RESOLVED
    response_mode = Column(String(64), default="Event-Handler -> Ansible")
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    detected_at = Column(DateTime(timezone=True), default=utcnow)
    resolved_at = Column(DateTime(timezone=True), nullable=True)
    mttr_seconds = Column(Integer, nullable=True)
    is_simulated = Column(Boolean, default=True)


class RecoveryAction(Base):
    __tablename__ = "recovery_actions"

    id = Column(Integer, primary_key=True, index=True)
    run_id = Column(String(32), unique=True, index=True, nullable=False)
    incident_id = Column(Integer, ForeignKey("incidents.id"), nullable=True)
    server_id = Column(Integer, ForeignKey("servers.id"), nullable=True)
    server_hostname = Column(String(120), nullable=False)
    playbook_name = Column(String(120), nullable=False)
    trigger_source = Column(String(100), default="Nagios Event Handler")
    status = Column(String(32), default="SUCCESS")  # RUNNING | SUCCESS | FAILED | PENDING_APPROVAL
    steps_json = Column(Text, nullable=False)
    command_output = Column(Text, nullable=False)
    duration_ms = Column(Integer, default=4200)
    verified = Column(Boolean, default=True)
    triggered_by = Column(String(120), default="nagios-event-handler")
    created_at = Column(DateTime(timezone=True), default=utcnow)
    is_simulated = Column(Boolean, default=True)


class SystemLog(Base):
    __tablename__ = "system_logs"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime(timezone=True), default=utcnow, index=True)
    level = Column(String(24), default="INFO")  # INFO | WARN | ERROR | SUCCESS
    source = Column(String(64), nullable=False)  # Terraform | Puppet | Nagios | Ansible | Auth | System
    server_hostname = Column(String(120), default="hc-ctrl-01")
    message = Column(String(255), nullable=False)
    details = Column(Text, nullable=True)
    is_simulated = Column(Boolean, default=True)


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(160), nullable=False)
    message = Column(Text, nullable=False)
    severity = Column(String(32), default="info")  # info | warning | critical | success
    category = Column(String(64), default="monitoring")
    read = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class AppSetting(Base):
    __tablename__ = "app_settings"

    key = Column(String(100), primary_key=True)
    value = Column(Text, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class PuppetReport(Base):
    __tablename__ = "puppet_reports"

    id = Column(Integer, primary_key=True, index=True)
    hostname = Column(String(120), index=True, nullable=False)
    environment = Column(String(64), default="production")
    status = Column(String(32), default="unchanged")  # unchanged | changed | failed
    changed_resources = Column(Integer, default=0)
    failed_resources = Column(Integer, default=0)
    total_resources = Column(Integer, default=0)
    config_version = Column(String(64), default="")
    drift_details_json = Column(Text, default="[]")
    errors_json = Column(Text, default="[]")
    data_source = Column(String(24), default="simulated")  # live | simulated
    reported_at = Column(DateTime(timezone=True), default=utcnow, index=True)


class MetricSample(Base):
    __tablename__ = "metric_samples"

    id = Column(Integer, primary_key=True, index=True)
    server_id = Column(Integer, ForeignKey("servers.id"), nullable=False, index=True)
    server_hostname = Column(String(120), nullable=False, index=True)
    cpu_pct = Column(Float, default=0.0)
    ram_pct = Column(Float, default=0.0)
    disk_pct = Column(Float, default=0.0)
    http_ms = Column(Float, default=0.0)
    network_in_mbps = Column(Float, default=0.0)
    network_out_mbps = Column(Float, default=0.0)
    recorded_at = Column(DateTime(timezone=True), default=utcnow, index=True)
    is_simulated = Column(Boolean, default=False)
