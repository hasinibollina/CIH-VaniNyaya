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
        self.assertEqual(len(batch.results), 5)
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

    def test_missing_voice_answers_returns_follow_up_questions(self) -> None:
        req = EligibilityCheckRequest(
            land_record=LandRecordInput(**self.samples["mp_khasra_valid_hindi"]),
            voice_responses=VoiceResponses(),
            scheme_ids=["PM_KISAN"],
        )
        result = self.evaluator.evaluate_all(req).results[0]
        self.assertEqual(result.status, "NEEDS_MORE_INFO")
        fields = {q.field for q in result.follow_up_questions}
        self.assertIn("paid_income_tax_last_year", fields)
        self.assertIn("is_institutional_landholder", fields)

    def test_low_confidence_triggers_voice_confirmation_and_retry_exhaustion(self) -> None:
        record = LandRecordInput(**self.samples["mp_khasra_low_confidence"])
        req = EligibilityCheckRequest(
            land_record=record,
            voice_responses=eligible_farmer_voice(),
            scheme_ids=["PM_KISAN"],
        )
        result = self.evaluator.evaluate_all(req).results[0]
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
        confirmed_result = self.evaluator.evaluate_all(req_confirmed).results[0]
        self.assertEqual(confirmed_result.status, "ELIGIBLE")

        # If voice confirmation retries are exhausted, refer to human/CSC review
        req_exhausted = EligibilityCheckRequest(
            land_record=record,
            voice_responses=eligible_farmer_voice(),
            confidence_retry_exhausted=True,
            scheme_ids=["PM_KISAN"],
        )
        exhausted_result = self.evaluator.evaluate_all(req_exhausted).results[0]
        self.assertEqual(exhausted_result.status, "NEEDS_HUMAN_REVIEW")

    def test_non_mp_district_fails_state_schemes_only(self) -> None:
        req = EligibilityCheckRequest(
            land_record=LandRecordInput(**self.samples["non_mp_record"]),
            voice_responses=eligible_farmer_voice(),
            scheme_ids=["PM_KISAN", "MP_KISAN_KALYAN", "MP_E_UPARJAN"],
        )
        results = {r.scheme_id: r for r in self.evaluator.evaluate_all(req).results}
        self.assertEqual(results["PM_KISAN"].status, "ELIGIBLE")
        self.assertEqual(results["MP_KISAN_KALYAN"].status, "INELIGIBLE")
        self.assertEqual(results["MP_E_UPARJAN"].status, "INELIGIBLE")

    def test_fastapi_endpoints(self) -> None:
        health = self.client.get("/health")
        self.assertEqual(health.status_code, 200)

        schemes_resp = self.client.get("/eligibility/schemes")
        self.assertEqual(schemes_resp.status_code, 200)
        self.assertEqual(schemes_resp.json()["count"], 5)

        payload = {
            "land_record": self.samples["mp_khasra_valid_hindi"],
            "voice_responses": eligible_farmer_voice().model_dump(),
        }
        check_resp = self.client.post("/eligibility/check/PM_KISAN", json=payload)
        self.assertEqual(check_resp.status_code, 200)
        self.assertEqual(check_resp.json()["status"], "ELIGIBLE")


if __name__ == "__main__":
    unittest.main()
