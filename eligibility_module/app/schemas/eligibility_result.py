from typing import Any, Literal, Optional
from pydantic import BaseModel, Field

from .applicant_profile import ProvenanceSource

RuleOutcome = Literal["PASS", "FAIL", "UNKNOWN"]

VerdictStatus = Literal[
    "ELIGIBLE",
    "INELIGIBLE",
    "NEEDS_INFORMATION",
    "NEEDS_VERIFICATION",
    "PENDING",
]

NextAction = Literal[
    "PROCEED_TO_APPLICATION",
    "ASK_VOICE_CONFIRMATION",
    "RESOLVE_CONFLICTS",
    "ASK_FOLLOW_UP",
    "REFER_TO_CSC",
    "REVIEW_OTHER_SCHEMES",
    "WAIT_FOR_PORTAL_VERIFICATION",
]


class FieldProvenance(BaseModel):
    field: str
    effective_value: Optional[str] = None
    provenance: ProvenanceSource
    original_ocr_value: Optional[str] = None
    registration_value: Optional[str] = None
    confidence: Optional[float] = None


class ConflictItem(BaseModel):
    field: str
    ocr_value: str
    registration_value: str
    prompt_en: str
    prompt_hi: str


class ClauseOutcome(BaseModel):
    rule_id: str
    rule_type: Literal["eligibility", "exclusion"] = "eligibility"
    clause_ref: str
    description_en: str
    outcome: RuleOutcome
    evidence_source: str = "missing"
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
    ui_id: str
    scheme_name: str
    scheme_name_hi: str
    category: str
    jurisdiction: str
    benefit: str
    benefit_hi: str
    status: VerdictStatus
    next_recommended_action: NextAction
    explanation_en: str
    explanation_hi: str
    rule_results: list[ClauseOutcome] = Field(default_factory=list)
    matched_clauses: list[ClauseOutcome] = Field(default_factory=list)
    failed_clauses: list[ClauseOutcome] = Field(default_factory=list)
    unknown_clauses: list[ClauseOutcome] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)
    conflicting_information: list[ConflictItem] = Field(default_factory=list)
    low_confidence_fields: list[LowConfidenceField] = Field(default_factory=list)
    follow_up_questions: list[FollowUpQuestion] = Field(default_factory=list)
    required_documents: list[str] = Field(default_factory=list)
    required_documents_hi: list[str] = Field(default_factory=list)
    verification_requirements: list[str] = Field(default_factory=list)
    csc_checklist: list[str] = Field(default_factory=list)


class SchemeMatchItem(BaseModel):
    scheme_id: str
    ui_id: str
    scheme_name: str
    scheme_name_hi: str
    category: str
    relevance_score: int
    match_reason_en: str
    match_reason_hi: str


class EligibilityBatchResponse(BaseModel):
    document_type: str
    verification_status: str
    normalized_area_hectares: Optional[float] = None
    overall_confidence: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    confidence_threshold: float = 0.85
    next_action: NextAction
    eligible_schemes: list[str] = Field(default_factory=list)
    ineligible_schemes: list[str] = Field(default_factory=list)
    schemes_needing_information: list[str] = Field(default_factory=list)
    schemes_needing_verification: list[str] = Field(default_factory=list)
    schemes_pending: list[str] = Field(default_factory=list)
    matched_schemes: list[SchemeMatchItem] = Field(default_factory=list)
    conflicts: list[ConflictItem] = Field(default_factory=list)
    provenance_records: list[FieldProvenance] = Field(default_factory=list)
    original_ocr_snapshot: dict[str, Any] = Field(default_factory=dict)
    pending_confirmation_prompts: list[LowConfidenceField] = Field(default_factory=list)
    pending_follow_up_questions: list[FollowUpQuestion] = Field(default_factory=list)
    verified_applicant_payload: dict[str, Any] = Field(default_factory=dict)
    results: list[SchemeEligibilityResult] = Field(default_factory=list)
