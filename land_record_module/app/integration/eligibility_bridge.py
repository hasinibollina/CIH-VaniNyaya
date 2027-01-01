import re
import sys
from pathlib import Path
from typing import Any, Optional

# Ensure sibling `eligibility_module` is importable without altering either project layout.
_REPO_ROOT = Path(__file__).resolve().parents[3]
_ELIGIBILITY_DIR = _REPO_ROOT / "eligibility_module"


def _load_eligibility_module():
    """Import EligibilityEvaluator and Pydantic input schemas from sibling eligibility_module."""
    if not _ELIGIBILITY_DIR.exists():
        raise FileNotFoundError(
            f"eligibility_module not found at expected location: {_ELIGIBILITY_DIR}"
        )

    repo_root_str = str(_REPO_ROOT)
    if repo_root_str not in sys.path:
        sys.path.insert(0, repo_root_str)

    from eligibility_module.app.engine.evaluator import EligibilityEvaluator
    from eligibility_module.app.schemas.applicant_profile import (
        ConflictResolution,
        EligibilityCheckRequest,
        LandRecordInput,
        RegistrationProfile,
        VoiceResponses,
    )

    return (
        EligibilityEvaluator,
        EligibilityCheckRequest,
        LandRecordInput,
        RegistrationProfile,
        VoiceResponses,
        ConflictResolution,
    )


def _normalize_district_for_matching(district: Optional[str]) -> Optional[str]:
    """
    Replace hyphens with spaces in district names (e.g. 'आगर-मालवा' -> 'आगर मालवा')
    so they match eligibility_module's mp_districts reference list without altering meaning.
    """
    if not district or not isinstance(district, str):
        return district
    normalized = re.sub(r"[-]+", " ", district)
    normalized = re.sub(r"\s+", " ", normalized).strip()
    return normalized or None


def _clean_optional_str(value: Any) -> Optional[str]:
    """Convert empty/whitespace strings to None; preserve non-empty strings."""
    if value is None:
        return None
    if not isinstance(value, str):
        return str(value)
    cleaned = value.strip()
    return cleaned if cleaned else None


def transform_ocr_to_land_records(extraction_response: dict[str, Any]) -> list[dict[str, Any]]:
    """
    Transform a Khasra or B-1 extraction response dict (from POST /api/extract)
    into a list of LandRecordInput-compatible dicts expected by eligibility_module.

    Raises ValueError if the input dict is incompatible or malformed.
    """
    if not isinstance(extraction_response, dict):
        raise ValueError("OCR extraction payload must be a dictionary.")

    document_type = extraction_response.get("document_type")
    if document_type not in {"Khasra", "B-1", "Unknown"}:
        raise ValueError(
            f"Unsupported or missing document_type: {document_type!r}. "
            "Expected 'Khasra', 'B-1', or 'Unknown'."
        )

    records = extraction_response.get("records")
    if not isinstance(records, list):
        raise ValueError("'records' must be a list in the OCR extraction response.")

    metadata = extraction_response.get("metadata") or {}
    if not isinstance(metadata, dict):
        raise ValueError("'metadata' must be a dictionary.")

    top_confidence = extraction_response.get("field_confidence") or {}
    if not isinstance(top_confidence, dict):
        top_confidence = {}

    source_document = _clean_optional_str(extraction_response.get("filename"))

    transformed: list[dict[str, Any]] = []

    for rec in records:
        if not isinstance(rec, dict):
            raise ValueError("Each entry in 'records' must be a dictionary.")

        rec_confidence = rec.get("field_confidence") or {}
        if not isinstance(rec_confidence, dict):
            rec_confidence = {}

        # Merge metadata-level and record-level confidences (record-level wins when present)
        merged_confidence: dict[str, float] = {}
        for key in (
            "district",
            "tehsil",
            "village",
            "record_year",
            "khata_number",
            "landholder_name",
            "father_or_husband_name",
            "khasra_number",
            "total_area",
            "area_unit",
            "land_share",
            "land_type",
            "crop_details",
        ):
            if key in rec_confidence and rec_confidence[key] is not None:
                merged_confidence[key] = max(0.0, min(1.0, float(rec_confidence[key])))
            elif key in top_confidence and top_confidence[key] is not None:
                merged_confidence[key] = max(0.0, min(1.0, float(top_confidence[key])))

        # Khasra emits 'share_confidence' per owner row; map it to 'land_share' confidence
        if "land_share" not in merged_confidence and rec.get("share_confidence") is not None:
            sc = float(rec["share_confidence"])
            merged_confidence["land_share"] = max(0.0, min(1.0, sc))

        raw_district = _clean_optional_str(rec.get("district") or metadata.get("district"))
        district = _normalize_district_for_matching(raw_district)
        tehsil = _clean_optional_str(rec.get("tehsil") or metadata.get("tehsil"))
        village = _clean_optional_str(rec.get("village") or metadata.get("village"))
        record_year = _clean_optional_str(rec.get("record_year") or metadata.get("record_year"))
        khata_number = _clean_optional_str(rec.get("khata_number") or metadata.get("khata_number"))

        landholder_name = _clean_optional_str(
            rec.get("landholder_name") or rec.get("owner_name_candidate")
        )
        father_or_husband_name = _clean_optional_str(rec.get("father_or_husband_name"))
        khasra_number = _clean_optional_str(rec.get("khasra_number"))
        total_area = _clean_optional_str(rec.get("total_area"))
        area_unit = _clean_optional_str(rec.get("area_unit"))
        land_share = _clean_optional_str(
            rec.get("land_share") or rec.get("ownership_share")
        )
        land_type = _clean_optional_str(rec.get("land_type"))
        crop_details = _clean_optional_str(rec.get("crop_details"))

        # Compute overall extraction_confidence honestly from available field confidences
        extraction_confidence = rec.get("extraction_confidence")
        if extraction_confidence is not None:
            extraction_confidence = max(0.0, min(1.0, float(extraction_confidence)))
        elif merged_confidence:
            positive = [v for v in merged_confidence.values() if v > 0]
            extraction_confidence = round(sum(positive) / len(positive), 4) if positive else None
        else:
            extraction_confidence = None

        transformed.append({
            "document_type": rec.get("document_type") or document_type,
            "district": district,
            "tehsil": tehsil,
            "village": village,
            "landholder_name": landholder_name,
            "father_or_husband_name": father_or_husband_name,
            "khata_number": khata_number,
            "khasra_number": khasra_number,
            "total_area": total_area,
            "area_unit": area_unit,
            "land_share": land_share,
            "land_type": land_type,
            "crop_details": crop_details,
            "record_year": record_year,
            "source_document": _clean_optional_str(rec.get("source_document")) or source_document,
            "extraction_confidence": extraction_confidence,
            "field_confidence": merged_confidence,
            "raw_ocr_text": _clean_optional_str(rec.get("raw_owner_text") or rec.get("raw_ocr_text")),
            # Never treat OCR output as officially verified legal ownership proof.
            "verification_status": "not_verified",
        })

    return transformed


def evaluate_with_eligibility_module(
    extraction_response: dict[str, Any],
    record_index: int = 0,
    registration_profile: Optional[dict[str, Any]] = None,
    voice_responses: Optional[dict[str, Any]] = None,
    confirmed_fields: Optional[list[str]] = None,
    field_overrides: Optional[dict[str, str]] = None,
    conflict_resolutions: Optional[list[dict[str, Any]]] = None,
    scheme_ids: Optional[list[str]] = None,
    spoken_query: Optional[str] = None,
    category_filter: Optional[str] = None,
) -> dict[str, Any]:
    """
    Transform OCR extraction output into eligibility_module's LandRecordInput
    and run the actual EligibilityEvaluator rules.
    """
    land_record_dicts = transform_ocr_to_land_records(extraction_response)

    if not land_record_dicts:
        raise ValueError("No landholder records available for eligibility evaluation.")

    if record_index < 0 or record_index >= len(land_record_dicts):
        raise ValueError(
            f"record_index {record_index} is out of range (0..{len(land_record_dicts) - 1})."
        )

    (
        EligibilityEvaluator,
        EligibilityCheckRequest,
        LandRecordInput,
        RegistrationProfile,
        VoiceResponses,
        ConflictResolution,
    ) = _load_eligibility_module()

    selected_record = LandRecordInput.model_validate(land_record_dicts[record_index])
    reg_model = (
        RegistrationProfile.model_validate(registration_profile)
        if registration_profile
        else None
    )
    voice_model = (
        VoiceResponses.model_validate(voice_responses)
        if voice_responses
        else VoiceResponses()
    )
    conflict_models = [
        ConflictResolution.model_validate(c)
        for c in (conflict_resolutions or [])
    ]

    request = EligibilityCheckRequest(
        land_record=selected_record,
        registration_profile=reg_model,
        voice_responses=voice_model,
        confirmed_fields=confirmed_fields or [],
        field_overrides=field_overrides or {},
        conflict_resolutions=conflict_models,
        scheme_ids=scheme_ids,
        spoken_query=spoken_query,
        category_filter=category_filter,
    )

    evaluator = EligibilityEvaluator()
    batch_response = evaluator.evaluate_all(request)

    return {
        "record_index": record_index,
        "available_records_count": len(land_record_dicts),
        "eligibility_input": selected_record.model_dump(),
        "eligibility_result": batch_response.model_dump(),
    }


def evaluate_all_landholders(
    extraction_response: dict[str, Any],
    registration_profile: Optional[dict[str, Any]] = None,
    voice_responses: Optional[dict[str, Any]] = None,
    confirmed_fields: Optional[list[str]] = None,
    scheme_ids: Optional[list[str]] = None,
) -> list[dict[str, Any]]:
    """Evaluate every landholder record present in a multi-owner extraction response."""
    land_record_dicts = transform_ocr_to_land_records(extraction_response)
    results = []
    for idx in range(len(land_record_dicts)):
        results.append(
            evaluate_with_eligibility_module(
                extraction_response=extraction_response,
                record_index=idx,
                registration_profile=registration_profile,
                voice_responses=voice_responses,
                confirmed_fields=confirmed_fields,
                scheme_ids=scheme_ids,
            )
        )
    return results
