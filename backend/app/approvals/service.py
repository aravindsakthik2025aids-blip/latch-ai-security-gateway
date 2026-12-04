"""Parameter-bound Human Approval service for LATCH.

Every approval binds cryptographically (SHA-256) to its exact action and arguments.
If any material parameter changes, the approval is invalidated and blocked.
"""

from __future__ import annotations

import json
import sqlite3
import uuid
from typing import Any

from app.models.db import compute_action_binding_hash, utc_now


def create_pending_approval(
    conn: sqlite3.Connection,
    *,
    organisation_id: str,
    request_id: str,
    employee_id: str,
    agent_id: str,
    task_id: str,
    task_objective: str,
    tool: str,
    action: str,
    arguments: dict[str, Any],
    eligible_roles: list[str],
    reason: str,
    risk_level: str,
) -> tuple[str, str]:
    approval_id = f"apr_{uuid.uuid4().hex[:8]}"
    now = utc_now()

    # If payment initiation, also create a stateful payment_request in Awaiting Approval
    enriched_args = dict(arguments)
    if tool == "finance" and action == "initiate_payment":
        payreq_id = enriched_args.get("payment_request_id") or f"payreq_{uuid.uuid4().hex[:8]}"
        enriched_args["payment_request_id"] = payreq_id
        conn.execute(
            "INSERT OR REPLACE INTO payment_requests VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                payreq_id,
                organisation_id,
                employee_id,
                str(enriched_args.get("recipient_id", "rec_abc")),
                str(enriched_args.get("recipient_name", "ABC Suppliers Ltd")),
                float(enriched_args.get("amount", 0.0)),
                str(enriched_args.get("currency", "USD")),
                str(enriched_args.get("reference", "INV-ABC-2026-884")),
                enriched_args.get("invoice_id"),
                approval_id,
                "Awaiting Approval",
                None,
                now,
                now,
            ),
        )

    binding_hash = compute_action_binding_hash(organisation_id, employee_id, tool, action, enriched_args)
    conn.execute(
        """
        INSERT INTO approval_requests (
            approval_id, organisation_id, request_id, employee_id, agent_id,
            task_id, task_objective, tool, action, arguments_json,
            action_binding_hash, eligible_roles_json, reason, risk_level,
            status, executed, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 0, ?)
        """,
        (
            approval_id,
            organisation_id,
            request_id,
            employee_id,
            agent_id,
            task_id,
            task_objective,
            tool,
            action,
            json.dumps(enriched_args, sort_keys=True),
            binding_hash,
            json.dumps(eligible_roles),
            reason,
            risk_level,
            now,
        ),
    )
    conn.commit()
    return approval_id, binding_hash
