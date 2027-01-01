import asyncio
import json
from pathlib import Path

from app.integration.eligibility_bridge import (
    evaluate_all_landholders,
    evaluate_with_eligibility_module,
    transform_ocr_to_land_records,
)
from app.main import app


KHASRA_PDF = Path("samples/khasra_sample.pdf")
B1_PDF = Path("samples/b1_sample.pdf")
OUTPUT_JSON = Path("output/e2e_integration_sample.json")


def _encode_multipart(fields: dict[str, str], filename: str, content: bytes, content_type: str):
    boundary = "----VaniNyayaE2EBoundary987654"
    parts = []
    for name, value in fields.items():
        parts.append(
            (
                f"--{boundary}\r\n"
                f'Content-Disposition: form-data; name="{name}"\r\n\r\n'
                f"{value}\r\n"
            ).encode("utf-8")
        )
    parts.append(
        (
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
            f"Content-Type: {content_type}\r\n\r\n"
        ).encode("utf-8")
        + content
        + f"\r\n--{boundary}--\r\n".encode("utf-8")
    )
    body = b"".join(parts)
    headers = [
        (b"content-type", f"multipart/form-data; boundary={boundary}".encode("latin-1")),
        (b"content-length", str(len(body)).encode("latin-1")),
        (b"host", b"testserver"),
    ]
    return body, headers


async def _asgi_post(path: str, fields: dict[str, str], filename: str, content: bytes, content_type: str):
    body, headers = _encode_multipart(fields, filename, content, content_type)
    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "POST",
        "scheme": "http",
        "path": path,
        "raw_path": path.encode("ascii"),
        "query_string": b"",
        "headers": headers,
        "client": ("127.0.0.1", 12345),
        "server": ("testserver", 80),
    }

    sent = False

    async def receive():
        nonlocal sent
        if not sent:
            sent = True
            return {"type": "http.request", "body": body, "more_body": False}
        return {"type": "http.disconnect"}

    status_code = 500
    chunks = []

    async def send(message):
        nonlocal status_code
        if message["type"] == "http.response.start":
            status_code = message["status"]
        elif message["type"] == "http.response.body":
            chunks.append(message.get("body", b""))

    await app(scope, receive, send)
    return status_code, json.loads(b"".join(chunks).decode("utf-8"))


def main():
    # ------------------------------------------------------------------
    # 1. Khasra PDF -> OCR -> Transform -> Eligibility Evaluation
    # ------------------------------------------------------------------
    status, khasra_e2e = asyncio.run(
        _asgi_post(
            "/api/extract-and-evaluate",
            {"record_index": "0", "scheme_ids_json": json.dumps(["PM_KISAN"])},
            "khasra_sample.pdf",
            KHASRA_PDF.read_bytes(),
            "application/pdf",
        )
    )
    assert status == 200 and khasra_e2e["success"] is True, (status, khasra_e2e)
    assert khasra_e2e["document_type"] == "Khasra"
    k_input = khasra_e2e["eligibility_input"]
    k_result = khasra_e2e["eligibility_result"]
    assert k_input["district"] == "आगर मालवा", f"Expected normalized district, got {k_input['district']}"
    assert k_input["verification_status"] == "not_verified"
    assert k_input["landholder_name"] == "सरदारसिंह"
    assert k_input["land_share"] == "1/8"
    pmk_khasra = k_result["results"][0]
    # Because Khasra plot columns (khasra_number/total_area/land_type) are None,
    # eligibility MUST NOT falsely claim ELIGIBLE!
    assert pmk_khasra["status"] == "NEEDS_VERIFICATION", pmk_khasra["status"]
    print(
        f"[PASS] 1. Khasra E2E: district={k_input['district']}, owner={k_input['landholder_name']}, "
        f"PM_KISAN status={pmk_khasra['status']}, missing={pmk_khasra['missing_information']}"
    )

    # ------------------------------------------------------------------
    # 2. B-1 PDF -> OCR -> Transform -> Eligibility Evaluation
    # ------------------------------------------------------------------
    status, b1_e2e = asyncio.run(
        _asgi_post(
            "/api/extract-and-evaluate",
            {"record_index": "0", "scheme_ids_json": json.dumps(["PM_KISAN"])},
            "b1_sample.pdf",
            B1_PDF.read_bytes(),
            "application/pdf",
        )
    )
    assert status == 200 and b1_e2e["success"] is True, (status, b1_e2e)
    assert b1_e2e["document_type"] == "B-1"
    b_input = b1_e2e["eligibility_input"]
    b_result = b1_e2e["eligibility_result"]
    assert b_input["khata_number"] == "363"
    assert b_input["khasra_number"] == "4/3 (S)"
    assert b_input["total_area"] == "0.1780"
    assert b_input["area_unit"] == "हेक्टेयर"
    assert b_input["land_type"] == "औद्योगिक एवं खनन"
    assert b_input["verification_status"] == "not_verified"
    assert b_result["normalized_area_hectares"] == 0.178
    pmk_b1 = b_result["results"][0]
    # Industrial/mining land ('औद्योगिक एवं खनन') must FAIL PMK-03 (agricultural land rule)!
    assert pmk_b1["status"] == "INELIGIBLE", pmk_b1["status"]
    assert any(c["rule_id"] == "PMK-03" for c in pmk_b1["failed_clauses"]), pmk_b1["failed_clauses"]
    print(
        f"[PASS] 2. B-1 E2E: khata={b_input['khata_number']}, khasra={b_input['khasra_number']}, "
        f"area_ha={b_result['normalized_area_hectares']}, PM_KISAN status={pmk_b1['status']} "
        f"(failed={[c['rule_id'] for c in pmk_b1['failed_clauses']]})"
    )

    # ------------------------------------------------------------------
    # 3. Missing optional fields (father_or_husband_name, crop_details, patwari_halka)
    # ------------------------------------------------------------------
    synthetic_valid_agri = {
        "success": True,
        "filename": "agri_test.pdf",
        "document_type": "B-1",
        "metadata": {"district": "सीहोर", "tehsil": "सीहोर", "village": "बरखेड़ी", "record_year": "2025-2026"},
        "field_confidence": {"district": 0.95, "tehsil": 0.95, "village": 0.95, "record_year": 0.95},
        "records": [
            {
                "document_type": "B-1",
                "khata_number": "101",
                "landholder_name": "राम सिंह",
                "father_or_husband_name": None,
                "khasra_number": "55/1",
                "total_area": "1.25",
                "area_unit": "हेक्टेयर",
                "land_type": "कृषि सिंचित",
                "crop_details": None,
                "field_confidence": {
                    "khata_number": 0.95,
                    "landholder_name": 0.95,
                    "khasra_number": 0.95,
                    "total_area": 0.95,
                    "land_type": 0.95,
                },
            }
        ],
    }
    res_opt = evaluate_with_eligibility_module(
        synthetic_valid_agri,
        voice_responses={
            "is_institutional_landholder": False,
            "paid_income_tax_last_year": False,
            "is_govt_or_pse_employee": False,
            "monthly_pension": 0,
            "holds_constitutional_or_political_post": False,
            "is_registered_professional": False,
            "is_nri": False,
        },
        scheme_ids=["PM_KISAN"],
    )
    assert res_opt["eligibility_result"]["results"][0]["status"] == "ELIGIBLE"
    print("[PASS] 3. Missing optional fields still evaluate cleanly (PM_KISAN status=ELIGIBLE)")

    # ------------------------------------------------------------------
    # 4. Missing mandatory eligibility fields (missing voice_responses & land fields)
    # ------------------------------------------------------------------
    res_missing = evaluate_with_eligibility_module(synthetic_valid_agri, scheme_ids=["PM_KISAN"])
    assert res_missing["eligibility_result"]["results"][0]["status"] == "NEEDS_INFORMATION"
    assert len(res_missing["eligibility_result"]["pending_follow_up_questions"]) > 0
    print(
        f"[PASS] 4. Missing mandatory voice_qa answers -> status=NEEDS_INFORMATION "
        f"(questions={len(res_missing['eligibility_result']['pending_follow_up_questions'])})"
    )

    # ------------------------------------------------------------------
    # 5. Multiple landholders (all 9 Khasra owners evaluated individually)
    # ------------------------------------------------------------------
    all_9 = evaluate_all_landholders(khasra_e2e, scheme_ids=["PM_KISAN"])
    assert len(all_9) == 9, f"Expected 9 evaluations, got {len(all_9)}"
    names = [item["eligibility_input"]["landholder_name"] for item in all_9]
    assert len(set(names)) == 9, f"Expected 9 distinct owners, got {names}"
    assert all(item["eligibility_input"]["verification_status"] == "not_verified" for item in all_9)
    print(f"[PASS] 5. Multiple landholders: evaluated all {len(all_9)} distinct Khasra owners")

    # ------------------------------------------------------------------
    # 6. Incorrect or incompatible JSON input rejected cleanly
    # ------------------------------------------------------------------
    for bad_payload in [None, "not-a-dict", {"foo": "bar"}, {"document_type": "Khasra", "records": "oops"}]:
        try:
            transform_ocr_to_land_records(bad_payload)
            raise AssertionError(f"Expected ValueError for {bad_payload!r}")
        except ValueError:
            pass
    print("[PASS] 6. Incompatible/malformed JSON inputs rejected with ValueError")

    # ------------------------------------------------------------------
    # 7. Uncertain OCR fields (< 0.85 confidence) are NOT treated as confirmed facts
    # ------------------------------------------------------------------
    low_conf_agri = json.loads(json.dumps(synthetic_valid_agri))
    low_conf_agri["records"][0]["field_confidence"]["land_type"] = 0.62
    res_low = evaluate_with_eligibility_module(
        low_conf_agri,
        voice_responses={
            "is_institutional_landholder": False,
            "paid_income_tax_last_year": False,
            "is_govt_or_pse_employee": False,
            "monthly_pension": 0,
            "holds_constitutional_or_political_post": False,
            "is_registered_professional": False,
            "is_nri": False,
        },
        scheme_ids=["PM_KISAN"],
    )
    pmk_low = res_low["eligibility_result"]["results"][0]
    assert pmk_low["status"] == "NEEDS_VERIFICATION", pmk_low["status"]
    assert any(item["field"] == "land_type" for item in pmk_low["low_confidence_fields"])
    print(
        f"[PASS] 7. Uncertain OCR field (land_type=0.62) flagged -> status={pmk_low['status']}, "
        f"low_conf={[f['field'] for f in pmk_low['low_confidence_fields']]}"
    )

    OUTPUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_JSON.write_text(
        json.dumps(
            {
                "b1_eligibility_input": b_input,
                "b1_eligibility_result": b_result,
                "khasra_eligibility_input": k_input,
                "khasra_eligibility_result": k_result,
            },
            ensure_ascii=False,
            indent=4,
        ),
        encoding="utf-8",
    )
    print(f"\nALL 7 E2E INTEGRATION TESTS PASSED. Sample saved to: {OUTPUT_JSON}")


if __name__ == "__main__":
    main()
