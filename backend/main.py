import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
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
from eligibility_module.app.schemas.applicant_profile import (  # noqa: E402
    ExtractionResponseInput,
)
from ocr_service import extract_land_record_from_bytes  # noqa: E402
from otp_service import (  # noqa: E402
    OtpActionResponse,
    PlatformOtpService,
    SendOtpRequest,
    TextBeeDeliveryError,
    TextBeeNotConfiguredError,
    VerifyOtpRequest,
)
from profile_service import (  # noqa: E402
    FarmerProfileService,
    FarmerProfileUpsert,
    ProfileListResponse,
    ProfileSaveResponse,
)

app = FastAPI(title="VaniNyaya Integrated Backend", version="0.2.0")
otp_service = PlatformOtpService()
profile_service = FarmerProfileService()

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


@app.post("/ocr/extract", response_model=ExtractionResponseInput)
async def extract_uploaded_land_record(
    file: UploadFile = File(...),
) -> ExtractionResponseInput:
    """
    Extract MP Khasra / B-1 fields in RAM from an uploaded image or PDF using
    PyMuPDF + OpenCV + Hindi/English Tesseract OCR, returning ExtractionResponse JSON.
    """
    content = await file.read()
    try:
        return extract_land_record_from_bytes(
            file_bytes=content,
            filename=file.filename or "uploaded_document",
            content_type=file.content_type,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"OCR processing failed: {exc}") from exc


@app.get("/api/me", response_model=AuthenticatedUser)
def read_me(current_user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
    """Return the authenticated citizen profile verified from Supabase JWT."""
    return current_user


@app.get("/profiles", response_model=ProfileListResponse)
def list_registered_profiles() -> ProfileListResponse:
    """Return all citizen/farmer profiles saved in Supabase and local store."""
    return profile_service.list_profiles()


@app.post("/profiles", response_model=ProfileSaveResponse)
def save_registered_profile(payload: FarmerProfileUpsert) -> ProfileSaveResponse:
    """Register or update a citizen/farmer profile in Supabase and local store."""
    return profile_service.upsert_profile(payload)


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
