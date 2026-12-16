
from typing import Optional, Literal
from pydantic import BaseModel, Field


class LandRecord(BaseModel):
    """
    Structured information extracted from a Madhya Pradesh
    Khasra or B-1 land record.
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
    extraction_confidence: Optional[float] = Field(
        default=None,
        ge=0.0,
        le=1.0
    )

    field_confidence: dict[str, float] = Field(default_factory=dict)
    raw_ocr_text: Optional[str] = None

    # This is a processing status, NOT legal ownership verification.
    verification_status: Literal[
        "not_verified",
        "pending_official_verification"
    ] = "not_verified"


class ExtractionResponse(BaseModel):
    success: bool
    filename: str
    document_type: str
    records: list[LandRecord] = Field(default_factory=list)
    message: str
