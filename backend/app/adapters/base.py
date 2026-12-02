"""Base interface and shared metadata for HealthCheckOps DevOps adapters."""

from datetime import datetime, timezone
from typing import Any, Dict


class BaseServiceAdapter:
    """Base adapter defining live vs demo mode separation for DevOps tool integrations."""

    tool_name: str = "generic"

    def __init__(self, live_enabled: bool = False):
        self.live_enabled = live_enabled

    def get_metadata(self) -> Dict[str, Any]:
        return {
            "tool": self.tool_name,
            "data_mode": "live" if self.live_enabled else "demo",
            "mode": "LIVE_CONNECTED" if self.live_enabled else "SIMULATION_DEMO",
            "live_infrastructure_connected": self.live_enabled,
            "notice": (
                f"Connected to live {self.tool_name} endpoint."
                if self.live_enabled
                else f"Demo/simulation data active for {self.tool_name} until live infrastructure is connected."
            ),
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
