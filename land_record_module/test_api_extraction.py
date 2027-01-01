import asyncio
import json
from pathlib import Path

import cv2
import numpy as np

from app.extraction.field_extractor import extract_metadata
from app.main import app
from app.preprocessing.pdf_converter import convert_pdf_to_images


KHASRA_PDF = Path("samples/khasra_sample.pdf")
B1_PDF = Path("samples/b1_sample.pdf")


def _encode_multipart(field_name: str, filename: str, content: bytes, content_type: str):
    boundary = "----VaniNyayaBoundary7MA4YWxkTrZu0gW"
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="{field_name}"; filename="{filename}"\r\n'
        f"Content-Type: {content_type}\r\n\r\n"
    ).encode("utf-8") + content + f"\r\n--{boundary}--\r\n".encode("utf-8")
    headers = [
        (b"content-type", f"multipart/form-data; boundary={boundary}".encode("latin-1")),
        (b"content-length", str(len(body)).encode("latin-1")),
        (b"host", b"testserver"),
    ]
    return body, headers


async def _asgi_post_file(filename: str, content: bytes, content_type: str):
    body, headers = _encode_multipart("file", filename, content, content_type)
    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "POST",
        "scheme": "http",
        "path": "/api/extract",
        "raw_path": b"/api/extract",
        "query_string": b"",
        "headers": headers,
        "client": ("127.0.0.1", 12345),
        "server": ("testserver", 80),
    }

    sent_body = False

    async def receive():
        nonlocal sent_body
        if not sent_body:
            sent_body = True
            return {"type": "http.request", "body": body, "more_body": False}
        return {"type": "http.disconnect"}

    status_code = 500
    response_chunks = []

    async def send(message):
        nonlocal status_code
        if message["type"] == "http.response.start":
            status_code = message["status"]
        elif message["type"] == "http.response.body":
            response_chunks.append(message.get("body", b""))

    await app(scope, receive, send)
    raw = b"".join(response_chunks).decode("utf-8")
    return status_code, json.loads(raw)


def _post_file(filename: str, content: bytes, content_type: str):
    return asyncio.run(_asgi_post_file(filename, content, content_type))


def _make_unknown_png() -> bytes:
    img = np.full((600, 1200, 3), 255, dtype=np.uint8)
    cv2.putText(
        img,
        "GENERAL OFFICE RECEIPT",
        (60, 150),
        cv2.FONT_HERSHEY_SIMPLEX,
        1.8,
        (0, 0, 0),
        3,
    )
    cv2.putText(
        img,
        "Invoice No: 98765  Amount: 500",
        (60, 260),
        cv2.FONT_HERSHEY_SIMPLEX,
        1.2,
        (0, 0, 0),
        2,
    )
    ok, buf = cv2.imencode(".png", img)
    assert ok, "Failed to encode synthetic unknown PNG"
    return buf.tobytes()


def _khasra_page1_png() -> bytes:
    page1 = convert_pdf_to_images(str(KHASRA_PDF), dpi=250)[0]
    ok, buf = cv2.imencode(".png", page1)
    assert ok, "Failed to encode Khasra page 1 PNG"
    return buf.tobytes()


def main():
    # 1. Khasra PDF upload (neutral filename proves content-based classification)
    status, data = _post_file(
        "uploaded_doc_1.pdf",
        KHASRA_PDF.read_bytes(),
        "application/pdf",
    )
    assert status == 200 and data["success"] is True, f"Khasra PDF failed: {status} {data}"
    assert data["document_type"] == "Khasra", data["document_type"]
    assert data["metadata"]["village"] == "अभयपुर"
    assert data["metadata"]["patwari_halka"] == "पचौरा"
    assert data["metadata"]["tehsil"] == "आगर"
    assert data["metadata"]["district"] == "आगर-मालवा"
    assert data["metadata"]["record_year"] == "2026-2027"
    assert data["total_records"] == 9, f"Expected 9 owners, got {data['total_records']}"
    print(
        f"[PASS] 1. Khasra PDF upload: type={data['document_type']}, "
        f"records={data['total_records']}, village={data['metadata']['village']}, "
        f"patwari_halka={data['metadata']['patwari_halka']}, tehsil={data['metadata']['tehsil']}"
    )

    # 2. B-1 PDF upload (neutral filename proves content-based classification)
    status, data = _post_file(
        "uploaded_doc_2.pdf",
        B1_PDF.read_bytes(),
        "application/pdf",
    )
    assert status == 200 and data["success"] is True, f"B-1 PDF failed: {status} {data}"
    assert data["document_type"] == "B-1", data["document_type"]
    assert data["metadata"]["district"] == "नरसिंहपुर"
    assert data["metadata"]["tehsil"] == "गाडरवारा"
    assert data["metadata"]["village"] == "सांकरी"
    assert data["metadata"]["patwari_halka"] == "मोहपा"
    assert data["metadata"]["khata_number"] == "363"
    assert data["metadata"]["record_year"] == "2022-2023"
    assert data["total_records"] == 1
    rec = data["records"][0]
    assert rec["khasra_number"] == "4/3 (S)"
    assert rec["total_area"] == "0.1780"
    assert rec["land_revenue"] == "2670.00"
    assert "tehsil" in data["review_required"], f"Expected tehsil review flag: {data['review_required']}"
    print(
        f"[PASS] 2. B-1 PDF upload: type={data['document_type']}, "
        f"khata={rec['khata_number']}, khasra={rec['khasra_number']}, "
        f"area={rec['total_area']} {rec['area_unit']}, revenue={rec['land_revenue']}, "
        f"review_required={data['review_required']}"
    )

    # 3. PNG image upload (Khasra page 1)
    status, data = _post_file(
        "khasra_page1.png",
        _khasra_page1_png(),
        "image/png",
    )
    assert status == 200 and data["success"] is True, f"PNG upload failed: {status} {data}"
    assert data["document_type"] == "Khasra", data["document_type"]
    assert data["metadata"]["village"] == "अभयपुर"
    assert data["total_records"] == 4, f"Expected 4 page-1 owners, got {data['total_records']}"
    print(
        f"[PASS] 3. PNG image upload: type={data['document_type']}, "
        f"page-1 owners={data['total_records']}, village={data['metadata']['village']}"
    )

    # 4. Invalid / unsupported / empty / corrupted uploads
    status, d_txt = _post_file("notes.txt", b"plain text", "text/plain")
    assert status == 400 and "Traceback" not in json.dumps(d_txt), (status, d_txt)
    status, d_empty = _post_file("empty.pdf", b"", "application/pdf")
    assert status == 400 and "Traceback" not in json.dumps(d_empty), (status, d_empty)
    status, d_bad_pdf = _post_file("broken.pdf", b"%PDF-not-real", "application/pdf")
    assert status == 400 and "Traceback" not in json.dumps(d_bad_pdf), (status, d_bad_pdf)
    status, d_bad_img = _post_file("bad.png", b"not-an-image", "image/png")
    assert status == 400 and "Traceback" not in json.dumps(d_bad_img), (status, d_bad_img)
    print("[PASS] 4. Invalid/empty/corrupted uploads all rejected cleanly with HTTP 400")

    # 5. Unknown document upload (filename says khasra to prove filename is ignored)
    status, data = _post_file(
        "khasra_fake.png",
        _make_unknown_png(),
        "image/png",
    )
    assert status == 200 and data["success"] is False, data
    assert data["document_type"] == "Unknown", data
    print(f"[PASS] 5. Unknown document upload: type={data['document_type']}, success={data['success']}")

    # 6. Missing / unreadable fields return None with review flags
    partial_meta = extract_metadata(
        {
            "pages": [
                {
                    "page_number": 1,
                    "words": [
                        {
                            "text": "ग्राम:",
                            "confidence": 0.9,
                            "left": 10,
                            "top": 100,
                            "width": 60,
                            "height": 25,
                        },
                        {
                            "text": "GARBAGE",
                            "confidence": 0.3,
                            "left": 90,
                            "top": 100,
                            "width": 80,
                            "height": 25,
                        },
                    ],
                }
            ]
        },
        page_image=np.full((300, 300, 3), 255, dtype=np.uint8),
    )
    assert partial_meta["village"] is None
    assert "village" in partial_meta["review_required"]
    assert "patwari_halka" in partial_meta["review_required"]
    assert "tehsil" in partial_meta["review_required"]
    assert "district" in partial_meta["review_required"]
    assert "record_year" in partial_meta["review_required"]
    print(f"[PASS] 6. Missing/unreadable fields flagged: review_required={partial_meta['review_required']}")

    print("\nALL 6 API INTEGRATION TESTS PASSED.")


if __name__ == "__main__":
    main()
