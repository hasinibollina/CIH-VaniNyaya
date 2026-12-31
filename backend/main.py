import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

BACKEND_DIR = Path(__file__).resolve().parent
REPO_ROOT = BACKEND_DIR.parent
for path_str in (str(REPO_ROOT), str(BACKEND_DIR)):
    if path_str not in sys.path:
        sys.path.insert(0, path_str)

load_dotenv(BACKEND_DIR / ".env")

from auth import AuthenticatedUser, get_current_user  # noqa: E402
from eligibility_module.app.api.routes import (  # noqa: E402
    app_router as application_router,
    router as eligibility_router,
)
from otp_service import (  # noqa: E402
    OtpActionResponse,
    PlatformOtpService,
    SendOtpRequest,
    TextBeeDeliveryError,
    TextBeeNotConfiguredError,
    VerifyOtpRequest,
)

app = FastAPI(title="VaniNyaya Integrated Backend", version="0.2.0")
otp_service = PlatformOtpService()

frontend_origin = os.getenv("FRONTEND_ORIGIN", "http://localhost:8443")
extra_origins = [
    o.strip()
    for o in os.getenv("FRONTEND_ORIGINS", "").split(",")
    if o.strip()
]
allowed_origins = list(
    {frontend_origin, "http://localhost:8443", "http://localhost:5173", *extra_origins}
)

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


@app.post("/auth/otp/send", response_model=OtpActionResponse)
def send_platform_login_otp(request: SendOtpRequest) -> OtpActionResponse:
    """Send a real platform login OTP via TextBee Android SMS gateway."""
    try:
        return otp_service.send_login_otp(request.mobile_number)
    except TextBeeNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except TextBeeDeliveryError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/auth/otp/verify", response_model=OtpActionResponse)
def verify_platform_login_otp(request: VerifyOtpRequest) -> OtpActionResponse:
    """Verify the platform login OTP without storing plain OTP values."""
    try:
        result = otp_service.verify_login_otp(request.mobile_number, request.otp_code)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if not result.success:
        raise HTTPException(status_code=400, detail=result.message)
    return result
