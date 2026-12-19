from typing import Literal, Optional
from pydantic import BaseModel, Field


VerdictStatus = Literal[
    "ELIGIBLE",
    "INELIGIBLE",
    "NEEDS_MORE_INFO",
    "NEEDS_VOICE_CONFIRMATION",
    "NEEDS_HUMAN_REVIEW",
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
    results: list[SchemeEligibilityResult] = Field(default_factory=list)
