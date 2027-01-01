from typing import Any, Optional

from ..schemas.applicant_profile import LandRecordInput
from ..schemas.eligibility_result import LowConfidenceField

_FIELD_LABELS_HI = {
    "district": "जिला",
    "tehsil": "तहसील",
    "village": "ग्राम",
    "landholder_name": "भूमिस्वामी का नाम",
    "khata_number": "खाता संख्या",
    "khasra_number": "खसरा संख्या",
    "total_area": "कुल क्षेत्रफल",
    "land_type": "भूमि का प्रकार",
    "crop_details": "फसल विवरण",
    "record_year": "अभिलेख वर्ष",
}


def collect_referenced_land_fields(rules: list[dict[str, Any]]) -> list[str]:
    """Extract ordered unique LandRecord fields referenced by a scheme's rules."""
    fields: list[str] = []

    def _visit(node: dict[str, Any]) -> None:
        if node.get("source") == "land_record" and node.get("field"):
            field_name = node["field"]
            if field_name not in fields:
                fields.append(field_name)
        for child in node.get("any_of", []):
            _visit(child)
        for child in node.get("all_of", []):
            _visit(child)

    for rule in rules:
        _visit(rule)
    return fields


def find_low_confidence_fields(
    land_record: LandRecordInput,
    rules: list[dict[str, Any]],
    min_confidence: float,
    confirmed_fields: list[str],
) -> list[LowConfidenceField]:
    """
    Enforce README's 85% confidence verification policy:
    any referenced LandRecord field with confidence < min_confidence
    that has not yet been confirmed aloud must be flagged.
    """
    confirmed = set(confirmed_fields)
    referenced = collect_referenced_land_fields(rules)
    flagged: list[LowConfidenceField] = []

    for field_name in referenced:
        if field_name in confirmed:
            continue
        raw_val = getattr(land_record, field_name, None)
        if raw_val is None or (isinstance(raw_val, str) and not raw_val.strip()):
            continue

        score = land_record.field_confidence.get(
            field_name,
            land_record.extraction_confidence,
        )
        if score is not None and score < min_confidence:
            label_hi = _FIELD_LABELS_HI.get(field_name, field_name)
            flagged.append(
                LowConfidenceField(
                    field=field_name,
                    extracted_value=str(raw_val),
                    confidence=round(score, 3),
                    prompt_en=(
                        f"Your land record shows {field_name} as '{raw_val}' "
                        f"(confidence {int(score * 100)}%). Is this correct?"
                    ),
                    prompt_hi=(
                        f"आपके भूमि अभिलेख में {label_hi} '{raw_val}' पढ़ा गया है। "
                        f"क्या यह सही है?"
                    ),
                )
            )
    return flagged


def compute_overall_confidence(
    land_record: LandRecordInput,
    referenced_fields: list[str],
    confirmed_fields: list[str],
) -> Optional[float]:
    """
    Compute the effective overall OCR confidence across referenced fields.
    Fields confirmed or corrected by voice are treated as confidence 1.0.
    """
    confirmed = set(confirmed_fields)
    scores: list[float] = []

    for field_name in referenced_fields:
        raw_val = getattr(land_record, field_name, None)
        if raw_val is None or (isinstance(raw_val, str) and not raw_val.strip()):
            continue
        if field_name in confirmed:
            scores.append(1.0)
            continue
        score = land_record.field_confidence.get(
            field_name,
            land_record.extraction_confidence,
        )
        if score is not None:
            scores.append(float(score))

    if scores:
        return round(sum(scores) / len(scores), 3)
    if land_record.extraction_confidence is not None:
        return round(float(land_record.extraction_confidence), 3)
    return None
