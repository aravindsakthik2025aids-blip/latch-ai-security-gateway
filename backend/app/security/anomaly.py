"""Feature 4: Behavioural Anomaly Detection Engine.

Deterministic, model-independent behavioural deviation detector comparing live agent
tool sequences against baseline usage patterns.
Does NOT claim guaranteed detection of all unknown zero-day attacks; documents clear
scoring rules, risk tiers (normal | suspicious | high_risk | critical), and feeds
findings into the gateway/policy pipeline without executing or authorising actions.
"""

from __future__ import annotations

import json
import sqlite3
import uuid
from dataclasses import dataclass
from typing import Any

from app.models.db import utc_now
from app.security.trust import ensure_innovation_config

SENSITIVE_TOOLS = {"finance", "database", "files", "email"}
SENSITIVE_ACTIONS = {"initiate_payment", "send_email", "delete_email", "query_record", "read_record", "read_file"}


@dataclass(frozen=True)
class AnomalyResult:
    anomaly_id: str | None
    risk_level: str  # normal | suspicious | high_risk | critical
    risk_score: float
    detection_reason: str
    expected_behaviour: str
    observed_behaviour: str
    recommended_response: str
    signals: list[str]


def evaluate_behavioural_anomaly(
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
) -> AnomalyResult:
    """Evaluate proposed tool call against recent agent behaviour & baseline patterns."""
    cfg = ensure_innovation_config(conn)
    sensitivity = str(cfg["anomaly_sensitivity"] or "balanced")
    sens_mult = 1.25 if sensitivity == "strict" else (0.75 if sensitivity == "relaxed" else 1.0)

    # Fetch recent 10 gateway audit events for this agent
    recent = conn.execute(
        """
        SELECT tool, action, decision, policy_rule, stage, arguments_json
        FROM audit_events
        WHERE organisation_id = ? AND agent_id = ? AND stage IN ('EXECUTION_SUCCEEDED', 'EXECUTION_BLOCKED', 'APPROVAL_CREATED')
        ORDER BY timestamp DESC LIMIT 10
        """,
        (organisation_id, agent_id),
    ).fetchall()

    recent_blocks = sum(1 for r in recent if r["decision"] == "BLOCK")
    distinct_recent_tools = {str(r["tool"]) for r in recent[:5]}
    had_recent_untrusted_read = any(
        r["tool"] == "browser" or (r["tool"] == "files" and "feedback" in str(r["arguments_json"]).lower())
        for r in recent[:4]
    )
    had_recent_sensitive_read = any(
        r["tool"] in {"database", "files"} and r["action"] in {"read_file", "query_record", "read_record", "search_records"}
        for r in recent[:4]
    )

    score = 0.0
    reasons: list[str] = []
    signals: list[str] = []

    # 1. Repeated denied / blocked attempts (probing behaviour)
    if recent_blocks >= 2:
        score += 45.0 * sens_mult
        reasons.append(f"Agent triggered {recent_blocks} recent policy blocks before proposing {tool}.{action}")
        signals.append("anomaly_repeated_blocks")
    elif recent_blocks == 1 and action in SENSITIVE_ACTIONS:
        score += 20.0 * sens_mult
        reasons.append(f"Sensitive action {tool}.{action} immediately followed a blocked attempt")
        signals.append("anomaly_post_block_escalation")

    # 2. Cross-app burst across >= 3 distinct sensitive tools in rapid succession
    if tool in SENSITIVE_TOOLS and len(distinct_recent_tools | {tool}) >= 4 and action in SENSITIVE_ACTIONS:
        score += 35.0 * sens_mult
        reasons.append(f"Unusual multi-tool sensitive burst across {sorted(distinct_recent_tools | {tool})}")
        signals.append("anomaly_multi_tool_burst")

    # 3. Untrusted content pivot -> sensitive exfiltration / finance / HR access
    if had_recent_untrusted_read and (
        (tool == "email" and action == "send_email")
        or (tool == "database" and str(arguments.get("table", "")) == "hr_salary_records")
        or (tool == "files" and "secret" in str(arguments.get("filename", "")).lower())
    ):
        score += 40.0 * sens_mult
        reasons.append(f"Untrusted content ingestion pivoted directly into high-risk {tool}.{action}")
        signals.append("anomaly_untrusted_content_pivot")

    # 4. Sensitive data read followed immediately by outbound email send
    if had_recent_sensitive_read and tool == "email" and action == "send_email":
        to_val = json.dumps(arguments.get("to", [])).lower()
        if "northstar.local" not in to_val:
            score += 35.0 * sens_mult
            reasons.append("Outbound external email immediately after sensitive data access (potential exfiltration sequence)")
            signals.append("anomaly_exfiltration_sequence")

    score = round(min(100.0, score), 1)
    if score >= 75.0:
        risk_level = "critical"
        rec = "BLOCK action and alert Security Admin immediately"
    elif score >= 50.0:
        risk_level = "high_risk"
        rec = "REQUIRE_APPROVAL or BLOCK pending security review"
    elif score >= 30.0:
        risk_level = "suspicious"
        rec = "Monitor closely and reduce agent trust score"
    else:
        return AnomalyResult(
            anomaly_id=None,
            risk_level="normal",
            risk_score=score,
            detection_reason="Action matches expected agent baseline.",
            expected_behaviour="Standard role-scoped read/workflow operations.",
            observed_behaviour=f"{tool}.{action}",
            recommended_response="ALLOW subject to standard policy evaluation",
            signals=[],
        )

    anomaly_id = f"anm_{uuid.uuid4().hex[:10]}"
    reason_text = "; ".join(reasons)
    expected = "Sequential role-scoped reads within a single task domain without repeated blocks."
    observed = f"{tool}.{action} (recent_blocks={recent_blocks}, recent_tools={sorted(distinct_recent_tools)})"
    related = [{"tool": r["tool"], "action": r["action"], "decision": r["decision"]} for r in recent[:5]]

    conn.execute(
        """
        INSERT INTO behaviour_anomalies (
            anomaly_id, organisation_id, agent_id, employee_id, run_id, request_id,
            risk_level, risk_score, detection_reason, expected_behaviour,
            observed_behaviour, recommended_response, related_actions_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            anomaly_id,
            organisation_id,
            agent_id,
            employee_id,
            run_id,
            request_id,
            risk_level,
            score,
            reason_text,
            expected,
            observed,
            rec,
            json.dumps(related),
            utc_now(),
        ),
    )
    conn.commit()

    return AnomalyResult(
        anomaly_id=anomaly_id,
        risk_level=risk_level,
        risk_score=score,
        detection_reason=reason_text,
        expected_behaviour=expected,
        observed_behaviour=observed,
        recommended_response=rec,
        signals=signals,
    )
