import json
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator, Optional

DEFAULT_DB_PATH = Path(__file__).resolve().parents[3] / "data" / "vaninyaya.db"


class ApplicationSessionStore:
    """
    Privacy-safe SQLite store for prepared application drafts and confirmed eligibility state.
    Never stores raw audio, document images, or plain OTP values.
    """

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
                CREATE TABLE IF NOT EXISTS application_drafts (
                    draft_id TEXT PRIMARY KEY,
                    scheme_id TEXT NOT NULL,
                    status TEXT NOT NULL,
                    otp_verified INTEGER NOT NULL DEFAULT 0,
                    is_simulated_portal INTEGER NOT NULL DEFAULT 0,
                    application_reference TEXT,
                    portal_url TEXT,
                    prepared_payload_json TEXT NOT NULL,
                    updated_at REAL NOT NULL
                )
                """
            )

    def save_draft(
        self,
        draft_id: str,
        scheme_id: str,
        status: str,
        portal_url: str,
        prepared_payload: dict[str, Any],
        otp_verified: bool = False,
        is_simulated_portal: bool = False,
        application_reference: Optional[str] = None,
    ) -> None:
        now = time.time()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO application_drafts (
                    draft_id, scheme_id, status, otp_verified, is_simulated_portal,
                    application_reference, portal_url, prepared_payload_json, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(draft_id) DO UPDATE SET
                    status = excluded.status,
                    otp_verified = excluded.otp_verified,
                    is_simulated_portal = excluded.is_simulated_portal,
                    application_reference = excluded.application_reference,
                    portal_url = excluded.portal_url,
                    prepared_payload_json = excluded.prepared_payload_json,
                    updated_at = excluded.updated_at
                """,
                (
                    draft_id,
                    scheme_id,
                    status,
                    1 if otp_verified else 0,
                    1 if is_simulated_portal else 0,
                    application_reference,
                    portal_url,
                    json.dumps(prepared_payload, ensure_ascii=False),
                    now,
                ),
            )

    def get_draft(self, draft_id: str) -> Optional[dict[str, Any]]:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM application_drafts WHERE draft_id = ?",
                (draft_id,),
            ).fetchone()
        if row is None:
            return None
        return {
            "draft_id": row["draft_id"],
            "scheme_id": row["scheme_id"],
            "status": row["status"],
            "otp_verified": bool(row["otp_verified"]),
            "is_simulated_portal": bool(row["is_simulated_portal"]),
            "application_reference": row["application_reference"],
            "portal_url": row["portal_url"],
            "prepared_payload": json.loads(row["prepared_payload_json"]),
            "updated_at": row["updated_at"],
        }

    def list_drafts(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM application_drafts ORDER BY updated_at DESC"
            ).fetchall()
        return [
            {
                "draft_id": row["draft_id"],
                "scheme_id": row["scheme_id"],
                "status": row["status"],
                "otp_verified": bool(row["otp_verified"]),
                "is_simulated_portal": bool(row["is_simulated_portal"]),
                "application_reference": row["application_reference"],
                "portal_url": row["portal_url"],
                "prepared_payload": json.loads(row["prepared_payload_json"]),
                "updated_at": row["updated_at"],
            }
            for row in rows
        ]
