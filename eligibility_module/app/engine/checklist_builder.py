from ..schemas.applicant_profile import LandRecordInput, VoiceResponses
from ..schemas.eligibility_result import LowConfidenceField
from .area_normalizer import parse_share_fraction


def build_csc_checklist(
    scheme: dict,
    land_record: LandRecordInput,
    voice_responses: VoiceResponses,
    low_confidence_fields: list[LowConfidenceField],
    missing_land_fields: list[str],
) -> list[str]:
    """
    Generate an actionable CSC / Patwari verification checklist for external checks,
    low-confidence extractions, joint-share holdings, or tenant cases.
    """
    checklist: list[str] = list(scheme.get("csc_verification_notes", []))

    if land_record.verification_status != "pending_official_verification":
        checklist.append(
            "OCR extraction is not legal ownership proof; verify Khasra/B-1 on MP Bhulekh / SAARA portal."
        )

    share = parse_share_fraction(land_record.land_share)
    if share is not None and share < 1.0:
        checklist.append(
            f"Joint landholding detected (share: {land_record.land_share}); confirm individual cultivable share at CSC/Patwari."
        )

    if voice_responses.farmer_category in {"tenant", "sharecropper"}:
        checklist.append(
            "Tenant/sharecropper declared: attach notarized landowner consent or registered lease agreement."
        )

    if low_confidence_fields:
        names = ", ".join(item.field for item in low_confidence_fields)
        checklist.append(
            f"Uncertain OCR fields ({names}) require manual document inspection or clearer photo."
        )

    if missing_land_fields:
        names = ", ".join(missing_land_fields)
        checklist.append(
            f"Missing land record fields ({names}); verify original Khasra/B-1 copy at CSC."
        )

    # Preserve order while deduplicating
    return list(dict.fromkeys(checklist))
