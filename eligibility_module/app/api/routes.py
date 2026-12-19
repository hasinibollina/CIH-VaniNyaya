from fastapi import APIRouter, HTTPException

from ..engine.evaluator import EligibilityEvaluator
from ..schemas.applicant_profile import EligibilityCheckRequest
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
