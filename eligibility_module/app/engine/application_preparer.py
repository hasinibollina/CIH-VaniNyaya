import re
import uuid
from typing import Any, Optional

from ..schemas.applicant_profile import EligibilityCheckRequest, LandRecordInput, RegistrationProfile
from ..schemas.application_workflow import (
    ApplicationPrepareRequest,
    ApplicationPrepareResponse,
    PreparedApplicationField,
    VerificationLevel,
)
from .area_normalizer import parse_area_hectares
from .evaluator import EligibilityEvaluator
from .ocr_adapter import adapt_and_normalize_ocr

_MOBILE_RE = re.compile(r"^[6-9]\d{9}$")
_PINCODE_RE = re.compile(r"^\d{6}$")
_KHASRA_RE = re.compile(r"^[A-Za-z0-9\u0900-\u097F/\-\s]{1,40}$")


def _validate_format(fmt: str, value: Optional[str]) -> tuple[bool, Optional[str], Optional[str]]:
    if value is None or not str(value).strip():
        return False, "Value is missing.", "जानकारी उपलब्ध नहीं है।"

    text = str(value).strip()
    if fmt == "mobile_10":
        digits = re.sub(r"\D", "", text)
        if digits.startswith("91") and len(digits) == 12:
            digits = digits[2:]
        if not _MOBILE_RE.match(digits):
            return (
                False,
                "Must be a valid 10-digit Indian mobile number.",
                "मान्य 10 अंकों का मोबाइल नंबर आवश्यक है।",
            )
    elif fmt == "positive_number":
        try:
            if float(text) <= 0:
                raise ValueError
        except ValueError:
            return (
                False,
                "Must be a positive number greater than 0.",
                "शून्य से अधिक मान्य संख्या आवश्यक है।",
            )
    elif fmt == "pincode_6":
        if not _PINCODE_RE.match(text):
            return False, "Must be a 6-digit PIN code.", "6 अंकों का पिन कोड आवश्यक है।"
    elif fmt == "khasra_code":
        if not _KHASRA_RE.match(text):
            return False, "Invalid Khasra number format.", "खसरा संख्या का प्रारूप सही नहीं है।"

    return True, None, None


def prepare_application_data(
    evaluator: EligibilityEvaluator,
    request: ApplicationPrepareRequest,
) -> ApplicationPrepareResponse:
    """
    Map confirmed applicant & OCR information to scheme-specific application fields,
    validate mandatory values & formats, and preserve verification provenance.
    Never fabricates missing values.
    """
    scheme = evaluator.get_scheme(request.scheme_id)
    if scheme is None:
        raise ValueError(f"Unknown scheme_id: {request.scheme_id}")

    elig_req: EligibilityCheckRequest = request.eligibility_request
    elig_result = evaluator.evaluate_scheme(scheme, elig_req)

    adapted = adapt_and_normalize_ocr(
        land_record=elig_req.land_record,
        registration_profile=elig_req.registration_profile,
        confirmed_fields=elig_req.confirmed_fields,
        field_overrides=elig_req.field_overrides,
        conflict_resolutions=elig_req.conflict_resolutions,
        officially_verified_fields=elig_req.officially_verified_fields,
    )
    record: LandRecordInput = adapted.effective_record or LandRecordInput()
    reg: RegistrationProfile = elig_req.registration_profile or RegistrationProfile()
    normalized_area = parse_area_hectares(record.total_area, record.area_unit)
    confirmed_set = set(adapted.effective_confirmed_fields)
    verified_set = set(elig_req.officially_verified_fields)

    prepared_fields: list[PreparedApplicationField] = []
    missing_mandatory: list[str] = []
    format_errors: list[str] = []

    for mapping in scheme.get("application_field_mapping", []):
        source_spec = mapping["source"]
        raw_val, verification_level = _resolve_mapped_value(
            source_spec=source_spec,
            record=record,
            reg=reg,
            normalized_area=normalized_area,
            confirmed_set=confirmed_set,
            verified_set=verified_set,
        )

        required = bool(mapping.get("required", True))
        fmt = mapping.get("format", "text")
        is_present = raw_val is not None and str(raw_val).strip() != ""

        if not is_present:
            valid = not required
            err_en = "Mandatory field missing." if required else None
            err_hi = "अनिवार्य जानकारी उपलब्ध नहीं है।" if required else None
            if required:
                missing_mandatory.append(mapping["field_key"])
        else:
            valid, err_en, err_hi = _validate_format(fmt, raw_val)
            if not valid:
                format_errors.append(f"{mapping['field_key']}: {err_en}")

        prepared_fields.append(
            PreparedApplicationField(
                field_key=mapping["field_key"],
                label_en=mapping["label_en"],
                label_hi=mapping["label_hi"],
                value=str(raw_val).strip() if is_present else None,
                source=source_spec,
                verification_level=verification_level,
                required=required,
                format=fmt,
                valid=valid,
                error_en=err_en,
                error_hi=err_hi,
            )
        )

    is_eligible = elig_result.status == "ELIGIBLE"
    ready_to_proceed = is_eligible and not missing_mandatory and not format_errors

    if not is_eligible:
        msg_en = (
            f"Cannot proceed to application until eligibility is confirmed "
            f"(current status: {elig_result.status})."
        )
        msg_hi = (
            f"पात्रता की पुष्टि होने से पहले आवेदन आगे नहीं बढ़ सकता "
            f"(वर्तमान स्थिति: {elig_result.status})।"
        )
    elif missing_mandatory or format_errors:
        msg_en = "Some mandatory application fields are missing or need format correction."
        msg_hi = "कुछ अनिवार्य आवेदन विवरण अधूरे हैं या सुधार की आवश्यकता है।"
    else:
        msg_en = "Application payload prepared and validated. Ready for official portal OTP step."
        msg_hi = "आवेदन विवरण तैयार और सत्यापित है। अब पोर्टल OTP चरण के लिए आगे बढ़ें।"

    return ApplicationPrepareResponse(
        draft_id=f"draft-{uuid.uuid4().hex[:10]}",
        scheme_id=scheme["scheme_id"],
        ui_id=scheme.get("ui_id", scheme["scheme_id"].lower()),
        scheme_name=scheme["scheme_name"],
        scheme_name_hi=scheme["scheme_name_hi"],
        eligibility_status=elig_result.status,
        ready_to_proceed=ready_to_proceed,
        fields=prepared_fields,
        missing_mandatory_fields=missing_mandatory,
        format_errors=format_errors,
        portal_info=scheme.get("application_portal", {}),
        verification_requirements=scheme.get("verification_requirements", []),
        message_en=msg_en,
        message_hi=msg_hi,
    )


def _resolve_mapped_value(
    source_spec: str,
    record: LandRecordInput,
    reg: RegistrationProfile,
    normalized_area: Optional[float],
    confirmed_set: set[str],
    verified_set: set[str],
) -> tuple[Optional[str], VerificationLevel]:
    if source_spec.startswith("land_record."):
        field_name = source_spec.split(".", 1)[1]
        val = getattr(record, field_name, None)
        if not val and field_name == "landholder_name":
            return reg.full_name, "user_provided"
        if not val and field_name in {"district", "tehsil", "village"}:
            return getattr(reg, field_name, None), "user_provided"
        if field_name in verified_set:
            return val, "officially_verified"
        if field_name in confirmed_set:
            return val, "ocr_confirmed"
        return val, "ocr_confirmed" if val else "user_provided"

    if source_spec == "computed.normalized_area_hectares":
        if normalized_area is not None:
            level: VerificationLevel = (
                "officially_verified"
                if "total_area" in verified_set
                else "ocr_confirmed"
            )
            return f"{normalized_area:.2f}", level
        reg_area = parse_area_hectares(reg.area, reg.unit)
        return (f"{reg_area:.2f}" if reg_area is not None else None), "user_provided"

    if source_spec == "applicant.full_name":
        if record.landholder_name:
            return record.landholder_name, (
                "officially_verified" if "landholder_name" in verified_set else "ocr_confirmed"
            )
        return reg.full_name, "user_provided"

    if source_spec == "applicant.mobile":
        digits = re.sub(r"\D", "", reg.mobile or "")
        if digits.startswith("91") and len(digits) == 12:
            digits = digits[2:]
        return (digits or None), "user_provided"

    if source_spec == "applicant.district":
        if record.district:
            return record.district, (
                "officially_verified" if "district" in verified_set else "ocr_confirmed"
            )
        return reg.district, "user_provided"

    if source_spec == "applicant.village_or_address":
        if record.village:
            return record.village, (
                "officially_verified" if "village" in verified_set else "ocr_confirmed"
            )
        parts = [p for p in [reg.village, reg.tehsil, reg.district] if p]
        return (", ".join(parts) if parts else None), "user_provided"

    return None, "user_provided"
