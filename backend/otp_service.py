import hashlib
import os
import re
import secrets
import time
from dataclasses import dataclass
from typing import Callable, Optional

import httpx
from pydantic import BaseModel

TEXTBEE_SEND_URL = "https://api.textbee.dev/api/v1/gateway/send-sms"
_MOBILE_RE = re.compile(r"^[6-9]\d{9}$")


class TextBeeNotConfiguredError(RuntimeError):
    """Raised when TEXTBEE_API_KEY is not configured."""


class TextBeeDeliveryError(RuntimeError):
    """Raised when the TextBee SMS gateway fails to send an SMS."""


class SendOtpRequest(BaseModel):
    mobile_number: str


class VerifyOtpRequest(BaseModel):
    mobile_number: str
    otp_code: str


class OtpActionResponse(BaseModel):
    success: bool
    provider: str = "textbee"
    expires_in_seconds: Optional[int] = None
    message: str


@dataclass
class _OtpChallenge:
    """Ephemeral in-memory challenge; OTPs are SHA-256 hashed and never persisted."""

    otp_hash: str
    expires_at: float
    attempts: int = 0


def normalize_indian_mobile(mobile_number: str) -> str:
    digits = re.sub(r"\D", "", mobile_number or "")
    if digits.startswith("91") and len(digits) == 12:
        digits = digits[2:]
    if not _MOBILE_RE.match(digits):
        raise ValueError("Enter a valid 10-digit Indian mobile number.")
    return digits


def send_sms_via_textbee(phone_e164: str, message: str) -> dict:
    """
    Send an SMS through TextBee Android gateway API.
    Requires TEXTBEE_API_KEY (and optional TEXTBEE_DEVICE_ID) in environment.
    """
    api_key = os.getenv("TEXTBEE_API_KEY", "").strip()
    device_id = os.getenv("TEXTBEE_DEVICE_ID", "").strip()
    if not api_key:
        raise TextBeeNotConfiguredError("TEXTBEE_API_KEY is not configured.")

    payload: dict[str, object] = {
        "recipients": [phone_e164],
        "message": message,
    }
    if device_id:
        payload["deviceId"] = device_id

    try:
        response = httpx.post(
            TEXTBEE_SEND_URL,
            json=payload,
            headers={
                "x-api-key": api_key,
                "Content-Type": "application/json",
            },
            timeout=15.0,
        )
        if response.status_code >= 400:
            raise TextBeeDeliveryError(
                f"TextBee rejected SMS request (HTTP {response.status_code})."
            )
        return response.json()
    except TextBeeDeliveryError:
        raise
    except httpx.HTTPError as exc:
        raise TextBeeDeliveryError(f"Could not reach TextBee gateway: {exc}") from exc


class PlatformOtpService:
    """
    Manages platform login mobile OTPs via TextBee without storing plain OTP values
    in any database or logs.
    """

    def __init__(
        self,
        sms_sender: Callable[[str, str], object] = send_sms_via_textbee,
        ttl_seconds: int = 300,
        max_attempts: int = 5,
    ) -> None:
        self.sms_sender = sms_sender
        self.ttl_seconds = ttl_seconds
        self.max_attempts = max_attempts
        self._challenges: dict[str, _OtpChallenge] = {}

    @staticmethod
    def _hash_otp(mobile_10: str, otp_code: str) -> str:
        return hashlib.sha256(f"{mobile_10}:{otp_code}".encode("utf-8")).hexdigest()

    def send_login_otp(
        self,
        mobile_number: str,
        *,
        test_fixed_otp: Optional[str] = None,
    ) -> OtpActionResponse:
        mobile_10 = normalize_indian_mobile(mobile_number)
        otp_code = test_fixed_otp or f"{secrets.randbelow(900000) + 100000}"
        phone_e164 = f"+91{mobile_10}"
        message = (
            f"VaniNyaya: Your verification OTP is {otp_code}. "
            f"Valid for {self.ttl_seconds // 60} minutes. Do not share it."
        )

        # Send SMS before registering/replacing active challenge
        self.sms_sender(phone_e164, message)

        self._challenges[mobile_10] = _OtpChallenge(
            otp_hash=self._hash_otp(mobile_10, otp_code),
            expires_at=time.time() + self.ttl_seconds,
        )
        return OtpActionResponse(
            success=True,
            provider="textbee",
            expires_in_seconds=self.ttl_seconds,
            message="OTP sent via TextBee SMS.",
        )

    def expire_for_test(self, mobile_number: str) -> None:
        mobile_10 = normalize_indian_mobile(mobile_number)
        challenge = self._challenges.get(mobile_10)
        if challenge is not None:
            challenge.expires_at = time.time() - 1.0

    def verify_login_otp(self, mobile_number: str, otp_code: str) -> OtpActionResponse:
        mobile_10 = normalize_indian_mobile(mobile_number)
        challenge = self._challenges.get(mobile_10)
        if challenge is None:
            return OtpActionResponse(
                success=False,
                provider="textbee",
                message="No active OTP found. Please request a new OTP.",
            )

        if time.time() > challenge.expires_at:
            self._challenges.pop(mobile_10, None)
            return OtpActionResponse(
                success=False,
                provider="textbee",
                message="OTP has expired. Please request a new OTP.",
            )

        clean_otp = otp_code.strip()
        challenge.attempts += 1
        if (
            len(clean_otp) != 6
            or not clean_otp.isdigit()
            or self._hash_otp(mobile_10, clean_otp) != challenge.otp_hash
        ):
            if challenge.attempts >= self.max_attempts:
                self._challenges.pop(mobile_10, None)
                return OtpActionResponse(
                    success=False,
                    provider="textbee",
                    message="Too many incorrect attempts. Please request a new OTP.",
                )
            return OtpActionResponse(
                success=False,
                provider="textbee",
                message="Incorrect OTP. Please try again.",
            )

        self._challenges.pop(mobile_10, None)
        return OtpActionResponse(
            success=True,
            provider="textbee",
            message="Mobile number verified successfully.",
        )
