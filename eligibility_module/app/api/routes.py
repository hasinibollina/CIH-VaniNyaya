from fastapi import APIRouter, HTTPException

from ..engine.evaluator import EligibilityEvaluator
from ..schemas.applicant_profile import EligibilityCheckRequest, OcrEligibilityRequest
from ..schemas.eligibility_result import EligibilityBatchResponse, SchemeEligibilityResult

router = APIRouter(prefix="/eligibility", tags=["Eligibility"])
evaluator = EligibilityEvaluator()


@router.get("/schemes")
def list_supported_schemes() -> dict:
    """Return metadata and required document lists for all loaded JSON schemes."""
    schemes = evaluator.list_schemes()
    return {"count": len(schemes), "schemes": schemes}


@router.post("/check", response_model=EligibilityBatchResponse)
def check_all_schemes(request: EligibilityCheckRequest) -> EligibilityBatchResponse:
    """
    Evaluate a farmer's extracted LandRecord (from Member 1) and voice answers
    against all or selected JSON scheme rules.
    """
    return evaluator.evaluate_all(request)


@router.post("/check-from-ocr", response_model=EligibilityBatchResponse)
def check_from_ocr_extraction(request: OcrEligibilityRequest) -> EligibilityBatchResponse:
    """
    Directly accept Member 1's ExtractionResponse JSON output, select the target
    LandRecord entry, and evaluate scheme eligibility + verification prompts.
    """
    if not request.extraction.success or not request.extraction.records:
        raise HTTPException(
            status_code=422,
            detail=request.extraction.message or "No land records extracted from document.",
        )
    if request.record_index >= len(request.extraction.records):
        raise HTTPException(
            status_code=400,
            detail=(
                f"record_index {request.record_index} out of range for "
                f"{len(request.extraction.records)} extracted record(s)."
            ),
        )

    check_request = EligibilityCheckRequest(
        land_record=request.extraction.records[request.record_index],
        voice_responses=request.voice_responses,
        confirmed_fields=request.confirmed_fields,
        field_overrides=request.field_overrides,
        confidence_retry_exhausted=request.confidence_retry_exhausted,
        scheme_ids=request.scheme_ids,
    )
    return evaluator.evaluate_all(check_request)


@router.post("/check/{scheme_id}", response_model=SchemeEligibilityResult)
def check_single_scheme(
    scheme_id: str,
    request: EligibilityCheckRequest,
) -> SchemeEligibilityResult:
    """Evaluate eligibility for one specific scheme_id (e.g., PM_KISAN, MP_KISAN_KALYAN)."""
    scheme = evaluator.schemes.get(scheme_id)
    if scheme is None:
        raise HTTPException(status_code=404, detail=f"Unknown scheme_id: {scheme_id}")
    return evaluator.evaluate_scheme(scheme, request)
