import hashlib
import os
import re
import secrets
import time
import uuid
from dataclasses import dataclass
from typing import Callable, Optional

import httpx

from ..schemas.application_workflow import (
    PortalOtpRequest,
    PortalOtpVerifyRequest,
    PortalSubmitRequest,
    PortalWorkflowResponse,
)
from ..storage.session_store import ApplicationSessionStore

_MOBILE_RE = re.compile(r"^[6-9]\d{9}$")


@dataclass
class _EphemeralOtpChallenge:
    """In-memory only challenge; OTP values are hashed and never persisted to SQLite or logs."""

    otp_hash: str
    expires_at: float
    attempts: int = 0


class PortalWorkflowService:
    """
    Manages official-portal OTP verification and submission state separately from
    platform login OTP. Never invents an OTP or claims live government submission
    when official portals require manual interaction.
    """

    def __init__(
        self,
        store: ApplicationSessionStore,
        otp_ttl_seconds: int = 300,
        sms_sender: Optional[Callable[[str, str], object]] = None,
    ) -> None:
        self.store = store
        self.otp_ttl_seconds = otp_ttl_seconds
        self.sms_sender = sms_sender
        self._challenges: dict[str, _EphemeralOtpChallenge] = {}

    @staticmethod
    def _send_via_textbee_if_configured(phone_e164: str, message: str) -> bool:
        api_key = os.getenv("TEXTBEE_API_KEY", "").strip()
        if not api_key:
            return False
        device_id = os.getenv("TEXTBEE_DEVICE_ID", "").strip()
        payload: dict[str, object] = {
            "recipients": [phone_e164],
            "message": message,
        }
        if device_id:
            payload["deviceId"] = device_id
        resp = httpx.post(
            "https://api.textbee.dev/api/v1/gateway/send-sms",
            json=payload,
            headers={"x-api-key": api_key, "Content-Type": "application/json"},
            timeout=15.0,
        )
        return resp.status_code < 400

    @staticmethod
    def _hash_otp(otp: str) -> str:
        return hashlib.sha256(otp.encode("utf-8")).hexdigest()

    def trigger_portal_otp(
        self,
        req: PortalOtpRequest,
        *,
        test_fixed_otp: str | None = None,
    ) -> PortalWorkflowResponse:
        draft = self.store.get_draft(req.draft_id)
        if draft is None:
            raise KeyError(f"Unknown draft_id: {req.draft_id}")

        if req.simulate_portal_unavailable:
            self.store.save_draft(
                draft_id=req.draft_id,
                scheme_id=draft["scheme_id"],
                status="MANUAL_PORTAL_REQUIRED",
                portal_url=draft["portal_url"],
                prepared_payload=draft["prepared_payload"],
                otp_verified=False,
            )
            return PortalWorkflowResponse(
                draft_id=req.draft_id,
                scheme_id=draft["scheme_id"],
                status="MANUAL_PORTAL_REQUIRED",
                otp_verified=False,
                is_simulated_portal=True,
                portal_url=draft["portal_url"],
                message_en=(
                    "Government portal service is currently unavailable. Open the official portal "
                    "manually or visit a CSC with your prepared details."
                ),
                message_hi=(
                    "सरकारी पोर्टल अभी उपलब्ध नहीं है। तैयार जानकारी के साथ आधिकारिक पोर्टल "
                    "खोलें या CSC केंद्र जाएं।"
                ),
                submitted_payload_summary=draft["prepared_payload"],
            )

        digits = re.sub(r"\D", "", req.mobile_number)
        if digits.startswith("91") and len(digits) == 12:
            digits = digits[2:]
        if not _MOBILE_RE.match(digits):
            raise ValueError("Invalid 10-digit mobile number for portal OTP.")

        # Generate ephemeral 6-digit challenge (never stored in SQLite/logs)
        sent_real_sms = False
        if test_fixed_otp:
            otp_code = test_fixed_otp
        else:
            has_textbee = bool(os.getenv("TEXTBEE_API_KEY", "").strip()) or self.sms_sender is not None
            otp_code = f"{secrets.randbelow(900000) + 100000}" if has_textbee else ("123456" if req.demo_mode else f"{secrets.randbelow(900000) + 100000}")
            if self.sms_sender is not None:
                self.sms_sender(
                    f"+91{digits}",
                    f"VaniNyaya: Your application confirmation OTP is {otp_code}. Valid for 5 minutes.",
                )
                sent_real_sms = True
            elif os.getenv("TEXTBEE_API_KEY", "").strip():
                sent_real_sms = self._send_via_textbee_if_configured(
                    f"+91{digits}",
                    f"VaniNyaya: Your application confirmation OTP is {otp_code}. Valid for 5 minutes.",
                )

        self._challenges[req.draft_id] = _EphemeralOtpChallenge(
            otp_hash=self._hash_otp(otp_code),
            expires_at=time.time() + self.otp_ttl_seconds,
        )

        self.store.save_draft(
            draft_id=req.draft_id,
            scheme_id=draft["scheme_id"],
            status="PORTAL_OTP_PENDING",
            portal_url=draft["portal_url"],
            prepared_payload=draft["prepared_payload"],
            otp_verified=False,
            is_simulated_portal=not sent_real_sms,
        )

        return PortalWorkflowResponse(
            draft_id=req.draft_id,
            scheme_id=draft["scheme_id"],
            status="PORTAL_OTP_PENDING",
            otp_verified=False,
            is_simulated_portal=not sent_real_sms,
            portal_url=draft["portal_url"],
            expires_in_seconds=self.otp_ttl_seconds,
            sandbox_otp_hint=("Demo OTP: 123456" if (req.demo_mode and not sent_real_sms) else None),
            message_en=(
                "Real confirmation OTP sent to your mobile via TextBee SMS. Enter the 6-digit OTP to continue."
                if sent_real_sms
                else "Official portal OTP session initiated (sandbox/assisted mode). Enter the OTP on the official portal or verify your portal session OTP."
            ),
            message_hi=(
                "आपके मोबाइल पर TextBee द्वारा असली OTP भेजा गया है। कृपया 6 अंकों का OTP दर्ज करें।"
                if sent_real_sms
                else "सरकारी पोर्टल OTP प्रक्रिया शुरू हो गई है। कृपया OTP दर्ज करके पुष्टि करें।"
            ),
            submitted_payload_summary=draft["prepared_payload"],
        )

    def expire_challenge_for_test(self, draft_id: str) -> None:
        """Test helper to deterministically expire a challenge."""
        challenge = self._challenges.get(draft_id)
        if challenge is not None:
            challenge.expires_at = time.time() - 1.0

    def verify_portal_otp(self, req: PortalOtpVerifyRequest) -> PortalWorkflowResponse:
        draft = self.store.get_draft(req.draft_id)
        if draft is None:
            raise KeyError(f"Unknown draft_id: {req.draft_id}")

        challenge = self._challenges.get(req.draft_id)
        if challenge is None:
            return PortalWorkflowResponse(
                draft_id=req.draft_id,
                scheme_id=draft["scheme_id"],
                status="FAILED",
                otp_verified=False,
                portal_url=draft["portal_url"],
                message_en="No active portal OTP request found. Request a new OTP.",
                message_hi="कोई सक्रिय पोर्टल OTP अनुरोध नहीं मिला। कृपया नया OTP मंगाएं।",
            )

        if time.time() > challenge.expires_at:
            self._challenges.pop(req.draft_id, None)
            return PortalWorkflowResponse(
                draft_id=req.draft_id,
                scheme_id=draft["scheme_id"],
                status="FAILED",
                otp_verified=False,
                portal_url=draft["portal_url"],
                message_en="Portal OTP expired. Please request a fresh OTP.",
                message_hi="पोर्टल OTP की समय-सीमा समाप्त हो गई है। कृपया नया OTP मंगाएं।",
            )

        otp_clean = req.otp_code.strip()
        challenge.attempts += 1
        if len(otp_clean) != 6 or not otp_clean.isdigit() or self._hash_otp(otp_clean) != challenge.otp_hash:
            return PortalWorkflowResponse(
                draft_id=req.draft_id,
                scheme_id=draft["scheme_id"],
                status="PORTAL_OTP_PENDING",
                otp_verified=False,
                portal_url=draft["portal_url"],
                message_en="Incorrect OTP. Please try again.",
                message_hi="गलत OTP दर्ज किया गया है। कृपया फिर कोशिश करें।",
            )

        self._challenges.pop(req.draft_id, None)
        self.store.save_draft(
            draft_id=req.draft_id,
            scheme_id=draft["scheme_id"],
            status="OTP_VERIFIED",
            portal_url=draft["portal_url"],
            prepared_payload=draft["prepared_payload"],
            otp_verified=True,
            is_simulated_portal=True,
        )
        return PortalWorkflowResponse(
            draft_id=req.draft_id,
            scheme_id=draft["scheme_id"],
            status="OTP_VERIFIED",
            otp_verified=True,
            is_simulated_portal=True,
            portal_url=draft["portal_url"],
            message_en="Portal OTP verified. Review your application details and confirm submission.",
            message_hi="पोर्टल OTP सत्यापित हो गया। अब विवरण जाँचकर जमा करने की पुष्टि करें।",
            submitted_payload_summary=draft["prepared_payload"],
        )

    def mark_email_otp_verified(
        self,
        draft_id: str,
        email: Optional[str] = None,
    ) -> PortalWorkflowResponse:
        """Mark portal OTP verified after real Supabase Email OTP JWT verification."""
        draft = self.store.get_draft(draft_id)
        if draft is None:
            raise KeyError(f"Unknown draft_id: {draft_id}")

        self.store.save_draft(
            draft_id=draft_id,
            scheme_id=draft["scheme_id"],
            status="OTP_VERIFIED",
            portal_url=draft["portal_url"],
            prepared_payload=draft["prepared_payload"],
            otp_verified=True,
            is_simulated_portal=True,
        )
        verified_label = f" ({email})" if email else ""
        return PortalWorkflowResponse(
            draft_id=draft_id,
            scheme_id=draft["scheme_id"],
            status="OTP_VERIFIED",
            otp_verified=True,
            is_simulated_portal=True,
            portal_url=draft["portal_url"],
            message_en=(
                f"Real Email OTP verified via Supabase{verified_label}. "
                "Review your application details and confirm submission."
            ),
            message_hi=(
                f"Supabase ईमेल OTP{verified_label} सत्यापित हो गया। "
                "अब विवरण जाँचकर जमा करने की पुष्टि करें।"
            ),
            submitted_payload_summary=draft["prepared_payload"],
        )

    def submit_application(self, req: PortalSubmitRequest) -> PortalWorkflowResponse:
        draft = self.store.get_draft(req.draft_id)
        if draft is None:
            raise KeyError(f"Unknown draft_id: {req.draft_id}")

        if not req.applicant_confirmed:
            return PortalWorkflowResponse(
                draft_id=req.draft_id,
                scheme_id=draft["scheme_id"],
                status=draft["status"],
                otp_verified=draft["otp_verified"],
                portal_url=draft["portal_url"],
                message_en="Explicit applicant confirmation is required before submission.",
                message_hi="आवेदन जमा करने से पहले आवेदक की स्पष्ट पुष्टि आवश्यक है।",
            )

        if req.simulate_submission_failure:
            self.store.save_draft(
                draft_id=req.draft_id,
                scheme_id=draft["scheme_id"],
                status="FAILED",
                portal_url=draft["portal_url"],
                prepared_payload=draft["prepared_payload"],
                otp_verified=draft["otp_verified"],
                is_simulated_portal=True,
            )
            return PortalWorkflowResponse(
                draft_id=req.draft_id,
                scheme_id=draft["scheme_id"],
                status="FAILED",
                otp_verified=draft["otp_verified"],
                is_simulated_portal=True,
                portal_url=draft["portal_url"],
                message_en="Portal submission failed. Your confirmed draft is safely preserved; please retry or visit CSC.",
                message_hi="पोर्टल पर आवेदन जमा नहीं हो सका। आपका मसौदा सुरक्षित है; फिर कोशिश करें या CSC जाएं।",
                submitted_payload_summary=draft["prepared_payload"],
            )

        if req.submission_channel == "assisted_manual_confirm":
            ref = (req.manual_portal_reference or "").strip()
            if not ref:
                return PortalWorkflowResponse(
                    draft_id=req.draft_id,
                    scheme_id=draft["scheme_id"],
                    status="MANUAL_PORTAL_REQUIRED",
                    otp_verified=draft["otp_verified"],
                    is_simulated_portal=False,
                    portal_url=draft["portal_url"],
                    message_en=(
                        "Official portal API is not available; submit on the official portal and "
                        "enter your portal receipt reference to track status."
                    ),
                    message_hi=(
                        "आधिकारिक पोर्टल का सीधा API उपलब्ध नहीं है; आधिकारिक पोर्टल पर जमा करने के बाद "
                        "प्राप्त रसीद नंबर दर्ज करें।"
                    ),
                    submitted_payload_summary=draft["prepared_payload"],
                )
            self.store.save_draft(
                draft_id=req.draft_id,
                scheme_id=draft["scheme_id"],
                status="SUBMITTED",
                portal_url=draft["portal_url"],
                prepared_payload=draft["prepared_payload"],
                otp_verified=True,
                is_simulated_portal=False,
                application_reference=ref,
            )
            return PortalWorkflowResponse(
                draft_id=req.draft_id,
                scheme_id=draft["scheme_id"],
                status="SUBMITTED",
                otp_verified=True,
                is_simulated_portal=False,
                portal_url=draft["portal_url"],
                application_reference=ref,
                message_en=f"Recorded official portal submission reference: {ref}",
                message_hi=f"आधिकारिक पोर्टल आवेदन संदर्भ संख्या दर्ज की गई: {ref}",
                submitted_payload_summary=draft["prepared_payload"],
            )

        # Sandbox simulation mode requires completed portal OTP verification first
        if not draft["otp_verified"]:
            return PortalWorkflowResponse(
                draft_id=req.draft_id,
                scheme_id=draft["scheme_id"],
                status="PORTAL_OTP_PENDING",
                otp_verified=False,
                is_simulated_portal=True,
                portal_url=draft["portal_url"],
                message_en="Complete portal OTP verification before submitting.",
                message_hi="जमा करने से पहले पोर्टल OTP सत्यापन पूरा करें।",
            )

        sandbox_ref = f"VN-SANDBOX-{uuid.uuid4().hex[:8].upper()}"
        self.store.save_draft(
            draft_id=req.draft_id,
            scheme_id=draft["scheme_id"],
            status="SUBMITTED",
            portal_url=draft["portal_url"],
            prepared_payload=draft["prepared_payload"],
            otp_verified=True,
            is_simulated_portal=True,
            application_reference=sandbox_ref,
        )
        return PortalWorkflowResponse(
            draft_id=req.draft_id,
            scheme_id=draft["scheme_id"],
            status="SUBMITTED",
            otp_verified=True,
            is_simulated_portal=True,
            portal_url=draft["portal_url"],
            application_reference=sandbox_ref,
            message_en=(
                f"Sandbox portal submission recorded (reference: {sandbox_ref}). "
                "Note: this is a simulated portal run, not a live government filing."
            ),
            message_hi=(
                f"सैंडबॉक्स पोर्टल आवेदन दर्ज हुआ (संदर्भ: {sandbox_ref})। "
                "ध्यान दें: यह एक परीक्षण/डेमो पोर्टल सबमिशन है।"
            ),
            submitted_payload_summary=draft["prepared_payload"],
        )
