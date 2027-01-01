import json
import logging
import tempfile
from pathlib import Path
from typing import Any, Optional

import cv2
import numpy as np
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import JSONResponse

from app.extraction.b1_extractor import RENDER_DPI as B1_RENDER_DPI
from app.extraction.b1_extractor import extract_b1_document
from app.extraction.field_extractor import extract_metadata
from app.extraction.table_extractor import extract_khasra_owners
from app.integration.eligibility_bridge import (
    evaluate_all_landholders,
    evaluate_with_eligibility_module,
)
from app.ocr.hindi_ocr import HindiLandRecordOCR
from app.preprocessing.image_cleaner import clean_image_grayscale_upscale
from app.preprocessing.pdf_converter import convert_pdf_to_images


logger = logging.getLogger(__name__)
router = APIRouter()

ALLOWED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png"}
ALLOWED_CONTENT_TYPES = {
    "application/pdf",
    "image/jpeg",
    "image/jpg",
    "image/png",
    "application/octet-stream",
}

_ocr_engine: Optional[HindiLandRecordOCR] = None


def _get_ocr_engine() -> HindiLandRecordOCR:
    """Lazily initialize the shared Tesseract OCR engine."""
    global _ocr_engine
    if _ocr_engine is None:
        _ocr_engine = HindiLandRecordOCR()
    return _ocr_engine


def classify_document(ocr_text: str) -> str:
    """
    Classify a Madhya Pradesh land record as 'Khasra', 'B-1', or 'Unknown'
    using document text and identifying labels only (never the filename).
    """
    if not ocr_text or not ocr_text.strip():
        return "Unknown"

    text = ocr_text.lower()

    khasra_signals = [
        ("खसरा", 3),
        ("प्ररूप एक", 3),
        ("प्रारूप एक", 3),
        ("नियम 6", 2),
        ("नियम ६", 2),
        ("यूनिक आईडी", 2),
        ("फसल के ब्यौरे", 2),
        ("भूमि स्वामी का अंश", 2),
        ("प्रत्येक भूमि", 2),
        ("भूमिस्वामी", 1),
        ("खरीफ", 1),
        ("रबी", 1),
    ]

    b1_signals = [
        ("खातावार", 3),
        ("खतौनी", 3),
        ("जमाबंदी", 3),
        ("जमाबन्दी", 3),
        ("प्ररूप सात", 3),
        ("प्रारूप सात", 3),
        ("नियम 8", 2),
        ("नियम ८", 2),
        ("खाता क्रमांक", 2),
        ("खाता क्रमाक", 2),
        ("खातेदार", 1),
        ("भू-राजस्व", 1),
        ("बकाया", 1),
        ("देय राशि", 1),
        ("b-1", 2),
    ]

    khasra_score = sum(weight for phrase, weight in khasra_signals if phrase in text)
    b1_score = sum(weight for phrase, weight in b1_signals if phrase in text)

    if khasra_score >= 3 and khasra_score > b1_score:
        return "Khasra"
    if b1_score >= 3 and b1_score > khasra_score:
        return "B-1"
    return "Unknown"


def _load_uploaded_images(
    file_bytes: bytes,
    extension: str,
    pdf_dpi: int = 250,
) -> list[np.ndarray]:
    """Convert uploaded PDF or image bytes into a list of BGR numpy arrays."""
    if extension == ".pdf":
        temp_path = None
        try:
            with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tmp:
                tmp.write(file_bytes)
                temp_path = Path(tmp.name)
            return convert_pdf_to_images(str(temp_path), dpi=pdf_dpi)
        finally:
            if temp_path is not None and temp_path.exists():
                try:
                    temp_path.unlink()
                except OSError:
                    pass

    buffer = np.frombuffer(file_bytes, dtype=np.uint8)
    image = cv2.imdecode(buffer, cv2.IMREAD_COLOR)
    if image is None or image.size == 0:
        raise ValueError("The uploaded file is not a valid or readable image.")
    return [image]


def _run_ocr_on_pages(page_images: list[np.ndarray]) -> dict[str, Any]:
    """Run Hindi+English Tesseract OCR on each page image."""
    ocr = _get_ocr_engine()
    pages_data = []

    for page_number, page_image in enumerate(page_images, start=1):
        cleaned = clean_image_grayscale_upscale(page_image)
        result = ocr.extract_text(cleaned)
        pages_data.append({
            "page_number": page_number,
            "text": result["text"],
            "lines": result["lines"],
            "words": result["words"],
            "average_confidence": result["average_confidence"],
            "image_width": result["image_width"],
            "image_height": result["image_height"],
        })

    return {"pages": pages_data}


def _build_khasra_response(
    filename: str,
    ocr_data: dict[str, Any],
    page_images: list[np.ndarray],
) -> dict[str, Any]:
    """Run the existing Khasra metadata and owner/share extractors."""
    meta_result = extract_metadata(ocr_data, page_image=page_images[0])
    owners_result = extract_khasra_owners(ocr_data, page_images=page_images)

    metadata = {
        "village": meta_result.get("village"),
        "patwari_halka": meta_result.get("patwari_halka"),
        "tehsil": meta_result.get("tehsil"),
        "district": meta_result.get("district"),
        "record_year": meta_result.get("record_year"),
    }

    records = []
    for owner in owners_result.get("owners", []):
        share_conf = owner.get("share_confidence")
        records.append({
            "document_type": "Khasra",
            "page_number": owner.get("page_number"),
            "entry_number": owner.get("entry_number"),
            "district": metadata["district"],
            "tehsil": metadata["tehsil"],
            "village": metadata["village"],
            "patwari_halka": metadata["patwari_halka"],
            "record_year": metadata["record_year"],
            "owner_name_candidate": owner.get("owner_name_candidate"),
            "landholder_name": owner.get("owner_name_candidate"),
            "caste": owner.get("caste"),
            "ownership_share": owner.get("ownership_share"),
            "land_share": owner.get("ownership_share"),
            "share_confidence": round(share_conf / 100.0, 4) if share_conf is not None else None,
            "review_required": bool(owner.get("review_required", False)),
        })

    review_required = list(meta_result.get("review_required", []))
    for rec in records:
        if rec["review_required"]:
            label = f"owner_entry_{rec['entry_number']}"
            if label not in review_required:
                review_required.append(label)

    total_entries = owners_result.get("total_entries", len(records))
    owner_review_count = owners_result.get("review_required_count", 0)

    return {
        "success": True,
        "filename": filename,
        "document_type": "Khasra",
        "metadata": metadata,
        "records": records,
        "field_confidence": meta_result.get("field_confidence", {}),
        "raw_candidates": meta_result.get("raw_candidates", {}),
        "review_required": review_required,
        "total_records": total_entries,
        "message": (
            f"Extracted Khasra metadata and {total_entries} owner record(s)"
            + (
                f" ({len(review_required)} item(s) flagged for review)."
                if review_required or owner_review_count
                else "."
            )
        ),
    }


def _build_b1_response(
    filename: str,
    b1_page_images: list[np.ndarray],
) -> dict[str, Any]:
    """Run the existing B-1 document extractor on uploaded page images."""
    b1_result = extract_b1_document(
        page_images=b1_page_images,
        source_name=filename,
    )
    raw_meta = b1_result.get("metadata", {})
    records = b1_result.get("records", [])

    metadata = {
        "village": raw_meta.get("village"),
        "patwari_halka": raw_meta.get("patwari_halka"),
        "tehsil": raw_meta.get("tehsil"),
        "district": raw_meta.get("district"),
        "khata_number": raw_meta.get("khata_number"),
        "record_year": raw_meta.get("record_year"),
    }

    review_required = list(raw_meta.get("review_required", []))
    for idx, rec in enumerate(records, start=1):
        for field in rec.get("review_fields", []):
            tag = f"record_{idx}.{field}"
            if tag not in review_required:
                review_required.append(tag)

    return {
        "success": True,
        "filename": filename,
        "document_type": "B-1",
        "metadata": metadata,
        "records": records,
        "field_confidence": raw_meta.get("field_confidence", {}),
        "raw_candidates": raw_meta.get("raw_candidates", {}),
        "review_required": review_required,
        "total_records": b1_result.get("total_records", len(records)),
        "message": (
            f"Extracted B-1 metadata and {len(records)} landholder record(s)"
            + (
                f" ({len(review_required)} item(s) flagged for review)."
                if review_required
                else "."
            )
        ),
    }


@router.post("/extract")
async def extract_land_record(file: UploadFile = File(...)):
    """
    Upload a Madhya Pradesh Khasra or B-1 land record (PDF, JPG, JPEG, or PNG)
    and receive structured extraction results.
    """
    filename = file.filename or ""
    extension = Path(filename).suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Unsupported file format '{extension or 'unknown'}'. "
                "Please upload a PDF, JPG, JPEG, or PNG file."
            ),
        )

    if file.content_type and file.content_type.lower() not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Unsupported content type '{file.content_type}'. "
                "Please upload a PDF, JPG, JPEG, or PNG file."
            ),
        )

    try:
        file_bytes = await file.read()
    except Exception:
        raise HTTPException(status_code=400, detail="Could not read uploaded file.")

    if not file_bytes:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is empty. Please provide a valid land-record file.",
        )

    # Convert uploaded PDF/image into BGR images for OCR & classification
    try:
        page_images = _load_uploaded_images(file_bytes, extension, pdf_dpi=250)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))
    except Exception:
        logger.exception("Failed to decode uploaded file '%s'", filename)
        raise HTTPException(
            status_code=400,
            detail="Could not decode the uploaded PDF or image file.",
        )

    # Run OCR on the uploaded document for classification and Khasra extraction
    try:
        ocr_data = _run_ocr_on_pages(page_images)
    except RuntimeError:
        logger.exception("OCR initialization or execution failed for '%s'", filename)
        raise HTTPException(
            status_code=500,
            detail="OCR engine failed to process the uploaded document.",
        )
    except Exception:
        logger.exception("Unexpected OCR error for '%s'", filename)
        raise HTTPException(
            status_code=500,
            detail="An unexpected error occurred while reading text from the document.",
        )

    first_page_text = ocr_data["pages"][0]["text"] if ocr_data.get("pages") else ""
    document_type = classify_document(first_page_text)

    if document_type == "Unknown":
        return JSONResponse(
            status_code=200,
            content={
                "success": False,
                "filename": filename,
                "document_type": "Unknown",
                "metadata": {},
                "records": [],
                "field_confidence": {},
                "review_required": [],
                "total_records": 0,
                "message": (
                    "Could not reliably identify the uploaded document as a "
                    "Khasra or B-1 land record."
                ),
            },
        )

    try:
        if document_type == "Khasra":
            return _build_khasra_response(filename, ocr_data, page_images)

        # B-1 performs best at 300 DPI for scanned landscape PDFs
        if extension == ".pdf":
            b1_images = _load_uploaded_images(file_bytes, extension, pdf_dpi=B1_RENDER_DPI)
        else:
            b1_images = page_images

        return _build_b1_response(filename, b1_images)

    except ValueError as error:
        return JSONResponse(
            status_code=422,
            content={
                "success": False,
                "filename": filename,
                "document_type": document_type,
                "metadata": {},
                "records": [],
                "field_confidence": {},
                "review_required": ["document_structure"],
                "total_records": 0,
                "message": f"Document recognized as {document_type}, but extraction failed: {error}",
            },
        )
    except Exception:
        logger.exception("Extraction failed for '%s' (%s)", filename, document_type)
        raise HTTPException(
            status_code=500,
            detail=f"An internal error occurred while extracting {document_type} fields.",
        )


def _parse_optional_json(raw: Optional[str], field_name: str, expected_type: type):
    """Safely parse an optional JSON form field."""
    if raw is None or not raw.strip():
        return None
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid JSON in '{field_name}'.",
        )
    if not isinstance(parsed, expected_type):
        raise HTTPException(
            status_code=400,
            detail=f"'{field_name}' must be a JSON {expected_type.__name__}.",
        )
    return parsed


@router.post("/extract-and-evaluate")
async def extract_and_evaluate_land_record(
    file: UploadFile = File(...),
    record_index: int = Form(0),
    evaluate_all_owners: bool = Form(False),
    voice_responses_json: Optional[str] = Form(None),
    registration_profile_json: Optional[str] = Form(None),
    confirmed_fields_json: Optional[str] = Form(None),
    scheme_ids_json: Optional[str] = Form(None),
):
    """
    End-to-end workflow:
      1. Upload Khasra or B-1 document (PDF, JPG, JPEG, PNG).
      2. Extract structured metadata and landholder records.
      3. Transform extracted JSON into eligibility_module's LandRecordInput.
      4. Evaluate actual government scheme eligibility rules.
    """
    voice_responses = _parse_optional_json(voice_responses_json, "voice_responses_json", dict)
    registration_profile = _parse_optional_json(
        registration_profile_json, "registration_profile_json", dict
    )
    confirmed_fields = _parse_optional_json(confirmed_fields_json, "confirmed_fields_json", list)
    scheme_ids = _parse_optional_json(scheme_ids_json, "scheme_ids_json", list)

    extraction = await extract_land_record(file=file)
    if isinstance(extraction, JSONResponse):
        return extraction

    try:
        if evaluate_all_owners:
            evaluations = evaluate_all_landholders(
                extraction_response=extraction,
                registration_profile=registration_profile,
                voice_responses=voice_responses,
                confirmed_fields=confirmed_fields,
                scheme_ids=scheme_ids,
            )
            return {
                **extraction,
                "eligibility_evaluations": evaluations,
            }

        evaluation = evaluate_with_eligibility_module(
            extraction_response=extraction,
            record_index=record_index,
            registration_profile=registration_profile,
            voice_responses=voice_responses,
            confirmed_fields=confirmed_fields,
            scheme_ids=scheme_ids,
        )
        return {
            **extraction,
            "eligibility_input": evaluation["eligibility_input"],
            "eligibility_result": evaluation["eligibility_result"],
        }

    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))
    except FileNotFoundError as error:
        raise HTTPException(status_code=500, detail=str(error))
    except Exception:
        logger.exception("Eligibility evaluation failed for '%s'", extraction.get("filename"))
        raise HTTPException(
            status_code=500,
            detail="An internal error occurred during eligibility evaluation.",
        )
