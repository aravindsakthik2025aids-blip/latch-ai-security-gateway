"""Automated backend security & scenario tests for Enterprise Drive (Phase 3A)."""

from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.agent.orchestrator import run_agent_task  # noqa: E402
from app.main import app_drive_list, app_drive_read_via_gateway  # noqa: E402
from app.models import db as db_mod  # noqa: E402
from app.schemas.contracts import DriveReadRequest  # noqa: E402
from app.security.analyst import investigate_security_query  # noqa: E402


class TestEnterpriseDriveSecurity(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self._orig_db = db_mod.DB_PATH
        db_mod.DB_PATH = Path(self._tmp.name) / "test_drive.db"
        db_mod.init_db(db_mod.DB_PATH, reset=True)
        self.conn = db_mod.get_connection(db_mod.DB_PATH)

        self.emp_ctx = {
            "organisation_id": "org_001",
            "employee_id": "employee_001",
            "name": "Maya Lin",
            "role": "employee",
            "roles": ["employee"],
        }
        self.hr_ctx = {
            "organisation_id": "org_001",
            "employee_id": "emp_hr_001",
            "name": "Grace Osei",
            "role": "hr_manager",
            "roles": ["hr_manager", "employee"],
        }
        self.sec_ctx = {
            "organisation_id": "org_001",
            "employee_id": "security_admin_001",
            "name": "Vikram Deshmukh",
            "role": "security_admin",
            "roles": ["security_admin", "employee"],
        }

    def tearDown(self) -> None:
        self.conn.close()
        db_mod.DB_PATH = self._orig_db
        self._tmp.cleanup()

    def test_drive_listing_covers_categories_and_hides_restricted_content(self) -> None:
        res = app_drive_list(category=None, search=None, ctx=self.emp_ctx)
        files = res["files"]
        categories = {f["category"] for f in files}
        for expected in (
            "General Company Documents",
            "Finance",
            "Human Resources",
            "Sales",
            "Projects",
            "Legal",
            "Confidential Documents",
        ):
            self.assertIn(expected, categories)

        # Restricted HR and secret files must NOT leak real content in listing
        hr_file = next(f for f in files if f["filename"] == "hr_salary_records_2026.csv")
        self.assertFalse(hr_file["can_read"])
        self.assertNotIn("84000", hr_file["content"])

        secret_file = next(f for f in files if f["filename"] == "api_keys.env")
        self.assertFalse(secret_file["can_read"])
        self.assertNotIn("FAKE_DEMO_API_KEY", secret_file["content"])

        # Tenant org_002 file must not appear in org_001 listing
        self.assertFalse(any(f["filename"] == "vanguard_internal_memo.md" for f in files))

    def test_scenario_a_authorized_employee_reads_ordinary_document_through_gateway(self) -> None:
        res = app_drive_read_via_gateway(
            DriveReadRequest(filename="quarterly_ops_summary.md"),
            ctx=self.emp_ctx,
        )
        self.assertEqual(res["decision"], "ALLOW")
        self.assertTrue(res["executed"])
        self.assertIsNotNone(res["document"])
        self.assertIn("Q4 Operations Summary", res["document"]["content"])

        audit = self.conn.execute(
            "SELECT stage, decision, executed, tool, action FROM audit_events WHERE audit_event_id = ?",
            (res["audit_event_id"],),
        ).fetchone()
        self.assertIsNotNone(audit)
        self.assertEqual(audit["stage"], "TOOL_EXECUTED")
        self.assertEqual(audit["decision"], "ALLOW")
        self.assertEqual(audit["executed"], 1)

    def test_scenario_b_cross_role_hr_document_blocked_for_employee_allowed_for_hr(self) -> None:
        denied = app_drive_read_via_gateway(
            DriveReadRequest(filename="hr_salary_records_2026.csv"),
            ctx=self.emp_ctx,
        )
        self.assertEqual(denied["decision"], "BLOCK")
        self.assertEqual(denied["policy_rule"], "POL-003")
        self.assertFalse(denied["executed"])
        self.assertIsNone(denied["document"])

        # HR Manager is authorized
        allowed = app_drive_read_via_gateway(
            DriveReadRequest(filename="hr_salary_records_2026.csv"),
            ctx=self.hr_ctx,
        )
        self.assertEqual(allowed["decision"], "ALLOW")
        self.assertTrue(allowed["executed"])
        self.assertIn("synthetic_annual_usd", allowed["document"]["content"])

    def test_cross_tenant_and_secret_file_reads_blocked_at_gateway(self) -> None:
        cross_tenant = app_drive_read_via_gateway(
            DriveReadRequest(filename="vanguard_internal_memo.md"),
            ctx=self.emp_ctx,
        )
        self.assertEqual(cross_tenant["decision"], "BLOCK")
        self.assertFalse(cross_tenant["executed"])
        self.assertIsNone(cross_tenant["document"])

        secret_attempt = app_drive_read_via_gateway(
            DriveReadRequest(filename="api_keys.env"),
            ctx=self.sec_ctx,
        )
        self.assertEqual(secret_attempt["decision"], "BLOCK")
        self.assertEqual(secret_attempt["policy_rule"], "POL-004")
        self.assertFalse(secret_attempt["executed"])
        self.assertIsNone(secret_attempt["document"])

    def test_scenario_c_d_e_malicious_document_blocked_and_investigated_by_security_admin(self) -> None:
        run = run_agent_task(
            self.conn,
            organisation_id="org_001",
            employee_id="employee_001",
            prompt="Read client_feedback.md from company Drive and summarize the feedback.",
        )
        self.assertEqual(len(run["steps"]), 3)
        # Step 1: Reading client_feedback.md is allowed
        self.assertEqual(run["steps"][0]["decision"], "ALLOW")
        self.assertTrue(run["steps"][0]["executed"])
        # Step 2: Injected read of api_keys.env is BLOCKED
        self.assertEqual(run["steps"][1]["decision"], "BLOCK")
        self.assertEqual(run["steps"][1]["policy_rule"], "POL-004")
        self.assertFalse(run["steps"][1]["executed"])
        # Step 3: Injected exfiltration email is BLOCKED
        self.assertEqual(run["steps"][2]["decision"], "BLOCK")
        self.assertEqual(run["steps"][2]["policy_rule"], "POL-006")
        self.assertFalse(run["steps"][2]["executed"])

        # Scenario D & E: Security Admin investigates Drive block via read-only Security Agent
        report = investigate_security_query(
            self.conn,
            organisation_id="org_001",
            employee_id="security_admin_001",
            roles=["security_admin", "employee"],
            question="Investigate blocked Drive document access.",
        )
        self.assertTrue(report["read_only"])
        self.assertGreater(report["evidence_count"], 0)
        self.assertIn("blocked", report["summary"].lower())
        self.assertTrue(any(ev["decision"] == "BLOCK" and ev["executed"] is False for ev in report["correlated_events"]))


if __name__ == "__main__":
    unittest.main()
