import re
from typing import Optional

_DEVANAGARI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")

_UNIT_TO_HECTARES = {
    "hectare": 1.0,
    "hectares": 1.0,
    "ha": 1.0,
    "हेक्टेयर": 1.0,
    "हे": 1.0,
    "acre": 0.404686,
    "acres": 0.404686,
    "एकड़": 0.404686,
    "decimal": 0.00404686,
    "डिसमिल": 0.00404686,
}


def normalize_digits(text: str) -> str:
    """Convert Devanagari numerals to ASCII digits."""
    return text.translate(_DEVANAGARI_DIGITS)


def parse_area_hectares(
    total_area: Optional[str],
    area_unit: Optional[str] = None,
) -> Optional[float]:
    """
    Parse OCR-extracted land area text (e.g. '1.2500', '2.5 हेक्टेयर', '3 acre')
    into hectares. Returns None if unparseable.
    """
    if not total_area or not total_area.strip():
        return None

    cleaned = normalize_digits(total_area).replace(",", "").strip().lower()
    match = re.search(r"(\d+(?:\.\d+)?)", cleaned)
    if not match:
        return None

    value = float(match.group(1))
    unit_source = f"{cleaned} {(area_unit or '').strip().lower()}"

    multiplier = 1.0
    for unit_token, factor in _UNIT_TO_HECTARES.items():
        if unit_token in unit_source:
            multiplier = factor
            break

    return round(value * multiplier, 4)


def parse_share_fraction(land_share: Optional[str]) -> Optional[float]:
    """
    Parse B-1 joint-holding share (e.g. '1/2', '0.5', 'पूर्ण') into a 0..1 fraction.
    Returns None if unknown or unparseable.
    """
    if not land_share or not land_share.strip():
        return None

    cleaned = normalize_digits(land_share).strip().lower()
    if cleaned in {"full", "complete", "पूर्ण", "संपूर्ण", "1"}:
        return 1.0

    frac_match = re.fullmatch(r"(\d+)\s*/\s*(\d+)", cleaned)
    if frac_match:
        num = int(frac_match.group(1))
        den = int(frac_match.group(2))
        if den > 0 and 0 < num <= den:
            return round(num / den, 4)
        return None

    num_match = re.fullmatch(r"\d+(?:\.\d+)?", cleaned)
    if num_match:
        val = float(cleaned)
        if 0 < val <= 1.0:
            return val
    return None
