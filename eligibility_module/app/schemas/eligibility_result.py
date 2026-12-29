from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


VerdictStatus = Literal[
    "ELIGIBLE",
    "INELIGIBLE",
    "NEEDS_MORE_INFO",
    "NEEDS_VOICE_CONFIRMATION",
    "NEEDS_HUMAN_REVIEW",
]

NextAction = Literal[
    "DELIVER_VERDICT",
    "ASK_VOICE_CONFIRMATION",
    "ASK_FOLLOW_UP",
    "REFER_TO_CSC",
]


class ClauseOutcome(BaseModel):
    rule_id: str
    clause_ref: str
    description_en: str
    status: Literal["PASS", "FAIL", "MISSING"]
    reason_en: Optional[str] = None
    reason_hi: Optional[str] = None


class FollowUpQuestion(BaseModel):
    rule_id: str
    field: str
    question_en: str
    question_hi: str


class LowConfidenceField(BaseModel):
    field: str
    extracted_value: Optional[str] = None
    confidence: float
    prompt_en: str
    prompt_hi: str


class SchemeEligibilityResult(BaseModel):
    scheme_id: str
    scheme_name: str
    scheme_name_hi: str
    jurisdiction: str
    benefit: str
    status: VerdictStatus
    summary_en: str
    summary_hi: str
    matched_clauses: list[ClauseOutcome] = Field(default_factory=list)
    failed_clauses: list[ClauseOutcome] = Field(default_factory=list)
    low_confidence_fields: list[LowConfidenceField] = Field(default_factory=list)
    follow_up_questions: list[FollowUpQuestion] = Field(default_factory=list)
    required_documents: list[str] = Field(default_factory=list)
    csc_checklist: list[str] = Field(default_factory=list)


class EligibilityBatchResponse(BaseModel):
    document_type: str
    verification_status: str
    normalized_area_hectares: Optional[float] = None
    overall_confidence: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    confidence_threshold: float = 0.85
    next_action: NextAction
    eligible_schemes: list[str] = Field(default_factory=list)
    ineligible_schemes: list[str] = Field(default_factory=list)
    schemes_needing_confirmation: list[str] = Field(default_factory=list)
    schemes_needing_more_info: list[str] = Field(default_factory=list)
    schemes_needing_human_review: list[str] = Field(default_factory=list)
    pending_confirmation_prompts: list[LowConfidenceField] = Field(default_factory=list)
    pending_follow_up_questions: list[FollowUpQuestion] = Field(default_factory=list)
    verified_applicant_payload: dict[str, Any] = Field(default_factory=dict)
    results: list[SchemeEligibilityResult] = Field(default_factory=list)
