"""Feature 2: Password-Based Task Authorization Engine.

Backend-enforced cryptographic password verification for sensitive operations.
SECURITY INVARIANTS:
- Uses memory-hard `hashlib.scrypt` with per-user 16-byte random salt (never stores plaintext).
- Never logs submitted passwords, never sends passwords to Gemini, never exposes hashes to UI.
- Enforces rate limiting & brute-force lockout (5 failed attempts -> 5-minute lockout).
- Binds verification strictly to (employee_id, exact SHA-256 action_binding_hash) with 5-minute TTL.
- Single-use consumption prevents replay; argument mutation invalidates verification.
- NEVER overrides policy BLOCK, RBAC, tenant boundaries, or required human approval.
"""

from __future__ import annotations

import hashlib
import hmac
import secrets
import sqlite3
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from app.audit.service import record_audit_event
from app.models.db import compute_action_binding_hash, utc_now

MAX_FAILED_ATTEMPTS = 5
LOCKOUT_MINUTES = 5
CHALLENGE_TTL_MINUTES = 5


def _hash_password(password: str, salt_hex: str) -> str:
    dk = hashlib.scrypt(
        password.encode("utf-8"),
        salt=bytes.fromhex(salt_hex),
        n=16384,
        r=8,
        p=1,
        dklen=32,
    )
    return dk.hex()


def set_employee_task_password(
    conn: sqlite3.Connection,
    *,
    employee_id: str,
    password: str,
) -> dict[str, Any]:
    """Hash and store an employee's task-authorization password using scrypt."""
    if len(password) < 8:
        raise ValueError("Task authorization password must be at least 8 characters")
    salt = secrets.token_hex(16)
    pwd_hash = _hash_password(password, salt)
    now = utc_now()
    conn.execute(
        """
        INSERT INTO task_password_credentials (employee_id, password_hash, salt, algorithm, failed_attempts, locked_until, updated_at)
        VALUES (?, ?, ?, 'scrypt', 0, NULL, ?)
        ON CONFLICT(employee_id) DO UPDATE SET
            password_hash = excluded.password_hash,
            salt = excluded.salt,
            failed_attempts = 0,
            locked_until = NULL,
            updated_at = excluded.updated_at
        """,
        (employee_id, pwd_hash, salt, now),
    )
    conn.commit()
    return {"configured": True, "algorithm": "scrypt", "updated_at": now}


def create_password_challenge(
    conn: sqlite3.Connection,
    *,
    organisation_id: str,
    employee_id: str,
    request_id: str,
    tool: str,
    action: str,
    arguments: dict[str, Any],
    ttl_minutes: int = CHALLENGE_TTL_MINUTES,
) -> dict[str, Any]:
    """Create a short-lived, action-bound password verification challenge."""
    binding_hash = compute_action_binding_hash(organisation_id, employee_id, tool, action, arguments)
    challenge_id = f"pwd_{uuid.uuid4().hex[:10]}"
    now_dt = datetime.now(timezone.utc)
    now = now_dt.isoformat().replace("+00:00", "Z")
    expires_at = (now_dt + timedelta(minutes=ttl_minutes)).isoformat().replace("+00:00", "Z")

    conn.execute(
        """
        INSERT INTO password_auth_challenges (
            challenge_id, organisation_id, employee_id, request_id, tool, action,
            action_binding_hash, status, attempts, expires_at, verified_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', 0, ?, NULL, ?)
        """,
        (challenge_id, organisation_id, employee_id, request_id, tool, action, binding_hash, expires_at, now),
    )
    conn.commit()
    return {
        "challenge_id": challenge_id,
        "request_id": request_id,
        "tool": tool,
        "action": action,
        "action_binding_hash": binding_hash,
        "status": "PENDING",
        "expires_at": expires_at,
    }


def verify_password_challenge(
    conn: sqlite3.Connection,
    *,
    challenge_id: str,
    employee_id: str,
    organisation_id: str,
    password: str,
) -> dict[str, Any]:
    """Verify submitted password against a pending action-bound challenge (never logs password)."""
    ch = conn.execute(
        "SELECT * FROM password_auth_challenges WHERE challenge_id = ?",
        (challenge_id,),
    ).fetchone()
    if not ch:
        return {"verified": False, "status": "NOT_FOUND", "reason": "Password challenge not found"}

    if ch["employee_id"] != employee_id or ch["organisation_id"] != organisation_id:
        return {"verified": False, "status": "FORBIDDEN", "reason": "Challenge does not belong to authenticated user"}

    if ch["status"] != "PENDING":
        return {"verified": False, "status": ch["status"], "reason": f"Challenge is already {ch['status']}"}

    now_dt = datetime.now(timezone.utc)
    exp_dt = datetime.fromisoformat(str(ch["expires_at"]).replace("Z", "+00:00"))
    if now_dt > exp_dt:
        conn.execute("UPDATE password_auth_challenges SET status = 'EXPIRED' WHERE challenge_id = ?", (challenge_id,))
        conn.commit()
        return {"verified": False, "status": "EXPIRED", "reason": "Password challenge has expired"}

    cred = conn.execute(
        "SELECT * FROM task_password_credentials WHERE employee_id = ?",
        (employee_id,),
    ).fetchone()
    if not cred:
        return {
            "verified": False,
            "status": "NOT_CONFIGURED",
            "reason": "No task authorization password configured for this employee; configure via /api/v1/security/password-auth/setup",
        }

    # Check brute-force lockout
    if cred["locked_until"]:
        lock_dt = datetime.fromisoformat(str(cred["locked_until"]).replace("Z", "+00:00"))
        if now_dt < lock_dt:
            return {
                "verified": False,
                "status": "LOCKED",
                "reason": "Too many failed password attempts; task authorization temporarily locked",
            }

    candidate_hash = _hash_password(password, str(cred["salt"]))
    matched = hmac.compare_digest(candidate_hash, str(cred["password_hash"]))
    now = utc_now()

    if not matched:
        new_fails = int(cred["failed_attempts"]) + 1
        locked_until = (
            (now_dt + timedelta(minutes=LOCKOUT_MINUTES)).isoformat().replace("+00:00", "Z")
            if new_fails >= MAX_FAILED_ATTEMPTS
            else None
        )
        conn.execute(
            "UPDATE task_password_credentials SET failed_attempts = ?, locked_until = ?, updated_at = ? WHERE employee_id = ?",
            (new_fails, locked_until, now, employee_id),
        )
        conn.execute(
            "UPDATE password_auth_challenges SET attempts = attempts + 1, status = CASE WHEN attempts + 1 >= ? THEN 'REJECTED' ELSE 'PENDING' END WHERE challenge_id = ?",
            (MAX_FAILED_ATTEMPTS, challenge_id),
        )
        conn.commit()
        record_audit_event(
            conn,
            organisation_id=organisation_id,
            request_id=str(ch["request_id"]),
            run_id=None,
            agent_id="password_auth_guard",
            employee_id=employee_id,
            actor_id=employee_id,
            task_id=challenge_id,
            task_objective=f"Password verification for {ch['tool']}.{ch['action']}",
            stage="PASSWORD_AUTH_REJECTED",
            tool=str(ch["tool"]),
            action=str(ch["action"]),
            arguments={"challenge_id": challenge_id, "failed_attempts": new_fails},
            policy_rule="POL-PWD-AUTH",
            decision="BLOCK",
            reason="Incorrect task authorization password submitted",
            executed=False,
        )
        return {
            "verified": False,
            "status": "LOCKED" if locked_until else "REJECTED",
            "reason": "Account locked after too many failed attempts" if locked_until else "Incorrect password",
            "failed_attempts": new_fails,
        }

    # Verified! Reset failed counter and mark challenge VERIFIED (single-use)
    conn.execute(
        "UPDATE task_password_credentials SET failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE employee_id = ?",
        (now, employee_id),
    )
    conn.execute(
        "UPDATE password_auth_challenges SET status = 'VERIFIED', verified_at = ? WHERE challenge_id = ?",
        (now, challenge_id),
    )
    conn.commit()

    record_audit_event(
        conn,
        organisation_id=organisation_id,
        request_id=str(ch["request_id"]),
        run_id=None,
        agent_id="password_auth_guard",
        employee_id=employee_id,
        actor_id=employee_id,
        task_id=challenge_id,
        task_objective=f"Password verification for {ch['tool']}.{ch['action']}",
        stage="PASSWORD_AUTH_VERIFIED",
        tool=str(ch["tool"]),
        action=str(ch["action"]),
        arguments={"challenge_id": challenge_id},
        policy_rule="POL-PWD-AUTH",
        decision="INFO",
        reason="Human task authorization password verified for bound action",
        executed=True,
    )
    return {
        "verified": True,
        "status": "VERIFIED",
        "challenge_id": challenge_id,
        "action_binding_hash": ch["action_binding_hash"],
        "verified_at": now,
    }


def consume_verified_password_challenge(
    conn: sqlite3.Connection,
    *,
    challenge_id: str,
    organisation_id: str,
    employee_id: str,
    tool: str,
    action: str,
    arguments: dict[str, Any],
) -> tuple[bool, str]:
    """Consume a VERIFIED single-use challenge ONLY if exact action & arguments match."""
    ch = conn.execute(
        "SELECT * FROM password_auth_challenges WHERE challenge_id = ?",
        (challenge_id,),
    ).fetchone()
    if not ch:
        return False, "Password challenge not found"
    if ch["employee_id"] != employee_id or ch["organisation_id"] != organisation_id:
        return False, "Password challenge user mismatch"
    if ch["status"] != "VERIFIED":
        return False, f"Password challenge is not verified (status={ch['status']})"

    now_dt = datetime.now(timezone.utc)
    exp_dt = datetime.fromisoformat(str(ch["expires_at"]).replace("Z", "+00:00"))
    if now_dt > exp_dt:
        conn.execute("UPDATE password_auth_challenges SET status = 'EXPIRED' WHERE challenge_id = ?", (challenge_id,))
        conn.commit()
        return False, "Password verification has expired"

    expected_hash = compute_action_binding_hash(organisation_id, employee_id, tool, action, arguments)
    if not hmac.compare_digest(str(ch["action_binding_hash"]), expected_hash):
        conn.execute("UPDATE password_auth_challenges SET status = 'REJECTED' WHERE challenge_id = ?", (challenge_id,))
        conn.commit()
        return False, "Action arguments changed after password verification; challenge invalidated"

    # Atomic single-use consumption (prevents replay)
    cur = conn.execute(
        "UPDATE password_auth_challenges SET status = 'USED' WHERE challenge_id = ? AND status = 'VERIFIED'",
        (challenge_id,),
    )
    conn.commit()
    if cur.rowcount != 1:
        return False, "Password verification challenge has already been used (replay prevented)"
    return True, "Password verification consumed"
