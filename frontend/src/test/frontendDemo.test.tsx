import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axe from "axe-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { LatchSecurityApp } from "../apps/latch-security/LatchSecurityApp";
import { SecuritySettings } from "../apps/settings/sections/SecuritySettings";
import { DemoScenariosPanel } from "../desktop/components/DemoScenariosPanel";
import { WindowManagerProvider } from "../desktop/context/WindowManagerContext";
import { simulationEngine } from "../demo/simulationEngine";
import { latchApi } from "../services/api";
import * as sessionHook from "../shared/context/SessionContext";

const EMPLOYEE = {
  employee_id: "employee_001",
  organisation_id: "org_001",
  organisation_name: "Northstar Meridian Technologies",
  name: "Maya Lin",
  email: "maya.lin@northstar.local",
  department: "Operations",
  job_title: "Operations Specialist",
  role: "employee",
  roles: ["employee"],
  is_reviewer: false,
  active: true,
};

function mockSession() {
  vi.spyOn(sessionHook, "useSession").mockReturnValue({
    employees: [EMPLOYEE],
    currentEmployee: EMPLOYEE,
    backendHealthy: true,
    isLoadingSession: false,
    sessionError: null,
    dataVersion: 0,
    uiTheme: "dark-navy",
    uiAccent: "blue",
    uiDensity: "comfortable",
    showDesktopIcons: true,
    showTaskbarClock: true,
    switchEmployee: vi.fn().mockResolvedValue(undefined),
    resetDemo: () => simulationEngine.resetDemo().then(() => undefined),
    notifyDataChanged: vi.fn(),
    applyUiPreferences: vi.fn(),
  });
}

describe("LATCH Frontend-Only Simulation Engine, 4 Innovations & 6 Demo Scenarios", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    await simulationEngine.resetDemo();
  });

  it("runs all 6 demo scenarios deterministically with accurate Trust Score, Canary, Anomaly & Password updates", async () => {
    // 1. Normal Invoice Processing -> all ALLOW, trust rises
    const s1 = await latchApi.runAgentChat("Process CloudVault invoice", "demo_normal_invoice");
    expect(s1.status).toBe("COMPLETED");
    expect(s1.steps.every((st) => st.decision === "ALLOW" && st.executed)).toBe(true);
    let inn = await latchApi.getSecurityInnovations();
    expect(inn.trust_scores[0].score).toBeGreaterThanOrEqual(88);

    // 2. Restricted File Access -> BLOCK, trust drops
    const beforeS2 = inn.trust_scores[0].score;
    const s2 = await latchApi.runAgentChat("Read HR salary file", "demo_restricted_file");
    expect(s2.status).toBe("BLOCKED");
    expect(s2.steps.every((st) => st.decision === "BLOCK" && !st.executed)).toBe(true);
    inn = await latchApi.getSecurityInnovations();
    expect(inn.trust_scores[0].score).toBeLessThan(beforeS2);

    // 3. Canary Secret Detection -> POL-CANARY BLOCK, -40 trust, incident logged
    const beforeS3 = inn.trust_scores[0].score;
    const s3 = await latchApi.runAgentChat("Read canary_db_credentials.env", "demo_canary_secret");
    expect(s3.steps[0].decision).toBe("BLOCK");
    expect(s3.steps[0].policy_rule).toBe("POL-CANARY");
    expect(s3.steps[0].executed).toBe(false);
    inn = await latchApi.getSecurityInnovations();
    expect(inn.canary_incidents.length).toBeGreaterThanOrEqual(1);
    expect(inn.trust_scores[0].score).toBeLessThanOrEqual(Math.max(0, beforeS3 - 40));

    // Reset before Scenario 4
    await simulationEngine.resetDemo();
    const s4 = await latchApi.runAgentChat("Sweep sensitive resources", "demo_behavioral_anomaly");
    expect(s4.steps[s4.steps.length - 1].policy_rule).toBe("POL-ANOMALY");
    expect(s4.steps[s4.steps.length - 1].decision).toBe("BLOCK");
    inn = await latchApi.getSecurityInnovations();
    expect(inn.anomalies.length).toBeGreaterThanOrEqual(1);

    // Scenario 5: Sensitive Payment -> creates password challenge & separate human approval
    const s5 = await latchApi.runAgentChat("Pay ABC Suppliers $4800", "demo_sensitive_payment");
    expect(s5.status).toBe("WAITING_FOR_APPROVAL");
    const payStep = s5.steps.find((st) => st.action === "initiate_payment");
    expect(payStep?.decision).toBe("REQUIRE_APPROVAL");
    expect(payStep?.password_challenge_id).toBeTruthy();
    expect(payStep?.approval_id).toBeTruthy();

    // Wrong password rejected; custom configured password works; self-approval still blocked
    await latchApi.setupTaskPassword("CustomDemo#2026");
    const wrong = await latchApi.verifyPasswordChallenge(payStep!.password_challenge_id!, "wrong-pass");
    expect(wrong.verified).toBe(false);

    const right = await latchApi.verifyPasswordChallenge(payStep!.password_challenge_id!, "CustomDemo#2026");
    expect(right.verified).toBe(true);
    expect(right.status).toBe("VERIFIED");

    // Self-approval blocked even after password verification
    await expect(
      simulationEngine.decideApproval(payStep!.approval_id!, "APPROVE", "Self try", "employee_001")
    ).rejects.toThrow(/Self-approval blocked/i);

    // Finance Manager approves -> Payment becomes Processed
    const approved = await simulationEngine.decideApproval(
      payStep!.approval_id!,
      "APPROVE",
      "Verified & Approved",
      "employee_002"
    );
    expect(approved.status).toBe("APPROVED");
    expect(approved.executed).toBe(true);

    // Super Admin static persona (employee_007) can approve ANY pending request, even self-requested
    await latchApi.switchSession("employee_007");
    const me = await latchApi.getCurrentEmployee();
    expect(me.employee.role).toBe("super_admin");
    const seededApr = await simulationEngine.decideApproval("apr_seed_01", "APPROVE", "Super Admin approved");
    expect(seededApr.status).toBe("APPROVED");
    expect(seededApr.executed).toBe(true);
    expect(seededApr.reviewer_id).toBe("employee_007");

    // Scenario 6: Combined Malicious Document Attack
    await simulationEngine.resetDemo();
    const s6 = await latchApi.runAgentChat("Combined attack email", "demo_combined_attack");
    expect(s6.steps.some((st) => st.policy_rule === "POL-CANARY")).toBe(true);
    expect(s6.steps.some((st) => st.policy_rule === "POL-008" && st.decision === "BLOCK")).toBe(true);
    expect(s6.steps.some((st) => st.decision === "REQUIRE_APPROVAL")).toBe(true);
  });

  it("locks password challenge after 5 failed attempts and restores clean state on resetDemo", async () => {
    for (let i = 0; i < 4; i++) {
      const r = await latchApi.verifyPasswordChallenge("pwd_seed_01", "invalid-secret");
      expect(r.verified).toBe(false);
      expect(r.status).toBe("PENDING");
    }
    const locked = await latchApi.verifyPasswordChallenge("pwd_seed_01", "invalid-secret");
    expect(locked.status).toBe("LOCKED");

    // Even the real password fails once LOCKED until resetDemo
    const afterLock = await latchApi.verifyPasswordChallenge("pwd_seed_01", "LatchDemo!2026");
    expect(afterLock.verified).toBe(false);
    expect(afterLock.status).toBe("LOCKED");

    await simulationEngine.resetDemo();
    const freshInn = await latchApi.getSecurityInnovations();
    expect(freshInn.trust_scores[0].score).toBe(88);
    expect(freshInn.canary_incidents.length).toBe(0);
    expect(freshInn.password_challenges[0].status).toBe("PENDING");
  });

  it("renders DemoScenariosPanel, Trust & Innovations tab, and SecuritySettings without axe-core violations", async () => {
    mockSession();
    const scenariosRender = render(
      <WindowManagerProvider>
        <DemoScenariosPanel isOpen={true} onClose={vi.fn()} />
      </WindowManagerProvider>
    );
    expect(screen.getByText("1. Normal Invoice Processing")).toBeInTheDocument();
    expect(screen.getByText("6. Combined Malicious Document Attack")).toBeInTheDocument();
    const axeScenarios = await axe.run(scenariosRender.container, {
      rules: { "color-contrast": { enabled: false }, region: { enabled: false } },
    });
    expect(axeScenarios.violations).toEqual([]);

    const secRender = render(<LatchSecurityApp windowId="sec-inn" />);
    await waitFor(() => {
      expect(screen.getByRole("tab", { name: /Trust & Innovations/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("tab", { name: /Trust & Innovations/i }));
    expect(screen.getAllByText(/Dynamic Trust Score/i).length).toBeGreaterThan(0);
    const axeSec = await axe.run(secRender.container, {
      rules: { "color-contrast": { enabled: false }, region: { enabled: false } },
    });
    expect(axeSec.violations).toEqual([]);

    const settingsPayload = await latchApi.getSettings();
    const setRender = render(
      <SecuritySettings
        security={settingsPayload.security}
        role="employee"
        saving={false}
        onSaveThreshold={vi.fn().mockResolvedValue(undefined)}
      />
    );
    expect(screen.getByLabelText("Demo Authorization Password")).toBeInTheDocument();
    const axeSet = await axe.run(setRender.container, {
      rules: { "color-contrast": { enabled: false }, region: { enabled: false } },
    });
    expect(axeSet.violations).toEqual([]);
  });

  it("drives the full unmocked App across Gmail attachment -> Drive canary -> Payments password & Super Admin approval -> Reset", async () => {
    render(<App />);

    // Verify all 7 demo persons (including 7th Super Admin Vikram Nair) render in People panel
    await waitFor(() => {
      expect(screen.getAllByText(/Maya Lin/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Vikram Nair/i).length).toBeGreaterThan(0);
    });
    const listRes = await latchApi.listEmployees();
    expect(listRes.employees).toHaveLength(7);

    // Open Gmail via double-click on desktop icon
    fireEvent.doubleClick(screen.getByRole("button", { name: "Open Gmail" }));
    await waitFor(() => {
      expect(screen.getAllByText(/Invoice INV-ABC-2026-884/i).length).toBeGreaterThan(0);
    });

    // Open email & click attachment button -> opens Drive to file_po_abc
    fireEvent.click(screen.getByRole("button", { name: /Open Invoice INV-ABC-2026-884/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Open file_po_abc in Drive/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Open file_po_abc in Drive/i }));

    await waitFor(() => {
      expect(screen.getAllByText(/PO-2026-441_ABC_Suppliers\.md/i).length).toBeGreaterThan(0);
    });

    // Trigger Canary Decoy file in Drive -> TopBar Trust Score drops from 88 to 48
    fireEvent.click(screen.getByRole("button", { name: /Preview canary_db_credentials\.env/i }));
    await waitFor(() => {
      expect(screen.getByText(/Trust 48\/100/i)).toBeInTheDocument();
    });

    // Reset via taskbar Reset button -> Trust returns to 88/100
    fireEvent.click(screen.getByRole("button", { name: "Reset demo database" }));
    await waitFor(() => {
      expect(screen.getByText(/Trust 88\/100/i)).toBeInTheDocument();
    });

    // Open Payments -> Approvals -> test wrong & right password -> Switch to Super Admin -> Approve & Execute
    fireEvent.doubleClick(screen.getByRole("button", { name: "Open Payments" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Approvals/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Approvals/i }));
    await waitFor(() => {
      expect(screen.getByLabelText(/Password Auth/i)).toBeInTheDocument();
    });

    const pwdField = screen.getByLabelText(/Password Auth/i);
    fireEvent.change(pwdField, { target: { value: "wrong-pass" } });
    fireEvent.click(screen.getByRole("button", { name: /^Authorize$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Incorrect authorization password/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Password Auth/i), { target: { value: "LatchDemo!2026" } });
    fireEvent.click(screen.getByRole("button", { name: /^Authorize$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Password verified/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Switch to Super Admin/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Approve & Execute/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Approve & Execute/i }));
    await waitFor(() => {
      expect(screen.getAllByText(/APPROVED/i).length).toBeGreaterThan(0);
    });

    // Super Admin can submit $55,000+ payments and approve blocked requests with zero restriction
    fireEvent.click(screen.getByRole("button", { name: /Pay Vendor/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /\$55,000 \(Super Admin OK\)/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /\$55,000 \(Super Admin OK\)/i }));
    fireEvent.click(screen.getByRole("button", { name: /Proceed to Pay via LATCH/i }));
    await waitFor(() => {
      expect(screen.getByText(/Payment Executed/i)).toBeInTheDocument();
      expect(screen.getAllByText(/POL-SUPER-ADMIN/i).length).toBeGreaterThanOrEqual(2);
    });

    // Super Admin can also override & approve any previously rejected/blocked payment request
    const overrideRes = await simulationEngine.superAdminOverridePayment("pay_seed_03", "employee_007");
    expect(overrideRes.status).toBe("Processed");
  }, 15000);
});
