import json
import sys
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

MODULE_ROOT = Path(__file__).resolve().parents[1]
if str(MODULE_ROOT) not in sys.path:
    sys.path.insert(0, str(MODULE_ROOT))

from app.engine.evaluator import EligibilityEvaluator
from app.main import app
from app.schemas.applicant_profile import (
    EligibilityCheckRequest,
    LandRecordInput,
    VoiceResponses,
)

SAMPLES_PATH = Path(__file__).resolve().parent / "sample_land_records.json"


def load_samples() -> dict:
    with SAMPLES_PATH.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def eligible_farmer_voice() -> VoiceResponses:
    return VoiceResponses(
        is_institutional_landholder=False,
        paid_income_tax_last_year=False,
        is_govt_or_pse_employee=False,
        is_group_d_mts=False,
        monthly_pension=0.0,
        holds_constitutional_or_political_post=False,
        is_registered_professional=False,
        is_nri=False,
        has_pm_kisan_registration=True,
        pm_kisan_ekyc_done=True,
        farmer_category="owner",
        has_active_kcc_loan=False,
        has_overdue_crop_loan=False,
        has_irrigation_water_source=True,
    )


class TestEligibilityEngine(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.evaluator = EligibilityEvaluator()
        cls.samples = load_samples()
        cls.client = TestClient(app)

    def test_valid_mp_farmer_eligible_across_all_schemes(self) -> None:
        req = EligibilityCheckRequest(
            land_record=LandRecordInput(**self.samples["mp_khasra_valid_hindi"]),
            voice_responses=eligible_farmer_voice(),
        )
        batch = self.evaluator.evaluate_all(req)
        self.assertEqual(batch.normalized_area_hectares, 1.5)
        self.assertEqual(len(batch.results), 6)
        self.assertEqual(batch.next_action, "DELIVER_VERDICT")
        self.assertEqual(len(batch.eligible_schemes), 6)
        self.assertGreaterEqual(batch.overall_confidence or 0.0, 0.85)
        self.assertEqual(batch.verified_applicant_payload["district"], "इंदौर")
        for result in batch.results:
            self.assertEqual(result.status, "ELIGIBLE", msg=f"{result.scheme_id} failed: {result}")
            self.assertTrue(len(result.matched_clauses) >= 2)
            self.assertTrue(any("Joint landholding" in note for note in result.csc_checklist))

    def test_pm_kisan_income_tax_exclusion(self) -> None:
        voice = eligible_farmer_voice()
        voice.paid_income_tax_last_year = True
        req = EligibilityCheckRequest(
            land_record=LandRecordInput(**self.samples["mp_khasra_valid_hindi"]),
            voice_responses=voice,
            scheme_ids=["PM_KISAN", "MP_KISAN_KALYAN"],
        )
        batch = self.evaluator.evaluate_all(req)
        self.assertEqual(batch.ineligible_schemes, ["PM_KISAN", "MP_KISAN_KALYAN"])
        for result in batch.results:
            self.assertEqual(result.status, "INELIGIBLE")
            self.assertTrue(len(result.failed_clauses) >= 1)

    def test_pm_kisan_group_d_exception_allows_govt_pensioner(self) -> None:
        voice = eligible_farmer_voice()
        voice.is_govt_or_pse_employee = True
        voice.monthly_pension = 15000.0
        voice.is_group_d_mts = True

        req = EligibilityCheckRequest(
            land_record=LandRecordInput(**self.samples["mp_khasra_valid_hindi"]),
            voice_responses=voice,
            scheme_ids=["PM_KISAN"],
        )
        result = self.evaluator.evaluate_all(req).results[0]
        self.assertEqual(result.status, "ELIGIBLE")

    def test_missing_voice_answers_returns_deduped_follow_up_questions(self) -> None:
        req = EligibilityCheckRequest(
            land_record=LandRecordInput(**self.samples["mp_khasra_valid_hindi"]),
            voice_responses=VoiceResponses(),
            scheme_ids=["PM_KISAN", "MP_KISAN_KALYAN"],
        )
        batch = self.evaluator.evaluate_all(req)
        self.assertEqual(batch.next_action, "ASK_FOLLOW_UP")
        self.assertEqual(batch.schemes_needing_more_info, ["PM_KISAN", "MP_KISAN_KALYAN"])
        fields = [q.field for q in batch.pending_follow_up_questions]
        # Ensure shared questions like paid_income_tax_last_year are asked only once
        self.assertEqual(len(fields), len(set(fields)))
        self.assertIn("paid_income_tax_last_year", fields)
        self.assertIn("has_pm_kisan_registration", fields)

    def test_low_confidence_triggers_voice_confirmation_override_and_retry_exhaustion(self) -> None:
        record = LandRecordInput(**self.samples["mp_khasra_low_confidence"])
        req = EligibilityCheckRequest(
            land_record=record,
            voice_responses=eligible_farmer_voice(),
            scheme_ids=["PM_KISAN"],
        )
        batch = self.evaluator.evaluate_all(req)
        self.assertEqual(batch.next_action, "ASK_VOICE_CONFIRMATION")
        self.assertLess(batch.overall_confidence or 1.0, 0.85)
        result = batch.results[0]
        self.assertEqual(result.status, "NEEDS_VOICE_CONFIRMATION")
        low_fields = {f.field for f in result.low_confidence_fields}
        self.assertEqual(low_fields, {"total_area", "land_type"})

        # After user confirms both fields aloud, verdict becomes ELIGIBLE
        req_confirmed = EligibilityCheckRequest(
            land_record=record,
            voice_responses=eligible_farmer_voice(),
            confirmed_fields=["total_area", "land_type"],
            scheme_ids=["PM_KISAN"],
        )
        confirmed_batch = self.evaluator.evaluate_all(req_confirmed)
        self.assertEqual(confirmed_batch.next_action, "DELIVER_VERDICT")
        self.assertEqual(confirmed_batch.results[0].status, "ELIGIBLE")

        # Farmer corrects a misread low-confidence district via voice override
        misread_record = record.model_copy(
            update={
                "district": "इदौर",
                "field_confidence": {**record.field_confidence, "district": 0.65},
            }
        )
        req_override = EligibilityCheckRequest(
            land_record=misread_record,
            voice_responses=eligible_farmer_voice(),
            confirmed_fields=["total_area", "land_type"],
            field_overrides={"district": "इंदौर"},
            scheme_ids=["MP_KISAN_KALYAN"],
        )
        override_batch = self.evaluator.evaluate_all(req_override)
        self.assertEqual(override_batch.next_action, "DELIVER_VERDICT")
        self.assertEqual(override_batch.eligible_schemes, ["MP_KISAN_KALYAN"])
        self.assertEqual(override_batch.verified_applicant_payload["district"], "इंदौर")

        # If voice confirmation retries are exhausted, refer to human/CSC review
        req_exhausted = EligibilityCheckRequest(
            land_record=record,
            voice_responses=eligible_farmer_voice(),
            confidence_retry_exhausted=True,
            scheme_ids=["PM_KISAN"],
        )
        exhausted_batch = self.evaluator.evaluate_all(req_exhausted)
        self.assertEqual(exhausted_batch.next_action, "REFER_TO_CSC")
        self.assertEqual(exhausted_batch.results[0].status, "NEEDS_HUMAN_REVIEW")

    def test_non_mp_district_fails_state_schemes_only(self) -> None:
        req = EligibilityCheckRequest(
            land_record=LandRecordInput(**self.samples["non_mp_record"]),
            voice_responses=eligible_farmer_voice(),
            scheme_ids=["PM_KISAN", "MP_KISAN_KALYAN", "MP_E_UPARJAN", "PM_KUSUM_MP"],
        )
        results = {r.scheme_id: r for r in self.evaluator.evaluate_all(req).results}
        self.assertEqual(results["PM_KISAN"].status, "ELIGIBLE")
        self.assertEqual(results["MP_KISAN_KALYAN"].status, "INELIGIBLE")
        self.assertEqual(results["MP_E_UPARJAN"].status, "INELIGIBLE")
        self.assertEqual(results["PM_KUSUM_MP"].status, "INELIGIBLE")

    def test_fastapi_endpoints_and_ocr_wrapper(self) -> None:
        health = self.client.get("/health")
        self.assertEqual(health.status_code, 200)

        schemes_resp = self.client.get("/eligibility/schemes")
        self.assertEqual(schemes_resp.status_code, 200)
        self.assertEqual(schemes_resp.json()["count"], 6)

        payload = {
            "land_record": self.samples["mp_khasra_valid_hindi"],
            "voice_responses": eligible_farmer_voice().model_dump(),
        }
        check_resp = self.client.post("/eligibility/check/PM_KISAN", json=payload)
        self.assertEqual(check_resp.status_code, 200)
        self.assertEqual(check_resp.json()["status"], "ELIGIBLE")

        ocr_payload = {
            "extraction": {
                "success": True,
                "filename": "khasra_sample.pdf",
                "document_type": "Khasra",
                "records": [self.samples["mp_khasra_valid_hindi"]],
                "message": "ok",
            },
            "voice_responses": eligible_farmer_voice().model_dump(),
        }
        ocr_resp = self.client.post("/eligibility/check-from-ocr", json=ocr_payload)
        self.assertEqual(ocr_resp.status_code, 200)
        body = ocr_resp.json()
        self.assertEqual(body["next_action"], "DELIVER_VERDICT")
        self.assertEqual(len(body["eligible_schemes"]), 6)

        empty_ocr = self.client.post(
            "/eligibility/check-from-ocr",
            json={
                "extraction": {
                    "success": False,
                    "filename": "bad.pdf",
                    "document_type": "Unknown",
                    "records": [],
                    "message": "Unreadable scan",
                }
            },
        )
        self.assertEqual(empty_ocr.status_code, 422)


if __name__ == "__main__":
    unittest.main()
