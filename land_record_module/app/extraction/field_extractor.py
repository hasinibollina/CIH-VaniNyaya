
import re


def clean_value(value: str) -> str:
    """Remove unwanted punctuation around an OCR value."""

    return value.strip().strip(" :|,._-[]()")


def is_hindi_text(value: str) -> bool:
    """Check whether a value contains Devanagari characters."""

    return bool(re.search(r"[\u0900-\u097F]", value))


def find_word(words, label, second_label=None):
    """
    Find a metadata value using the position of its Hindi label.

    The value must appear to the right of the label
    and approximately on the same horizontal line.
    """

    label_word = None

    for word in words:
        text = clean_value(word["text"])

        if text == label:
            label_word = word
            break

    if label_word is None:
        return None

    label_right = (
        label_word["left"] + label_word["width"]
    )

    label_y = label_word["top"]

    # Some labels, such as पटवारी हल्का, occupy two words.
    if second_label:
        second_word = None

        for word in words:
            if (
                clean_value(word["text"]) == second_label
                and abs(word["top"] - label_y) <= 35
                and word["left"] >= label_word["left"]
            ):
                second_word = word
                break

        if second_word:
            label_right = (
                second_word["left"] + second_word["width"]
            )

            label_y = second_word["top"]

    candidates = []

    for word in words:

        if word is label_word:
            continue

        if (
            second_label
            and clean_value(word["text"]) == second_label
        ):
            continue

        value = clean_value(word["text"])

        if not value:
            continue

        # Candidate must be to the right of the label.
        if word["left"] <= label_right:
            continue

        # Candidate must be approximately on the same line.
        if abs(word["top"] - label_y) > 45:
            continue

        candidates.append(word)

    if not candidates:
        return None

    # Select the closest word to the right of the label.
    return min(
        candidates,
        key=lambda item: item["left"]
    )


def extract_metadata(ocr_data: dict) -> dict:
    """
    Extract document metadata from Tesseract word-level JSON.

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

    # Metadata is taken from the first page.
    first_page = pages[0]
    words = first_page.get("words", [])

    if not words:
        raise ValueError("No OCR words found on the first page.")

    field_definitions = {
        "village": {
            "label": "ग्राम",
            "hindi_only": True
        },
        "patwari_halka": {
            "label": "पटवारी",
            "second_label": "हल्का",
            "hindi_only": True
        },
        "tehsil": {
            "label": "तहसील",
            "hindi_only": True
        },
        "district": {
            "label": "जिला",
            "hindi_only": True
        },
        "record_year": {
            "label": "वर्ष",
            "hindi_only": False
        }
    }

    extracted = {}
    confidence = {}
    raw_candidates = {}
    review_required = []

    for field_name, definition in field_definitions.items():

        candidate = find_word(
            words,
            definition["label"],
            definition.get("second_label")
        )

        if candidate is None:
            extracted[field_name] = None
            confidence[field_name] = 0.0
            raw_candidates[field_name] = None
            review_required.append(field_name)
            continue

        raw_value = candidate["text"]
        value = clean_value(raw_value)

        raw_candidates[field_name] = {
            "value": raw_value,
            "ocr_confidence": candidate["confidence"]
        }

        valid = bool(value)

        if definition["hindi_only"]:
            valid = valid and is_hindi_text(value)

        if field_name == "record_year":
            valid = valid and bool(
                re.fullmatch(
                    r"\d{4}\s*[-/]\s*\d{4}",
                    value
                )
            )

        if valid:
            extracted[field_name] = value
            confidence[field_name] = candidate["confidence"]
        else:
            extracted[field_name] = None
            confidence[field_name] = 0.0
            review_required.append(field_name)

    return {
        **extracted,
        "field_confidence": confidence,
        "raw_candidates": raw_candidates,
        "review_required": review_required
    }
