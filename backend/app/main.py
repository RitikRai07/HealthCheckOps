from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from .config import CORS_ORIGINS, RUNTIME_MODE
from .database import Base, SessionLocal, engine
from .routers import auth, dashboard, incidents, integrations, ops, recovery, servers, simulation
from .seed import seed_database


def _ensure_sqlite_columns():
    """Safely add newly introduced columns on existing SQLite databases."""
    with engine.begin() as conn:
        cols = [row[1] for row in conn.execute(text("PRAGMA table_info(servers)")).fetchall()]
        if "data_source" not in cols:
            conn.execute(text("ALTER TABLE servers ADD COLUMN data_source VARCHAR(24) DEFAULT 'simulated'"))
        if "last_live_report_at" not in cols:
            conn.execute(text("ALTER TABLE servers ADD COLUMN last_live_report_at DATETIME"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    _ensure_sqlite_columns()
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="HealthCheckOps API",
    description="Automated Server Health & Failure Recovery Control Plane API (Phase 1 Demo/Simulation Mode)",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(dashboard.router)
app.include_router(servers.router)
app.include_router(incidents.router)
app.include_router(recovery.router)
app.include_router(simulation.router)
app.include_router(integrations.router)
app.include_router(ops.router)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "HealthCheckOps Backend",
        "runtime_mode": RUNTIME_MODE,
        "mode": "DOCKER_LIVE" if RUNTIME_MODE == "docker" else "DEMO_SIMULATION",
        "aws_deployed": RUNTIME_MODE == "aws",
    }
