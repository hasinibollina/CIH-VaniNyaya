"""Pydantic schemas for eligibility checking."""

from .applicant_profile import (
    EligibilityCheckRequest,
    ExtractionResponseInput,
    LandRecordInput,
    OcrEligibilityRequest,
    VoiceResponses,
)
from .eligibility_result import (
    ClauseOutcome,
    EligibilityBatchResponse,
    FollowUpQuestion,
    LowConfidenceField,
    NextAction,
    SchemeEligibilityResult,
)

__all__ = [
    "EligibilityCheckRequest",
    "ExtractionResponseInput",
    "LandRecordInput",
    "OcrEligibilityRequest",
    "VoiceResponses",
    "ClauseOutcome",
    "EligibilityBatchResponse",
    "FollowUpQuestion",
    "LowConfidenceField",
    "NextAction",
    "SchemeEligibilityResult",
]
