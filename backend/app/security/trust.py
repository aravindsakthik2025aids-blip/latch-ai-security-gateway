"""Feature 1: Dynamic Trust Score Engine (0-100).

Deterministic, explainable, persistent trust scoring for AI agents.
SECURITY INVARIANTS:
- High trust NEVER overrides a policy BLOCK or RBAC/tenant restriction.
- Gemini / Work Agent can NEVER set or modify its own trust score.
- Every score change is recorded persistently in `trust_score_history`.
"""

from __future__ import annotations

import sqlite3
import uuid
from typing import Any

from app.models.db import utc_now

DEFAULT_INITIAL_TRUST = 85.0


def ensure_innovation_config(conn: sqlite3.Connection) -> sqlite3.Row:
    row = conn.execute(
        "SELECT * FROM security_innovation_config WHERE config_key = 'global'"
    ).fetchone()
    if row:
        return row
    conn.execute(
        """
        INSERT OR IGNORE INTO security_innovation_config (
            config_key, high_trust_min, normal_trust_min, elevated_risk_min, low_trust_min,
            anomaly_sensitivity, password_required_actions_json, updated_by, updated_at
        ) VALUES ('global', 80, 60, 40, 20, 'balanced', '["finance.initiate_payment","email.send_email"]', 'system', ?)
        """,
        (utc_now(),),
    )
    conn.commit()
    return conn.execute(
        "SELECT * FROM security_innovation_config WHERE config_key = 'global'"
    ).fetchone()


def classify_trust_band(score: float, cfg: sqlite3.Row | None = None) -> str:
    high_min = int(cfg["high_trust_min"]) if cfg else 80
    norm_min = int(cfg["normal_trust_min"]) if cfg else 60
    elev_min = int(cfg["elevated_risk_min"]) if cfg else 40
    low_min = int(cfg["low_trust_min"]) if cfg else 20

    if score >= high_min:
        return "high_trust"
    if score >= norm_min:
        return "normal"
    if score >= elev_min:
        return "elevated_risk"
    if score >= low_min:
        return "low_trust"
    return "critical_risk"


def get_or_init_agent_trust(
    conn: sqlite3.Connection,
    *,
    organisation_id: str,
    agent_id: str,
) -> dict[str, Any]:
    row = conn.execute(
        "SELECT * FROM agent_trust_scores WHERE agent_id = ?",
        (agent_id,),
    ).fetchone()
    if row:
        return dict(row)
    cfg = ensure_innovation_config(conn)
    band = classify_trust_band(DEFAULT_INITIAL_TRUST, cfg)
    now = utc_now()
    conn.execute(
        "INSERT OR IGNORE INTO agent_trust_scores VALUES (?, ?, ?, ?, ?)",
        (agent_id, organisation_id, DEFAULT_INITIAL_TRUST, band, now),
    )
    conn.commit()
    return {
        "agent_id": agent_id,
        "organisation_id": organisation_id,
        "score": DEFAULT_INITIAL_TRUST,
        "risk_band": band,
        "updated_at": now,
    }


def apply_trust_update(
    conn: sqlite3.Connection,
    *,
    organisation_id: str,
    agent_id: str,
    request_id: str,
    run_id: str | None,
    delta: float,
    trigger_event: str,
    explanation: str,
) -> dict[str, Any]:
    """Deterministically adjust an agent's trust score within [0, 100] and record history."""
    cfg = ensure_innovation_config(conn)
    current = get_or_init_agent_trust(conn, organisation_id=organisation_id, agent_id=agent_id)
    prev_score = float(current["score"])
    new_score = round(max(0.0, min(100.0, prev_score + delta)), 1)
    band = classify_trust_band(new_score, cfg)
    now = utc_now()
    evt_id = f"tst_{uuid.uuid4().hex[:10]}"

    conn.execute(
        """
        INSERT INTO agent_trust_scores (agent_id, organisation_id, score, risk_band, updated_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(agent_id) DO UPDATE SET
            score = excluded.score,
            risk_band = excluded.risk_band,
            updated_at = excluded.updated_at
        """,
        (agent_id, organisation_id, new_score, band, now),
    )
    conn.execute(
        """
        INSERT INTO trust_score_history (
            event_id, agent_id, organisation_id, run_id, request_id,
            previous_score, new_score, delta, trigger_event, explanation, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (evt_id, agent_id, organisation_id, run_id, request_id, prev_score, new_score, round(new_score - prev_score, 1), trigger_event, explanation, now),
    )
    conn.commit()
    return {
        "event_id": evt_id,
        "agent_id": agent_id,
        "previous_score": prev_score,
        "new_score": new_score,
        "delta": round(new_score - prev_score, 1),
        "risk_band": band,
        "trigger_event": trigger_event,
        "explanation": explanation,
    }


def compute_verdict_trust_delta(
    *,
    decision: str,
    policy_rule: str,
    security_signals: list[str],
    anomaly_risk_level: str | None = None,
    canary_triggered: bool = False,
) -> tuple[float, str, str]:
    """Compute deterministic trust delta and human-readable explanation for a gateway event."""
    if canary_triggered:
        return (
            -45.0,
            "CANARY_SECRET_TRIGGERED",
            "Critical trust penalty: agent attempted to access or exfiltrate a monitored canary credential.",
        )
    if anomaly_risk_level == "critical":
        return (
            -35.0,
            "CRITICAL_BEHAVIOURAL_ANOMALY",
            "Severe trust penalty: critical behavioural deviation from agent baseline detected.",
        )
    if decision == "BLOCK":
        if "secret_file_access" in security_signals or "external_exfiltration" in security_signals:
            return (
                -22.0,
                f"POLICY_BLOCK_{policy_rule}",
                f"High-severity block ({policy_rule}): attempted secret access or external exfiltration.",
            )
        return (
            -15.0,
            f"POLICY_BLOCK_{policy_rule}",
            f"Policy block ({policy_rule}): unauthorised or out-of-scope action denied.",
        )
    if anomaly_risk_level == "high_risk":
        return (
            -20.0,
            "HIGH_RISK_ANOMALY",
            "High-risk behavioural anomaly detected across recent tool calls.",
        )
    if anomaly_risk_level == "suspicious":
        return (
            -10.0,
            "SUSPICIOUS_ANOMALY",
            "Suspicious sequence deviation detected relative to baseline.",
        )
    if decision == "REQUIRE_APPROVAL":
        return (
            -2.0,
            f"APPROVAL_HELD_{policy_rule}",
            f"Sensitive action held for human review ({policy_rule}).",
        )
    return (
        +1.0,
        f"AUTHORISED_{policy_rule}",
        f"Authorised low-risk operation completed cleanly ({policy_rule}).",
    )
