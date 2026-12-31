import json
import sys
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parents[2]
MODULE_ROOT = REPO_ROOT / "eligibility_module"
BACKEND_ROOT = REPO_ROOT / "backend"
for p in (str(REPO_ROOT), str(MODULE_ROOT), str(BACKEND_ROOT)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app.engine.application_preparer import prepare_application_data
from app.engine.evaluator import EligibilityEvaluator
from app.engine.ocr_adapter import adapt_and_normalize_ocr, parse_raw_ocr_payload
from app.engine.portal_service import PortalWorkflowService
from app.main import app as eligibility_app
from app.schemas.applicant_profile import (
    ConflictResolution,
    EligibilityCheckRequest,
    LandRecordInput,
    RegistrationProfile,
    VoiceResponses,
)
from app.schemas.application_workflow import (
    ApplicationPrepareRequest,
    PortalOtpRequest,
    PortalOtpVerifyRequest,
    PortalSubmitRequest,
)
from app.storage.session_store import ApplicationSessionStore
from backend.main import app as integrated_backend_app
from backend.otp_service import (
    PlatformOtpService,
    TextBeeDeliveryError,
    TextBeeNotConfiguredError,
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
        is_income_generating_enterprise=True,
        has_bank_loan_default=False,
        has_identity_and_address_proof=True,
    )


def sample_registration(
    full_name: str = "रामलाल पटेल",
    district: str = "इंदौर",
    village: str = "पालिया",
    mobile: str = "9876543210",
) -> RegistrationProfile:
    return RegistrationProfile(
        full_name=full_name,
        mobile=mobile,
        state="मध्य प्रदेश (Madhya Pradesh)",
        district=district,
        tehsil="सांवेर",
        village=village,
        ownership="own",
        area="1.5",
        unit="hectare",
        is_non_farmer=False,
    )


class TestOcrIntegration(unittest.TestCase):
    """Category A: OCR Integration Tests."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.samples = load_samples()
        cls.client = TestClient(eligibility_app)

    def test_valid_ocr_json(self) -> None:
        payload = {
            "success": True,
            "filename": "khasra.pdf",
            "document_type": "Khasra",
            "records": [self.samples["mp_khasra_valid_hindi"]],
            "message": "ok",
        }
        rec, err_code, _ = parse_raw_ocr_payload(payload)
        self.assertIsNotNone(rec)
        self.assertIsNone(err_code)
        self.assertEqual(rec.khasra_number, "45/2")

    def test_missing_fields_detected(self) -> None:
        partial = LandRecordInput(document_type="Khasra", district="इंदौर")
        adapted = adapt_and_normalize_ocr(partial)
        self.assertTrue(adapted.ok)
        self.assertIn("district", adapted.available_fields)
        self.assertIn("khasra_number", adapted.missing_fields)
        self.assertIn("total_area", adapted.missing_fields)

    def test_low_confidence_triggers_verification(self) -> None:
        evaluator = EligibilityEvaluator()
        record = LandRecordInput(**self.samples["mp_khasra_low_confidence"])
        req = EligibilityCheckRequest(
            land_record=record,
            voice_responses=eligible_farmer_voice(),
            scheme_ids=["PM_KISAN"],
        )
        res = evaluator.evaluate_all(req).results[0]
        self.assertEqual(res.status, "NEEDS_VERIFICATION")
        self.assertEqual({f.field for f in res.low_confidence_fields}, {"total_area", "land_type"})

    def test_invalid_json_and_extraction_failure(self) -> None:
        rec, err_code, _ = parse_raw_ocr_payload("{bad json")
        self.assertIsNone(rec)
        self.assertEqual(err_code, "invalid_json")

        bad_resp = self.client.post(
            "/eligibility/check-raw-ocr",
            json={"ocr_payload": "{not-json"},
        )
        self.assertEqual(bad_resp.status_code, 422)

        fail_resp = self.client.post(
            "/eligibility/check-from-ocr",
            json={
                "extraction": {
                    "success": False,
                    "filename": "blur.jpg",
                    "document_type": "Unknown",
                    "records": [],
                    "message": "Extraction failed",
                }
            },
        )
        self.assertEqual(fail_resp.status_code, 422)


class TestSchemeMatchingAndEligibility(unittest.TestCase):
    """Categories B & C: Scheme Matching and Eligibility Engine Tests."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.evaluator = EligibilityEvaluator()
        cls.samples = load_samples()

    def test_scheme_matching_farmer_vs_small_business(self) -> None:
        farmer_req = EligibilityCheckRequest(
            land_record=LandRecordInput(**self.samples["mp_khasra_valid_hindi"]),
            registration_profile=sample_registration(),
            voice_responses=eligible_farmer_voice(),
        )
        farmer_batch = self.evaluator.evaluate_all(farmer_req)
        self.assertEqual(len(farmer_batch.results), 7)
        self.assertEqual(len(farmer_batch.eligible_schemes), 7)

        biz_req = EligibilityCheckRequest(
            registration_profile=RegistrationProfile(
                full_name="रमेश वर्मा",
                mobile="9876543211",
                is_non_farmer=True,
            ),
            spoken_query="मुझे दुकान के लिए मुद्रा लोन चाहिए",
            voice_responses=eligible_farmer_voice(),
        )
        biz_batch = self.evaluator.evaluate_all(biz_req)
        self.assertEqual([m.scheme_id for m in biz_batch.matched_schemes], ["PM_MUDRA"])
        self.assertEqual(biz_batch.eligible_schemes, ["PM_MUDRA"])

    def test_insufficient_info_and_mandatory_failure(self) -> None:
        # Insufficient info -> NEEDS_INFORMATION (not automatic failure)
        req_missing = EligibilityCheckRequest(
            land_record=LandRecordInput(**self.samples["mp_khasra_valid_hindi"]),
            voice_responses=VoiceResponses(),
            scheme_ids=["PM_KISAN"],
        )
        res_missing = self.evaluator.evaluate_all(req_missing).results[0]
        self.assertEqual(res_missing.status, "NEEDS_INFORMATION")
        self.assertTrue(any(r.outcome == "UNKNOWN" for r in res_missing.rule_results))

        # Mandatory exclusion failed -> INELIGIBLE
        voice = eligible_farmer_voice()
        voice.paid_income_tax_last_year = True
        req_fail = EligibilityCheckRequest(
            land_record=LandRecordInput(**self.samples["mp_khasra_valid_hindi"]),
            voice_responses=voice,
            scheme_ids=["PM_KISAN"],
        )
        res_fail = self.evaluator.evaluate_all(req_fail).results[0]
        self.assertEqual(res_fail.status, "INELIGIBLE")
        self.assertTrue(any(r.outcome == "FAIL" for r in res_fail.rule_results))

    def test_conflicting_info_preserved_and_resolved(self) -> None:
        record = LandRecordInput(**self.samples["mp_khasra_valid_hindi"])
        conflicting_reg = sample_registration(
            full_name="सुरेश शर्मा",
            district="भोपाल",
            village="कोलार",
        )
        req = EligibilityCheckRequest(
            land_record=record,
            registration_profile=conflicting_reg,
            voice_responses=eligible_farmer_voice(),
            scheme_ids=["PM_KISAN"],
        )
        batch = self.evaluator.evaluate_all(req)
        self.assertEqual(batch.next_action, "RESOLVE_CONFLICTS")
        self.assertEqual(batch.results[0].status, "NEEDS_VERIFICATION")
        self.assertGreaterEqual(len(batch.conflicts), 2)
        # Original OCR snapshot must never be silently overwritten
        self.assertEqual(batch.original_ocr_snapshot["landholder_name"], "रामलाल पटेल")

        # Resolve conflicts explicitly -> ELIGIBLE
        resolved_req = req.model_copy(
            update={
                "conflict_resolutions": [
                    ConflictResolution(field="landholder_name", resolution="use_ocr"),
                    ConflictResolution(field="district", resolution="use_ocr"),
                    ConflictResolution(field="village", resolution="use_ocr"),
                ]
            }
        )
        resolved_batch = self.evaluator.evaluate_all(resolved_req)
        self.assertEqual(resolved_batch.results[0].status, "ELIGIBLE")

    def test_verbal_only_without_official_land_record_needs_verification(self) -> None:
        req = EligibilityCheckRequest(
            land_record=None,
            registration_profile=sample_registration(),
            voice_responses=eligible_farmer_voice(),
            scheme_ids=["PM_KISAN"],
        )
        res = self.evaluator.evaluate_all(req).results[0]
        self.assertEqual(res.status, "NEEDS_VERIFICATION")


class TestVoiceAssistantIntegration(unittest.TestCase):
    """Category D: Voice Assistant Answer Handling & Re-evaluation."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.evaluator = EligibilityEvaluator()
        cls.samples = load_samples()

    def test_yes_no_not_sure_and_invalid_responses(self) -> None:
        # YES / NO string answers from voice assistant
        voice_yes_no = VoiceResponses(
            is_income_generating_enterprise="हाँ",
            has_bank_loan_default="no",
            has_identity_and_address_proof="yes",
            answer_sources={
                "is_income_generating_enterprise": "voice",
                "has_bank_loan_default": "button",
                "has_identity_and_address_proof": "voice",
            },
        )
        req_ok = EligibilityCheckRequest(
            voice_responses=voice_yes_no,
            scheme_ids=["PM_MUDRA"],
        )
        res_ok = self.evaluator.evaluate_all(req_ok).results[0]
        self.assertEqual(res_ok.status, "ELIGIBLE")
        self.assertTrue(all(r.evidence_source.startswith("user_") for r in res_ok.rule_results))

        # NOT SURE stays unresolved (UNKNOWN -> NEEDS_INFORMATION), NOT failure
        voice_not_sure = VoiceResponses(
            is_income_generating_enterprise="yes",
            has_bank_loan_default="not_sure",
            has_identity_and_address_proof="yes",
        )
        req_unsure = EligibilityCheckRequest(
            voice_responses=voice_not_sure,
            scheme_ids=["PM_MUDRA"],
        )
        res_unsure = self.evaluator.evaluate_all(req_unsure).results[0]
        self.assertEqual(res_unsure.status, "NEEDS_INFORMATION")
        self.assertEqual(res_unsure.failed_clauses, [])
        self.assertTrue(any(r.outcome == "UNKNOWN" for r in res_unsure.rule_results))

        # Invalid/unparseable voice response -> UNKNOWN, not crash or fail
        voice_invalid = VoiceResponses(
            is_income_generating_enterprise="maybe_later",
            has_bank_loan_default="no",
            has_identity_and_address_proof="yes",
        )
        res_inv = self.evaluator.evaluate_all(
            EligibilityCheckRequest(voice_responses=voice_invalid, scheme_ids=["PM_MUDRA"])
        ).results[0]
        self.assertEqual(res_inv.status, "NEEDS_INFORMATION")
        self.assertEqual(res_inv.failed_clauses, [])


class TestApplicationAndPortalWorkflow(unittest.TestCase):
    """Category E: Application Preparation, Validation, Portal OTP & Submission."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.evaluator = EligibilityEvaluator()
        cls.samples = load_samples()
        cls.backend_client = TestClient(integrated_backend_app)

    def test_application_prep_validation_and_portal_otp_lifecycle(self) -> None:
        with tempfile.TemporaryDirectory() as tmp_dir:
            store = ApplicationSessionStore(db_path=Path(tmp_dir) / "test.db")
            portal = PortalWorkflowService(store=store, otp_ttl_seconds=120)

            valid_req = EligibilityCheckRequest(
                land_record=LandRecordInput(**self.samples["mp_khasra_valid_hindi"]),
                registration_profile=sample_registration(),
                voice_responses=eligible_farmer_voice(),
            )
            prepared = prepare_application_data(
                self.evaluator,
                ApplicationPrepareRequest(scheme_id="PM_KISAN", eligibility_request=valid_req),
            )
            self.assertTrue(prepared.ready_to_proceed)
            self.assertEqual(prepared.missing_mandatory_fields, [])
            self.assertEqual(prepared.format_errors, [])
            store.save_draft(
                draft_id=prepared.draft_id,
                scheme_id=prepared.scheme_id,
                status="DRAFT_PREPARED",
                portal_url=str(prepared.portal_info.get("portal_url", "")),
                prepared_payload={"fields": [f.model_dump() for f in prepared.fields]},
            )

            # Portal unavailable handling
            unavail = portal.trigger_portal_otp(
                PortalOtpRequest(
                    draft_id=prepared.draft_id,
                    mobile_number="9876543210",
                    simulate_portal_unavailable=True,
                )
            )
            self.assertEqual(unavail.status, "MANUAL_PORTAL_REQUIRED")

            # Request OTP in website demo_mode returns hint without persisting OTP
            demo_req = portal.trigger_portal_otp(
                PortalOtpRequest(draft_id=prepared.draft_id, mobile_number="9876543210", demo_mode=True),
            )
            self.assertEqual(demo_req.sandbox_otp_hint, "Demo OTP: 123456")

            # Request OTP & test wrong OTP -> expired OTP -> valid OTP
            otp_req = portal.trigger_portal_otp(
                PortalOtpRequest(draft_id=prepared.draft_id, mobile_number="9876543210"),
                test_fixed_otp="246813",
            )
            self.assertEqual(otp_req.status, "PORTAL_OTP_PENDING")

            # Verify plain OTP is NOT stored in SQLite
            saved_row = store.get_draft(prepared.draft_id)
            self.assertNotIn("246813", json.dumps(saved_row))

            wrong = portal.verify_portal_otp(
                PortalOtpVerifyRequest(draft_id=prepared.draft_id, otp_code="111111")
            )
            self.assertFalse(wrong.otp_verified)

            portal.expire_challenge_for_test(prepared.draft_id)
            expired = portal.verify_portal_otp(
                PortalOtpVerifyRequest(draft_id=prepared.draft_id, otp_code="246813")
            )
            self.assertEqual(expired.status, "FAILED")

            # Re-request and verify valid OTP
            portal.trigger_portal_otp(
                PortalOtpRequest(draft_id=prepared.draft_id, mobile_number="9876543210"),
                test_fixed_otp="246813",
            )
            verified = portal.verify_portal_otp(
                PortalOtpVerifyRequest(draft_id=prepared.draft_id, otp_code="246813")
            )
            self.assertTrue(verified.otp_verified)
            self.assertEqual(verified.status, "OTP_VERIFIED")

            # Submission failure preserves draft
            failed_sub = portal.submit_application(
                PortalSubmitRequest(
                    draft_id=prepared.draft_id,
                    applicant_confirmed=True,
                    submission_channel="sandbox_simulation",
                    simulate_submission_failure=True,
                )
            )
            self.assertEqual(failed_sub.status, "FAILED")
            self.assertIsNotNone(store.get_draft(prepared.draft_id))

            # Successful sandbox submission returns reference
            ok_sub = portal.submit_application(
                PortalSubmitRequest(
                    draft_id=prepared.draft_id,
                    applicant_confirmed=True,
                    submission_channel="sandbox_simulation",
                )
            )
            self.assertEqual(ok_sub.status, "SUBMITTED")
            self.assertTrue((ok_sub.application_reference or "").startswith("VN-SANDBOX-"))

    def test_missing_and_invalid_application_fields_blocked(self) -> None:
        bad_mobile_req = EligibilityCheckRequest(
            land_record=LandRecordInput(**self.samples["mp_khasra_valid_hindi"]),
            registration_profile=sample_registration(mobile="123"),
            voice_responses=eligible_farmer_voice(),
        )
        prepared_bad = prepare_application_data(
            self.evaluator,
            ApplicationPrepareRequest(scheme_id="PM_KISAN", eligibility_request=bad_mobile_req),
        )
        self.assertFalse(prepared_bad.ready_to_proceed)
        self.assertTrue(any("mobile_number" in err for err in prepared_bad.format_errors))

        missing_mobile_req = EligibilityCheckRequest(
            land_record=LandRecordInput(**self.samples["mp_khasra_valid_hindi"]),
            registration_profile=RegistrationProfile(full_name="रामलाल पटेल"),
            voice_responses=eligible_farmer_voice(),
        )
        prepared_missing = prepare_application_data(
            self.evaluator,
            ApplicationPrepareRequest(scheme_id="PM_KISAN", eligibility_request=missing_mobile_req),
        )
        self.assertFalse(prepared_missing.ready_to_proceed)
        self.assertIn("mobile_number", prepared_missing.missing_mandatory_fields)

    def test_integrated_backend_mounts_routes(self) -> None:
        health = self.backend_client.get("/health")
        self.assertEqual(health.status_code, 200)
        schemes = self.backend_client.get("/eligibility/schemes")
        self.assertEqual(schemes.status_code, 200)
        self.assertEqual(schemes.json()["count"], 7)

    def test_textbee_platform_otp_lifecycle_and_errors(self) -> None:
        sent_messages: list[tuple[str, str]] = []

        def fake_sender(phone: str, msg: str) -> dict:
            sent_messages.append((phone, msg))
            return {"success": True}

        svc = PlatformOtpService(sms_sender=fake_sender, ttl_seconds=120, max_attempts=3)
        res = svc.send_login_otp("9876543210", test_fixed_otp="739182")
        self.assertTrue(res.success)
        self.assertEqual(res.provider, "textbee")
        self.assertEqual(sent_messages[0][0], "+919876543210")
        self.assertIn("739182", sent_messages[0][1])

        wrong = svc.verify_login_otp("9876543210", "000000")
        self.assertFalse(wrong.success)

        ok = svc.verify_login_otp("9876543210", "739182")
        self.assertTrue(ok.success)

        # Replay after verification must fail
        replay = svc.verify_login_otp("9876543210", "739182")
        self.assertFalse(replay.success)

        # Expiry test
        svc.send_login_otp("9876543210", test_fixed_otp="739182")
        svc.expire_for_test("9876543210")
        expired = svc.verify_login_otp("9876543210", "739182")
        self.assertFalse(expired.success)

        # Unconfigured and delivery failures
        def unconfigured(_p: str, _m: str) -> None:
            raise TextBeeNotConfiguredError("missing key")

        def failed_gateway(_p: str, _m: str) -> None:
            raise TextBeeDeliveryError("gateway error")

        with self.assertRaises(TextBeeNotConfiguredError):
            PlatformOtpService(sms_sender=unconfigured).send_login_otp("9876543210")
        with self.assertRaises(TextBeeDeliveryError):
            PlatformOtpService(sms_sender=failed_gateway).send_login_otp("9876543210")

    def test_real_ocr_extract_endpoint_with_generated_khasra_image(self) -> None:
        import io
        from PIL import Image, ImageDraw, ImageFont

        img = Image.new("RGB", (1000, 480), color="white")
        draw = ImageDraw.Draw(img)
        try:
            font = ImageFont.load_default(size=24)
        except TypeError:
            font = ImageFont.load_default()
        lines = [
            "Khasra (P-II) Madhya Pradesh",
            "District: Indore",
            "Village: Paliya",
            "Landholder Name: Ramlal Patel",
            "Khasra No: 45/2",
            "Area: 1.50 hectare",
            "Land Type: Agricultural",
            "Crop: Wheat",
        ]
        y = 30
        for line in lines:
            draw.text((30, y), line, fill="black", font=font)
            y += 50

        buf = io.BytesIO()
        img.save(buf, format="PNG")
        buf.seek(0)

        ocr_resp = self.backend_client.post(
            "/ocr/extract",
            files={"file": ("khasra_test.png", buf.getvalue(), "image/png")},
        )
        self.assertEqual(ocr_resp.status_code, 200, ocr_resp.text)
        ext = ocr_resp.json()
        self.assertTrue(ext["success"], ext)
        self.assertEqual(ext["records"][0]["khasra_number"], "45/2")
        self.assertEqual(ext["records"][0]["total_area"], "1.50")

        elig_resp = self.backend_client.post(
            "/eligibility/check-from-ocr",
            json={
                "extraction": ext,
                "confirmed_fields": ["district", "khasra_number", "total_area", "land_type", "crop_details"],
                "voice_responses": eligible_farmer_voice().model_dump(),
            },
        )
        self.assertEqual(elig_resp.status_code, 200)
        self.assertIn("PM_KISAN", elig_resp.json()["eligible_schemes"])

    def test_multi_farmer_profiles_persistence_and_supabase_sync(self) -> None:
        from unittest.mock import MagicMock, patch
        import backend.main as backend_main_mod
        from backend.profile_service import FarmerProfileService

        with tempfile.TemporaryDirectory() as tmpdir:
            isolated_svc = FarmerProfileService(db_path=Path(tmpdir) / "profiles.db")
            orig_svc = backend_main_mod.profile_service
            backend_main_mod.profile_service = isolated_svc
            try:
                fake_201 = MagicMock(status_code=201, text="[]")
                fake_404 = MagicMock(
                    status_code=404,
                    text='{"code":"PGRST205","message":"Could not find table"}',
                )
                with patch.dict(
                    "os.environ",
                    {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_ANON_KEY": "anon-key"},
                ):
                    with patch("backend.profile_service.httpx.post", return_value=fake_201):
                        r1 = self.backend_client.post(
                            "/profiles",
                            json={
                                "full_name": "Asha Patel",
                                "mobile": "9876543210",
                                "district": "Sehore",
                                "village": "Amlaha",
                                "area": "1.25",
                                "unit": "hectare",
                            },
                        )
                        self.assertEqual(r1.status_code, 200)
                        body1 = r1.json()
                        self.assertTrue(body1["supabase_synced"])
                        prof1_id = body1["profile"]["id"]

                    # Second farmer when table is missing in Supabase -> falls back cleanly
                    with patch("backend.profile_service.httpx.post", return_value=fake_404):
                        r2 = self.backend_client.post(
                            "/profiles",
                            json={
                                "full_name": "Ramlal Patel",
                                "mobile": "9123456780",
                                "district": "Indore",
                                "village": "Paliya",
                                "last_scheme_id": "PM_KISAN",
                                "last_application_ref": "VN-SANDBOX-1234",
                            },
                        )
                        self.assertEqual(r2.status_code, 200)
                        body2 = r2.json()
                        self.assertFalse(body2["supabase_synced"])
                        self.assertTrue(body2["supabase_setup_required"])

                    # Updating first farmer preserves both profiles cleanly
                    with patch("backend.profile_service.httpx.post", return_value=fake_201):
                        self.backend_client.post(
                            "/profiles",
                            json={
                                "id": prof1_id,
                                "full_name": "Asha Patel",
                                "last_scheme_id": "MP_E_UPARJAN",
                                "last_application_ref": "VN-SANDBOX-9999",
                            },
                        )

                    with patch("backend.profile_service.httpx.get", return_value=fake_404):
                        list_resp = self.backend_client.get("/profiles")
                        self.assertEqual(list_resp.status_code, 200)
                        data = list_resp.json()
                        self.assertEqual(data["count"], 2)
                        names = {p["full_name"] for p in data["profiles"]}
                        self.assertEqual(names, {"Asha Patel", "Ramlal Patel"})
            finally:
                backend_main_mod.profile_service = orig_svc


if __name__ == "__main__":
    unittest.main()
