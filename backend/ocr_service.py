import os
import re
from pathlib import Path
from typing import Literal, Optional

import cv2
import numpy as np
import pymupdf as fitz
import pytesseract

from eligibility_module.app.schemas.applicant_profile import (
    ExtractionResponseInput,
    LandRecordInput,
)

REPO_ROOT = Path(__file__).resolve().parents[1]
LOCAL_TESSDATA = REPO_ROOT / "data" / "tessdata"
DEFAULT_TESSERACT_CMD = r"C:\Program Files\Tesseract-OCR\tesseract.exe"

if os.path.exists(DEFAULT_TESSERACT_CMD):
    pytesseract.pytesseract.tesseract_cmd = DEFAULT_TESSERACT_CMD

_DEVANAGARI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")


def _clean_image_grayscale_upscale(image: np.ndarray) -> np.ndarray:
    """Grayscale + gentle upscaling + mild contrast enhancement preserving Devanagari vowel marks."""
    if image is None or image.size == 0:
        raise ValueError("Invalid or empty image.")
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if len(image.shape) == 3 else image.copy()
    _, width = gray.shape
    if width < 2200:
        scale = 2200 / max(width, 1)
        gray = cv2.resize(gray, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
    clahe = cv2.createCLAHE(clipLimit=1.5, tileGridSize=(8, 8))
    return clahe.apply(gray)


def _ocr_image(image: np.ndarray) -> tuple[str, list[dict]]:
    """Run Tesseract hin+eng OCR on a preprocessed OpenCV image in RAM."""
    processed = _clean_image_grayscale_upscale(image)
    config_parts = ["--oem 1", "--psm 6"]
    if LOCAL_TESSDATA.exists():
        os.environ["TESSDATA_PREFIX"] = str(LOCAL_TESSDATA)
        if " " not in str(LOCAL_TESSDATA):
            config_parts.append(f"--tessdata-dir {LOCAL_TESSDATA.as_posix()}")
    langs = "eng+hin" if (LOCAL_TESSDATA / "hin.traineddata").exists() else "eng"
    config = " ".join(config_parts)

    results = pytesseract.image_to_data(
        processed,
        lang=langs,
        config=config,
        output_type=pytesseract.Output.DICT,
    )

    words_with_conf: list[dict] = []
    lines: list[str] = []
    current_line: list[str] = []
    prev_line_key = None

    for idx, raw_word in enumerate(results["text"]):
        word = str(raw_word).strip()
        try:
            conf = float(results["conf"][idx])
        except (TypeError, ValueError):
            conf = -1.0
        if not word or conf < 0:
            continue

        line_key = (
            results["block_num"][idx],
            results["par_num"][idx],
            results["line_num"][idx],
        )
        if prev_line_key is not None and line_key != prev_line_key and current_line:
            lines.append(" ".join(current_line))
            current_line = []
        current_line.append(word)
        words_with_conf.append({"word": word, "conf": round(conf / 100.0, 4)})
        prev_line_key = line_key

    if current_line:
        lines.append(" ".join(current_line))

    return "\n".join(lines), words_with_conf


def _estimate_field_confidence(
    extracted_value: Optional[str],
    words_with_conf: list[dict],
    fallback_conf: float,
) -> Optional[float]:
    if not extracted_value:
        return None
    if not words_with_conf:
        return round(fallback_conf, 3)

    tokens = [t.lower() for t in re.split(r"[\s,/:-]+", extracted_value) if len(t) >= 2]
    matched_confs = [
        item["conf"]
        for item in words_with_conf
        if any(tok in item["word"].lower() or item["word"].lower() in tok for tok in tokens)
    ]
    if matched_confs:
        return round(sum(matched_confs) / len(matched_confs), 3)
    return round(fallback_conf, 3)


def _match_first(pattern: str, text: str) -> Optional[str]:
    m = re.search(pattern, text, re.IGNORECASE | re.MULTILINE)
    if not m:
        return None
    val = m.group(1).strip(" :-\t\r\n।")
    return val or None


def _parse_fields_from_text(
    text: str,
    filename: str,
    words_with_conf: list[dict],
    default_conf: float,
) -> LandRecordInput:
    """Extract structured MP Khasra / B-1 fields matching Teammate 1's LandRecord schema."""
    norm_text = text.translate(_DEVANAGARI_DIGITS)

    doc_type: Literal["Khasra", "B-1", "Unknown"] = "Unknown"
    if re.search(r"b[\s\-]?1|खतौनी|khatauni", norm_text, re.IGNORECASE):
        doc_type = "B-1"
    elif re.search(r"khasra|खसरा|p[\s\-]?ii|पांचसाला", norm_text, re.IGNORECASE):
        doc_type = "Khasra"

    district = _match_first(r"(?:जिला|district)\s*[:\-]?\s*([^\n,;|\d]{2,40})", norm_text)
    tehsil = _match_first(r"(?:तहसील|tehsil|tahsil)\s*[:\-]?\s*([^\n,;|\d]{2,40})", norm_text)
    village = _match_first(r"(?:ग्राम|गाँव|गांव|village|halka)\s*[:\-]?\s*([^\n,;|\d]{2,45})", norm_text)
    landholder_name = _match_first(
        r"(?:भूमिस्वामी(?:\s*का\s*नाम)?|खातेदार(?:\s*का\s*नाम)?|landholder(?:\s*name)?|farmer\s*name|name)\s*[:\-]?\s*([^\n,;|\d]{2,60})",
        norm_text,
    )
    father_or_husband_name = _match_first(
        r"(?:पिता\s*/\s*पति(?:\s*का\s*नाम)?|पिता(?:\s*का\s*नाम)?|father(?:\s*name)?)\s*[:\-]?\s*([^\n,;|\d]{2,60})",
        norm_text,
    )
    khata_number = _match_first(r"(?:खाता(?:\s*(?:संख्या|क्र\.?|नं\.?))?|khata(?:\s*(?:no\.?|number))?)\s*[:\-]?\s*([A-Za-z0-9/\-]{1,20})", norm_text)
    khasra_number = _match_first(r"(?:खसरा(?:\s*(?:संख्या|क्रमांक|क्र\.?|नं\.?))?|khasra(?:\s*(?:no\.?|number))?)\s*[:\-]?\s*([0-9]+(?:\s*/\s*[0-9]+)?)", norm_text)

    area_match = re.search(
        r"(?:रकबा|क्षेत्रफल|कुल\s*क्षेत्रफल|area|total\s*area)\s*[:\-]?\s*([0-9]+(?:\.[0-9]+)?)\s*(हेक्टेयर|हे\.?|hectare|ha|एकड़|acre|बीघा|bigha)?",
        norm_text,
        re.IGNORECASE,
    )
    total_area = area_match.group(1) if area_match else None
    area_unit = (area_match.group(2) if area_match and area_match.group(2) else None)
    if not area_unit and total_area:
        if re.search(r"हेक्टेयर|hectare|\bha\b", norm_text, re.IGNORECASE):
            area_unit = "hectare"
        elif re.search(r"एकड़|acre", norm_text, re.IGNORECASE):
            area_unit = "acre"

    land_share = _match_first(r"(?:हिस्सा|अंश|share|land\s*share)\s*[:\-]?\s*([0-9]+/[0-9]+|पूर्ण|full|[0-9.]+)", norm_text)
    land_type = _match_first(
        r"(?:भूमि\s*(?:का\s*प्रकार|श्रेणी)|land\s*type|classification)\s*[:\-]?\s*([^\n,;]{2,45})",
        norm_text,
    )
    if not land_type:
        lt_m = re.search(
            r"(कृषि\s*सिंचित|कृषि\s*असिंचित|कृषि|सिंचित|असिंचित|agricultural|cultivable|irrigated|unirrigated|आबादी|abadi|बंजर)",
            norm_text,
            re.IGNORECASE,
        )
        if lt_m:
            land_type = lt_m.group(1)

    crop_details = _match_first(
        r"(?:फसल(?:\s*विवरण)?|crop(?:\s*details)?)\s*[:\-]?\s*([^\n;]{2,60})",
        norm_text,
    )
    if not crop_details:
        crops_found = re.findall(
            r"(गेहूँ|गेहूं|धान|सोयाबीन|चना|मक्का|सरसों|wheat|paddy|soybean|gram|maize|mustard)",
            norm_text,
            re.IGNORECASE,
        )
        if crops_found:
            crop_details = ", ".join(dict.fromkeys(crops_found))

    record_year = _match_first(r"(?:वर्ष|अभिलेख\s*वर्ष|year)\s*[:\-]?\s*(20\d{2}(?:\s*-\s*\d{2,4})?)", norm_text)

    field_conf: dict[str, float] = {}
    for fname, val in (
        ("district", district),
        ("tehsil", tehsil),
        ("village", village),
        ("landholder_name", landholder_name),
        ("khata_number", khata_number),
        ("khasra_number", khasra_number),
        ("total_area", total_area),
        ("land_type", land_type),
        ("crop_details", crop_details),
    ):
        c = _estimate_field_confidence(val, words_with_conf, default_conf)
        if c is not None:
            field_conf[fname] = c

    return LandRecordInput(
        document_type=doc_type,
        district=district,
        tehsil=tehsil,
        village=village,
        landholder_name=landholder_name,
        father_or_husband_name=father_or_husband_name,
        khata_number=khata_number,
        khasra_number=khasra_number,
        total_area=total_area,
        area_unit=area_unit,
        land_share=land_share,
        land_type=land_type,
        crop_details=crop_details,
        record_year=record_year,
        source_document=filename,
        extraction_confidence=round(default_conf, 3),
        field_confidence=field_conf,
        raw_ocr_text=text.strip() or None,
        verification_status="not_verified",
    )


def extract_land_record_from_bytes(
    file_bytes: bytes,
    filename: str,
    content_type: Optional[str] = None,
) -> ExtractionResponseInput:
    """
    Process an uploaded PDF or image purely in RAM and return Teammate 1's
    ExtractionResponse JSON schema without persisting the document image.
    """
    if not file_bytes:
        return ExtractionResponseInput(
            success=False,
            filename=filename,
            document_type="Unknown",
            records=[],
            message="Uploaded file is empty.",
        )

    is_pdf = (content_type == "application/pdf") or filename.lower().endswith(".pdf")
    all_text_parts: list[str] = []
    all_words: list[dict] = []
    used_embedded_pdf_text = False

    if is_pdf:
        doc = fitz.open(stream=file_bytes, filetype="pdf")
        try:
            if doc.is_encrypted or len(doc) == 0:
                return ExtractionResponseInput(
                    success=False,
                    filename=filename,
                    document_type="Unknown",
                    records=[],
                    message="Encrypted or empty PDF cannot be processed.",
                )
            for page in doc:
                embedded = page.get_text("text").strip()
                if len(embedded) >= 20:
                    used_embedded_pdf_text = True
                    all_text_parts.append(embedded)
                else:
                    pix = page.get_pixmap(matrix=fitz.Matrix(250 / 72, 250 / 72), colorspace=fitz.csRGB, alpha=False)
                    arr = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, 3)
                    bgr = cv2.cvtColor(arr, cv2.COLOR_RGB2BGR)
                    txt, words = _ocr_image(bgr)
                    if txt:
                        all_text_parts.append(txt)
                    all_words.extend(words)
        finally:
            doc.close()
    else:
        arr = np.frombuffer(file_bytes, dtype=np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if img is None:
            return ExtractionResponseInput(
                success=False,
                filename=filename,
                document_type="Unknown",
                records=[],
                message="Could not decode uploaded image.",
            )
        txt, words = _ocr_image(img)
        if txt:
            all_text_parts.append(txt)
        all_words.extend(words)

    full_text = "\n".join(all_text_parts).strip()
    if not full_text:
        return ExtractionResponseInput(
            success=False,
            filename=filename,
            document_type="Unknown",
            records=[],
            message="No readable text detected in document. Try a clearer photo or paste OCR JSON.",
        )

    avg_conf = (
        sum(w["conf"] for w in all_words) / len(all_words)
        if all_words
        else (0.93 if used_embedded_pdf_text else 0.75)
    )
    record = _parse_fields_from_text(full_text, filename, all_words, avg_conf)
    return ExtractionResponseInput(
        success=True,
        filename=filename,
        document_type=record.document_type,
        records=[record],
        message="Extracted land record fields from uploaded document.",
    )
