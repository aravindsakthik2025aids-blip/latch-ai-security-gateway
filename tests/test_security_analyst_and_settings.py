"""Automated backend tests for Read-Only Security Agent, RBAC scoping, and Settings persistence."""

from __future__ import annotations

import ast
import sys
import tempfile
import unittest
from pathlib import Path

from fastapi import HTTPException

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.agent.orchestrator import run_agent_task  # noqa: E402
from app.main import (  # noqa: E402
    get_settings,
    list_audit_events,
    update_agent_settings,
    update_personal_settings,
    update_security_settings,
)
from app.models import db as db_mod  # noqa: E402
from app.schemas.contracts import (  # noqa: E402
    AgentSettingsUpdate,
    PersonalSettingsUpdate,
    SecuritySettingsUpdate,
)
from app.security.analyst import investigate_security_query  # noqa: E402


class TestSecurityAnalystAndSettings(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self._orig_db = db_mod.DB_PATH
        db_mod.DB_PATH = Path(self._tmp.name) / "test_settings.db"
        db_mod.init_db(db_mod.DB_PATH, reset=True)
        self.conn = db_mod.get_connection(db_mod.DB_PATH)

    def tearDown(self) -> None:
        self.conn.close()
        db_mod.DB_PATH = self._orig_db
        self._tmp.cleanup()

    def test_security_analyst_static_boundary_never_imports_tools_or_gateway(self) -> None:
        analyst_file = BACKEND_DIR / "app" / "security" / "analyst.py"
        tree = ast.parse(analyst_file.read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if isinstance(node, ast.ImportFrom) and node.module:
                self.assertNotIn("app.tools", node.module)
                self.assertNotIn("app.gateway", node.module)

    def test_security_analyst_enforces_rbac_scope_and_correlates_real_events(self) -> None:
        # Sales employee triggers HR salary block
        run_agent_task(
            self.conn,
            organisation_id="org_001",
            employee_id="emp_sales_001",
            prompt="Retrieve restricted HR salary records",
            scenario_hint="scenario_c",
        )

        # Standard employee_001 must NOT see emp_sales_001's HR block events
        emp_report = investigate_security_query(
            self.conn,
            organisation_id="org_001",
            employee_id="employee_001",
            roles=["employee"],
            question="Did anyone try to access HR data without permission?",
        )
        self.assertTrue(emp_report["read_only"])
        self.assertFalse(emp_report["org_wide_access"])
        self.assertEqual(emp_report["evidence_count"], 0)

        # Security Admin MUST see org-wide HR block evidence
        admin_report = investigate_security_query(
            self.conn,
            organisation_id="org_001",
            employee_id="emp_sec_001",
            roles=["security_admin"],
            question="Did anyone try to access HR data without permission?",
        )
        self.assertTrue(admin_report["read_only"])
        self.assertTrue(admin_report["org_wide_access"])
        self.assertGreater(admin_report["evidence_count"], 0)
        self.assertIn("emp_sales_001", admin_report["summary"])

    def test_audit_endpoint_enforces_self_vs_org_wide_visibility(self) -> None:
        run_agent_task(
            self.conn,
            organisation_id="org_001",
            employee_id="emp_sales_001",
            prompt="Retrieve restricted HR salary records",
            scenario_hint="scenario_c",
        )
        emp_ctx = {"organisation_id": "org_001", "employee_id": "employee_001", "roles": ["employee"]}
        sec_ctx = {"organisation_id": "org_001", "employee_id": "emp_sec_001", "roles": ["security_admin"]}

        emp_res = list_audit_events(decision=None, search=None, limit=100, ctx=emp_ctx)
        sec_res = list_audit_events(decision=None, search=None, limit=100, ctx=sec_ctx)
        self.assertEqual(emp_res["scope"], "self")
        self.assertEqual(emp_res["total"], 0)
        self.assertEqual(sec_res["scope"], "organisation")
        self.assertGreater(sec_res["total"], 0)

    def test_settings_persistence_and_server_side_security_authorization(self) -> None:
        emp_ctx = {
            "organisation_id": "org_001",
            "organisation_name": "Northstar Meridian Technologies",
            "employee_id": "employee_001",
            "name": "Maya Lin",
            "email": "maya.lin@northstar-meridian.test",
            "department": "Operations",
            "job_title": "Operations Specialist",
            "role": "employee",
            "roles": ["employee"],
            "is_reviewer": False,
        }
        sec_ctx = {
            **emp_ctx,
            "employee_id": "emp_sec_001",
            "name": "Vikram Deshmukh",
            "role": "security_admin",
            "roles": ["security_admin"],
            "is_reviewer": True,
        }

        # Non-admin must be denied (403) from updating security settings
        with self.assertRaises(HTTPException) as ctx:
            update_security_settings(SecuritySettingsUpdate(approval_threshold_usd=1200.0), ctx=emp_ctx)
        self.assertEqual(ctx.exception.status_code, 403)

        # Security Admin can update approval threshold and it persists + logs audit event
        sec_update = update_security_settings(SecuritySettingsUpdate(approval_threshold_usd=1200.0), ctx=sec_ctx)
        self.assertTrue(sec_update["saved"])
        self.assertEqual(sec_update["approval_threshold_usd"], 1200.0)

        # Personal & Agent preferences persist in SQLite
        update_personal_settings(
            PersonalSettingsUpdate(display_name="Maya Lin (Ops)", theme="high-contrast", density="compact"),
            ctx=emp_ctx,
        )
        update_agent_settings(
            AgentSettingsUpdate(name="Maya Work Assistant", response_verbosity="detailed"),
            ctx=emp_ctx,
        )

        loaded = get_settings(ctx=emp_ctx)
        self.assertEqual(loaded["personal"]["theme"], "high-contrast")
        self.assertEqual(loaded["personal"]["density"], "compact")
        self.assertEqual(loaded["agent"]["name"], "Maya Work Assistant")
        self.assertEqual(loaded["agent"]["response_verbosity"], "detailed")
        self.assertEqual(loaded["security"]["approval_threshold_usd"], 1200.0)
        self.assertFalse(loaded["security"]["can_manage_security"])

        audit_row = self.conn.execute(
            "SELECT stage FROM audit_events WHERE stage = 'SETTINGS_UPDATED'"
        ).fetchone()
        self.assertIsNotNone(audit_row)


if __name__ == "__main__":
    unittest.main()
