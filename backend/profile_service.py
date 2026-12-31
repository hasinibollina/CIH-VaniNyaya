"""Supabase + SQLite synchronized registry for citizen/farmer profiles."""

import hashlib
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator, Optional

import httpx
from pydantic import BaseModel, Field

DEFAULT_DB_PATH = Path(__file__).resolve().parents[1] / "data" / "vaninyaya.db"


class FarmerProfileUpsert(BaseModel):
    """Registered citizen/farmer profile stored in Supabase and local SQLite."""

    id: Optional[str] = None
    full_name: str = Field(min_length=1, max_length=120)
    mobile: Optional[str] = None
    email: Optional[str] = None
    state: Optional[str] = "मध्य प्रदेश (Madhya Pradesh)"
    district: Optional[str] = None
    tehsil: Optional[str] = None
    village: Optional[str] = None
    pincode: Optional[str] = None
    ownership: Optional[str] = None
    area: Optional[str] = None
    unit: Optional[str] = "hectare"
    is_non_farmer: bool = False
    preferred_lang: str = "en"
    last_scheme_id: Optional[str] = None
    last_application_ref: Optional[str] = None


class FarmerProfileRecord(BaseModel):
    """Stored farmer profile returned to the frontend switcher."""

    id: str
    full_name: str
    mobile: Optional[str] = None
    email: Optional[str] = None
    state: Optional[str] = None
    district: Optional[str] = None
    tehsil: Optional[str] = None
    village: Optional[str] = None
    pincode: Optional[str] = None
    ownership: Optional[str] = None
    area: Optional[str] = None
    unit: Optional[str] = None
    is_non_farmer: bool = False
    preferred_lang: str = "en"
    last_scheme_id: Optional[str] = None
    last_application_ref: Optional[str] = None
    updated_at: str
    synced_to_supabase: bool = False


class ProfileSaveResponse(BaseModel):
    profile: FarmerProfileRecord
    supabase_synced: bool
    supabase_setup_required: bool = False
    message: str


class ProfileListResponse(BaseModel):
    count: int
    profiles: list[FarmerProfileRecord]
    supabase_synced: bool
    supabase_setup_required: bool = False
    message: str


def _derive_profile_id(payload: FarmerProfileUpsert) -> str:
    if payload.id and payload.id.strip():
        return payload.id.strip()
    mobile_digits = "".join(ch for ch in (payload.mobile or "") if ch.isdigit())[-10:]
    if mobile_digits:
        seed = f"mobile:{mobile_digits}:{payload.full_name.strip().lower()}"
    else:
        seed = "|".join(
            [
                payload.full_name.strip().lower(),
                (payload.district or "").strip().lower(),
                (payload.village or "").strip().lower(),
            ]
        )
    digest = hashlib.sha256(seed.encode("utf-8")).hexdigest()[:12]
    return f"prof-{digest}"


class FarmerProfileService:
    """Manages multi-farmer registration profiles across Supabase and local SQLite."""

    def __init__(self, db_path: Path = DEFAULT_DB_PATH) -> None:
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        try:
            yield conn
            conn.commit()
        finally:
            conn.close()

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS farmer_profiles (
                    id TEXT PRIMARY KEY,
                    full_name TEXT NOT NULL,
                    mobile TEXT,
                    email TEXT,
                    state TEXT,
                    district TEXT,
                    tehsil TEXT,
                    village TEXT,
                    pincode TEXT,
                    ownership TEXT,
                    area TEXT,
                    unit TEXT,
                    is_non_farmer INTEGER NOT NULL DEFAULT 0,
                    preferred_lang TEXT NOT NULL DEFAULT 'en',
                    last_scheme_id TEXT,
                    last_application_ref TEXT,
                    updated_at TEXT NOT NULL,
                    synced_to_supabase INTEGER NOT NULL DEFAULT 0
                )
                """
            )

    def _supabase_config(self) -> tuple[str, str]:
        url = (os.getenv("SUPABASE_URL") or os.getenv("VITE_SUPABASE_URL") or "").strip().rstrip("/")
        key = (
            os.getenv("SUPABASE_SERVICE_ROLE_KEY")
            or os.getenv("SUPABASE_ANON_KEY")
            or os.getenv("VITE_SUPABASE_ANON_KEY")
            or ""
        ).strip()
        return url, key

    def _supabase_headers(self, key: str) -> dict[str, str]:
        return {
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
        }

    def _save_local(self, record: FarmerProfileRecord) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO farmer_profiles (
                    id, full_name, mobile, email, state, district, tehsil, village,
                    pincode, ownership, area, unit, is_non_farmer, preferred_lang,
                    last_scheme_id, last_application_ref, updated_at, synced_to_supabase
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    full_name = excluded.full_name,
                    mobile = COALESCE(excluded.mobile, farmer_profiles.mobile),
                    email = COALESCE(excluded.email, farmer_profiles.email),
                    state = COALESCE(excluded.state, farmer_profiles.state),
                    district = COALESCE(excluded.district, farmer_profiles.district),
                    tehsil = COALESCE(excluded.tehsil, farmer_profiles.tehsil),
                    village = COALESCE(excluded.village, farmer_profiles.village),
                    pincode = COALESCE(excluded.pincode, farmer_profiles.pincode),
                    ownership = COALESCE(excluded.ownership, farmer_profiles.ownership),
                    area = COALESCE(excluded.area, farmer_profiles.area),
                    unit = COALESCE(excluded.unit, farmer_profiles.unit),
                    is_non_farmer = excluded.is_non_farmer,
                    preferred_lang = excluded.preferred_lang,
                    last_scheme_id = COALESCE(excluded.last_scheme_id, farmer_profiles.last_scheme_id),
                    last_application_ref = COALESCE(excluded.last_application_ref, farmer_profiles.last_application_ref),
                    updated_at = excluded.updated_at,
                    synced_to_supabase = excluded.synced_to_supabase
                """,
                (
                    record.id,
                    record.full_name,
                    record.mobile,
                    record.email,
                    record.state,
                    record.district,
                    record.tehsil,
                    record.village,
                    record.pincode,
                    record.ownership,
                    record.area,
                    record.unit,
                    1 if record.is_non_farmer else 0,
                    record.preferred_lang,
                    record.last_scheme_id,
                    record.last_application_ref,
                    record.updated_at,
                    1 if record.synced_to_supabase else 0,
                ),
            )

    def _row_to_record(self, row: sqlite3.Row) -> FarmerProfileRecord:
        return FarmerProfileRecord(
            id=row["id"],
            full_name=row["full_name"],
            mobile=row["mobile"],
            email=row["email"],
            state=row["state"],
            district=row["district"],
            tehsil=row["tehsil"],
            village=row["village"],
            pincode=row["pincode"],
            ownership=row["ownership"],
            area=row["area"],
            unit=row["unit"],
            is_non_farmer=bool(row["is_non_farmer"]),
            preferred_lang=row["preferred_lang"] or "en",
            last_scheme_id=row["last_scheme_id"],
            last_application_ref=row["last_application_ref"],
            updated_at=row["updated_at"],
            synced_to_supabase=bool(row["synced_to_supabase"]),
        )

    def _push_to_supabase(self, record: FarmerProfileRecord) -> tuple[bool, bool, str]:
        url, key = self._supabase_config()
        if not url or not key:
            return False, False, "Supabase credentials not configured; saved locally."
        endpoint = f"{url}/rest/v1/farmer_profiles?on_conflict=id"
        headers = {
            **self._supabase_headers(key),
            "Prefer": "resolution=merge-duplicates,return=representation",
        }
        body = record.model_dump(exclude={"synced_to_supabase"})
        try:
            resp = httpx.post(endpoint, json=body, headers=headers, timeout=8.0)
            if resp.status_code in (200, 201):
                return True, False, "Profile saved to Supabase."
            text = resp.text
            if resp.status_code == 404 or "PGRST205" in text:
                return (
                    False,
                    True,
                    "Saved locally. Run supabase_schema.sql in Supabase SQL Editor to create farmer_profiles.",
                )
            return False, False, f"Saved locally (Supabase sync returned HTTP {resp.status_code})."
        except httpx.HTTPError:
            return False, False, "Saved locally (Supabase network unavailable)."

    def _fetch_from_supabase(self) -> tuple[list[FarmerProfileRecord], bool, bool, str]:
        url, key = self._supabase_config()
        if not url or not key:
            return [], False, False, "Loaded profiles from local store."
        endpoint = f"{url}/rest/v1/farmer_profiles?select=*&order=updated_at.desc"
        try:
            resp = httpx.get(endpoint, headers=self._supabase_headers(key), timeout=8.0)
            if resp.status_code == 200:
                rows = resp.json()
                records = [
                    FarmerProfileRecord(**row, synced_to_supabase=True)
                    for row in rows
                    if isinstance(row, dict) and row.get("id") and row.get("full_name")
                ]
                return records, True, False, "Loaded profiles from Supabase."
            if resp.status_code == 404 or "PGRST205" in resp.text:
                return (
                    [],
                    False,
                    True,
                    "Run supabase_schema.sql in Supabase SQL Editor to create public.farmer_profiles.",
                )
            return [], False, False, f"Supabase read returned HTTP {resp.status_code}; using local store."
        except httpx.HTTPError:
            return [], False, False, "Offline or Supabase unreachable; using local store."

    def upsert_profile(self, payload: FarmerProfileUpsert) -> ProfileSaveResponse:
        now_iso = datetime.now(timezone.utc).isoformat()
        profile_id = _derive_profile_id(payload)
        record = FarmerProfileRecord(
            id=profile_id,
            full_name=payload.full_name.strip(),
            mobile=payload.mobile,
            email=payload.email,
            state=payload.state,
            district=payload.district,
            tehsil=payload.tehsil,
            village=payload.village,
            pincode=payload.pincode,
            ownership=payload.ownership,
            area=payload.area,
            unit=payload.unit,
            is_non_farmer=payload.is_non_farmer,
            preferred_lang=payload.preferred_lang,
            last_scheme_id=payload.last_scheme_id,
            last_application_ref=payload.last_application_ref,
            updated_at=now_iso,
            synced_to_supabase=False,
        )
        # Persist locally first so registration is never lost if Supabase table is missing/offline
        self._save_local(record)
        synced, setup_required, msg = self._push_to_supabase(record)
        if synced:
            record.synced_to_supabase = True
            self._save_local(record)

        return ProfileSaveResponse(
            profile=record,
            supabase_synced=synced,
            supabase_setup_required=setup_required,
            message=msg,
        )

    def list_profiles(self) -> ProfileListResponse:
        remote_records, synced, setup_required, msg = self._fetch_from_supabase()
        with self._connect() as conn:
            local_rows = conn.execute(
                "SELECT * FROM farmer_profiles ORDER BY updated_at DESC"
            ).fetchall()
        merged: dict[str, FarmerProfileRecord] = {}
        for rec in remote_records:
            merged[rec.id] = rec
            self._save_local(rec)
        for row in local_rows:
            local_rec = self._row_to_record(row)
            if local_rec.id not in merged:
                merged[local_rec.id] = local_rec

        ordered = sorted(
            merged.values(),
            key=lambda r: r.updated_at or "",
            reverse=True,
        )
        return ProfileListResponse(
            count=len(ordered),
            profiles=ordered,
            supabase_synced=synced,
            supabase_setup_required=setup_required,
            message=msg,
        )
