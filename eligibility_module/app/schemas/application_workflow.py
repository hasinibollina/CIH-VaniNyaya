from typing import Any, Literal, Optional
from pydantic import BaseModel, Field

from .applicant_profile import EligibilityCheckRequest

VerificationLevel = Literal[
    "user_provided",
    "ocr_confirmed",
    "officially_verified",
]

PortalStatus = Literal[
    "DRAFT_PREPARED",
    "PORTAL_OTP_PENDING",
    "OTP_VERIFIED",
    "SUBMITTED",
    "PENDING",
    "MANUAL_PORTAL_REQUIRED",
    "FAILED",
]


class PreparedApplicationField(BaseModel):
    field_key: str
    label_en: str
    label_hi: str
    value: Optional[str] = None
    source: str
    verification_level: VerificationLevel
    required: bool
    format: str
    valid: bool
    error_en: Optional[str] = None
    error_hi: Optional[str] = None


class ApplicationPrepareRequest(BaseModel):
    scheme_id: str
    eligibility_request: EligibilityCheckRequest


class ApplicationPrepareResponse(BaseModel):
    draft_id: str
    scheme_id: str
    ui_id: str
    scheme_name: str
    scheme_name_hi: str
    eligibility_status: str
    ready_to_proceed: bool
    fields: list[PreparedApplicationField] = Field(default_factory=list)
    missing_mandatory_fields: list[str] = Field(default_factory=list)
    format_errors: list[str] = Field(default_factory=list)
    portal_info: dict[str, Any] = Field(default_factory=dict)
    verification_requirements: list[str] = Field(default_factory=list)
    message_en: str
    message_hi: str


class PortalOtpRequest(BaseModel):
    draft_id: str
    mobile_number: str
    demo_mode: bool = False
    simulate_portal_unavailable: bool = False


class PortalOtpVerifyRequest(BaseModel):
    draft_id: str
    otp_code: str


class PortalSubmitRequest(BaseModel):
    draft_id: str
    applicant_confirmed: bool
    submission_channel: Literal["assisted_manual_confirm", "sandbox_simulation"] = (
        "assisted_manual_confirm"
    )
    manual_portal_reference: Optional[str] = None
    simulate_submission_failure: bool = False


class PortalWorkflowResponse(BaseModel):
    draft_id: str
    scheme_id: str
    status: PortalStatus
    otp_verified: bool = False
    is_simulated_portal: bool = False
    portal_url: str = ""
    application_reference: Optional[str] = None
    expires_in_seconds: Optional[int] = None
    sandbox_otp_hint: Optional[str] = None
    message_en: str
    message_hi: str
    submitted_payload_summary: dict[str, Any] = Field(default_factory=dict)
