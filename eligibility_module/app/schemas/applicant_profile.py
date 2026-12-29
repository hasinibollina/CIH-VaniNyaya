from typing import Literal, Optional
from pydantic import BaseModel, Field


class LandRecordInput(BaseModel):
    """
    Mirrors Member 1's LandRecord contract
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
    """
    Mirrors Member 1's ExtractionResponse JSON output
    (land_record_module/app/schemas/land_record.py on feat/LandRecord).
    """

    success: bool
    filename: str
    document_type: str
    records: list[LandRecordInput] = Field(default_factory=list)
    message: str = ""


class VoiceResponses(BaseModel):
    """Structured answers collected from the user via voice Q&A."""

    # PM-KISAN & MMKKY exclusion / prerequisite fields
    is_institutional_landholder: Optional[bool] = None
    paid_income_tax_last_year: Optional[bool] = None
    is_govt_or_pse_employee: Optional[bool] = None
    is_group_d_mts: Optional[bool] = None
    monthly_pension: Optional[float] = Field(default=None, ge=0.0)
    holds_constitutional_or_political_post: Optional[bool] = None
    is_registered_professional: Optional[bool] = None
    is_nri: Optional[bool] = None

    # MMKKY specific
    has_pm_kisan_registration: Optional[bool] = None
    pm_kisan_ekyc_done: Optional[bool] = None

    # PMFBY, KCC & PM-KUSUM specific
    farmer_category: Optional[Literal["owner", "tenant", "sharecropper"]] = None
    has_active_kcc_loan: Optional[bool] = None
    has_overdue_crop_loan: Optional[bool] = None
    has_irrigation_water_source: Optional[bool] = None

    # Allows future schemes added via JSON rules without changing Python schemas
    extra: dict[str, object] = Field(default_factory=dict)


class EligibilityCheckRequest(BaseModel):
    """Input payload combining extracted land record and voice-collected answers."""

    land_record: LandRecordInput
    voice_responses: VoiceResponses = Field(default_factory=VoiceResponses)
    confirmed_fields: list[str] = Field(
        default_factory=list,
        description="LandRecord field names confirmed aloud by the farmer.",
    )
    field_overrides: dict[str, str] = Field(
        default_factory=dict,
        description=(
            "Voice-corrected values for low-confidence LandRecord fields "
            "(e.g. {'district': 'इंदौर', 'total_area': '1.50'})."
        ),
    )
    confidence_retry_exhausted: bool = Field(
        default=False,
        description="Set true if voice confirmation failed or user remained uncertain.",
    )
    scheme_ids: Optional[list[str]] = Field(
        default=None,
        description="Optional filter of scheme IDs to evaluate; defaults to all loaded schemes.",
    )


class OcrEligibilityRequest(BaseModel):
    """Direct wrapper for Member 1's ExtractionResponse JSON plus optional voice answers."""

    extraction: ExtractionResponseInput
    record_index: int = Field(
        default=0,
        ge=0,
        description="Which extracted LandRecord entry to evaluate if multiple records exist.",
    )
    voice_responses: VoiceResponses = Field(default_factory=VoiceResponses)
    confirmed_fields: list[str] = Field(default_factory=list)
    field_overrides: dict[str, str] = Field(default_factory=dict)
    confidence_retry_exhausted: bool = False
    scheme_ids: Optional[list[str]] = None
