from datetime import datetime
from typing import Any, List, Optional
from pydantic import BaseModel, EmailStr, Field


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    role: str = Field(default="viewer", pattern="^(admin|viewer)$")


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    reset_token: str
    new_password: str = Field(min_length=6, max_length=128)


class UserOut(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    role: str
    avatar_color: str
    created_at: datetime

    class Config:
        from_attributes = True


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class MaintenanceToggleRequest(BaseModel):
    enabled: bool
    reason: Optional[str] = "Scheduled maintenance window"


class ServerActionRequest(BaseModel):
    action: str  # restart_apache | restart_ssh | puppet_run | health_check


class SimulationStartRequest(BaseModel):
    server_id: Optional[int] = None
    failure_type: str = "apache_stop"  # apache_stop | high_cpu | http_503


class IncidentCreateRequest(BaseModel):
    server_id: int
    service_name: str
    severity: str = "CRITICAL"
    title: str
    description: str


class IncidentUpdateRequest(BaseModel):
    status: str  # ACKNOWLEDGED | RECOVERING | RESOLVED


class PlaybookRunRequest(BaseModel):
    server_id: int
    playbook_name: str
    trigger_source: str = "Manual Operator Trigger"


class SettingUpdateRequest(BaseModel):
    settings: dict[str, Any]


class ProfileUpdateRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    avatar_color: Optional[str] = None
