from typing import Any

from fastapi import APIRouter, HTTPException

from ..engine.application_preparer import prepare_application_data
from ..engine.evaluator import EligibilityEvaluator
from ..engine.ocr_adapter import parse_raw_ocr_payload
from ..engine.portal_service import PortalWorkflowService
from ..schemas.applicant_profile import EligibilityCheckRequest, OcrEligibilityRequest
from ..schemas.application_workflow import (
    ApplicationPrepareRequest,
    ApplicationPrepareResponse,
    PortalOtpRequest,
    PortalOtpVerifyRequest,
    PortalSubmitRequest,
    PortalWorkflowResponse,
)
from ..schemas.eligibility_result import EligibilityBatchResponse, SchemeEligibilityResult
from ..storage.session_store import ApplicationSessionStore

router = APIRouter(prefix="/eligibility", tags=["Eligibility"])
app_router = APIRouter(tags=["Applications & Portal"])

evaluator = EligibilityEvaluator()
session_store = ApplicationSessionStore()
portal_service = PortalWorkflowService(store=session_store)


@router.get("/schemes")
def list_supported_schemes() -> dict:
    """Return full metadata, criteria, documents, and portal info for all JSON schemes."""
    schemes = evaluator.list_schemes()
    return {"count": len(schemes), "schemes": schemes}


@router.post("/check", response_model=EligibilityBatchResponse)
def check_all_schemes(request: EligibilityCheckRequest) -> EligibilityBatchResponse:
    """
    Evaluate OCR-extracted LandRecord, registration info, and voice answers
    against all or selected JSON scheme rules.
    """
    return evaluator.evaluate_all(request)


@router.post("/check-from-ocr", response_model=EligibilityBatchResponse)
def check_from_ocr_extraction(request: OcrEligibilityRequest) -> EligibilityBatchResponse:
    """Accept Teammate 1's ExtractionResponse JSON directly and evaluate eligibility."""
    record, err_code, err_msg = parse_raw_ocr_payload(
        request.extraction, record_index=request.record_index
    )
    if record is None:
        status_code = 400 if err_code == "invalid_record_index" else 422
        raise HTTPException(status_code=status_code, detail=err_msg or "OCR extraction failed.")

    check_request = EligibilityCheckRequest(
        land_record=record,
        registration_profile=request.registration_profile,
        voice_responses=request.voice_responses,
        confirmed_fields=request.confirmed_fields,
        field_overrides=request.field_overrides,
        conflict_resolutions=request.conflict_resolutions,
        officially_verified_fields=request.officially_verified_fields,
        confidence_retry_exhausted=request.confidence_retry_exhausted,
        scheme_ids=request.scheme_ids,
        spoken_query=request.spoken_query,
        category_filter=request.category_filter,
    )
    return evaluator.evaluate_all(check_request)


@router.post("/check-raw-ocr", response_model=EligibilityBatchResponse)
def check_from_raw_ocr_payload(payload: dict[str, Any]) -> EligibilityBatchResponse:
    """
    Resilient endpoint accepting unvalidated raw OCR payloads (including malformed
    or failed ExtractionResponse objects) and returning structured HTTP 422 details.
    """
    raw_ocr = payload.get("ocr_payload")
    try:
        record_index = int(payload.get("record_index", 0))
    except (TypeError, ValueError):
        raise HTTPException(
            status_code=400,
            detail="record_index must be a valid integer.",
        )
    record, err_code, err_msg = parse_raw_ocr_payload(raw_ocr, record_index=record_index)
    if record is None:
        raise HTTPException(
            status_code=422,
            detail={"error_code": err_code, "message": err_msg},
        )

    check_request = EligibilityCheckRequest(
        land_record=record,
        registration_profile=payload.get("registration_profile"),
        voice_responses=payload.get("voice_responses") or {},
        confirmed_fields=payload.get("confirmed_fields") or [],
        field_overrides=payload.get("field_overrides") or {},
        conflict_resolutions=payload.get("conflict_resolutions") or [],
        officially_verified_fields=payload.get("officially_verified_fields") or [],
        confidence_retry_exhausted=bool(payload.get("confidence_retry_exhausted", False)),
        scheme_ids=payload.get("scheme_ids"),
        spoken_query=payload.get("spoken_query"),
        category_filter=payload.get("category_filter"),
    )
    return evaluator.evaluate_all(check_request)


@router.post("/check/{scheme_id}", response_model=SchemeEligibilityResult)
def check_single_scheme(
    scheme_id: str,
    request: EligibilityCheckRequest,
) -> SchemeEligibilityResult:
    """Evaluate eligibility for one scheme_id or ui_id (e.g., PM_KISAN or pm-kisan)."""
    scheme = evaluator.get_scheme(scheme_id)
    if scheme is None:
        raise HTTPException(status_code=404, detail=f"Unknown scheme_id: {scheme_id}")
    return evaluator.evaluate_scheme(scheme, request)


@app_router.post("/applications/prepare", response_model=ApplicationPrepareResponse)
def prepare_scheme_application(
    request: ApplicationPrepareRequest,
) -> ApplicationPrepareResponse:
    """Validate confirmed details, map scheme-specific fields, and persist draft in SQLite."""
    try:
        prepared = prepare_application_data(evaluator, request)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    portal_url = str(prepared.portal_info.get("portal_url", ""))
    session_store.save_draft(
        draft_id=prepared.draft_id,
        scheme_id=prepared.scheme_id,
        status="DRAFT_PREPARED",
        portal_url=portal_url,
        prepared_payload={
            "fields": [f.model_dump() for f in prepared.fields],
            "ready_to_proceed": prepared.ready_to_proceed,
        },
    )
    return prepared


@app_router.get("/applications")
def list_saved_applications() -> dict[str, Any]:
    """List saved application drafts and submission statuses from SQLite."""
    items = session_store.list_drafts()
    return {"count": len(items), "applications": items}


@app_router.post("/portal/otp/request", response_model=PortalWorkflowResponse)
def request_portal_otp(request: PortalOtpRequest) -> PortalWorkflowResponse:
    """Initiate government portal OTP verification (distinct from platform login OTP)."""
    try:
        return portal_service.trigger_portal_otp(request)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app_router.post("/portal/otp/verify", response_model=PortalWorkflowResponse)
def verify_portal_otp(request: PortalOtpVerifyRequest) -> PortalWorkflowResponse:
    """Verify government portal OTP without storing plain OTP values."""
    try:
        return portal_service.verify_portal_otp(request)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app_router.post("/portal/submit", response_model=PortalWorkflowResponse)
def submit_portal_application(request: PortalSubmitRequest) -> PortalWorkflowResponse:
    """Confirm manual official-portal submission or run sandbox portal submission."""
    try:
        return portal_service.submit_application(request)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
