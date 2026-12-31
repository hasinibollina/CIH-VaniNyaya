"""Pydantic schemas for eligibility checking."""

from .applicant_profile import (
    ConflictResolution,
    EligibilityCheckRequest,
    ExtractionResponseInput,
    LandRecordInput,
    OcrEligibilityRequest,
    ProvenanceSource,
    RegistrationProfile,
    VoiceAnswerRecord,
    VoiceResponses,
)
from .eligibility_result import (
    ClauseOutcome,
    ConflictItem,
    EligibilityBatchResponse,
    FieldProvenance,
    FollowUpQuestion,
    LowConfidenceField,
    NextAction,
    RuleOutcome,
    SchemeEligibilityResult,
    SchemeMatchItem,
    VerdictStatus,
)

__all__ = [
    "ConflictResolution",
    "EligibilityCheckRequest",
    "ExtractionResponseInput",
    "LandRecordInput",
    "OcrEligibilityRequest",
    "ProvenanceSource",
    "RegistrationProfile",
    "VoiceAnswerRecord",
    "VoiceResponses",
    "ClauseOutcome",
    "ConflictItem",
    "EligibilityBatchResponse",
    "FieldProvenance",
    "FollowUpQuestion",
    "LowConfidenceField",
    "NextAction",
    "RuleOutcome",
    "SchemeEligibilityResult",
    "SchemeMatchItem",
    "VerdictStatus",
]
