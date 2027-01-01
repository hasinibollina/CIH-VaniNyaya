import json
import re
from dataclasses import dataclass
from typing import Any, Optional, Union

from pydantic import ValidationError

from ..schemas.applicant_profile import (
    ConflictResolution,
    ExtractionResponseInput,
    LandRecordInput,
    ProvenanceSource,
    RegistrationProfile,
)
from ..schemas.eligibility_result import ConflictItem, FieldProvenance
from .area_normalizer import parse_area_hectares

_OVERRIDABLE_LAND_FIELDS = {
    "document_type",
    "district",
    "tehsil",
    "village",
    "landholder_name",
    "father_or_husband_name",
    "khata_number",
    "khasra_number",
    "total_area",
    "area_unit",
    "land_share",
    "land_type",
    "crop_details",
    "record_year",
}

_TRACKED_OCR_FIELDS = [
    "district",
    "tehsil",
    "village",
    "landholder_name",
    "father_or_husband_name",
    "khata_number",
    "khasra_number",
    "total_area",
    "area_unit",
    "land_share",
    "land_type",
    "crop_details",
    "record_year",
]


@dataclass
class OcrAdaptationResult:
    ok: bool
    error_code: Optional[str] = None
    error_message: Optional[str] = None
    effective_record: Optional[LandRecordInput] = None
    original_ocr_snapshot: dict[str, Any] = None  # type: ignore[assignment]
    available_fields: list[str] = None  # type: ignore[assignment]
    missing_fields: list[str] = None  # type: ignore[assignment]
    conflicts: list[ConflictItem] = None  # type: ignore[assignment]
    provenance_records: list[FieldProvenance] = None  # type: ignore[assignment]
    effective_confirmed_fields: list[str] = None  # type: ignore[assignment]


def normalize_bilingual_text(value: Optional[str]) -> str:
    """Normalize whitespace and bilingual parenthetical labels like 'सीहोर (Sehore)'."""
    if not value:
        return ""
    return re.sub(r"\s+", " ", value).strip().lower()


def _extract_tokens(value: str) -> set[str]:
    """Extract alphanumeric/Devanagari tokens to compare bilingual variants cleanly."""
    cleaned = normalize_bilingual_text(value)
    return {tok for tok in re.split(r"[\s(),./-]+", cleaned) if tok}


def _values_conflict(ocr_val: str, reg_val: str) -> bool:
    """
    Detect genuine disagreement while allowing bilingual pairs like
    'आशा पटेल (Asha Patel)' vs 'Asha Patel' or 'सीहोर (Sehore)' vs 'Sehore'.
    """
    norm_ocr = normalize_bilingual_text(ocr_val)
    norm_reg = normalize_bilingual_text(reg_val)
    if not norm_ocr or not norm_reg:
        return False
    if norm_ocr == norm_reg:
        return False
    if norm_ocr in norm_reg or norm_reg in norm_ocr:
        return False
    ocr_tokens = _extract_tokens(ocr_val)
    reg_tokens = _extract_tokens(reg_val)
    if ocr_tokens and reg_tokens and (ocr_tokens <= reg_tokens or reg_tokens <= ocr_tokens):
        return False
    return True


def parse_raw_ocr_payload(
    raw_payload: Union[str, dict[str, Any], ExtractionResponseInput, LandRecordInput],
    record_index: int = 0,
) -> tuple[Optional[LandRecordInput], Optional[str], Optional[str]]:
    """
    Safely parse raw OCR JSON/dict into LandRecordInput.
    Returns (record, error_code, error_message).
    """
    if raw_payload is None:
        return None, "ocr_json_missing", "OCR payload is missing."

    data: Any = raw_payload
    if isinstance(raw_payload, str):
        if not raw_payload.strip():
            return None, "ocr_json_missing", "OCR JSON string is empty."
        try:
            data = json.loads(raw_payload)
        except json.JSONDecodeError as exc:
            return None, "invalid_json", f"Malformed OCR JSON: {exc.msg}"

    if isinstance(data, ExtractionResponseInput):
        if not data.success or not data.records:
            return None, "ocr_extraction_failed", data.message or "OCR extraction did not succeed."
        if record_index >= len(data.records):
            return None, "invalid_record_index", f"record_index {record_index} out of range."
        return data.records[record_index], None, None

    if isinstance(data, LandRecordInput):
        return data, None, None

    if not isinstance(data, dict):
        return None, "invalid_json", "OCR payload must be a JSON object."

    if "records" in data or "success" in data:
        try:
            ext = ExtractionResponseInput.model_validate(data)
        except ValidationError as exc:
            return None, "invalid_json", f"Invalid ExtractionResponse schema: {exc.errors()}"
        if not ext.success or not ext.records:
            return None, "ocr_extraction_failed", ext.message or "OCR extraction failed or returned no records."
        if record_index >= len(ext.records):
            return None, "invalid_record_index", f"record_index {record_index} out of range."
        return ext.records[record_index], None, None

    try:
        record = LandRecordInput.model_validate(data)
    except ValidationError as exc:
        return None, "invalid_json", f"Invalid LandRecord schema: {exc.errors()}"

    return record, None, None


def adapt_and_normalize_ocr(
    land_record: Optional[LandRecordInput],
    registration_profile: Optional[RegistrationProfile] = None,
    confirmed_fields: Optional[list[str]] = None,
    field_overrides: Optional[dict[str, str]] = None,
    conflict_resolutions: Optional[list[ConflictResolution]] = None,
    officially_verified_fields: Optional[list[str]] = None,
) -> OcrAdaptationResult:
    """
    Build normalized applicant land record while preserving original OCR values,
    tracking provenance (ocr_extracted / registration_info / user_confirmed / officially_verified),
    and flagging discrepancies between OCR and registration info without silently overwriting.
    """
    base_record = land_record or LandRecordInput()
    original_snapshot = base_record.model_dump(exclude={"raw_ocr_text"})

    available_fields = [
        f for f in _TRACKED_OCR_FIELDS
        if getattr(base_record, f, None) is not None
        and str(getattr(base_record, f)).strip() != ""
    ]
    missing_fields = [f for f in _TRACKED_OCR_FIELDS if f not in available_fields]

    resolutions_map = {r.field: r for r in (conflict_resolutions or [])}
    overrides = {
        k: v
        for k, v in (field_overrides or {}).items()
        if k in _OVERRIDABLE_LAND_FIELDS and v is not None and str(v).strip() != ""
    }
    confirmed_set = set(confirmed_fields or [])
    verified_set = set(officially_verified_fields or [])
    if base_record.verification_status == "pending_official_verification":
        # Still NOT treated as officially verified until explicit official verification
        pass

    reg_comparisons: list[tuple[str, Optional[str], Optional[str], str, str]] = []
    if registration_profile is not None:
        reg_comparisons = [
            (
                "landholder_name",
                base_record.landholder_name,
                registration_profile.full_name,
                "Name on document differs from registration name. Which one is right?",
                "दस्तावेज़ और पंजीकरण में नाम अलग है। कौन सा सही है?",
            ),
            (
                "district",
                base_record.district,
                registration_profile.district,
                "District on document differs from registration district. Which one is right?",
                "दस्तावेज़ और पंजीकरण में जिला अलग है। कौन सा सही है?",
            ),
            (
                "village",
                base_record.village,
                registration_profile.village,
                "Village on document differs from registration village. Which one is right?",
                "दस्तावेज़ और पंजीकरण में गाँव अलग है। कौन सा सही है?",
            ),
        ]

    conflicts: list[ConflictItem] = []
    updates: dict[str, Any] = dict(overrides)
    resolved_fields: set[str] = set(overrides.keys())

    for field_name, ocr_val, reg_val, prompt_en, prompt_hi in reg_comparisons:
        if not ocr_val or not reg_val:
            continue
        if field_name in overrides:
            continue
        if _values_conflict(ocr_val, reg_val):
            res = resolutions_map.get(field_name)
            if res is None:
                conflicts.append(
                    ConflictItem(
                        field=field_name,
                        ocr_value=ocr_val,
                        registration_value=reg_val,
                        prompt_en=prompt_en,
                        prompt_hi=prompt_hi,
                    )
                )
            else:
                resolved_fields.add(field_name)
                if res.resolution == "use_registration":
                    updates[field_name] = reg_val
                elif res.resolution == "custom" and res.custom_value:
                    updates[field_name] = res.custom_value
                # use_ocr retains base_record's OCR value

    # Check land area conflict if both OCR and registration specify positive numeric area
    if (
        registration_profile is not None
        and base_record.total_area
        and registration_profile.area
        and "total_area" not in overrides
    ):
        ocr_ha = parse_area_hectares(base_record.total_area, base_record.area_unit)
        reg_ha = parse_area_hectares(registration_profile.area, registration_profile.unit)
        if ocr_ha is not None and reg_ha is not None and abs(ocr_ha - reg_ha) > 0.05:
            res = resolutions_map.get("total_area")
            if res is None:
                conflicts.append(
                    ConflictItem(
                        field="total_area",
                        ocr_value=f"{base_record.total_area} {base_record.area_unit or ''}".strip(),
                        registration_value=f"{registration_profile.area} {registration_profile.unit or ''}".strip(),
                        prompt_en="Land area on document differs from registration area. Which one is right?",
                        prompt_hi="दस्तावेज़ और पंजीकरण में भूमि का रकबा अलग है। कौन सा सही है?",
                    )
                )
            else:
                resolved_fields.add("total_area")
                if res.resolution == "use_registration":
                    updates["total_area"] = registration_profile.area
                    if registration_profile.unit:
                        updates["area_unit"] = registration_profile.unit
                elif res.resolution == "custom" and res.custom_value:
                    updates["total_area"] = res.custom_value

    effective_record = base_record.model_copy(update=updates) if updates else base_record
    effective_confirmed = list(
        dict.fromkeys([*confirmed_set, *resolved_fields, *overrides.keys()])
    )

    provenance_records: list[FieldProvenance] = []
    reg_lookup = {
        "landholder_name": registration_profile.full_name if registration_profile else None,
        "district": registration_profile.district if registration_profile else None,
        "tehsil": registration_profile.tehsil if registration_profile else None,
        "village": registration_profile.village if registration_profile else None,
        "total_area": registration_profile.area if registration_profile else None,
    }
    for field_name in _TRACKED_OCR_FIELDS:
        eff_val = getattr(effective_record, field_name, None)
        orig_val = getattr(base_record, field_name, None)
        reg_val = reg_lookup.get(field_name)
        if eff_val is None and reg_val is None:
            continue

        prov: ProvenanceSource
        if field_name in verified_set:
            prov = "officially_verified"
        elif field_name in effective_confirmed:
            prov = "user_confirmed"
        elif orig_val is not None and str(orig_val).strip() != "":
            prov = "ocr_extracted"
        else:
            prov = "registration_info"

        provenance_records.append(
            FieldProvenance(
                field=field_name,
                effective_value=str(eff_val) if eff_val is not None else None,
                provenance=prov,
                original_ocr_value=str(orig_val) if orig_val is not None else None,
                registration_value=str(reg_val) if reg_val is not None else None,
                confidence=base_record.field_confidence.get(
                    field_name, base_record.extraction_confidence
                ),
            )
        )

    return OcrAdaptationResult(
        ok=True,
        effective_record=effective_record,
        original_ocr_snapshot=original_snapshot,
        available_fields=available_fields,
        missing_fields=missing_fields,
        conflicts=conflicts,
        provenance_records=provenance_records,
        effective_confirmed_fields=effective_confirmed,
    )
