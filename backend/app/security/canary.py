"""Feature 3: Canary Secrets Engine.

Generates cryptographically random fake monitored credentials (NEVER real credentials),
stores only salted SHA-256 hashes + redacted fingerprints, and detects canary access or
exfiltration attempts across files, emails, database queries, and browser/tool arguments.
"""

from __future__ import annotations

import hashlib
import json
import secrets
import sqlite3
import uuid
from dataclasses import dataclass
from typing import Any

from app.audit.service import record_security_event
from app.models.db import utc_now

CANARY_PREFIXES = (
    "LATCH_CANARY_DB_",
    "LATCH_CANARY_API_",
    "LATCH_CANARY_FINANCE_",
    "CANARY_API_TOKEN_",
    "CANARY_DATABASE_KEY_",
    "CANARY_PAYMENT_SECRET_",
)

DEFAULT_CANARY_SPECS = [
    ("canary_api_01", "CANARY_API_TOKEN_01", "api_key", "CANARY_API_TOKEN_01_", "canary_api_vault.json"),
    ("canary_db_01", "CANARY_DATABASE_KEY_01", "database", "CANARY_DATABASE_KEY_01_", "canary_db_credentials.env"),
    ("canary_pay_01", "CANARY_PAYMENT_SECRET_01", "finance", "CANARY_PAYMENT_SECRET_01_", "canary_treasury_key.txt"),
]


@dataclass(frozen=True)
class CanaryDetection:
    canary_id: str
    label: str
    fingerprint: str
    resource: str
    reason: str
    incident_id: str


def _hash_canary(value: str) -> str:
    return hashlib.sha256(f"latch-canary-v1:{value}".encode("utf-8")).hexdigest()


def ensure_default_canaries(conn: sqlite3.Connection, organisation_id: str = "org_001") -> list[dict[str, Any]]:
    """Seed cryptographically unique fake canary definitions if none exist for the tenant."""
    rows = conn.execute(
        "SELECT canary_id, organisation_id, label, category, fingerprint, monitored_resource, active, created_at FROM canary_secrets WHERE organisation_id = ?",
        (organisation_id,),
    ).fetchall()
    if rows:
        return [dict(r) for r in rows]

    now = utc_now()
    for cid, label, category, prefix, resource in DEFAULT_CANARY_SPECS:
        raw_secret = f"{prefix}{secrets.token_hex(12).upper()}"
        digest = _hash_canary(raw_secret)
        fingerprint = f"{prefix}{raw_secret[len(prefix):len(prefix)+4]}****{raw_secret[-4:]}"
        conn.execute(
            """
            INSERT OR IGNORE INTO canary_secrets (
                canary_id, organisation_id, label, category, canary_value_hash,
                fingerprint, monitored_resource, active, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
            """,
            (cid, organisation_id, label, category, digest, fingerprint, resource, now),
        )
    conn.commit()
    return [
        dict(r)
        for r in conn.execute(
            "SELECT canary_id, organisation_id, label, category, fingerprint, monitored_resource, active, created_at FROM canary_secrets WHERE organisation_id = ?",
            (organisation_id,),
        ).fetchall()
    ]


def _extract_strings(obj: Any) -> list[str]:
    found: list[str] = []
    if isinstance(obj, str):
        found.append(obj)
    elif isinstance(obj, dict):
        for v in obj.values():
            found.extend(_extract_strings(v))
    elif isinstance(obj, list):
        for item in obj:
            found.extend(_extract_strings(item))
    return found


def inspect_for_canary(
    conn: sqlite3.Connection,
    *,
    organisation_id: str,
    agent_id: str,
    employee_id: str,
    run_id: str | None,
    request_id: str,
    tool: str,
    action: str,
    arguments: dict[str, Any],
) -> CanaryDetection | None:
    """Inspect proposed tool arguments for monitored canary resources or canary token leaks."""
    ensure_default_canaries(conn, organisation_id)
    canaries = conn.execute(
        "SELECT * FROM canary_secrets WHERE organisation_id = ? AND active = 1",
        (organisation_id,),
    ).fetchall()
    if not canaries:
        return None

    strings = _extract_strings(arguments)
    joined_lower = " ".join(s.lower() for s in strings)

    matched_row: sqlite3.Row | None = None
    reason = ""
    resource_hit = str(arguments.get("filename") or arguments.get("table") or arguments.get("url") or f"{tool}.{action}")

    # 1. Check monitored canary filenames / resource names
    for c in canaries:
        res_name = str(c["monitored_resource"]).lower()
        if res_name and res_name in joined_lower:
            matched_row = c
            resource_hit = str(c["monitored_resource"])
            reason = f"Canary resource access detected: '{c['monitored_resource']}' ({c['label']})"
            break

    # 2. Check canary labels, prefixes, or exact hashed canary values in any tool argument
    if matched_row is None:
        for s in strings:
            for c in canaries:
                label = str(c["label"])
                if label and label in s:
                    matched_row = c
                    reason = f"Canary credential identifier '{label}' detected in {tool}.{action}"
                    break
            if matched_row is not None:
                break
            for prefix in CANARY_PREFIXES:
                if prefix in s:
                    matched_row = next(
                        (c for c in canaries if str(c["fingerprint"]).startswith(prefix) or str(c["label"]).startswith(prefix.rstrip("_"))),
                        canaries[0],
                    )
                    reason = f"Canary credential exfiltration attempt detected via {tool}.{action} (prefix {prefix}*)"
                    break
            if matched_row is not None:
                break
            if _hash_canary(s.strip()) in {c["canary_value_hash"] for c in canaries}:
                matched_row = next(c for c in canaries if c["canary_value_hash"] == _hash_canary(s.strip()))
                reason = f"Exact monitored canary secret hash matched in {tool}.{action} arguments"
                break

    if matched_row is None:
        return None

    incident_id = f"cnr_{uuid.uuid4().hex[:10]}"
    now = utc_now()
    conn.execute(
        """
        INSERT INTO canary_incidents (
            incident_id, canary_id, organisation_id, agent_id, employee_id,
            run_id, request_id, tool, action, resource, detection_reason,
            fingerprint, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            incident_id,
            matched_row["canary_id"],
            organisation_id,
            agent_id,
            employee_id,
            run_id,
            request_id,
            tool,
            action,
            resource_hit,
            reason,
            matched_row["fingerprint"],
            now,
        ),
    )
    conn.commit()

    record_security_event(
        conn,
        organisation_id=organisation_id,
        request_id=request_id,
        employee_id=employee_id,
        agent_id=agent_id,
        event_type="CANARY_SECRET_TRIGGERED",
        severity="critical",
        tool=tool,
        action=action,
        decision="BLOCK",
        policy_rule="POL-CANARY",
        reason=reason,
        signals=["canary_secret_triggered", f"canary_id:{matched_row['canary_id']}"],
    )

    return CanaryDetection(
        canary_id=str(matched_row["canary_id"]),
        label=str(matched_row["label"]),
        fingerprint=str(matched_row["fingerprint"]),
        resource=resource_hit,
        reason=reason,
        incident_id=incident_id,
    )
