import re
from pathlib import Path

import cv2
import pytesseract
from pytesseract import Output

from app.preprocessing.pdf_converter import convert_pdf_to_images
from app.preprocessing.image_cleaner import clean_image_grayscale_upscale


PDF_PATH = Path("samples/khasra_sample.pdf")

# Threshold below which a full-page OCR candidate triggers targeted re-OCR
TARGETED_OCR_TRIGGER_CONFIDENCE = 0.75

# Threshold below which an extracted field is flagged for manual review
REVIEW_CONFIDENCE_THRESHOLD = 0.70

# Label-line alignment and crop padding constants (in 2500px-wide page space)
SAME_LINE_Y_TOLERANCE = 45
LABEL_PAIR_X_GAP = 35
CROP_Y_PADDING = 15
CROP_LEFT_PADDING = 4
CROP_RIGHT_MARGIN = 12

pytesseract.pytesseract.tesseract_cmd = (
    r"C:\Program Files\Tesseract-OCR\tesseract.exe"
)


def clean_value(value: str) -> str:
    """Remove unwanted leading/trailing punctuation around an OCR value."""

    return value.strip().strip(" :|,._-[]()।॥")


def is_hindi_text(value: str) -> bool:
    """Check whether a value contains Devanagari characters."""

    return bool(re.search(r"[\u0900-\u097F]", value))


def _find_label_bounds(words, label, second_label=None):
    """
    Locate a field label (1 or 2 words) on the header line.

    Returns a dict with label bounding coordinates, or None if not found.
    """

    label_word = None

    for word in words:
        if clean_value(word["text"]) == label:
            label_word = word
            break

    if label_word is None:
        return None

    left = label_word["left"]
    right = label_word["left"] + label_word["width"]
    top = label_word["top"]
    bottom = label_word["top"] + label_word["height"]
    anchor_y = label_word["top"]
    matched_words = [label_word]

    if second_label:
        second_word = None

        for word in words:
            if (
                word is not label_word
                and clean_value(word["text"]) == second_label
                and abs(word["top"] - anchor_y) <= LABEL_PAIR_X_GAP
                and word["left"] >= label_word["left"]
            ):
                second_word = word
                break

        if second_word is not None:
            right = max(right, second_word["left"] + second_word["width"])
            top = min(top, second_word["top"])
            bottom = max(bottom, second_word["top"] + second_word["height"])
            anchor_y = second_word["top"]
            matched_words.append(second_word)

    return {
        "left": left,
        "right": right,
        "top": top,
        "bottom": bottom,
        "y": anchor_y,
        "words": matched_words,
    }


def find_word(words, label, second_label=None):
    """
    Find a metadata value using the position of its Hindi label.

    The value must appear to the right of the label
    and approximately on the same horizontal line.
    """

    label_bounds = _find_label_bounds(words, label, second_label)

    if label_bounds is None:
        return None

    label_right = label_bounds["right"]
    label_y = label_bounds["y"]
    label_words = label_bounds["words"]

    candidates = []

    for word in words:
        if any(word is lw for lw in label_words):
            continue

        value = clean_value(word["text"])

        if not value:
            continue

        if word["left"] <= label_right:
            continue

        if abs(word["top"] - label_y) > SAME_LINE_Y_TOLERANCE:
            continue

        candidates.append(word)

    if not candidates:
        return None

    return min(candidates, key=lambda item: item["left"])


def _find_next_label_left(words, current_bounds, other_labels):
    """Find the left x-coordinate of the next metadata label on the same line."""

    next_lefts = []

    for other_label in other_labels:
        other_bounds = _find_label_bounds(words, other_label)
        if other_bounds is None:
            continue

        if (
            other_bounds["left"] > current_bounds["right"]
            and abs(other_bounds["y"] - current_bounds["y"]) <= SAME_LINE_Y_TOLERANCE
        ):
            next_lefts.append(other_bounds["left"])

    return min(next_lefts) if next_lefts else None


def _is_valid_field_value(field_name: str, value: str, hindi_only: bool) -> bool:
    """Validate an extracted metadata value against field constraints."""

    if not value:
        return False

    if hindi_only and not is_hindi_text(value):
        return False

    if field_name == "record_year":
        return bool(re.fullmatch(r"\d{4}\s*[-/]\s*\d{4}", value))

    return True


def _calculate_confidence(
    raw_value: str,
    cleaned_value: str,
    ocr_confidence: float,
    valid: bool,
) -> float:
    """
    Compute a reliability score in [0.0, 1.0].

    Combines raw OCR confidence with validation status and a small penalty
    when trailing/leading junk characters (like OCR underscore noise) had to
    be stripped.
    """

    if not valid or ocr_confidence <= 0:
        return 0.0

    score = max(0.0, min(1.0, float(ocr_confidence)))

    stripped_noise = raw_value.strip().strip(" :|,")
    if stripped_noise != cleaned_value:
        # Mild penalty when non-punctuation noise (e.g. trailing '_') was removed
        score = max(0.0, score - 0.05)

    return round(score, 4)


def _extract_value_by_targeted_ocr(
    processed_image,
    words,
    label_bounds,
    other_labels,
    hindi_only: bool,
):
    """
    Crop the header cell strictly between the field's label and the next label,
    upscale it, and run single-line Tesseract OCR for higher accuracy.
    """

    if processed_image is None or label_bounds is None:
        return None

    img_h, img_w = processed_image.shape[:2]

    next_label_left = _find_next_label_left(words, label_bounds, other_labels)

    x1 = max(0, label_bounds["right"] + CROP_LEFT_PADDING)
    x2 = (
        min(img_w, next_label_left - CROP_RIGHT_MARGIN)
        if next_label_left is not None
        else img_w
    )
    y1 = max(0, label_bounds["top"] - CROP_Y_PADDING)
    y2 = min(img_h, label_bounds["bottom"] + CROP_Y_PADDING)

    if x2 <= x1 or y2 <= y1:
        return None

    crop = processed_image[y1:y2, x1:x2]
    if crop.size == 0:
        return None

    crop = cv2.resize(
        crop,
        None,
        fx=3,
        fy=3,
        interpolation=cv2.INTER_CUBIC,
    )

    lang = "hin" if hindi_only else "eng"
    data = pytesseract.image_to_data(
        crop,
        lang=lang,
        config="--oem 1 --psm 7",
        output_type=Output.DICT,
    )

    tokens = []
    confidences = []

    for text, conf in zip(data["text"], data["conf"]):
        raw = str(text).strip()
        cleaned = clean_value(raw)
        if not cleaned:
            continue

        try:
            conf_val = float(conf)
        except (ValueError, TypeError):
            conf_val = -1.0

        if conf_val < 0:
            continue

        if hindi_only and not is_hindi_text(cleaned):
            continue

        tokens.append(cleaned)
        confidences.append(conf_val / 100.0)

    if not tokens:
        return None

    return {
        "text": " ".join(tokens),
        "confidence": round(sum(confidences) / len(confidences), 4),
    }


def _load_first_page_image():
    """Load and preprocess page 1 of the sample PDF for targeted header OCR."""

    if not PDF_PATH.exists():
        return None

    page_images = convert_pdf_to_images(str(PDF_PATH), dpi=250)
    if not page_images:
        return None

    return clean_image_grayscale_upscale(page_images[0])


def extract_metadata(ocr_data: dict, page_image=None) -> dict:
    """
    Extract document metadata from Tesseract word-level JSON.

    Uses full-page OCR coordinates first, then falls back to targeted
    single-line OCR on the cropped header cell when a field is missing,
    fails validation, or has low OCR confidence.

    If `page_image` (BGR or grayscale numpy array for page 1) is supplied,
    targeted OCR runs on that uploaded image rather than reading PDF_PATH.

    Expected input:
        {
            "pages": [
                {
                    "page_number": 1,
                    "words": [...]
                }
            ]
        }
    """

    pages = ocr_data.get("pages", [])

    if not pages:
        raise ValueError("No OCR pages were provided.")

    first_page = pages[0]
    words = first_page.get("words", [])

    if not words:
        raise ValueError("No OCR words found on the first page.")

    field_definitions = {
        "village": {
            "label": "ग्राम",
            "hindi_only": True,
        },
        "patwari_halka": {
            "label": "पटवारी",
            "second_label": "हल्का",
            "hindi_only": True,
        },
        "tehsil": {
            "label": "तहसील",
            "hindi_only": True,
        },
        "district": {
            "label": "जिला",
            "hindi_only": True,
        },
        "record_year": {
            "label": "वर्ष",
            "hindi_only": False,
        },
    }

    all_primary_labels = [defn["label"] for defn in field_definitions.values()]

    processed_page_image = None
    image_loaded = False

    extracted = {}
    confidence = {}
    raw_candidates = {}
    review_required = []

    for field_name, definition in field_definitions.items():
        hindi_only = definition["hindi_only"]
        label = definition["label"]
        second_label = definition.get("second_label")

        candidate = find_word(words, label, second_label)

        if candidate is not None:
            raw_value = candidate["text"]
            cleaned = clean_value(raw_value)
            valid = _is_valid_field_value(field_name, cleaned, hindi_only)
            score = _calculate_confidence(
                raw_value, cleaned, candidate["confidence"], valid
            )
            source = "full_page_ocr"
            initial_candidate = {
                "value": raw_value,
                "ocr_confidence": candidate["confidence"],
            }
        else:
            raw_value = None
            cleaned = None
            valid = False
            score = 0.0
            source = None
            initial_candidate = None

        # Retry with targeted single-line OCR if missing, invalid, or low confidence
        if not valid or score < TARGETED_OCR_TRIGGER_CONFIDENCE:
            if not image_loaded:
                if page_image is not None:
                    processed_page_image = clean_image_grayscale_upscale(page_image)
                else:
                    processed_page_image = _load_first_page_image()
                image_loaded = True

            label_bounds = _find_label_bounds(words, label, second_label)
            other_labels = [l for l in all_primary_labels if l != label]

            targeted = _extract_value_by_targeted_ocr(
                processed_page_image,
                words,
                label_bounds,
                other_labels,
                hindi_only,
            )

            if targeted is not None:
                targeted_cleaned = clean_value(targeted["text"])
                targeted_valid = _is_valid_field_value(
                    field_name, targeted_cleaned, hindi_only
                )
                targeted_score = _calculate_confidence(
                    targeted["text"],
                    targeted_cleaned,
                    targeted["confidence"],
                    targeted_valid,
                )

                if targeted_valid and targeted_score > 0.0 and (not valid or targeted_score > score):
                    raw_value = targeted["text"]
                    cleaned = targeted_cleaned
                    valid = True
                    score = targeted_score
                    source = "targeted_ocr"

        if initial_candidate is None and source is None:
            raw_candidates[field_name] = None
        elif source == "targeted_ocr":
            raw_candidates[field_name] = {
                "value": raw_value,
                "ocr_confidence": score,
                "source": source,
                "initial_ocr": initial_candidate,
            }
        else:
            raw_candidates[field_name] = {
                "value": raw_value,
                "ocr_confidence": candidate["confidence"],
                "source": source,
            }

        if valid:
            extracted[field_name] = cleaned
            confidence[field_name] = score
            if score < REVIEW_CONFIDENCE_THRESHOLD:
                review_required.append(field_name)
        else:
            extracted[field_name] = None
            confidence[field_name] = 0.0
            review_required.append(field_name)

    return {
        **extracted,
        "field_confidence": confidence,
        "raw_candidates": raw_candidates,
        "review_required": review_required,
    }
