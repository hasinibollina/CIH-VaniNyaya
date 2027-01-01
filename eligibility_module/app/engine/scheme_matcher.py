import re
from typing import Any, Optional

from ..schemas.applicant_profile import LandRecordInput, RegistrationProfile
from ..schemas.eligibility_result import SchemeMatchItem
from .ocr_adapter import normalize_bilingual_text

_BUSINESS_TERMS = re.compile(
    r"mudra|business|shop|loan|karobar|dukan|trade|dairy|craft|enterprise|"
    r"मुद्रा|कारोबार|व्यवसाय|दुकान|कर्ज़|लोन|धंधा",
    re.IGNORECASE,
)
_FARMING_TERMS = re.compile(
    r"kisan|kheti|farm|crop|bima|fasal|land|zameen|pump|solar|msp|kcc|"
    r"किसान|खेती|ज़मीन|फसल|बीमा|सोलर|पंप|ऋण",
    re.IGNORECASE,
)


def match_relevant_schemes(
    schemes: dict[str, dict[str, Any]],
    mp_districts: list[str],
    land_record: Optional[LandRecordInput] = None,
    registration: Optional[RegistrationProfile] = None,
    spoken_query: Optional[str] = None,
    category_filter: Optional[str] = None,
) -> list[SchemeMatchItem]:
    """
    Identify potentially relevant schemes from applicant registration, OCR land record,
    and spoken intent without evaluating final eligibility rules.
    """
    query = (spoken_query or "").strip()
    is_non_farmer = bool(registration and registration.is_non_farmer)

    has_land_signal = bool(
        (land_record and (land_record.khasra_number or land_record.khata_number or land_record.total_area))
        or (registration and registration.ownership in {"own", "joint", "family", "lease"})
    )

    district_raw = (
        (land_record.district if land_record and land_record.district else None)
        or (registration.district if registration else None)
        or ""
    )
    norm_dist = normalize_bilingual_text(district_raw)
    is_mp = any(d in norm_dist for d in mp_districts) if norm_dist else False

    matches: list[SchemeMatchItem] = []

    for scheme in schemes.values():
        cat = scheme.get("category", "farming")
        if category_filter and cat != category_filter:
            continue

        score = 50
        reasons_en: list[str] = []
        reasons_hi: list[str] = []

        if cat == "business":
            if is_non_farmer or (query and _BUSINESS_TERMS.search(query)):
                score += 40
                reasons_en.append("Matches small-business / non-farm micro-enterprise profile")
                reasons_hi.append("छोटे कारोबार / गैर-कृषि व्यवसाय प्रोफ़ाइल से मेल खाता है")
            elif not query:
                score += 10
                reasons_en.append("Available for rural micro-enterprise or allied activity")
                reasons_hi.append("ग्रामीण छोटे कारोबार या कृषि-सहायक गतिविधि के लिए उपलब्ध")
        else:
            if is_non_farmer and not has_land_signal:
                continue
            if has_land_signal:
                score += 25
                reasons_en.append("Applicant has landholding / cultivation details")
                reasons_hi.append("आवेदक के पास खेती/भूमि विवरण उपलब्ध है")
            if query and _FARMING_TERMS.search(query):
                score += 20
                reasons_en.append("Matches spoken farming request")
                reasons_hi.append("बोली गई खेती की ज़रूरत से मेल खाता है")

        if scheme.get("jurisdiction") == "Madhya Pradesh":
            if is_mp:
                score += 15
                reasons_en.append("Matches Madhya Pradesh location")
                reasons_hi.append("मध्य प्रदेश के जिले से मेल खाता है")
            elif norm_dist:
                score -= 20

        if not reasons_en:
            reasons_en.append("Matches general citizen scheme catalog")
            reasons_hi.append("उपलब्ध नागरिक योजना सूची में शामिल")

        matches.append(
            SchemeMatchItem(
                scheme_id=scheme["scheme_id"],
                ui_id=scheme.get("ui_id", scheme["scheme_id"].lower()),
                scheme_name=scheme["scheme_name"],
                scheme_name_hi=scheme["scheme_name_hi"],
                category=cat,
                relevance_score=score,
                match_reason_en="; ".join(reasons_en),
                match_reason_hi="; ".join(reasons_hi),
            )
        )

    matches.sort(key=lambda item: item.relevance_score, reverse=True)
    return matches
