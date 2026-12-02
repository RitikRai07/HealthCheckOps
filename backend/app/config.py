import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

SECRET_KEY = os.getenv("HEALTHCHECKOPS_SECRET_KEY", "hcops-dev-secret-key-change-in-prod-2026")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", str(60 * 24)))
RUNTIME_MODE = os.getenv("HEALTHCHECKOPS_RUNTIME_MODE", "demo")  # docker | demo | aws
DATA_MODE = os.getenv("HEALTHCHECKOPS_DATA_MODE", "demo")  # demo | live
AGENT_SHARED_KEY = os.getenv("HEALTHCHECKOPS_AGENT_KEY", "hcops-agent-shared-key")
RECOVERY_KEY = os.getenv("HEALTHCHECKOPS_RECOVERY_KEY", "hcops-ansible-worker-secret-2026")
ANSIBLE_WORKER_URL = os.getenv("ANSIBLE_WORKER_URL", "").rstrip("/")
STALE_AFTER_SECONDS = int(os.getenv("HEALTHCHECKOPS_STALE_AFTER_SECONDS", "300"))

DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{(DATA_DIR / 'healthcheckops.db').as_posix()}")

_raw_origins = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173,http://localhost:3000",
)
CORS_ORIGINS = [origin.strip() for origin in _raw_origins.split(",") if origin.strip()]
