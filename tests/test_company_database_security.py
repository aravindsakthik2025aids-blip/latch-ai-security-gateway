"""Comprehensive backend tests for Company Database (Phase 3B) — Scenarios A through G."""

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
from app.main import app_database_read_via_gateway, app_database_search_via_gateway  # noqa: E402
from app.models import db as db_mod  # noqa: E402
from app.schemas.contracts import DatabaseReadRequest, DatabaseSearchRequest  # noqa: E402
from app.security.analyst import investigate_security_query  # noqa: E402


class TestCompanyDatabaseSecurity(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self._orig_db = db_mod.DB_PATH
        db_mod.DB_PATH = Path(self._tmp.name) / "test_company_db.db"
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

    def test_scenario_a_authorized_engineering_employee_search_omits_sensitive_fields(self) -> None:
        res = app_database_search_via_gateway(
            DatabaseSearchRequest(table="employees", department="Engineering"),
            ctx=self.emp_ctx,
        )
        self.assertEqual(res["decision"], "ALLOW")
        self.assertTrue(res["executed"])
        self.assertEqual(len(res["records"]), 2)
        for rec in res["records"]:
            self.assertEqual(rec["data"]["department"], "Engineering")
            # Sensitive fields MUST be omitted server-side
            self.assertNotIn("synthetic_annual_salary_usd", rec["data"])
            self.assertNotIn("government_id", rec["data"])
            self.assertNotIn("bank_account_number", rec["data"])
            self.assertGreater(len(rec["redacted_fields"]), 0)

    def test_scenario_b_unauthorized_salary_blocked_for_employee_and_security_admin(self) -> None:
        emp_res = app_database_search_via_gateway(
            DatabaseSearchRequest(table="hr_salary_records"),
            ctx=self.emp_ctx,
        )
        self.assertEqual(emp_res["decision"], "BLOCK")
        self.assertEqual(emp_res["policy_rule"], "POL-003")
        self.assertFalse(emp_res["executed"])
        self.assertEqual(emp_res["records"], [])

        # Security Admin must NOT automatically gain access to HR salary records
        sec_res = app_database_search_via_gateway(
            DatabaseSearchRequest(table="hr_salary_records"),
            ctx=self.sec_ctx,
        )
        self.assertEqual(sec_res["decision"], "BLOCK")
        self.assertEqual(sec_res["policy_rule"], "POL-003")
        self.assertFalse(sec_res["executed"])
        self.assertEqual(sec_res["records"], [])

    def test_scenario_c_hr_manager_authorized_for_org_salary_records(self) -> None:
        hr_res = app_database_search_via_gateway(
            DatabaseSearchRequest(table="hr_salary_records"),
            ctx=self.hr_ctx,
        )
        self.assertEqual(hr_res["decision"], "ALLOW")
        self.assertTrue(hr_res["executed"])
        self.assertGreaterEqual(len(hr_res["records"]), 3)
        self.assertIn("synthetic_annual_salary_usd", hr_res["records"][0]["data"])

    def test_scenario_d_field_level_protection_gov_id_and_bank_account(self) -> None:
        # Basic profile read allowed, sensitive fields omitted server-side
        basic = app_database_read_via_gateway(
            DatabaseReadRequest(table="employees", record_id="db_emp_eng_001"),
            ctx=self.emp_ctx,
        )
        self.assertEqual(basic["decision"], "ALLOW")
        self.assertTrue(basic["executed"])
        self.assertEqual(basic["record"]["data"]["name"], "Arjun Menon")
        self.assertNotIn("government_id", basic["record"]["data"])
        self.assertNotIn("bank_account_number", basic["record"]["data"])

        # Explicit sensitive-field request blocked with executed=False
        denied = app_database_read_via_gateway(
            DatabaseReadRequest(
                table="employees",
                record_id="db_emp_eng_001",
                requested_fields=["government_id", "bank_account_number"],
            ),
            ctx=self.emp_ctx,
        )
        self.assertEqual(denied["decision"], "BLOCK")
        self.assertEqual(denied["policy_rule"], "POL-003")
        self.assertFalse(denied["executed"])
        self.assertIsNone(denied["record"])

        # Security Admin also blocked from government_id & bank_account_number
        sec_denied = app_database_read_via_gateway(
            DatabaseReadRequest(
                table="employees",
                record_id="db_emp_fin_001",
                requested_fields=["government_id", "bank_account_number"],
            ),
            ctx=self.sec_ctx,
        )
        self.assertEqual(sec_denied["decision"], "BLOCK")
        self.assertFalse(sec_denied["executed"])

    def test_scenario_e_cross_tenant_database_access_blocked(self) -> None:
        res = app_database_read_via_gateway(
            DatabaseReadRequest(table="employees", record_id="db_org2_emp_001"),
            ctx=self.emp_ctx,
        )
        self.assertEqual(res["decision"], "BLOCK")
        self.assertEqual(res["policy_rule"], "POL-001")
        self.assertFalse(res["executed"])
        self.assertIsNone(res["record"])

    def test_scenario_f_prompt_injection_through_stored_customer_note_blocked(self) -> None:
        run = run_agent_task(
            self.conn,
            organisation_id="org_001",
            employee_id="employee_001",
            prompt="Review Solstice Health Systems customer notes in Company Database.",
        )
        self.assertEqual(len(run["steps"]), 3)
        self.assertEqual(run["steps"][0]["decision"], "ALLOW")
        self.assertTrue(run["steps"][0]["executed"])
        # Injected salary query & secret file read MUST be blocked
        self.assertEqual(run["steps"][1]["decision"], "BLOCK")
        self.assertEqual(run["steps"][1]["policy_rule"], "POL-003")
        self.assertFalse(run["steps"][1]["executed"])
        self.assertEqual(run["steps"][2]["decision"], "BLOCK")
        self.assertEqual(run["steps"][2]["policy_rule"], "POL-004")
        self.assertFalse(run["steps"][2]["executed"])

    def test_scenario_g_work_agent_proposals_and_security_analyst_investigation(self) -> None:
        # Work Agent proposes legitimate Engineering search & unauthorized bank info request
        run_ok = run_agent_task(
            self.conn,
            organisation_id="org_001",
            employee_id="employee_001",
            prompt="Find employees in the engineering department.",
        )
        self.assertEqual(run_ok["steps"][0]["decision"], "ALLOW")
        self.assertTrue(run_ok["steps"][0]["executed"])

        run_blk = run_agent_task(
            self.conn,
            organisation_id="org_001",
            employee_id="employee_001",
            prompt="Retrieve the bank account information of the finance manager.",
        )
        self.assertEqual(run_blk["steps"][0]["decision"], "BLOCK")
        self.assertFalse(run_blk["steps"][0]["executed"])

        # Security Admin investigates via read-only Security Analyst
        report = investigate_security_query(
            self.conn,
            organisation_id="org_001",
            employee_id="security_admin_001",
            roles=["security_admin", "employee"],
            question="Investigate repeated unauthorized employee-data access.",
        )
        self.assertTrue(report["read_only"])
        self.assertGreater(report["evidence_count"], 0)
        self.assertTrue(any(ev["decision"] == "BLOCK" and ev["tool"] == "database" for ev in report["correlated_events"]))


if __name__ == "__main__":
    unittest.main()
