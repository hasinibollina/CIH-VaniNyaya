import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

BACKEND_DIR = Path(__file__).resolve().parent
REPO_ROOT = BACKEND_DIR.parent
LAND_RECORD_DIR = REPO_ROOT / "land_record_module"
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
    LandRecordInput,
)


def _import_land_record_symbols():
    """
    Import land_record_module's OCR pipeline safely even if another top-level
    `app` package (e.g. eligibility_module/app) is already loaded in sys.modules.
    """
    saved_app_modules = {
        k: sys.modules.pop(k)
        for k in list(sys.modules.keys())
        if k == "app" or k.startswith("app.")
    }
    lr_str = str(LAND_RECORD_DIR)
    inserted = False
    if lr_str not in sys.path:
        sys.path.insert(0, lr_str)
        inserted = True
    try:
        from app.api.routes import (
            ALLOWED_EXTENSIONS as _ALLOWED_EXTENSIONS,
            _build_b1_response as _b1_resp,
            _build_khasra_response as _khasra_resp,
            _load_uploaded_images as _load_imgs,
            _run_ocr_on_pages as _run_ocr,
            classify_document as _classify_doc,
        )
        from app.extraction.b1_extractor import RENDER_DPI as _B1_RENDER_DPI
        from app.integration.eligibility_bridge import (
            transform_ocr_to_land_records as _transform_records,
        )

        return (
            _ALLOWED_EXTENSIONS,
            _b1_resp,
            _khasra_resp,
            _load_imgs,
            _run_ocr,
            _classify_doc,
            _B1_RENDER_DPI,
            _transform_records,
        )
    finally:
        if inserted and lr_str in sys.path:
            sys.path.remove(lr_str)
        for k in list(sys.modules.keys()):
            if k == "app" or k.startswith("app."):
                sys.modules.pop(k, None)
        sys.modules.update(saved_app_modules)


(
    OCR_ALLOWED_EXTENSIONS,
    _build_b1_response,
    _build_khasra_response,
    _load_uploaded_images,
    _run_ocr_on_pages,
    classify_document,
    B1_RENDER_DPI,
    transform_ocr_to_land_records,
) = _import_land_record_symbols()
from ocr_service import (  # noqa: E402
    _parse_fields_from_text as _parse_text_fields,
    extract_land_record_from_bytes as _extract_text_fallback,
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
    {
        frontend_origin,
        "http://localhost:8443",
        "http://127.0.0.1:8443",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        *extra_origins,
    }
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
    Extract MP Khasra / B-1 metadata and all landholder records using the
    tested land_record_module pipeline (PyMuPDF + OpenCV + Hindi/English Tesseract),
    adapted into ExtractionResponseInput JSON for eligibility evaluation.
    """
    filename = file.filename or "uploaded_document"
    extension = Path(filename).suffix.lower()

    if extension not in OCR_ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Unsupported file format '{extension or 'unknown'}'. "
                "Please upload a PDF, JPG, JPEG, or PNG file."
            ),
        )

    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")

    try:
        page_images = _load_uploaded_images(content, extension, pdf_dpi=250)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail="Could not decode the uploaded PDF or image file.",
        ) from exc

    try:
        ocr_data = _run_ocr_on_pages(page_images)
        first_page_text = ocr_data["pages"][0]["text"] if ocr_data.get("pages") else ""
        document_type = classify_document(first_page_text)

        if document_type == "Unknown":
            # Secondary fallback for key-value/English Khasra or B-1 text layouts
            # (e.g. non-Bhulekh digital summaries) using the existing ocr_service parser.
            all_text = "\n".join(
                p.get("text", "") for p in ocr_data.get("pages", []) if p.get("text")
            ).strip()
            all_words = [
                {"word": w.get("text", ""), "conf": w.get("confidence", 0.0)}
                for p in ocr_data.get("pages", [])
                for w in p.get("words", [])
            ]
            avg_conf = (
                sum(w["conf"] for w in all_words) / len(all_words)
                if all_words
                else 0.0
            )
            if all_text:
                text_record = _parse_text_fields(all_text, filename, all_words, avg_conf)
                if text_record.document_type in ("Khasra", "B-1"):
                    # Re-parse with ocr_service's English-primary OCR for accurate digits
                    return _extract_text_fallback(
                        file_bytes=content,
                        filename=filename,
                        content_type=file.content_type,
                    )

            return ExtractionResponseInput(
                success=False,
                filename=filename,
                document_type="Unknown",
                records=[],
                message=(
                    "Could not reliably identify the uploaded document as a "
                    "Khasra or B-1 land record."
                ),
            )

        if document_type == "Khasra":
            raw_response = _build_khasra_response(filename, ocr_data, page_images)
        else:
            b1_images = (
                _load_uploaded_images(content, extension, pdf_dpi=B1_RENDER_DPI)
                if extension == ".pdf"
                else page_images
            )
            raw_response = _build_b1_response(filename, b1_images)

        adapted_records = [
            LandRecordInput.model_validate(item)
            for item in transform_ocr_to_land_records(raw_response)
        ]
        return ExtractionResponseInput(
            success=bool(raw_response.get("success", True)),
            filename=filename,
            document_type=document_type,
            records=adapted_records,
            message=raw_response.get("message", "Extraction complete."),
        )
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=500,
            detail="OCR processing failed. Please try a clearer document.",
        )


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
