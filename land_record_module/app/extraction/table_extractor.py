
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

# OCR sometimes recognises headings or nearby text as owner names.
IGNORED_OWNER_WORDS = {
    "भूमि",
    "स्वामी",
    "नाम",
    "खातेदार",
    "जाति",
    "प्रदेश",
    "मध्यप्रदेश",
    "क्रमांक",
    "पिता",
    "पति",
}

pytesseract.pytesseract.tesseract_cmd = (
    r"C:\Program Files\Tesseract-OCR\tesseract.exe"
)


def is_devanagari(text):
    return bool(re.search(r"[\u0900-\u097F]", text))


def clean_owner_name(text):
    """Remove OCR punctuation surrounding an owner-name candidate."""
    text = text.strip()
    text = re.sub(r"^[^\u0900-\u097F]+", "", text)
    text = re.sub(r"[^\u0900-\u097F]+$", "", text)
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


def extract_owner_names(page_data, page_number):
    words = page_data.get("words", [])
    owner_words = []

    for word in words:
        raw_text = str(word.get("text", "")).strip()
        text = clean_owner_name(raw_text)

        x = word.get("left", 0)
        y = word.get("top", 0)
        confidence = word.get("confidence", 0)

        if not text or not is_devanagari(text):
            continue

        if text in IGNORED_OWNER_WORDS:
            continue

        if not OWNER_COLUMN_MIN <= x <= OWNER_COLUMN_MAX:
            continue

        if y < TABLE_START_Y or confidence < 0.20:
            continue

        owner_words.append({
            "text": text,
            "y": y,
            "confidence": confidence
        })

    owner_words.sort(key=lambda item: item["y"])

    groups = []

    for word in owner_words:
        if not groups:
            groups.append([word])
            continue

        previous_y = groups[-1][-1]["y"]

        if abs(word["y"] - previous_y) <= 65:
            groups[-1].append(word)
        else:
            groups.append([word])

    owners = []

    for index, group in enumerate(groups, start=1):
        candidate = group[0]

        owners.append({
            "page_number": page_number,
            "entry_number": index,
            "owner_name_candidate": candidate["text"],
            "owner_y": candidate["y"],
            "name_confidence": candidate["confidence"]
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
    used_share_indices = set()

    for owner in owners:
        best_index = None
        best_distance = float("inf")

        for index, share in enumerate(shares):
            if index in used_share_indices:
                continue

            distance = abs(owner["owner_y"] - share["y"])

            if distance < best_distance:
                best_distance = distance
                best_index = index

        if best_index is None:
            owner["ownership_share"] = None
            owner["review_required"] = True
            continue

        selected = shares[best_index]

        if best_distance > 180 or selected["confidence"] < 40:
            owner["ownership_share"] = None
            owner["review_required"] = True
            continue

        owner["ownership_share"] = selected["share"]
        owner["share_confidence"] = selected["confidence"]
        owner["review_required"] = False

        used_share_indices.add(best_index)

    for owner in owners:
        owner.pop("owner_y", None)
        owner.pop("name_confidence", None)

    return owners


def extract_khasra_owners(ocr_data):
    if isinstance(ocr_data, dict):
        pages = ocr_data.get("pages", [])
    elif isinstance(ocr_data, list):
        pages = ocr_data
    else:
        raise ValueError("Unsupported OCR data format.")

    if not isinstance(pages, list):
        raise ValueError("'pages' must contain a list.")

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
