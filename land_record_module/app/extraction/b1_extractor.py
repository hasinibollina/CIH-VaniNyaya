import re
from pathlib import Path
from typing import Optional

import cv2
import numpy as np
import pytesseract
from pytesseract import Output

from app.preprocessing.pdf_converter import convert_pdf_to_images
from app.preprocessing.image_cleaner import clean_image_grayscale_upscale


PDF_PATH = Path("samples/b1_sample.pdf")
RENDER_DPI = 300
REVIEW_CONFIDENCE_THRESHOLD = 0.65

pytesseract.pytesseract.tesseract_cmd = (
    r"C:\Program Files\Tesseract-OCR\tesseract.exe"
)

RELATION_KEYWORDS = ("पिता", "पति", "पुत्र", "पुत्री", "बेवा", "माता")
AREA_UNITS = ("हेक्टेयर", "वर्गमीटर", "वर्ग मीटर", "एकड़")


def _clean_text(text: str) -> str:
    """Normalize whitespace and strip noisy surrounding punctuation."""
    text = re.sub(r"\s+", " ", text or "").strip()
    return text.strip(" :;|,._-[]()।॥")


def _is_devanagari(text: str) -> bool:
    return bool(re.search(r"[\u0900-\u097F]", text))


def _cluster_indices(indices: list[int], gap: int = 15) -> list[int]:
    """Merge nearby pixel indices into single line coordinates."""
    if not indices:
        return []
    clusters = [[indices[0]]]
    for idx in indices[1:]:
        if idx - clusters[-1][-1] <= gap:
            clusters[-1].append(idx)
        else:
            clusters.append([idx])
    return [int(sum(c) / len(c)) for c in clusters]


def _deskew_pair(
    enhanced: np.ndarray,
    gray: np.ndarray,
) -> tuple[np.ndarray, np.ndarray]:
    """
    Deskew both enhanced and raw grayscale page images using the median
    angle of detected horizontal table lines.
    """
    h, w = enhanced.shape[:2]
    binary = cv2.adaptiveThreshold(
        enhanced,
        255,
        cv2.ADAPTIVE_THRESH_MEAN_C,
        cv2.THRESH_BINARY_INV,
        25,
        15,
    )
    hk = cv2.getStructuringElement(cv2.MORPH_RECT, (w // 10, 1))
    hl = cv2.morphologyEx(binary, cv2.MORPH_OPEN, hk, iterations=1)
    lines = cv2.HoughLinesP(
        hl,
        1,
        np.pi / 1800,
        threshold=200,
        minLineLength=w // 4,
        maxLineGap=40,
    )
    if lines is None:
        return enhanced, gray

    angles = []
    for x1, y1, x2, y2 in lines.reshape(-1, 4):
        angle = float(np.degrees(np.arctan2(y2 - y1, x2 - x1)))
        if abs(angle) < 5.0:
            angles.append(angle)

    if not angles:
        return enhanced, gray

    skew = float(np.median(angles))
    if abs(skew) <= 0.05:
        return enhanced, gray

    matrix = cv2.getRotationMatrix2D((w // 2, h // 2), skew, 1.0)
    deskewed_enhanced = cv2.warpAffine(
        enhanced,
        matrix,
        (w, h),
        flags=cv2.INTER_CUBIC,
        borderMode=cv2.BORDER_REPLICATE,
    )
    deskewed_gray = cv2.warpAffine(
        gray,
        matrix,
        (w, h),
        flags=cv2.INTER_CUBIC,
        borderMode=cv2.BORDER_REPLICATE,
    )
    return deskewed_enhanced, deskewed_gray


def _detect_table_grid(enhanced: np.ndarray) -> dict:
    """
    Detect major horizontal row boundaries, metadata-bar column dividers,
    and 15-column B-1 data table vertical dividers dynamically.
    """
    h, w = enhanced.shape[:2]
    binary = cv2.adaptiveThreshold(
        enhanced,
        255,
        cv2.ADAPTIVE_THRESH_MEAN_C,
        cv2.THRESH_BINARY_INV,
        25,
        15,
    )

    hk = cv2.getStructuringElement(cv2.MORPH_RECT, (w // 12, 1))
    hl = cv2.morphologyEx(binary, cv2.MORPH_OPEN, hk, iterations=1)
    h_proj = hl.sum(axis=1) / 255
    h_lines = _cluster_indices([y for y in range(h) if h_proj[y] > w * 0.45], gap=15)

    if len(h_lines) < 5:
        raise ValueError(
            f"Could not detect B-1 table horizontal structure (found {len(h_lines)} lines)."
        )

    # Metadata bar lies between the first two major horizontal lines
    meta_top, meta_bottom = h_lines[0], h_lines[1]
    meta_bin = binary[meta_top:meta_bottom, :]
    meta_h = max(1, meta_bottom - meta_top)
    mvk = cv2.getStructuringElement(cv2.MORPH_RECT, (1, max(20, int(meta_h * 0.6))))
    mvl = cv2.morphologyEx(meta_bin, cv2.MORPH_OPEN, mvk, iterations=1)
    mv_proj = mvl.sum(axis=0) / 255
    meta_v_lines = _cluster_indices(
        [x for x in range(w) if mv_proj[x] > meta_h * 0.55],
        gap=18,
    )

    # Main 15-column table lies between meta_bottom and the last horizontal line
    table_top, table_bottom = meta_bottom, h_lines[-1]
    table_h = max(1, table_bottom - table_top)
    table_bin = binary[table_top:table_bottom, :]
    vk = cv2.getStructuringElement(cv2.MORPH_RECT, (1, max(40, table_h // 8)))
    vl = cv2.morphologyEx(table_bin, cv2.MORPH_OPEN, vk, iterations=1)
    v_proj = vl.sum(axis=0) / 255
    data_v_lines = _cluster_indices(
        [x for x in range(w) if v_proj[x] > table_h * 0.25],
        gap=18,
    )

    # Data rows lie below the column-number row (h_lines[3])
    data_h_lines = h_lines[3:]

    return {
        "h_lines": h_lines,
        "meta_top": meta_top,
        "meta_bottom": meta_bottom,
        "meta_v_lines": meta_v_lines,
        "data_h_lines": data_h_lines,
        "data_v_lines": data_v_lines,
    }


def _preprocess_cell(
    gray: np.ndarray,
    x1: int,
    y1: int,
    x2: int,
    y2: int,
    scale: float = 3.0,
    use_otsu: bool = True,
) -> np.ndarray:
    """Crop, upscale, and optionally Otsu-binarize a table cell for OCR."""
    h, w = gray.shape[:2]
    x1, x2 = max(0, x1), min(w, x2)
    y1, y2 = max(0, y1), min(h, y2)
    crop = gray[y1:y2, x1:x2]
    if crop.size == 0:
        return crop

    upscaled = cv2.resize(
        crop,
        None,
        fx=scale,
        fy=scale,
        interpolation=cv2.INTER_CUBIC,
    )
    if use_otsu:
        _, upscaled = cv2.threshold(
            upscaled, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU
        )
    return upscaled


def _ocr_cell_words(
    cell_image: np.ndarray,
    lang: str = "hin",
    psm: int = 6,
) -> list[dict]:
    """Run Tesseract on a cropped cell and return word dicts with confidence in [0, 1]."""
    if cell_image is None or cell_image.size == 0:
        return []

    data = pytesseract.image_to_data(
        cell_image,
        lang=lang,
        config=f"--oem 1 --psm {psm}",
        output_type=Output.DICT,
    )

    words = []
    for i, raw in enumerate(data["text"]):
        text = str(raw).strip()
        if not text:
            continue
        try:
            conf = float(data["conf"][i])
        except (ValueError, TypeError):
            conf = -1.0
        if conf < 0:
            continue

        line_id = (
            data["page_num"][i],
            data["block_num"][i],
            data["par_num"][i],
            data["line_num"][i],
        )
        words.append({
            "text": text,
            "confidence": round(conf / 100.0, 4),
            "left": int(data["left"][i]),
            "top": int(data["top"][i]),
            "width": int(data["width"][i]),
            "height": int(data["height"][i]),
            "line_id": line_id,
        })
    return words


def _group_cell_lines(words: list[dict]) -> list[dict]:
    """Group cell OCR words into ordered lines with mean confidence."""
    lines_map: dict[tuple, list[dict]] = {}
    for word in words:
        lines_map.setdefault(word["line_id"], []).append(word)

    lines = []
    for line_words in lines_map.values():
        line_words.sort(key=lambda w: w["left"])
        text = _clean_text(" ".join(w["text"] for w in line_words))
        if not text:
            continue
        avg_conf = sum(w["confidence"] for w in line_words) / len(line_words)
        lines.append({
            "text": text,
            "y": min(w["top"] for w in line_words),
            "confidence": round(avg_conf, 4),
            "words": line_words,
        })
    lines.sort(key=lambda l: l["y"])
    return lines


def _extract_after_label(text: str, label_patterns: list[str]) -> Optional[str]:
    """Strip a Hindi label prefix from a cell string and return the value."""
    for pattern in label_patterns:
        match = re.search(pattern, text)
        if match:
            val = _clean_text(text[match.end():])
            return val or None
    return None


def _extract_b1_metadata(gray: np.ndarray, grid: dict) -> dict:
    """
    Extract B-1 metadata fields from the header bar above the column titles.

    Expected MP B-1 header cells (left to right):
      0: ग्राम (village)
      1: पटवारी हल्का (patwari_halka)
      2: तहसील (tehsil)
      3: जिला (district)
      4: वर्ष (record_year)
    """
    meta_top = grid["meta_top"] + 3
    meta_bottom = grid["meta_bottom"] - 3
    meta_vs = grid["meta_v_lines"]

    field_specs = [
        ("village", [r"ग्राम\s*[:;]?\s*"], True),
        ("patwari_halka", [r"पटवारी\s*हल्का\s*[:;]?\s*", r"हल्का\s*[:;]?\s*"], True),
        ("tehsil", [r"तहसील\s*[:;]?\s*"], True),
        ("district", [r"जिला\s*[:;]?\s*"], True),
        ("record_year", [], False),
    ]

    metadata: dict[str, Optional[str]] = {}
    field_confidence: dict[str, float] = {}
    raw_candidates: dict[str, Optional[dict]] = {}
    review_required: list[str] = []

    for idx, (field_name, patterns, hindi_only) in enumerate(field_specs):
        if idx + 1 >= len(meta_vs):
            metadata[field_name] = None
            field_confidence[field_name] = 0.0
            raw_candidates[field_name] = None
            review_required.append(field_name)
            continue

        x1, x2 = meta_vs[idx] + 5, meta_vs[idx + 1] - 5
        cell_img = _preprocess_cell(gray, x1, meta_top, x2, meta_bottom, scale=3.0, use_otsu=True)
        lang = "hin" if hindi_only else "hin+eng"
        words = _ocr_cell_words(cell_img, lang=lang, psm=7)

        raw_text = _clean_text(" ".join(w["text"] for w in words))
        avg_conf = (
            round(sum(w["confidence"] for w in words) / len(words), 4)
            if words
            else 0.0
        )

        if field_name == "record_year":
            year_match = re.search(r"(\d{4}\s*[-/]\s*\d{4})", raw_text)
            if year_match:
                value = year_match.group(1).replace(" ", "")
                year_words = [
                    w for w in words if re.search(r"\d{4}", w["text"])
                ]
                conf = (
                    round(sum(w["confidence"] for w in year_words) / len(year_words), 4)
                    if year_words
                    else avg_conf
                )
            else:
                value = None
                conf = 0.0
        else:
            value = _extract_after_label(raw_text, patterns)
            if value and not _is_devanagari(value):
                value = None
                conf = 0.0
            else:
                # Compute confidence over value tokens (excluding label token)
                val_tokens = set(value.split()) if value else set()
                val_words = [w for w in words if _clean_text(w["text"]) in val_tokens]
                conf = (
                    round(sum(w["confidence"] for w in val_words) / len(val_words), 4)
                    if val_words
                    else avg_conf
                )

        raw_candidates[field_name] = {
            "raw_text": raw_text or None,
            "ocr_confidence": avg_conf,
        }

        if value:
            metadata[field_name] = value
            field_confidence[field_name] = conf
            if conf < REVIEW_CONFIDENCE_THRESHOLD:
                review_required.append(field_name)
        else:
            metadata[field_name] = None
            field_confidence[field_name] = 0.0
            review_required.append(field_name)

    return {
        **metadata,
        "field_confidence": field_confidence,
        "raw_candidates": raw_candidates,
        "review_required": review_required,
    }


def _parse_owner_cell(gray: np.ndarray, box: tuple[int, int, int, int]) -> dict:
    """
    Parse B-1 Column 2 (खातेदार का नाम, माता/पिता/पति का नाम, पता, हिस्सा).

    Uses 4x Otsu-binarized upscaling for sharper Devanagari glyphs and computes
    per-field confidence from the actual OCR words belonging to each section.
    """
    x1, y1, x2, y2 = box
    cell_img = _preprocess_cell(gray, x1, y1, x2, y2, scale=4.0, use_otsu=True)
    words = _ocr_cell_words(cell_img, lang="hin", psm=6)
    lines = _group_cell_lines(words)

    if not lines:
        return {
            "landholder_name": None,
            "father_or_husband_name": None,
            "address": None,
            "land_share": None,
            "raw_text": None,
            "confidences": {
                "landholder_name": 0.0,
                "father_or_husband_name": 0.0,
                "address": 0.0,
                "land_share": 0.0,
            },
        }

    content_lines = []
    for line in lines:
        if "भूमि" in line["text"] and "स्वामी" in line["text"]:
            continue
        content_lines.append(line)

    # Flatten words in reading order (line by line, left to right)
    ordered_words = []
    for line in content_lines:
        ordered_words.extend(line["words"])

    # Identify share span ('सम्पूर्ण भाग', 'अविभाजित', or fraction like '1/2')
    land_share = None
    share_conf = 0.0
    share_line_indices = set()
    for line_idx, line in enumerate(content_lines):
        if "सम्पूर्ण" in line["text"] or "अविभाजित" in line["text"]:
            land_share = line["text"]
            share_conf = line["confidence"]
            share_line_indices.add(line_idx)
            break
        frac_match = re.search(r"\b(\d{1,3}/\d{1,3})\b", line["text"])
        if frac_match:
            land_share = frac_match.group(1)
            share_conf = line["confidence"]
            share_line_indices.add(line_idx)
            break

    # Collect body words (excluding share line words)
    body_words = []
    for line_idx, line in enumerate(content_lines):
        if line_idx in share_line_indices:
            continue
        body_words.extend(line["words"])

    def _mean_conf(word_list: list[dict]) -> float:
        if not word_list:
            return 0.0
        return round(sum(w["confidence"] for w in word_list) / len(word_list), 4)

    # Find indices of 'पता' (address marker) and relation keyword (father/husband marker)
    addr_idx = None
    for idx, word in enumerate(body_words):
        cleaned_w = _clean_text(word["text"])
        if cleaned_w == "पता" or cleaned_w.startswith("पता"):
            addr_idx = idx
            break

    if addr_idx is not None:
        pre_addr_words = body_words[:addr_idx]
        first_addr_word = _clean_text(body_words[addr_idx]["text"])
        addr_tail_words = body_words[addr_idx + 1:]
        addr_remainder = _clean_text(re.sub(r"^पता\s*[:;]?\s*", "", first_addr_word))
        addr_parts = ([addr_remainder] if addr_remainder else []) + [
            _clean_text(w["text"]) for w in addr_tail_words if _clean_text(w["text"])
        ]
        address = _clean_text(" ".join(addr_parts)) or None
        addr_conf_words = addr_tail_words if addr_tail_words else [body_words[addr_idx]]
        addr_conf = _mean_conf(addr_conf_words) if address else 0.0
    else:
        pre_addr_words = body_words
        address = None
        addr_conf = 0.0

    rel_idx = None
    for idx, word in enumerate(pre_addr_words):
        if _clean_text(word["text"]) in RELATION_KEYWORDS:
            rel_idx = idx
            break

    if rel_idx is not None:
        name_words = pre_addr_words[:rel_idx]
        father_words = pre_addr_words[rel_idx + 1:]
        landholder_name = _clean_text(" ".join(w["text"] for w in name_words)) or None
        father_or_husband_name = _clean_text(" ".join(w["text"] for w in father_words)) or None
        name_conf = _mean_conf(name_words) if landholder_name else 0.0
        father_conf = _mean_conf(father_words) if father_or_husband_name else 0.0
    else:
        name_words = pre_addr_words
        landholder_name = _clean_text(" ".join(w["text"] for w in name_words)) or None
        father_or_husband_name = None
        name_conf = _mean_conf(name_words) if landholder_name else 0.0
        father_conf = 0.0

    return {
        "landholder_name": landholder_name,
        "father_or_husband_name": father_or_husband_name,
        "address": address,
        "land_share": land_share,
        "raw_text": _clean_text(" | ".join(l["text"] for l in lines)) or None,
        "confidences": {
            "landholder_name": name_conf,
            "father_or_husband_name": father_conf,
            "address": addr_conf,
            "land_share": share_conf if land_share else 0.0,
        },
    }


def _parse_khasra_and_area_cell(
    gray: np.ndarray,
    box: tuple[int, int, int, int],
) -> dict:
    """
    Parse B-1 Column 4 (सर्वेक्षण संख्यांक + क्षेत्रफल).

    Uses English OCR for accurate digits/fractions (e.g. '4/3 (S)', '0.1780')
    and Hindi OCR for the area unit (e.g. 'हेक्टेयर').
    """
    x1, y1, x2, y2 = box
    cell_img = _preprocess_cell(gray, x1, y1, x2, y2, scale=3.0, use_otsu=True)

    eng_words = _ocr_cell_words(cell_img, lang="eng", psm=6)
    eng_lines = _group_cell_lines(eng_words)

    hin_words = _ocr_cell_words(cell_img, lang="hin", psm=6)
    hin_lines = _group_cell_lines(hin_words)

    khasra_number = None
    khasra_conf = 0.0
    total_area = None
    area_conf = 0.0

    # Stop before the summary row ('कुल क्षे.') which typically appears on line 3+
    for line in eng_lines[:2]:
        raw_line = " ".join(w["text"] for w in line["words"]).strip()
        if khasra_number is None:
            k_match = re.search(
                r"(\d+(?:/\d+)?(?:\s*\([A-Za-z0-9]+\))?)",
                raw_line,
            )
            if k_match and "." not in k_match.group(1):
                khasra_number = re.sub(r"\s+", " ", k_match.group(1)).strip()
                khasra_conf = line["confidence"]
                continue

        if total_area is None:
            a_match = re.search(r"(\d+\.\d+)", raw_line)
            if a_match:
                total_area = a_match.group(1)
                num_words = [w for w in line["words"] if "." in w["text"]]
                area_conf = (
                    round(sum(w["confidence"] for w in num_words) / len(num_words), 4)
                    if num_words
                    else line["confidence"]
                )

    area_unit = None
    unit_conf = 0.0
    for line in hin_lines:
        if "कुल" in line["text"]:
            continue
        for unit in AREA_UNITS:
            if unit in line["text"]:
                area_unit = unit
                unit_words = [w for w in line["words"] if unit in w["text"]]
                unit_conf = (
                    round(sum(w["confidence"] for w in unit_words) / len(unit_words), 4)
                    if unit_words
                    else line["confidence"]
                )
                break
        if area_unit:
            break

    return {
        "khasra_number": khasra_number,
        "total_area": total_area,
        "area_unit": area_unit,
        "confidences": {
            "khasra_number": khasra_conf,
            "total_area": area_conf,
            "area_unit": unit_conf,
        },
    }


def _parse_land_type_cell(
    gray: np.ndarray,
    box: tuple[int, int, int, int],
) -> tuple[Optional[str], float]:
    """Parse B-1 Column 5 (भूमि का उपयोग / land type), stopping before 'कुल संख्या'."""
    x1, y1, x2, y2 = box
    cell_img = _preprocess_cell(gray, x1, y1, x2, y2, scale=2.5, use_otsu=True)
    words = _ocr_cell_words(cell_img, lang="hin", psm=6)
    lines = _group_cell_lines(words)

    kept = []
    for line in lines:
        if "कुल" in line["text"] or "संख्या" in line["text"]:
            break
        if _is_devanagari(line["text"]):
            kept.append(line)

    if not kept:
        return None, 0.0

    land_type = _clean_text(" ".join(l["text"] for l in kept))
    conf = round(sum(l["confidence"] for l in kept) / len(kept), 4)
    return land_type or None, conf


def _parse_revenue_cell(
    gray: np.ndarray,
    box: tuple[int, int, int, int],
) -> tuple[Optional[str], float]:
    """
    Parse B-1 Column 6 (निर्धारण / land revenue in rupees).

    When the column contains a single assessment and a matching 'कुल' total,
    use the higher confidence of the agreeing readings.
    """
    x1, y1, x2, y2 = box
    cell_img = _preprocess_cell(gray, x1, y1, x2, y2, scale=3.0, use_otsu=True)
    words = _ocr_cell_words(cell_img, lang="eng", psm=6)

    amounts = []
    for word in words:
        match = re.fullmatch(r"\d+(?:\.\d{1,2})", _clean_text(word["text"]))
        if match:
            amounts.append((match.group(0), word["confidence"]))

    if not amounts:
        return None, 0.0

    primary_value, primary_conf = amounts[0]
    matching_confs = [conf for val, conf in amounts if val == primary_value]
    return primary_value, max(matching_confs) if matching_confs else primary_conf


def _parse_khata_cell(
    gray: np.ndarray,
    box: tuple[int, int, int, int],
) -> tuple[Optional[str], float]:
    """Parse B-1 Column 1 (खाता क्रमांक)."""
    x1, y1, x2, y2 = box
    cell_img = _preprocess_cell(gray, x1, y1, x2, y2, scale=3.0, use_otsu=True)
    words = _ocr_cell_words(cell_img, lang="eng", psm=6)

    for word in words:
        cleaned = _clean_text(word["text"])
        if re.fullmatch(r"\d{1,8}", cleaned):
            return cleaned, word["confidence"]

    return None, 0.0


def extract_b1_document(
    pdf_path: Optional[str] = None,
    page_images: Optional[list[np.ndarray]] = None,
    source_name: Optional[str] = None,
) -> dict:
    """
    Extract structured metadata and landholder records from a Madhya Pradesh
    B-1 (खातावार खतौनी अथवा जमाबंदी — प्ररूप सात) PDF or rendered page images.

    When `page_images` is supplied, extraction runs directly on those in-memory
    BGR images instead of reading from disk.

    Returns a dictionary containing:
      - document_type: "B-1"
      - source_document: filename
      - metadata: village, patwari_halka, tehsil, district, record_year, khata_number, ...
      - records: list of structured landholder records aligned with LandRecord schema fields
      - total_records: count of extracted records
      - review_required_count: count of records flagged for review
    """
    if page_images is None:
        target_path = Path(pdf_path) if pdf_path else PDF_PATH
        if not target_path.exists():
            raise FileNotFoundError(f"B-1 PDF not found: {target_path}")

        page_images = convert_pdf_to_images(str(target_path), dpi=RENDER_DPI)
        document_name = source_name or target_path.name
    else:
        document_name = source_name or (Path(pdf_path).name if pdf_path else "uploaded_document")

    if not page_images:
        raise ValueError(f"No pages found in document: {document_name}")

    all_records: list[dict] = []
    metadata: dict = {}

    for page_index, raw_bgr in enumerate(page_images, start=1):
        raw_gray = cv2.cvtColor(raw_bgr, cv2.COLOR_BGR2GRAY)
        enhanced = clean_image_grayscale_upscale(raw_bgr)
        deskewed_enhanced, deskewed_gray = _deskew_pair(enhanced, raw_gray)

        grid = _detect_table_grid(deskewed_enhanced)

        if page_index == 1:
            metadata = _extract_b1_metadata(deskewed_gray, grid)

        v_lines = grid["data_v_lines"]
        data_h_lines = grid["data_h_lines"]

        if len(v_lines) < 7 or len(data_h_lines) < 2:
            continue

        for row_idx in range(len(data_h_lines) - 1):
            y1 = data_h_lines[row_idx] + 5
            y2 = data_h_lines[row_idx + 1] - 5
            if y2 - y1 < 30:
                continue

            col_box = lambda c: (v_lines[c] + 5, y1, v_lines[c + 1] - 5, y2)

            khata_number, khata_conf = _parse_khata_cell(deskewed_gray, col_box(0))
            owner_info = _parse_owner_cell(deskewed_gray, col_box(1))
            khasra_info = _parse_khasra_and_area_cell(deskewed_gray, col_box(3))
            land_type, land_type_conf = _parse_land_type_cell(deskewed_gray, col_box(4))
            land_revenue, revenue_conf = _parse_revenue_cell(deskewed_gray, col_box(5))

            # Skip empty rows
            if not any([
                khata_number,
                owner_info["landholder_name"],
                khasra_info["khasra_number"],
            ]):
                continue

            field_confidence = {
                "khata_number": khata_conf,
                "landholder_name": owner_info["confidences"]["landholder_name"],
                "father_or_husband_name": owner_info["confidences"]["father_or_husband_name"],
                "address": owner_info["confidences"]["address"],
                "land_share": owner_info["confidences"]["land_share"],
                "khasra_number": khasra_info["confidences"]["khasra_number"],
                "total_area": khasra_info["confidences"]["total_area"],
                "area_unit": khasra_info["confidences"]["area_unit"],
                "land_type": land_type_conf,
                "land_revenue": revenue_conf,
            }

            record_review_fields = [
                key
                for key, val in {
                    "khata_number": khata_number,
                    "landholder_name": owner_info["landholder_name"],
                    "father_or_husband_name": owner_info["father_or_husband_name"],
                    "address": owner_info["address"],
                    "land_share": owner_info["land_share"],
                    "khasra_number": khasra_info["khasra_number"],
                    "total_area": khasra_info["total_area"],
                    "area_unit": khasra_info["area_unit"],
                    "land_type": land_type,
                    "land_revenue": land_revenue,
                }.items()
                if val is None or field_confidence.get(key, 0.0) < REVIEW_CONFIDENCE_THRESHOLD
            ]

            valid_confs = [c for c in field_confidence.values() if c > 0]
            overall_conf = (
                round(sum(valid_confs) / len(valid_confs), 4)
                if valid_confs
                else 0.0
            )

            all_records.append({
                "page_number": page_index,
                "document_type": "B-1",
                "district": metadata.get("district"),
                "tehsil": metadata.get("tehsil"),
                "village": metadata.get("village"),
                "record_year": metadata.get("record_year"),
                "khata_number": khata_number,
                "landholder_name": owner_info["landholder_name"],
                "father_or_husband_name": owner_info["father_or_husband_name"],
                "address": owner_info["address"],
                "land_share": owner_info["land_share"],
                "khasra_number": khasra_info["khasra_number"],
                "total_area": khasra_info["total_area"],
                "area_unit": khasra_info["area_unit"],
                "land_type": land_type,
                "land_revenue": land_revenue,
                "extraction_confidence": overall_conf,
                "field_confidence": field_confidence,
                "review_required": bool(record_review_fields),
                "review_fields": record_review_fields,
                "raw_owner_text": owner_info["raw_text"],
            })

    # Surface the primary account number and its confidence on metadata when available
    if metadata and "khata_number" not in metadata:
        if all_records:
            metadata["khata_number"] = all_records[0]["khata_number"]
            metadata.setdefault("field_confidence", {})["khata_number"] = (
                all_records[0]["field_confidence"].get("khata_number", 0.0)
            )
        else:
            metadata["khata_number"] = None
            metadata.setdefault("field_confidence", {})["khata_number"] = 0.0

    return {
        "document_type": "B-1",
        "source_document": document_name,
        "metadata": metadata,
        "records": all_records,
        "total_records": len(all_records),
        "review_required_count": sum(1 for r in all_records if r["review_required"]),
    }
