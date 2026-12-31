from typing import Any, Literal, Optional, Union
from pydantic import BaseModel, Field


ProvenanceSource = Literal[
    "ocr_extracted",
    "registration_info",
    "user_confirmed",
    "officially_verified",
]


class LandRecordInput(BaseModel):
    """
    Mirrors Teammate 1's LandRecord contract
    (land_record_module/app/schemas/land_record.py on feat/LandRecord).
    """

    document_type: Literal["Khasra", "B-1", "Unknown"] = "Unknown"

    # Location details
    district: Optional[str] = None
    tehsil: Optional[str] = None
    village: Optional[str] = None

    # Ownership and account details
    landholder_name: Optional[str] = None
    father_or_husband_name: Optional[str] = None
    khata_number: Optional[str] = None

    # Land and survey details
    khasra_number: Optional[str] = None
    total_area: Optional[str] = None
    area_unit: Optional[str] = None
    land_share: Optional[str] = None
    land_type: Optional[str] = None

    # Additional record details
    crop_details: Optional[str] = None
    record_year: Optional[str] = None

    # Extraction information
    source_document: Optional[str] = None
    extraction_confidence: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    field_confidence: dict[str, float] = Field(default_factory=dict)
    raw_ocr_text: Optional[str] = None

    # Processing status, NOT legal ownership verification.
    verification_status: Literal[
        "not_verified",
        "pending_official_verification",
    ] = "not_verified"


class ExtractionResponseInput(BaseModel):
    """Mirrors Teammate 1's ExtractionResponse JSON output."""

    success: bool
    filename: str
    document_type: str
    records: list[LandRecordInput] = Field(default_factory=list)
    message: str = ""


class RegistrationProfile(BaseModel):
    """Applicant details captured during onboarding and registration."""

    full_name: Optional[str] = None
    mobile: Optional[str] = None
    state: Optional[str] = None
    district: Optional[str] = None
    tehsil: Optional[str] = None
    village: Optional[str] = None
    pincode: Optional[str] = None
    ownership: Optional[str] = None
    area: Optional[str] = None
    unit: Optional[str] = None
    is_non_farmer: bool = False


class ConflictResolution(BaseModel):
    """Explicit user choice when OCR and registration information disagree."""

    field: str
    resolution: Literal["use_ocr", "use_registration", "custom"]
    custom_value: Optional[str] = None


class VoiceAnswerRecord(BaseModel):
    """Stores a single structured voice/UI answer with provenance."""

    field: str
    value: Union[bool, float, str]
    source: Literal["voice", "button", "text"] = "button"
    confirmed: bool = True


class VoiceResponses(BaseModel):
    """
    Structured answers collected via the voice assistant or UI buttons.
    Accepts booleans or explicit 'yes' / 'no' / 'not_sure' strings.
    """

    # PM-KISAN & MMKKY
    is_institutional_landholder: Optional[Union[bool, str]] = None
    paid_income_tax_last_year: Optional[Union[bool, str]] = None
    is_govt_or_pse_employee: Optional[Union[bool, str]] = None
    is_group_d_mts: Optional[Union[bool, str]] = None
    monthly_pension: Optional[Union[float, str]] = None
    holds_constitutional_or_political_post: Optional[Union[bool, str]] = None
    is_registered_professional: Optional[Union[bool, str]] = None
    is_nri: Optional[Union[bool, str]] = None
    has_pm_kisan_registration: Optional[Union[bool, str]] = None
    pm_kisan_ekyc_done: Optional[Union[bool, str]] = None

    # PMFBY, KCC & PM-KUSUM
    farmer_category: Optional[str] = None
    has_active_kcc_loan: Optional[Union[bool, str]] = None
    has_overdue_crop_loan: Optional[Union[bool, str]] = None
    has_irrigation_water_source: Optional[Union[bool, str]] = None

    # PMMY (MUDRA)
    is_income_generating_enterprise: Optional[Union[bool, str]] = None
    has_bank_loan_default: Optional[Union[bool, str]] = None
    has_identity_and_address_proof: Optional[Union[bool, str]] = None

    # Provenance & future JSON-defined fields
    answer_sources: dict[str, Literal["voice", "button", "text"]] = Field(default_factory=dict)
    extra: dict[str, Any] = Field(default_factory=dict)


class EligibilityCheckRequest(BaseModel):
    """Input payload combining OCR land record, registration profile, and voice answers."""

    land_record: Optional[LandRecordInput] = None
    registration_profile: Optional[RegistrationProfile] = None
    voice_responses: VoiceResponses = Field(default_factory=VoiceResponses)
    confirmed_fields: list[str] = Field(
        default_factory=list,
        description="LandRecord field names explicitly confirmed by the applicant.",
    )
    field_overrides: dict[str, str] = Field(
        default_factory=dict,
        description="Explicit user-corrected values for OCR fields.",
    )
    conflict_resolutions: list[ConflictResolution] = Field(default_factory=list)
    officially_verified_fields: list[str] = Field(
        default_factory=list,
        description="Fields verified against official government records/APIs.",
    )
    confidence_retry_exhausted: bool = False
    scheme_ids: Optional[list[str]] = None
    spoken_query: Optional[str] = None
    category_filter: Optional[Literal["farming", "business"]] = None


class OcrEligibilityRequest(BaseModel):
    """Direct wrapper accepting Teammate 1's ExtractionResponse JSON (or raw payload)."""

    extraction: ExtractionResponseInput
    record_index: int = Field(default=0, ge=0)
    registration_profile: Optional[RegistrationProfile] = None
    voice_responses: VoiceResponses = Field(default_factory=VoiceResponses)
    confirmed_fields: list[str] = Field(default_factory=list)
    field_overrides: dict[str, str] = Field(default_factory=dict)
    conflict_resolutions: list[ConflictResolution] = Field(default_factory=list)
    officially_verified_fields: list[str] = Field(default_factory=list)
    confidence_retry_exhausted: bool = False
    scheme_ids: Optional[list[str]] = None
    spoken_query: Optional[str] = None
    category_filter: Optional[Literal["farming", "business"]] = None
