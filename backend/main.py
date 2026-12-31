import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from auth import AuthenticatedUser, get_current_user  # noqa: E402
from eligibility_module.app.api.routes import (  # noqa: E402
    app_router as application_router,
    router as eligibility_router,
)

load_dotenv()

app = FastAPI(title="VaniNyaya Integrated Backend", version="0.2.0")

frontend_origin = os.getenv("FRONTEND_ORIGIN", "http://localhost:8443")
allowed_origins = list({frontend_origin, "http://localhost:8443", "http://localhost:5173"})

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(eligibility_router)
app.include_router(application_router)


@app.get("/health")
def health() -> dict[str, str]:
    """Public health check endpoint."""
    return {"status": "ok"}


@app.get("/api/me", response_model=AuthenticatedUser)
def read_me(current_user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
    """Return the authenticated citizen profile verified from Supabase JWT."""
    return current_user
