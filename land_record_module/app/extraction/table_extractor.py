import re
from pathlib import Path

import cv2
import pytesseract
from pytesseract import Output

from app.preprocessing.pdf_converter import convert_pdf_to_images
from app.preprocessing.image_cleaner import clean_image_grayscale_upscale


PDF_PATH = Path("samples/khasra_sample.pdf")

OWNER_COLUMN_MIN = 940
OWNER_COLUMN_MAX = 1175

SHARE_COLUMN_MIN = 1180
SHARE_COLUMN_MAX = 1370

TABLE_START_Y = 1225
LINE_Y_TOLERANCE = 20
MAX_SHARE_DISTANCE = 180
MIN_SHARE_CONFIDENCE = 40

# Relation keywords that can appear on the same line after an owner's name
RELATION_KEYWORDS = {
    "पुत्र",
    "पुत्री",
    "पिता",
    "पति",
    "बेवा",
    "माता",
    "पत्नी",
    "संरक्षक",
}

# Structural/header keywords that cannot start an owner-name line
NON_OWNER_LINE_PREFIXES = RELATION_KEYWORDS | {
    "जाति",
    "पता",
    "भूमि",
    "भूमिस्वामी",
    "स्वामी",
    "खातेदार",
    "नाम",
    "प्रदेश",
    "मध्यप्रदेश",
    "क्रमांक",
    "शासकीय",
}

pytesseract.pytesseract.tesseract_cmd = (
    r"C:\Program Files\Tesseract-OCR\tesseract.exe"
)


def is_devanagari(text):
    return bool(re.search(r"[\u0900-\u097F]", text))


def clean_owner_name(text):
    """Remove OCR punctuation (including Devanagari danda) around a token."""
    text = text.strip()
    text = re.sub(r"^[^\u0900-\u097F]+", "", text)
    text = re.sub(r"[^\u0900-\u097F]+$", "", text)
    text = text.strip("।॥")
    return text.strip()


def clean_fraction(text):
    text = text.strip().replace(" ", "")

    match = re.fullmatch(r"(\d{1,3})/(\d{1,3})", text)

    if not match:
        return None

    numerator = int(match.group(1))
    denominator = int(match.group(2))

    if denominator == 0 or numerator == 0:
        return None

    if numerator > denominator:
        return None

    return f"{numerator}/{denominator}"


def _group_words_into_lines(words):
    """Filter words in the owner column and group them into ordered visual lines."""
    column_words = []

    for word in words:
        raw_text = str(word.get("text", "")).strip()
        text = clean_owner_name(raw_text)

        x = word.get("left", 0)
        y = word.get("top", 0)
        confidence = word.get("confidence", 0)

        if not text or not is_devanagari(text):
            continue

        if not OWNER_COLUMN_MIN <= x <= OWNER_COLUMN_MAX:
            continue

        if y < TABLE_START_Y or confidence < 0.20:
            continue

        line_id = word.get("line_id")
        line_key = tuple(line_id) if isinstance(line_id, list) and line_id else None

        column_words.append({
            "text": text,
            "x": x,
            "y": y,
            "confidence": confidence,
            "line_key": line_key,
        })

    if not column_words:
        return []

    if all(item["line_key"] is not None for item in column_words):
        lines_by_key = {}
        for item in column_words:
            lines_by_key.setdefault(item["line_key"], []).append(item)

        lines = []
        for line_words in lines_by_key.values():
            line_words.sort(key=lambda w: w["x"])
            lines.append({
                "y": min(w["y"] for w in line_words),
                "words": line_words,
            })
        lines.sort(key=lambda line: line["y"])
        return lines

    # Fallback when line_id is unavailable: group by tight y-proximity
    column_words.sort(key=lambda w: (w["y"], w["x"]))
    lines = []
    for item in column_words:
        if not lines or abs(item["y"] - lines[-1]["y"]) > LINE_Y_TOLERANCE:
            lines.append({"y": item["y"], "words": [item]})
        else:
            lines[-1]["words"].append(item)
            lines[-1]["words"].sort(key=lambda w: w["x"])

    return lines


def _is_block_end_line(line):
    """Return True when a line marks the end of a landholder block ('भूमि स्वामी')."""
    tokens = [w["text"] for w in line["words"]]
    return "भूमि" in tokens and "स्वामी" in tokens


def _split_lines_into_owner_blocks(lines):
    """Segment column lines into individual landholder blocks."""
    blocks = []
    current_block = []

    for line in lines:
        current_block.append(line)
        if _is_block_end_line(line):
            blocks.append(current_block)
            current_block = []

    # Handle a final block on continuation pages where 'भूमि स्वामी' wraps to the next page
    if current_block:
        blocks.append(current_block)

    return blocks


def _parse_owner_block(block_lines):
    """Extract owner name and caste from a single landholder block."""
    if not block_lines:
        return None

    first_line = block_lines[0]
    first_tokens = [w["text"] for w in first_line["words"]]

    if not first_tokens or first_tokens[0] in NON_OWNER_LINE_PREFIXES:
        return None

    # Strip trailing relation keywords (e.g. 'पीरूसिंह पुत्र' -> 'पीरूसिंह')
    name_words = list(first_line["words"])
    while len(name_words) > 1 and name_words[-1]["text"] in RELATION_KEYWORDS:
        name_words.pop()

    owner_name = " ".join(w["text"] for w in name_words).strip()
    if not owner_name:
        return None

    name_confidence = sum(w["confidence"] for w in name_words) / len(name_words)

    caste = None
    for line in block_lines[1:]:
        tokens = [w["text"] for w in line["words"]]
        if tokens and tokens[0] == "जाति" and len(tokens) > 1:
            caste = " ".join(tokens[1:]).strip()
            break

    return {
        "owner_name_candidate": owner_name,
        "caste": caste,
        "owner_y": first_line["y"],
        "name_confidence": round(name_confidence, 4),
    }


def extract_owner_names(page_data, page_number):
    words = page_data.get("words", [])
    lines = _group_words_into_lines(words)
    blocks = _split_lines_into_owner_blocks(lines)

    owners = []
    for block in blocks:
        parsed = _parse_owner_block(block)
        if parsed is None:
            continue

        owners.append({
            "page_number": page_number,
            "entry_number": len(owners) + 1,
            "owner_name_candidate": parsed["owner_name_candidate"],
            "caste": parsed["caste"],
            "owner_y": parsed["owner_y"],
            "name_confidence": parsed["name_confidence"],
        })

    return owners


def extract_share_values(page_image):
    processed = clean_image_grayscale_upscale(page_image)

    height, width = processed.shape[:2]

    x1 = max(0, min(SHARE_COLUMN_MIN, width))
    x2 = max(0, min(SHARE_COLUMN_MAX, width))
    y1 = max(0, min(TABLE_START_Y, height))
    y2 = min(3400, height)

    share_crop = processed[y1:y2, x1:x2]

    if share_crop.size == 0:
        return []

    share_crop = cv2.resize(
        share_crop,
        None,
        fx=2,
        fy=2,
        interpolation=cv2.INTER_CUBIC
    )

    data = pytesseract.image_to_data(
        share_crop,
        lang="eng",
        config="--oem 1 --psm 6",
        output_type=Output.DICT
    )

    shares = []

    for index, text in enumerate(data["text"]):
        fraction = clean_fraction(str(text))

        if fraction is None:
            continue

        try:
            confidence = float(data["conf"][index])
        except (ValueError, TypeError):
            confidence = -1

        relative_y = (
            data["top"][index] + data["height"][index] / 2
        ) / 2

        absolute_y = relative_y + y1

        shares.append({
            "share": fraction,
            "y": absolute_y,
            "confidence": confidence
        })

    return shares


def match_shares_to_owners(owners, shares):
    candidate_pairs = []

    for owner_idx, owner in enumerate(owners):
        for share_idx, share in enumerate(shares):
            distance = abs(owner["owner_y"] - share["y"])
            if distance <= MAX_SHARE_DISTANCE and share["confidence"] >= MIN_SHARE_CONFIDENCE:
                candidate_pairs.append((distance, owner_idx, share_idx))

    candidate_pairs.sort(key=lambda item: item[0])

    matched_owners = {}
    used_share_indices = set()

    for _, owner_idx, share_idx in candidate_pairs:
        if owner_idx in matched_owners or share_idx in used_share_indices:
            continue
        matched_owners[owner_idx] = shares[share_idx]
        used_share_indices.add(share_idx)

    for owner_idx, owner in enumerate(owners):
        selected = matched_owners.get(owner_idx)
        if selected is None:
            owner["ownership_share"] = None
            owner["review_required"] = True
        else:
            owner["ownership_share"] = selected["share"]
            owner["share_confidence"] = selected["confidence"]
            owner["review_required"] = False

        owner.pop("owner_y", None)
        owner.pop("name_confidence", None)

    return owners


def extract_khasra_owners(ocr_data, page_images=None):
    if isinstance(ocr_data, dict):
        pages = ocr_data.get("pages", [])
    elif isinstance(ocr_data, list):
        pages = ocr_data
    else:
        raise ValueError("Unsupported OCR data format.")

    if not isinstance(pages, list):
        raise ValueError("'pages' must contain a list.")

    if page_images is None:
        if not PDF_PATH.exists():
            raise FileNotFoundError(
                f"Source PDF not found: {PDF_PATH}"
            )

        page_images = convert_pdf_to_images(
            str(PDF_PATH),
            dpi=250
        )

    all_owners = []

    for page_data in pages:
        page_number = page_data.get("page_number")

        if page_number not in [1, 2]:
            continue

        if page_number > len(page_images):
            continue

        owners = extract_owner_names(
            page_data,
            page_number
        )

        shares = extract_share_values(
            page_images[page_number - 1]
        )

        owners = match_shares_to_owners(
            owners,
            shares
        )

        all_owners.extend(owners)

    for index, owner in enumerate(all_owners, start=1):
        owner["entry_number"] = index

    review_count = sum(
        1 for owner in all_owners
        if owner["review_required"]
    )

    return {
        "owners": all_owners,
        "total_entries": len(all_owners),
        "review_required_count": review_count
    }
