"""API routes for LATCH's Four Security Innovations & Static Synthetic Demo Dataset.

Endpoints:
- GET   /api/v1/demo/dataset                    -> Dataset summary & 6 demo workflows
- GET   /api/v1/security/innovations/overview   -> Trust scores, history, canary alerts, anomalies, password challenges
- PATCH /api/v1/security/innovations/config     -> Admin-only thresholds & sensitivity update
- POST  /api/v1/security/password-auth/setup    -> Configure scrypt-hashed task authorization password
- POST  /api/v1/security/password-auth/challenge -> Create action-bound password challenge
- POST  /api/v1/security/password-auth/verify   -> Verify password for bound pending challenge
"""

from __future__ import annotations

import json
import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException

from app.audit.service import record_audit_event
from app.core.dependencies import _require_strict_session, _resolve_session
from app.demo_dataset import load_demo_dataset_summary
from app.models.db import get_connection, utc_now
from app.schemas.contracts import (
    PasswordChallengeCreateRequest,
    PasswordChallengeVerifyRequest,
    SecurityInnovationConfigUpdate,
    TaskPasswordSetupRequest,
)
from app.security.analyst import ORG_WIDE_SECURITY_ROLES
from app.security.canary import ensure_default_canaries
from app.security.password_auth import (
    create_password_challenge,
    set_employee_task_password,
    verify_password_challenge,
)
from app.security.trust import ensure_innovation_config, get_or_init_agent_trust

router = APIRouter(tags=["security-innovations"])


@router.get("/api/v1/demo/dataset")
def get_demo_dataset(ctx: dict[str, Any] = Depends(_resolve_session)) -> dict[str, Any]:
    return load_demo_dataset_summary()


@router.get("/api/v1/security/innovations/overview")
def get_security_innovations_overview(ctx: dict[str, Any] = Depends(_resolve_session)) -> dict[str, Any]:
    conn = get_connection()
    try:
        org_id = ctx["organisation_id"]
        emp_id = ctx["employee_id"]
        org_wide = bool(set(ctx["roles"]) & ORG_WIDE_SECURITY_ROLES)

        cfg = ensure_innovation_config(conn)
        canaries = ensure_default_canaries(conn, org_id)

        # Ensure current employee's bound agent has an initialized trust score row
        bound_agent = conn.execute(
            "SELECT agent_id FROM agents WHERE organisation_id = ? AND employee_id = ? LIMIT 1",
            (org_id, emp_id),
        ).fetchone()
        if bound_agent:
            get_or_init_agent_trust(conn, organisation_id=org_id, agent_id=bound_agent["agent_id"])

        trust_scores = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM agent_trust_scores WHERE organisation_id = ? ORDER BY updated_at DESC",
                (org_id,),
            ).fetchall()
        ]
        trust_history = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM trust_score_history WHERE organisation_id = ? ORDER BY created_at DESC LIMIT 30",
                (org_id,),
            ).fetchall()
        ]
        if org_wide:
            canary_incidents = [
                dict(r)
                for r in conn.execute(
                    "SELECT * FROM canary_incidents WHERE organisation_id = ? ORDER BY created_at DESC LIMIT 30",
                    (org_id,),
                ).fetchall()
            ]
            anomalies = [
                {**dict(r), "related_actions": json.loads(r["related_actions_json"])}
                for r in conn.execute(
                    "SELECT * FROM behaviour_anomalies WHERE organisation_id = ? ORDER BY created_at DESC LIMIT 30",
                    (org_id,),
                ).fetchall()
            ]
            challenges = [
                dict(r)
                for r in conn.execute(
                    "SELECT challenge_id, organisation_id, employee_id, request_id, tool, action, action_binding_hash, status, attempts, expires_at, verified_at, created_at FROM password_auth_challenges WHERE organisation_id = ? ORDER BY created_at DESC LIMIT 20",
                    (org_id,),
                ).fetchall()
            ]
        else:
            canary_incidents = [
                dict(r)
                for r in conn.execute(
                    "SELECT * FROM canary_incidents WHERE organisation_id = ? AND employee_id = ? ORDER BY created_at DESC LIMIT 30",
                    (org_id, emp_id),
                ).fetchall()
            ]
            anomalies = [
                {**dict(r), "related_actions": json.loads(r["related_actions_json"])}
                for r in conn.execute(
                    "SELECT * FROM behaviour_anomalies WHERE organisation_id = ? AND employee_id = ? ORDER BY created_at DESC LIMIT 30",
                    (org_id, emp_id),
                ).fetchall()
            ]
            challenges = [
                dict(r)
                for r in conn.execute(
                    "SELECT challenge_id, organisation_id, employee_id, request_id, tool, action, action_binding_hash, status, attempts, expires_at, verified_at, created_at FROM password_auth_challenges WHERE organisation_id = ? AND employee_id = ? ORDER BY created_at DESC LIMIT 20",
                    (org_id, emp_id),
                ).fetchall()
            ]

        pwd_row = conn.execute(
            "SELECT algorithm, failed_attempts, locked_until, updated_at FROM task_password_credentials WHERE employee_id = ?",
            (emp_id,),
        ).fetchone()

        return {
            "scope": "organisation" if org_wide else "self",
            "trust_scores": trust_scores,
            "trust_history": trust_history,
            "canaries": canaries,
            "canary_incidents": canary_incidents,
            "anomalies": anomalies,
            "password_challenges": challenges,
            "password_configured": pwd_row is not None,
            "config": {
                "high_trust_min": int(cfg["high_trust_min"]),
                "normal_trust_min": int(cfg["normal_trust_min"]),
                "elevated_risk_min": int(cfg["elevated_risk_min"]),
                "low_trust_min": int(cfg["low_trust_min"]),
                "anomaly_sensitivity": str(cfg["anomaly_sensitivity"]),
                "password_required_actions": json.loads(cfg["password_required_actions_json"]),
            },
            "demo_workflows": load_demo_dataset_summary()["demo_workflows"],
        }
    finally:
        conn.close()


@router.patch("/api/v1/security/innovations/config")
def update_innovations_config(
    payload: SecurityInnovationConfigUpdate,
    ctx: dict[str, Any] = Depends(_require_strict_session),
) -> dict[str, Any]:
    if not (set(ctx["roles"]) & {"security_admin", "org_admin", "finance_manager"}):
        raise HTTPException(status_code=403, detail="Insufficient permissions to modify security innovation config")
    conn = get_connection()
    try:
        cur = ensure_innovation_config(conn)
        high = payload.high_trust_min if payload.high_trust_min is not None else int(cur["high_trust_min"])
        norm = payload.normal_trust_min if payload.normal_trust_min is not None else int(cur["normal_trust_min"])
        elev = payload.elevated_risk_min if payload.elevated_risk_min is not None else int(cur["elevated_risk_min"])
        low = payload.low_trust_min if payload.low_trust_min is not None else int(cur["low_trust_min"])
        sens = payload.anomaly_sensitivity if payload.anomaly_sensitivity is not None else str(cur["anomaly_sensitivity"])
        now = utc_now()
        conn.execute(
            """
            UPDATE security_innovation_config
            SET high_trust_min = ?, normal_trust_min = ?, elevated_risk_min = ?, low_trust_min = ?,
                anomaly_sensitivity = ?, updated_by = ?, updated_at = ?
            WHERE config_key = 'global'
            """,
            (high, norm, elev, low, sens, ctx["employee_id"], now),
        )
        record_audit_event(
            conn,
            organisation_id=ctx["organisation_id"],
            request_id=f"sicfg_{uuid.uuid4().hex[:8]}",
            run_id=None,
            agent_id="system_admin",
            employee_id=ctx["employee_id"],
            actor_id=ctx["employee_id"],
            task_id="innovations_config_update",
            task_objective="Update security innovation thresholds",
            stage="SETTINGS_UPDATED",
            tool="settings",
            action="update_security_innovations_config",
            arguments=payload.model_dump(exclude_none=True),
            policy_rule="POL-012",
            decision="INFO",
            reason="Updated trust score thresholds / anomaly detection sensitivity",
            executed=True,
        )
        conn.commit()
        return {"saved": True, "anomaly_sensitivity": sens, "high_trust_min": high}
    finally:
        conn.close()


@router.post("/api/v1/security/password-auth/setup")
def setup_task_password(
    payload: TaskPasswordSetupRequest,
    ctx: dict[str, Any] = Depends(_resolve_session),
) -> dict[str, Any]:
    conn = get_connection()
    try:
        res = set_employee_task_password(conn, employee_id=ctx["employee_id"], password=payload.password)
        record_audit_event(
            conn,
            organisation_id=ctx["organisation_id"],
            request_id=f"pwdset_{uuid.uuid4().hex[:8]}",
            run_id=None,
            agent_id="password_auth_guard",
            employee_id=ctx["employee_id"],
            actor_id=ctx["employee_id"],
            task_id="task_password_setup",
            task_objective="Configure task authorization password",
            stage="SETTINGS_UPDATED",
            tool="settings",
            action="configure_task_password",
            arguments={"algorithm": "scrypt"},
            policy_rule="POL-PWD-AUTH",
            decision="INFO",
            reason="Employee configured hashed task-authorization password (plaintext never stored)",
            executed=True,
        )
        return res
    finally:
        conn.close()


@router.post("/api/v1/security/password-auth/challenge")
def create_challenge_endpoint(
    payload: PasswordChallengeCreateRequest,
    ctx: dict[str, Any] = Depends(_resolve_session),
) -> dict[str, Any]:
    conn = get_connection()
    try:
        return create_password_challenge(
            conn,
            organisation_id=ctx["organisation_id"],
            employee_id=ctx["employee_id"],
            request_id=payload.request_id,
            tool=payload.tool,
            action=payload.action,
            arguments=payload.arguments,
        )
    finally:
        conn.close()


@router.post("/api/v1/security/password-auth/verify")
def verify_challenge_endpoint(
    payload: PasswordChallengeVerifyRequest,
    ctx: dict[str, Any] = Depends(_resolve_session),
) -> dict[str, Any]:
    conn = get_connection()
    try:
        res = verify_password_challenge(
            conn,
            challenge_id=payload.challenge_id,
            employee_id=ctx["employee_id"],
            organisation_id=ctx["organisation_id"],
            password=payload.password,
        )
        if res["status"] == "FORBIDDEN":
            raise HTTPException(status_code=403, detail=res["reason"])
        if res["status"] == "NOT_FOUND":
            raise HTTPException(status_code=404, detail=res["reason"])
        return res
    finally:
        conn.close()
