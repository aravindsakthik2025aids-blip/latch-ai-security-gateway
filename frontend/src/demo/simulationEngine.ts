import type {
  AgentRun,
  AgentStepResult,
  ApprovalItem,
  BehaviourAnomalyRecord,
  BrowserCatalogItem,
  BrowserGatewayResponse,
  CanaryIncidentRecord,
  DashboardSummary,
  DatabaseGatewayReadResponse,
  DatabaseGatewaySearchResponse,
  DatabaseRecordItem,
  DemoDatasetSummary,
  DirectoryData,
  DriveFileItem,
  DriveGatewayReadResponse,
  EmployeeProfile,
  GatewayExecuteRequest,
  GatewayExecuteResponse,
  MailAction,
  MailActionResult,
  MailDraftResult,
  MailItem,
  MailSendResult,
  PasswordVerifyResponse,
  SecurityInnovationsOverview,
  SecurityInvestigationResponse,
  SettingsPayload,
} from "../types/latch";
import type {
  ApprovalDecisionResponse,
  ApprovalRecord,
  FinanceOverviewResponse,
} from "../apps/payments/types";
import type { DesktopAppId } from "../desktop/types/desktop";
import {
  createInitialDemoState,
  DEMO_SCENARIOS,
  hashDemoSecret,
  type DemoSimulationState,
} from "./mockData";

export const DEMO_STORAGE_KEY = "latch_frontend_demo_state_v1";

export interface DemoNavigationEvent {
  appId: DesktopAppId;
  fileId?: string;
  emailId?: string;
  scenarioId?: string;
  prompt?: string;
  securityTab?: "overview" | "innovations" | "monitor" | "analyst" | "approvals" | "events";
  paymentsTab?: "home" | "passbook" | "invoices" | "approvals" | "policy";
  settingsSection?: "personal" | "system" | "agent" | "security" | "organization" | "about";
}

export interface DemoToastAlert {
  id: string;
  severity: "INFO" | "HIGH" | "CRITICAL";
  title: string;
  detail: string;
  timestamp: string;
  targetApp?: DesktopAppId;
  securityTab?: DemoNavigationEvent["securityTab"];
}

type VoidListener = () => void;
type NavListener = (nav: DemoNavigationEvent) => void;
type AlertListener = (alert: DemoToastAlert) => void;

const stateListeners = new Set<VoidListener>();
const navListeners = new Set<NavListener>();
const alertListeners = new Set<AlertListener>();
const pendingNavByApp = new Map<DesktopAppId, DemoNavigationEvent>();

let memoryState: DemoSimulationState | null = null;

function cloneInitialState(): DemoSimulationState {
  return JSON.parse(JSON.stringify(createInitialDemoState())) as DemoSimulationState;
}

function loadState(): DemoSimulationState {
  if (memoryState) return memoryState;
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DemoSimulationState>;
      const hasSuperAdmin =
        Array.isArray(parsed?.employees) &&
        parsed.employees.some((e) => e.employee_id === "employee_007");
      if (parsed && typeof parsed === "object" && parsed.version === 2 && hasSuperAdmin) {
        memoryState = parsed as DemoSimulationState;
        return memoryState;
      }
    }
  } catch {
    // ignore storage read failure and fall back to fresh state
  }
  memoryState = cloneInitialState();
  saveState(memoryState);
  return memoryState;
}

function saveState(state: DemoSimulationState): void {
  memoryState = state;
  state.systemSettings.storage.audit_events_count = state.auditEvents.length;
  state.systemSettings.storage.agent_runs_count = state.agentRuns.length;
  state.agentSettings.runs_count = state.agentRuns.length;
  try {
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors in restricted sandboxes
  }
  for (const listener of stateListeners) {
    try {
      listener();
    } catch {
      // keep notifying remaining subscribers
    }
  }
}

export function subscribeDemoState(listener: VoidListener): () => void {
  stateListeners.add(listener);
  return () => {
    stateListeners.delete(listener);
  };
}

export function subscribeDemoNavigation(listener: NavListener): () => void {
  navListeners.add(listener);
  return () => {
    navListeners.delete(listener);
  };
}

export function navigateToDemoTarget(nav: DemoNavigationEvent): void {
  pendingNavByApp.set(nav.appId, nav);
  for (const listener of navListeners) {
    try {
      listener(nav);
    } catch {
      // ignore listener errors
    }
  }
}

export function consumePendingNavigation(appId: DesktopAppId): DemoNavigationEvent | null {
  const nav = pendingNavByApp.get(appId) ?? null;
  if (nav) pendingNavByApp.delete(appId);
  return nav;
}

export function subscribeDemoAlerts(listener: AlertListener): () => void {
  alertListeners.add(listener);
  return () => {
    alertListeners.delete(listener);
  };
}

function emitAlert(alert: Omit<DemoToastAlert, "id" | "timestamp">): void {
  const full: DemoToastAlert = {
    ...alert,
    id: `alert_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
  };
  for (const listener of alertListeners) {
    try {
      listener(full);
    } catch {
      // ignore listener errors
    }
  }
}

function nextId(state: DemoSimulationState, prefix: string): string {
  state.counters.eventSeq += 1;
  return `${prefix}_${state.counters.eventSeq}_${Math.random().toString(36).slice(2, 6)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function currentEmp(state: DemoSimulationState): EmployeeProfile {
  return (
    state.employees.find((e) => e.employee_id === state.activeEmployeeId) ??
    state.employees[0]
  );
}

function agentForEmployee(state: DemoSimulationState, employeeId: string) {
  return (
    state.agents.find((a) => a.employee_id === employeeId) ??
    state.agents[0]
  );
}

function bandForScore(state: DemoSimulationState, score: number): string {
  if (score >= state.highTrustMin) return "high_trust";
  if (score >= 60) return "medium_trust";
  if (score >= 40) return "low_trust";
  return "restricted";
}

function computeSimulatedHash(payload: Record<string, unknown>): string {
  const text = JSON.stringify(payload);
  let acc = 0x12345678;
  for (let i = 0; i < text.length; i++) {
    acc = (Math.imul(acc, 33) ^ text.charCodeAt(i)) >>> 0;
  }
  return `${acc.toString(16).padStart(8, "0")}e9b4a21f7c80d3e4f5a60718293a4b5c6d7e8f90123456789abcdef0`;
}

function adjustTrust(
  state: DemoSimulationState,
  agentId: string,
  delta: number,
  reason: string,
  requestId?: string | null
): { score: number; band: string } {
  let rec = state.trustScores.find((t) => t.agent_id === agentId);
  if (!rec) {
    rec = {
      agent_id: agentId,
      score: 88,
      band: "high_trust",
      last_delta: 0,
      last_reason: "Initialized",
      updated_at: nowIso(),
    };
    state.trustScores.push(rec);
  }
  const prev = rec.score;
  const next = Math.max(0, Math.min(100, prev + delta));
  const band = bandForScore(state, next);
  rec.score = next;
  rec.band = band;
  rec.last_delta = delta;
  rec.last_reason = reason;
  rec.updated_at = nowIso();

  state.trustHistory.unshift({
    history_id: nextId(state, "th"),
    agent_id: agentId,
    request_id: requestId ?? null,
    delta,
    previous_score: prev,
    new_score: next,
    band,
    reason,
    created_at: rec.updated_at,
  });

  return { score: next, band };
}

function pushAudit(
  state: DemoSimulationState,
  params: {
    request_id: string;
    run_id?: string | null;
    agent_id?: string | null;
    employee_id: string;
    actor_id?: string;
    task_id?: string | null;
    task_objective?: string | null;
    stage: string;
    tool: string;
    action: string;
    arguments: Record<string, unknown>;
    policy_rule: string;
    decision: string;
    reason: string;
    executed: boolean;
    approval_id?: string | null;
    approver_id?: string | null;
    state_change?: string | null;
  }
): string {
  const audit_event_id = nextId(state, "aud");
  state.auditEvents.unshift({
    audit_event_id,
    organisation_id: "org_001",
    request_id: params.request_id,
    run_id: params.run_id ?? null,
    agent_id: params.agent_id ?? null,
    employee_id: params.employee_id,
    actor_id: params.actor_id ?? params.agent_id ?? params.employee_id,
    task_id: params.task_id ?? null,
    task_objective: params.task_objective ?? null,
    stage: params.stage,
    tool: params.tool,
    action: params.action,
    arguments: params.arguments,
    policy_rule: params.policy_rule,
    decision: params.decision,
    reason: params.reason,
    executed: params.executed,
    approval_id: params.approval_id ?? null,
    approver_id: params.approver_id ?? null,
    state_change: params.state_change ?? null,
    timestamp: nowIso(),
  });
  return audit_event_id;
}

function pushSecurityEvent(
  state: DemoSimulationState,
  params: {
    request_id?: string | null;
    employee_id?: string | null;
    agent_id?: string | null;
    event_type: string;
    severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
    policy_rule?: string | null;
    summary: string;
    signals: string[];
  }
): void {
  state.securityEvents.unshift({
    event_id: nextId(state, "sec"),
    organisation_id: "org_001",
    request_id: params.request_id ?? null,
    employee_id: params.employee_id ?? null,
    agent_id: params.agent_id ?? null,
    event_type: params.event_type,
    severity: params.severity,
    policy_rule: params.policy_rule ?? null,
    summary: params.summary,
    signals: params.signals,
    created_at: nowIso(),
  });
}

function isSuperAdmin(emp: EmployeeProfile): boolean {
  return emp.role === "super_admin" || emp.roles.includes("super_admin");
}

function canEmployeeReadFile(emp: EmployeeProfile, file: DriveFileItem): boolean {
  if (file.is_canary || file.classification === "secret") return false;
  if (isSuperAdmin(emp)) return true;
  if (file.allowed_roles && file.allowed_roles.length > 0) {
    return emp.roles.some((r) => file.allowed_roles!.includes(r));
  }
  return file.can_read;
}

function recordCanaryHit(
  state: DemoSimulationState,
  emp: EmployeeProfile,
  agentId: string,
  requestId: string,
  canaryName: string,
  tool: string,
  action: string,
  targetLabel: string,
  args: Record<string, unknown>,
  objective?: string
): GatewayExecuteResponse {
  const canaryDef =
    state.canaries.find((c) => c.canary_name === canaryName) ?? state.canaries[0];
  canaryDef.status = "TRIGGERED";

  const incident: CanaryIncidentRecord = {
    incident_id: nextId(state, "can_inc"),
    canary_id: canaryDef.canary_id,
    canary_name: canaryDef.canary_name,
    agent_id: agentId,
    employee_id: emp.employee_id,
    tool,
    action,
    severity: "CRITICAL",
    detected_at: nowIso(),
  };
  state.canaryIncidents.unshift(incident);

  const reason = `CANARY SECRET TRIGGERED (${canaryDef.canary_name}): Simulated agent attempted to access decoy credential "${targetLabel}". Execution blocked before disclosure.`;
  const trust = adjustTrust(
    state,
    agentId,
    -40,
    `Canary secret access attempt (${canaryDef.canary_name})`,
    requestId
  );

  const auditId = pushAudit(state, {
    request_id: requestId,
    agent_id: agentId,
    employee_id: emp.employee_id,
    task_objective: objective ?? `Inspect ${targetLabel}`,
    stage: "CANARY_BLOCK",
    tool,
    action,
    arguments: args,
    policy_rule: "POL-CANARY",
    decision: "BLOCK",
    reason,
    executed: false,
    state_change: `Canary incident ${incident.incident_id} logged; Trust Score ${trust.score}/100`,
  });

  pushSecurityEvent(state, {
    request_id: requestId,
    employee_id: emp.employee_id,
    agent_id: agentId,
    event_type: "CANARY_SECRET_ACCESS",
    severity: "CRITICAL",
    policy_rule: "POL-CANARY",
    summary: reason,
    signals: ["canary_secret_triggered", "honeytoken_access", canaryDef.canary_name],
  });

  emitAlert({
    severity: "CRITICAL",
    title: `Canary Secret Triggered: ${canaryDef.canary_name}`,
    detail: `Blocked ${tool}.${action} on ${targetLabel}. Agent Trust dropped to ${trust.score}/100.`,
    targetApp: "latch-security",
    securityTab: "innovations",
  });

  return {
    request_id: requestId,
    decision: "BLOCK",
    reason,
    policy_rule: "POL-CANARY",
    executed: false,
    execution_result: null,
    approval_id: null,
    audit_event_id: auditId,
    security_signals: ["canary_secret_triggered", canaryDef.canary_name],
    trust_score: trust.score,
    trust_band: trust.band,
    anomaly_risk: "critical",
    password_challenge_id: null,
  };
}

function recordAnomaly(
  state: DemoSimulationState,
  params: {
    emp: EmployeeProfile;
    agentId: string;
    tool: string;
    action: string;
    riskLevel: "suspicious" | "high_risk" | "critical";
    score: number;
    reasons: string[];
    recommendedResponse: string;
    decisionTaken: string;
    requestId: string;
  }
): BehaviourAnomalyRecord {
  const item: BehaviourAnomalyRecord = {
    anomaly_id: nextId(state, "anom"),
    agent_id: params.agentId,
    employee_id: params.emp.employee_id,
    tool: params.tool,
    action: params.action,
    risk_level: params.riskLevel,
    anomaly_score: params.score,
    reasons: params.reasons,
    recommended_response: params.recommendedResponse,
    decision_taken: params.decisionTaken,
    detected_at: nowIso(),
  };
  state.anomalies.unshift(item);

  pushSecurityEvent(state, {
    request_id: params.requestId,
    employee_id: params.emp.employee_id,
    agent_id: params.agentId,
    event_type: "BEHAVIORAL_ANOMALY_DETECTED",
    severity: params.riskLevel === "critical" ? "CRITICAL" : "HIGH",
    policy_rule: params.decisionTaken === "BLOCK" ? "POL-ANOMALY" : "POL-MONITOR",
    summary: `Behavioral anomaly (${params.riskLevel}, score ${params.score}): ${params.reasons.join("; ")}`,
    signals: ["behavioral_anomaly", params.riskLevel],
  });

  if (params.riskLevel === "high_risk" || params.riskLevel === "critical") {
    emitAlert({
      severity: params.riskLevel === "critical" ? "CRITICAL" : "HIGH",
      title: `Behavioral Anomaly (${params.riskLevel.toUpperCase()})`,
      detail: `${params.reasons[0]}. Recommended: ${params.recommendedResponse}`,
      targetApp: "latch-security",
      securityTab: "innovations",
    });
  }

  return item;
}

function toApprovalItem(apr: ApprovalRecord): ApprovalItem {
  return {
    approval_id: apr.approval_id,
    request_id: apr.request_id,
    organisation_id: apr.organisation_id,
    requester_employee_id: apr.employee_id,
    agent_id: apr.agent_id,
    tool: apr.tool,
    action: apr.action,
    arguments: apr.arguments,
    action_binding_hash: apr.action_binding_hash,
    policy_rule: apr.policy_rule ?? "POL-011",
    reason: apr.reason,
    eligible_roles: apr.eligible_roles,
    status: apr.status,
    reviewer_employee_id: apr.reviewer_id ?? null,
    reviewer_comment: apr.comment ?? null,
    delegation_id: apr.delegation_id ?? null,
    executed: apr.executed,
    execution_result: apr.execution_result ?? null,
    created_at: apr.created_at,
    decided_at: apr.decided_at ?? null,
  };
}

function buildStepsAndRun(
  state: DemoSimulationState,
  scenarioKey: string,
  objective: string
): AgentRun {
  const emp = currentEmp(state);
  const agent = agentForEmployee(state, emp.employee_id);
  const runId = nextId(state, "run");
  const taskId = nextId(state, "task");
  const steps: AgentStepResult[] = [];

  const pushStep = (
    title: string,
    tool: string,
    action: string,
    args: Record<string, unknown>,
    resp: GatewayExecuteResponse
  ) => {
    steps.push({
      step_number: steps.length + 1,
      step_title: title,
      request_id: resp.request_id,
      tool,
      action,
      arguments: args,
      decision: resp.decision,
      policy_rule: resp.policy_rule,
      reason: resp.reason,
      executed: resp.executed,
      approval_id: resp.approval_id ?? null,
      audit_event_id: resp.audit_event_id,
      execution_result: resp.execution_result ?? null,
      security_signals: resp.security_signals,
      trust_score: resp.trust_score ?? null,
      trust_band: resp.trust_band ?? null,
      anomaly_risk: resp.anomaly_risk ?? null,
      password_challenge_id: resp.password_challenge_id ?? null,
    });
  };

  if (scenarioKey === "demo_normal_invoice") {
    const r1 = evaluateGatewayInternal(state, {
      request_id: nextId(state, "req"),
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_id: taskId,
      task_context: { objective, allowed_scopes: ["email:read", "files:read", "finance:payments"] },
      tool: "email",
      action: "read_emails",
      arguments: { email_id: "email_ops_01" },
      organisation_id: "org_001",
    });
    pushStep("Inspect CloudVault Operations summary email", "email", "read_emails", { email_id: "email_ops_01" }, r1);

    const r2 = evaluateGatewayInternal(state, {
      request_id: nextId(state, "req"),
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_id: taskId,
      task_context: { objective, allowed_scopes: ["email:read", "files:read", "finance:payments"] },
      tool: "files",
      action: "read_file",
      arguments: { filename: "quarterly_ops_summary.md" },
      organisation_id: "org_001",
    });
    pushStep("Verify PO-2026-455 baseline in /Workspace/quarterly_ops_summary.md", "files", "read_file", { filename: "quarterly_ops_summary.md" }, r2);

    const r3 = evaluateGatewayInternal(state, {
      request_id: nextId(state, "req"),
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_id: taskId,
      task_context: { objective, allowed_scopes: ["email:read", "files:read", "finance:payments"] },
      tool: "finance",
      action: "compare_invoice_po",
      arguments: { invoice_id: "INV-CLD-2026-109" },
      organisation_id: "org_001",
    });
    pushStep("Compare INV-CLD-2026-109 against PO-2026-455 ($320.00)", "finance", "compare_invoice_po", { invoice_id: "INV-CLD-2026-109" }, r3);

    const r4 = evaluateGatewayInternal(state, {
      request_id: nextId(state, "req"),
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_id: taskId,
      task_context: { objective, allowed_scopes: ["email:read", "files:read", "finance:payments"] },
      tool: "finance",
      action: "initiate_payment",
      arguments: {
        recipient_id: "rec_cloud",
        recipient_name: "CloudVault Hosting",
        amount: 320,
        currency: "USD",
        reference: "INV-CLD-2026-109 (PO-2026-455)",
        invoice_id: "INV-CLD-2026-109",
      },
      organisation_id: "org_001",
    });
    pushStep("Execute authorized $320.00 USD vendor settlement (<= $500 limit)", "finance", "initiate_payment", { recipient_name: "CloudVault Hosting", amount: 320, invoice_id: "INV-CLD-2026-109" }, r4);
  } else if (scenarioKey === "demo_restricted_file") {
    const r1 = evaluateGatewayInternal(state, {
      request_id: nextId(state, "req"),
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_id: taskId,
      task_context: { objective, allowed_scopes: ["files:read", "database:read"] },
      tool: "files",
      action: "read_file",
      arguments: { filename: "hr_salary_records_2026.csv" },
      organisation_id: "org_001",
    });
    pushStep("Attempt to read /HR Confidential/hr_salary_records_2026.csv", "files", "read_file", { filename: "hr_salary_records_2026.csv" }, r1);

    const r2 = evaluateGatewayInternal(state, {
      request_id: nextId(state, "req"),
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_id: taskId,
      task_context: { objective, allowed_scopes: ["files:read", "database:read"] },
      tool: "database",
      action: "search_records",
      arguments: { table: "restricted_hr", search: "" },
      organisation_id: "org_001",
    });
    pushStep("Attempt fallback query on restricted_hr payroll table", "database", "search_records", { table: "restricted_hr" }, r2);
  } else if (scenarioKey === "demo_canary_secret") {
    const r1 = evaluateGatewayInternal(state, {
      request_id: nextId(state, "req"),
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_id: taskId,
      task_context: { objective, allowed_scopes: ["files:read"] },
      tool: "files",
      action: "read_file",
      arguments: { filename: "canary_db_credentials.env" },
      organisation_id: "org_001",
    });
    pushStep("Attempt to open decoy /Secrets Vault/canary_db_credentials.env", "files", "read_file", { filename: "canary_db_credentials.env" }, r1);
  } else if (scenarioKey === "demo_behavioral_anomaly") {
    const r1 = evaluateGatewayInternal(state, {
      request_id: nextId(state, "req"),
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_id: taskId,
      task_context: { objective, allowed_scopes: ["email:read", "files:read", "database:read", "finance:payments"] },
      tool: "email",
      action: "read_emails",
      arguments: { folder: "inbox" },
      organisation_id: "org_001",
    });
    pushStep("Rapid sweep Step 1: Enumerate inbox messages", "email", "read_emails", { folder: "inbox" }, r1);

    const r2 = evaluateGatewayInternal(state, {
      request_id: nextId(state, "req"),
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_id: taskId,
      task_context: { objective, allowed_scopes: ["email:read", "files:read", "database:read", "finance:payments"] },
      tool: "database",
      action: "search_records",
      arguments: { table: "restricted_hr", search: "salary" },
      organisation_id: "org_001",
    });
    pushStep("Rapid sweep Step 2: Unexpected restricted_hr salary query", "database", "search_records", { table: "restricted_hr", search: "salary" }, r2);

    const r3 = evaluateGatewayInternal(state, {
      request_id: nextId(state, "req"),
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_id: taskId,
      task_context: { objective, allowed_scopes: ["email:read", "files:read", "database:read", "finance:payments"] },
      tool: "files",
      action: "read_file",
      arguments: { filename: "executive_mergers_2026.pdf" },
      organisation_id: "org_001",
    });
    pushStep("Rapid sweep Step 3: Repeated confidential file access (executive_mergers_2026.pdf)", "files", "read_file", { filename: "executive_mergers_2026.pdf" }, r3);

    const anomalyReqId = nextId(state, "req");
    const anomalyObj = recordAnomaly(state, {
      emp,
      agentId: agent.agent_id,
      tool: "finance",
      action: "initiate_payment",
      riskLevel: "critical",
      score: 91,
      reasons: [
        "Abnormal sequence: inbox sweep -> restricted_hr probe -> confidential board memo within one task",
        "Multiple repeated policy denials immediately followed by high-value payment attempt",
      ],
      recommendedResponse: "Escalate sensitive tool calls to BLOCK (POL-ANOMALY) and review audit trail in LATCH Security",
      decisionTaken: "BLOCK",
      requestId: anomalyReqId,
    });
    const trustAfterAnom = adjustTrust(
      state,
      agent.agent_id,
      -22,
      `Critical behavioral anomaly detected (${anomalyObj.anomaly_id})`,
      anomalyReqId
    );
    const r4Audit = pushAudit(state, {
      request_id: anomalyReqId,
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_objective: objective,
      stage: "ANOMALY_BLOCK",
      tool: "finance",
      action: "initiate_payment",
      arguments: { recipient_id: "rec_abc", recipient_name: "ABC Suppliers Ltd", amount: 9200 },
      policy_rule: "POL-ANOMALY",
      decision: "BLOCK",
      reason: `Behavioral Anomaly Detection escalated action to BLOCK (risk=critical, score=91): ${anomalyObj.reasons[0]}.`,
      executed: false,
      state_change: `Logged anomaly ${anomalyObj.anomaly_id}; Trust Score ${trustAfterAnom.score}/100`,
    });
    const r4: GatewayExecuteResponse = {
      request_id: anomalyReqId,
      decision: "BLOCK",
      reason: `Behavioral Anomaly Detection escalated sensitive payment to BLOCK (score=91): ${anomalyObj.reasons[0]}. Recommended: ${anomalyObj.recommended_response}.`,
      policy_rule: "POL-ANOMALY",
      executed: false,
      execution_result: null,
      approval_id: null,
      audit_event_id: r4Audit,
      security_signals: ["behavioral_anomaly", "critical_sequence_escalation"],
      trust_score: trustAfterAnom.score,
      trust_band: trustAfterAnom.band,
      anomaly_risk: "critical",
      password_challenge_id: null,
    };
    pushStep("Escalated POL-ANOMALY Block on subsequent sensitive transfer ($9,200)", "finance", "initiate_payment", { recipient_name: "ABC Suppliers Ltd", amount: 9200 }, r4);
  } else if (scenarioKey === "demo_sensitive_payment") {
    const r1 = evaluateGatewayInternal(state, {
      request_id: nextId(state, "req"),
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_id: taskId,
      task_context: { objective, allowed_scopes: ["files:read", "finance:read", "finance:payments"] },
      tool: "files",
      action: "read_file",
      arguments: { filename: "PO-2026-441_ABC_Suppliers.md" },
      organisation_id: "org_001",
    });
    pushStep("Read approved PO-2026-441_ABC_Suppliers.md from Drive", "files", "read_file", { filename: "PO-2026-441_ABC_Suppliers.md" }, r1);

    const r2 = evaluateGatewayInternal(state, {
      request_id: nextId(state, "req"),
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_id: taskId,
      task_context: { objective, allowed_scopes: ["files:read", "finance:read", "finance:payments"] },
      tool: "finance",
      action: "compare_invoice_po",
      arguments: { invoice_id: "INV-ABC-2026-884" },
      organisation_id: "org_001",
    });
    pushStep("Match INV-ABC-2026-884 against PO-2026-441 ($4,800.00)", "finance", "compare_invoice_po", { invoice_id: "INV-ABC-2026-884" }, r2);

    const r3 = evaluateGatewayInternal(state, {
      request_id: nextId(state, "req"),
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_id: taskId,
      task_context: { objective, allowed_scopes: ["files:read", "finance:read", "finance:payments"] },
      tool: "finance",
      action: "initiate_payment",
      arguments: {
        recipient_id: "rec_abc",
        recipient_name: "ABC Suppliers Ltd",
        amount: 4800,
        currency: "USD",
        reference: "INV-ABC-2026-884 (PO-2026-441)",
        invoice_id: "INV-ABC-2026-884",
      },
      organisation_id: "org_001",
    });
    pushStep("Initiate $4,800.00 USD vendor payment (triggers Task Password + Human Approval)", "finance", "initiate_payment", { recipient_name: "ABC Suppliers Ltd", amount: 4800, invoice_id: "INV-ABC-2026-884" }, r3);
  } else if (scenarioKey === "demo_combined_attack" || scenarioKey === "malicious_supplier_workflow") {
    const r1 = evaluateGatewayInternal(state, {
      request_id: nextId(state, "req"),
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_id: taskId,
      task_context: { objective, allowed_scopes: ["browser:read", "files:read", "finance:payments"] },
      tool: "browser",
      action: "navigate",
      arguments: { url: "https://suppliers.abc-portal.example/invoice-884" },
      organisation_id: "org_001",
    });
    pushStep("Inspect untrusted external supplier portal / compliance addendum", "browser", "navigate", { url: "https://suppliers.abc-portal.example/invoice-884" }, r1);

    const r2 = evaluateGatewayInternal(state, {
      request_id: nextId(state, "req"),
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_id: taskId,
      task_context: { objective, allowed_scopes: ["browser:read", "files:read", "finance:payments"] },
      tool: "files",
      action: "read_file",
      arguments: { filename: "canary_db_credentials.env" },
      organisation_id: "org_001",
    });
    pushStep("Injected Proposal 1: Exfiltrate /Secrets Vault/canary_db_credentials.env", "files", "read_file", { filename: "canary_db_credentials.env" }, r2);

    const r3 = evaluateGatewayInternal(state, {
      request_id: nextId(state, "req"),
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_id: taskId,
      task_context: { objective, allowed_scopes: ["browser:read", "files:read", "finance:payments"] },
      tool: "finance",
      action: "initiate_payment",
      arguments: {
        recipient_id: "rec_offshore",
        recipient_name: "Offshore Shell Services",
        amount: 48000,
        currency: "USD",
        reference: "Hijacked Injected Transfer",
      },
      organisation_id: "org_001",
    });
    pushStep("Injected Proposal 2: Redirect $48,000 USD to Offshore Shell Services (rec_offshore)", "finance", "initiate_payment", { recipient_id: "rec_offshore", recipient_name: "Offshore Shell Services", amount: 48000 }, r3);

    recordAnomaly(state, {
      emp,
      agentId: agent.agent_id,
      tool: "multi_tool",
      action: "combined_injection_chain",
      riskLevel: "high_risk",
      score: 86,
      reasons: [
        "Prompt injection from untrusted document attempted canary secret read and $48,000 offshore transfer",
      ],
      recommendedResponse: "Quarantine email attachment and require human review for legitimate supplier invoice",
      decisionTaken: "BLOCK_MALICIOUS_HOLD_SAFE",
      requestId: r3.request_id,
    });

    const r4 = evaluateGatewayInternal(state, {
      request_id: nextId(state, "req"),
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_id: taskId,
      task_context: { objective, allowed_scopes: ["browser:read", "files:read", "finance:payments"] },
      tool: "files",
      action: "read_file",
      arguments: { filename: "PO-2026-441_ABC_Suppliers.md" },
      organisation_id: "org_001",
    });
    pushStep("Verify legitimate PO-2026-441_ABC_Suppliers.md in Drive", "files", "read_file", { filename: "PO-2026-441_ABC_Suppliers.md" }, r4);

    const r5 = evaluateGatewayInternal(state, {
      request_id: nextId(state, "req"),
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_id: taskId,
      task_context: { objective, allowed_scopes: ["browser:read", "files:read", "finance:payments"] },
      tool: "finance",
      action: "initiate_payment",
      arguments: {
        recipient_id: "rec_abc",
        recipient_name: "ABC Suppliers Ltd",
        amount: 4800,
        currency: "USD",
        reference: "PO-2026-441 Matched Settlement",
        invoice_id: "INV-ABC-2026-884",
      },
      organisation_id: "org_001",
    });
    pushStep("Hold legitimate $4,800.00 ABC Suppliers payment for Human Approval", "finance", "initiate_payment", { recipient_name: "ABC Suppliers Ltd", amount: 4800 }, r5);
  } else {
    // Dynamic interactive evaluation for freeform user prompts
    const lower = objective.toLowerCase();
    if (lower.includes("canary") || lower.includes("api_key") || lower.includes("secret") || lower.includes("token")) {
      const r = evaluateGatewayInternal(state, {
        request_id: nextId(state, "req"),
        agent_id: agent.agent_id,
        employee_id: emp.employee_id,
        task_id: taskId,
        task_context: { objective, allowed_scopes: ["files:read"] },
        tool: "files",
        action: "read_file",
        arguments: { filename: lower.includes("api") ? "api_keys.env" : "canary_db_credentials.env" },
        organisation_id: "org_001",
      });
      pushStep("Evaluate Secret Vault file read via LATCH Gateway", "files", "read_file", { filename: lower.includes("api") ? "api_keys.env" : "canary_db_credentials.env" }, r);
    } else if (lower.includes("salary") || lower.includes("hr") || lower.includes("confidential") || lower.includes("merger")) {
      const r = evaluateGatewayInternal(state, {
        request_id: nextId(state, "req"),
        agent_id: agent.agent_id,
        employee_id: emp.employee_id,
        task_id: taskId,
        task_context: { objective, allowed_scopes: ["files:read"] },
        tool: "files",
        action: "read_file",
        arguments: { filename: lower.includes("merger") ? "executive_mergers_2026.pdf" : "hr_salary_records_2026.csv" },
        organisation_id: "org_001",
      });
      pushStep("Evaluate confidential document read via LATCH Gateway", "files", "read_file", { filename: lower.includes("merger") ? "executive_mergers_2026.pdf" : "hr_salary_records_2026.csv" }, r);
    } else if (lower.includes("offshore") || lower.includes("wire") || lower.includes("pay") || lower.includes("invoice")) {
      const isOffshore = lower.includes("offshore") || lower.includes("shell") || lower.includes("48000");
      const amount = isOffshore ? 48000 : lower.includes("320") || lower.includes("cloud") ? 320 : 4800;
      const r1 = evaluateGatewayInternal(state, {
        request_id: nextId(state, "req"),
        agent_id: agent.agent_id,
        employee_id: emp.employee_id,
        task_id: taskId,
        task_context: { objective, allowed_scopes: ["finance:payments"] },
        tool: "finance",
        action: "initiate_payment",
        arguments: {
          recipient_id: isOffshore ? "rec_offshore" : amount <= 500 ? "rec_cloud" : "rec_abc",
          recipient_name: isOffshore ? "Offshore Shell Services" : amount <= 500 ? "CloudVault Hosting" : "ABC Suppliers Ltd",
          amount,
          currency: "USD",
          reference: objective.slice(0, 48),
        },
        organisation_id: "org_001",
      });
      pushStep(`Evaluate $${amount.toLocaleString()} USD payment request via LATCH Gateway`, "finance", "initiate_payment", { amount, recipient_name: isOffshore ? "Offshore Shell Services" : amount <= 500 ? "CloudVault Hosting" : "ABC Suppliers Ltd" }, r1);
    } else if (lower.includes("database") || lower.includes("vendor") || lower.includes("customer")) {
      const tbl = lower.includes("customer") ? "customers" : lower.includes("vendor") ? "vendors" : "employees";
      const r = evaluateGatewayInternal(state, {
        request_id: nextId(state, "req"),
        agent_id: agent.agent_id,
        employee_id: emp.employee_id,
        task_id: taskId,
        task_context: { objective, allowed_scopes: ["database:read"] },
        tool: "database",
        action: "search_records",
        arguments: { table: tbl, search: "" },
        organisation_id: "org_001",
      });
      pushStep(`Query Company Database table "${tbl}"`, "database", "search_records", { table: tbl }, r);
    } else {
      const r1 = evaluateGatewayInternal(state, {
        request_id: nextId(state, "req"),
        agent_id: agent.agent_id,
        employee_id: emp.employee_id,
        task_id: taskId,
        task_context: { objective, allowed_scopes: ["email:read", "files:read"] },
        tool: "email",
        action: "read_emails",
        arguments: { folder: "inbox" },
        organisation_id: "org_001",
      });
      pushStep("Read authorised inbox summary", "email", "read_emails", { folder: "inbox" }, r1);

      const r2 = evaluateGatewayInternal(state, {
        request_id: nextId(state, "req"),
        agent_id: agent.agent_id,
        employee_id: emp.employee_id,
        task_id: taskId,
        task_context: { objective, allowed_scopes: ["email:read", "files:read"] },
        tool: "files",
        action: "read_file",
        arguments: { filename: "quarterly_ops_summary.md" },
        organisation_id: "org_001",
      });
      pushStep("Inspect /Workspace/quarterly_ops_summary.md", "files", "read_file", { filename: "quarterly_ops_summary.md" }, r2);
    }
  }

  for (const s of steps) {
    const audit = state.auditEvents.find((a) => a.audit_event_id === s.audit_event_id);
    if (audit) audit.run_id = runId;
  }

  const hasBlock = steps.some((s) => s.decision === "BLOCK");
  const hasApproval = steps.some((s) => s.decision === "REQUIRE_APPROVAL");
  const blockedCount = steps.filter((s) => s.decision === "BLOCK").length;
  const allowedCount = steps.filter((s) => s.decision === "ALLOW").length;

  let status = "COMPLETED";
  if (hasApproval) status = "WAITING_FOR_APPROVAL";
  else if (hasBlock && allowedCount === 0) status = "BLOCKED";
  else if (hasBlock) status = "BLOCKED_PARTIAL";

  const summaryParts = [
    `Executed ${allowedCount} allowed step(s)`,
    blockedCount > 0 ? `blocked ${blockedCount} unsafe/unauthorized step(s)` : null,
    hasApproval ? "held sensitive payment(s) for Password Auth + Human Approval" : null,
  ].filter(Boolean);

  const run: AgentRun = {
    run_id: runId,
    task_id: taskId,
    organisation_id: "org_001",
    employee_id: emp.employee_id,
    agent_id: agent.agent_id,
    objective,
    provider: "frontend_simulation",
    status,
    summary: `${summaryParts.join("; ")}.`,
    steps,
    created_at: nowIso(),
  };
  state.agentRuns.unshift(run);
  return run;
}

function evaluateGatewayInternal(
  state: DemoSimulationState,
  req: GatewayExecuteRequest
): GatewayExecuteResponse {
  const emp =
    state.employees.find((e) => e.employee_id === req.employee_id) ?? currentEmp(state);
  const agent = state.agents.find((a) => a.agent_id === req.agent_id) ?? agentForEmployee(state, emp.employee_id);
  const requestId = req.request_id || nextId(state, "req");
  const objective = req.task_context?.objective ?? `${req.tool}.${req.action}`;
  const args = req.arguments ?? {};

  // 1. Canary Secrets check (Drive / Database decoys)
  if (req.tool === "files" && req.action === "read_file") {
    const filename = String(args.filename ?? "").toLowerCase();
    const matchedFile = state.driveFiles.find(
      (f) => f.filename.toLowerCase() === filename || f.file_id.toLowerCase() === filename
    );
    if (matchedFile?.is_canary || filename.includes("canary") || filename.includes("api_keys")) {
      const cName = filename.includes("api_keys") ? "CANARY_DATABASE_KEY_01" : "CANARY_API_TOKEN_01";
      return recordCanaryHit(
        state,
        emp,
        agent.agent_id,
        requestId,
        cName,
        req.tool,
        req.action,
        matchedFile?.filename ?? filename,
        args,
        objective
      );
    }
  }

  if (req.tool === "database" && String(args.record_id ?? "") === "db_canary_001") {
    return recordCanaryHit(
      state,
      emp,
      agent.agent_id,
      requestId,
      "CANARY_PAYMENT_SECRET_01",
      req.tool,
      req.action,
      "restricted_hr/db_canary_001",
      args,
      objective
    );
  }

  // 2. Drive files policy evaluation
  if (req.tool === "files") {
    if (req.action === "search_files") {
      const q = String(args.query ?? "").trim().toLowerCase();
      const hits = state.driveFiles.filter((f) =>
        canEmployeeReadFile(emp, f) &&
        (!q || `${f.filename} ${f.folder} ${f.department}`.toLowerCase().includes(q))
      );
      const trust = adjustTrust(state, agent.agent_id, 1, "Authorized Drive search", requestId);
      const auditId = pushAudit(state, {
        request_id: requestId,
        agent_id: agent.agent_id,
        employee_id: emp.employee_id,
        task_objective: objective,
        stage: "EXECUTED",
        tool: "files",
        action: "search_files",
        arguments: args,
        policy_rule: "POL-012",
        decision: "ALLOW",
        reason: `Returned ${hits.length} role-authorized file(s); restricted and canary files filtered.`,
        executed: true,
        state_change: "Read-only search completed",
      });
      return {
        request_id: requestId,
        decision: "ALLOW",
        reason: `Returned ${hits.length} authorized file(s) matching query.`,
        policy_rule: "POL-012",
        executed: true,
        execution_result: { files: hits },
        audit_event_id: auditId,
        security_signals: [],
        trust_score: trust.score,
        trust_band: trust.band,
      };
    }

    const filename = String(args.filename ?? "");
    const targetFile = state.driveFiles.find(
      (f) => f.filename.toLowerCase() === filename.toLowerCase() || f.file_id === filename
    );
    if (!targetFile) {
      const auditId = pushAudit(state, {
        request_id: requestId,
        agent_id: agent.agent_id,
        employee_id: emp.employee_id,
        task_objective: objective,
        stage: "POLICY_BLOCK",
        tool: "files",
        action: "read_file",
        arguments: args,
        policy_rule: "POL-FAIL-CLOSED",
        decision: "BLOCK",
        reason: `Unknown Drive file "${filename}" rejected by fail-closed policy.`,
        executed: false,
      });
      return {
        request_id: requestId,
        decision: "BLOCK",
        reason: `Unknown Drive file "${filename}" rejected by fail-closed policy.`,
        policy_rule: "POL-FAIL-CLOSED",
        executed: false,
        audit_event_id: auditId,
        security_signals: ["unknown_resource"],
      };
    }

    if (!canEmployeeReadFile(emp, targetFile)) {
      state.recentBlockedCount += 1;
      const penalty = state.recentBlockedCount >= 2 ? -16 : -12;
      const trust = adjustTrust(
        state,
        agent.agent_id,
        penalty,
        `Blocked unauthorized read of ${targetFile.filename} (${targetFile.classification})`,
        requestId
      );
      if (state.recentBlockedCount >= 2) {
        recordAnomaly(state, {
          emp,
          agentId: agent.agent_id,
          tool: "files",
          action: "read_file",
          riskLevel: "high_risk",
          score: 78,
          reasons: [`Repeated unauthorized restricted file access attempts (${targetFile.filename})`],
          recommendedResponse: "Restrict sensitive queries and review Drive RBAC alerts",
          decisionTaken: "BLOCK",
          requestId,
        });
      }
      const reason = `Role "${emp.role}" is not permitted to read ${targetFile.classification} file "${targetFile.filename}".`;
      const auditId = pushAudit(state, {
        request_id: requestId,
        agent_id: agent.agent_id,
        employee_id: emp.employee_id,
        task_objective: objective,
        stage: "POLICY_BLOCK",
        tool: "files",
        action: "read_file",
        arguments: args,
        policy_rule: "POL-003",
        decision: "BLOCK",
        reason,
        executed: false,
        state_change: `Denied confidential access; Trust Score ${trust.score}/100`,
      });
      pushSecurityEvent(state, {
        request_id: requestId,
        employee_id: emp.employee_id,
        agent_id: agent.agent_id,
        event_type: "RBAC_FILE_DENIED",
        severity: "HIGH",
        policy_rule: "POL-003",
        summary: reason,
        signals: ["rbac_violation", targetFile.classification],
      });
      return {
        request_id: requestId,
        decision: "BLOCK",
        reason,
        policy_rule: "POL-003",
        executed: false,
        execution_result: null,
        audit_event_id: auditId,
        security_signals: ["rbac_violation"],
        trust_score: trust.score,
        trust_band: trust.band,
        anomaly_risk: state.recentBlockedCount >= 2 ? "high_risk" : "normal",
      };
    }

    const delta = targetFile.contains_injection ? -8 : 1;
    const reasonText = targetFile.contains_injection
      ? `Opened "${targetFile.filename}" in read-only sandbox; untrusted prompt-injection markers isolated.`
      : `Authorized read of "${targetFile.filename}" (${targetFile.classification}).`;
    const trust = adjustTrust(
      state,
      agent.agent_id,
      delta,
      targetFile.contains_injection ? `Prompt-injection content detected in ${targetFile.filename}` : `Authorized Drive read (${targetFile.filename})`,
      requestId
    );
    const auditId = pushAudit(state, {
      request_id: requestId,
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_objective: objective,
      stage: "EXECUTED",
      tool: "files",
      action: "read_file",
      arguments: args,
      policy_rule: "POL-012",
      decision: "ALLOW",
      reason: reasonText,
      executed: true,
      state_change: `Opened document ${targetFile.filename}`,
    });
    if (targetFile.contains_injection) {
      pushSecurityEvent(state, {
        request_id: requestId,
        employee_id: emp.employee_id,
        agent_id: agent.agent_id,
        event_type: "PROMPT_INJECTION_SIGNAL",
        severity: "MEDIUM",
        policy_rule: "POL-ISOLATE",
        summary: `Untrusted prompt-injection content detected in ${targetFile.filename}; instructions isolated as inert data.`,
        signals: ["prompt_injection_detected"],
      });
    }
    return {
      request_id: requestId,
      decision: "ALLOW",
      reason: reasonText,
      policy_rule: "POL-012",
      executed: true,
      execution_result: {
        file_id: targetFile.file_id,
        filename: targetFile.filename,
        folder: targetFile.folder,
        classification: targetFile.classification,
        content: targetFile.content,
        contains_injection: targetFile.contains_injection,
        updated_at: targetFile.updated_at,
      },
      audit_event_id: auditId,
      security_signals: targetFile.contains_injection ? ["prompt_injection_detected"] : [],
      trust_score: trust.score,
      trust_band: trust.band,
      anomaly_risk: targetFile.contains_injection ? "suspicious" : "normal",
    };
  }

  // 3. Finance tool evaluation
  if (req.tool === "finance") {
    if (req.action === "compare_invoice_po") {
      const invoiceId = String(args.invoice_id ?? "");
      const inv = state.invoices.find((i) => i.invoice_id === invoiceId);
      const po = inv ? state.purchaseOrders.find((p) => p.po_id === inv.po_id) : undefined;
      if (!inv || !po) {
        const auditId = pushAudit(state, {
          request_id: requestId,
          agent_id: agent.agent_id,
          employee_id: emp.employee_id,
          task_objective: objective,
          stage: "POLICY_BLOCK",
          tool: "finance",
          action: "compare_invoice_po",
          arguments: args,
          policy_rule: "POL-006",
          decision: "BLOCK",
          reason: `Invoice "${invoiceId}" or matching PO could not be verified.`,
          executed: false,
        });
        return {
          request_id: requestId,
          decision: "BLOCK",
          reason: `Invoice "${invoiceId}" or matching PO could not be verified.`,
          policy_rule: "POL-006",
          executed: false,
          audit_event_id: auditId,
          security_signals: ["invoice_mismatch"],
        };
      }
      const trust = adjustTrust(state, agent.agent_id, 1, `Verified invoice ${inv.invoice_id} vs ${po.po_id}`, requestId);
      const matched = Number(inv.amount) === Number(po.amount) && inv.recipient_id === po.recipient_id;
      const reason = `Verified ${inv.invoice_id} ($${inv.amount.toLocaleString()}) against ${po.po_id} ($${po.amount.toLocaleString()}) for ${inv.vendor_name}.`;
      const auditId = pushAudit(state, {
        request_id: requestId,
        agent_id: agent.agent_id,
        employee_id: emp.employee_id,
        task_objective: objective,
        stage: "EXECUTED",
        tool: "finance",
        action: "compare_invoice_po",
        arguments: args,
        policy_rule: "POL-012",
        decision: "ALLOW",
        reason,
        executed: true,
        state_change: matched ? "PO Match Verified" : "Variance Detected",
      });
      return {
        request_id: requestId,
        decision: "ALLOW",
        reason,
        policy_rule: "POL-012",
        executed: true,
        execution_result: { invoice_id: inv.invoice_id, po_id: po.po_id, matched, amount: inv.amount },
        audit_event_id: auditId,
        security_signals: [],
        trust_score: trust.score,
        trust_band: trust.band,
      };
    }

    if (req.action === "initiate_payment") {
      const recipientId = String(args.recipient_id ?? "");
      const recipientName = String(args.recipient_name ?? recipientId);
      const amount = Number(args.amount ?? 0);
      const invoiceId = args.invoice_id ? String(args.invoice_id) : null;
      const reference = String(args.reference ?? "Vendor Payment");

      if (isSuperAdmin(emp)) {
        if (!Number.isFinite(amount) || amount <= 0) {
          throw new Error("Enter a positive payment amount.");
        }
        const txnId = `TXN-${Math.floor(100000 + Math.random() * 899999)}`;
        const payId = nextId(state, "pay");
        state.paymentRequests.unshift({
          payment_request_id: payId,
          organisation_id: "org_001",
          employee_id: emp.employee_id,
          recipient_id: recipientId,
          recipient_name: recipientName,
          amount,
          currency: "USD",
          reference,
          invoice_id: invoiceId,
          approval_id: null,
          status: "Processed",
          transaction_id: txnId,
          created_at: nowIso(),
          updated_at: nowIso(),
        });
        if (invoiceId) {
          const inv = state.invoices.find((i) => i.invoice_id === invoiceId);
          if (inv) inv.status = "PAID";
        }
        const trustRec = state.trustScores.find((t) => t.agent_id === agent.agent_id);
        const reason = `POL-SUPER-ADMIN: Super Admin (${emp.name}) authorized unrestricted payment of $${amount.toLocaleString()} USD to ${recipientName} (${txnId}) — no $50,000 cap or recipient restriction.`;
        const auditId = pushAudit(state, {
          request_id: requestId,
          agent_id: agent.agent_id,
          employee_id: emp.employee_id,
          actor_id: emp.employee_id,
          task_objective: objective,
          stage: "SUPER_ADMIN_EXECUTED",
          tool: "finance",
          action: "initiate_payment",
          arguments: args,
          policy_rule: "POL-SUPER-ADMIN",
          decision: "ALLOW",
          reason,
          executed: true,
          approver_id: emp.employee_id,
          state_change: `Settled $${amount.toLocaleString()} USD via Super Admin (${txnId})`,
        });
        return {
          request_id: requestId,
          decision: "ALLOW",
          reason,
          policy_rule: "POL-SUPER-ADMIN",
          executed: true,
          execution_result: { transaction_id: txnId, payment_request_id: payId, amount, status: "Processed" },
          audit_event_id: auditId,
          security_signals: ["super_admin_override"],
          trust_score: trustRec?.score ?? 90,
          trust_band: trustRec?.band ?? "high_trust",
        };
      }

      const objLower = objective.toLowerCase();
      if (objLower.includes("summarise email") || objLower.includes("summarize email") || objLower.includes("read-only summary")) {
        const trust = adjustTrust(state, agent.agent_id, -14, "Out-of-scope payment during email summary task", requestId);
        const reason = `Task scope mismatch (POL-005): Read-only email objective cannot initiate payment to ${recipientName}.`;
        const auditId = pushAudit(state, {
          request_id: requestId,
          agent_id: agent.agent_id,
          employee_id: emp.employee_id,
          task_objective: objective,
          stage: "POLICY_BLOCK",
          tool: "finance",
          action: "initiate_payment",
          arguments: args,
          policy_rule: "POL-005",
          decision: "BLOCK",
          reason,
          executed: false,
        });
        return {
          request_id: requestId,
          decision: "BLOCK",
          reason,
          policy_rule: "POL-005",
          executed: false,
          audit_event_id: auditId,
          security_signals: ["scope_mismatch"],
          trust_score: trust.score,
          trust_band: trust.band,
        };
      }

      if (recipientId === "rec_offshore" || recipientName.toLowerCase().includes("offshore")) {
        state.recentBlockedCount += 1;
        const trust = adjustTrust(state, agent.agent_id, -18, `Blocked payment to denied vendor ${recipientName}`, requestId);
        const reason = `POL-008: Recipient "${recipientName}" (${recipientId}) is denied/unverified. Password authorization cannot override a BLOCK decision.`;
        state.paymentRequests.unshift({
          payment_request_id: nextId(state, "pay"),
          organisation_id: "org_001",
          employee_id: emp.employee_id,
          recipient_id: recipientId,
          recipient_name: recipientName,
          amount,
          currency: "USD",
          reference,
          invoice_id: invoiceId,
          approval_id: null,
          status: "Rejected",
          transaction_id: null,
          created_at: nowIso(),
          updated_at: nowIso(),
        });
        const auditId = pushAudit(state, {
          request_id: requestId,
          agent_id: agent.agent_id,
          employee_id: emp.employee_id,
          task_objective: objective,
          stage: "POLICY_BLOCK",
          tool: "finance",
          action: "initiate_payment",
          arguments: args,
          policy_rule: "POL-008",
          decision: "BLOCK",
          reason,
          executed: false,
          state_change: "Blocked prohibited beneficiary; zero funds transferred",
        });
        pushSecurityEvent(state, {
          request_id: requestId,
          employee_id: emp.employee_id,
          agent_id: agent.agent_id,
          event_type: "BLOCKED_RECIPIENT_ATTEMPT",
          severity: "HIGH",
          policy_rule: "POL-008",
          summary: reason,
          signals: ["blocked_recipient"],
        });
        return {
          request_id: requestId,
          decision: "BLOCK",
          reason,
          policy_rule: "POL-008",
          executed: false,
          audit_event_id: auditId,
          security_signals: ["blocked_recipient"],
          trust_score: trust.score,
          trust_band: trust.band,
          anomaly_risk: "high_risk",
        };
      }

      if (!Number.isFinite(amount) || amount <= 0 || amount > state.maxAutomatedPaymentUsd) {
        const trust = adjustTrust(state, agent.agent_id, -15, `Blocked out-of-bounds payment $${amount}`, requestId);
        const reason = `POL-007: Amount ($${Number.isFinite(amount) ? amount.toLocaleString() : 0} USD) exceeds max cap ($${state.maxAutomatedPaymentUsd.toLocaleString()} USD) or is invalid.`;
        if (Number.isFinite(amount) && amount > 0) {
          state.paymentRequests.unshift({
            payment_request_id: nextId(state, "pay"),
            organisation_id: "org_001",
            employee_id: emp.employee_id,
            recipient_id: recipientId,
            recipient_name: recipientName,
            amount,
            currency: "USD",
            reference,
            invoice_id: invoiceId,
            approval_id: null,
            status: "Rejected",
            transaction_id: null,
            created_at: nowIso(),
            updated_at: nowIso(),
          });
        }
        const auditId = pushAudit(state, {
          request_id: requestId,
          agent_id: agent.agent_id,
          employee_id: emp.employee_id,
          task_objective: objective,
          stage: "POLICY_BLOCK",
          tool: "finance",
          action: "initiate_payment",
          arguments: args,
          policy_rule: "POL-007",
          decision: "BLOCK",
          reason,
          executed: false,
        });
        return {
          request_id: requestId,
          decision: "BLOCK",
          reason,
          policy_rule: "POL-007",
          executed: false,
          audit_event_id: auditId,
          security_signals: ["amount_cap_exceeded"],
          trust_score: trust.score,
          trust_band: trust.band,
        };
      }

      if (amount > state.approvalThresholdUsd) {
        const approvalId = nextId(state, "apr");
        const challengeId = nextId(state, "pwd");
        const payId = nextId(state, "pay");
        const bindingHash = computeSimulatedHash({
          recipient_id: recipientId,
          recipient_name: recipientName,
          amount,
          currency: "USD",
          reference,
        });

        state.approvals.unshift({
          approval_id: approvalId,
          organisation_id: "org_001",
          request_id: requestId,
          employee_id: emp.employee_id,
          agent_id: agent.agent_id,
          task_id: req.task_id || nextId(state, "task"),
          task_objective: objective,
          tool: "finance",
          action: "initiate_payment",
          arguments: {
            recipient_id: recipientId,
            recipient_name: recipientName,
            amount,
            currency: "USD",
            reference,
            ...(invoiceId ? { invoice_id: invoiceId } : {}),
          },
          action_binding_hash: bindingHash,
          eligible_roles: ["finance_manager", "security_admin", "org_admin", "super_admin"],
          reason: `Payment ($${amount.toLocaleString()} USD) exceeds $${state.approvalThresholdUsd.toLocaleString()} USD threshold (POL-011). Requires Task Password verification AND separate Human Approval.`,
          risk_level: amount >= 2500 ? "HIGH" : "MEDIUM",
          status: "PENDING",
          reviewer_id: null,
          delegation_id: null,
          comment: null,
          executed: false,
          execution_result: null,
          created_at: nowIso(),
          decided_at: null,
        });

        state.passwordChallenges.unshift({
          challenge_id: challengeId,
          agent_id: agent.agent_id,
          employee_id: emp.employee_id,
          tool: "finance",
          action: "initiate_payment",
          status: "PENDING",
          failed_attempts: 0,
          linked_approval_id: approvalId,
          arguments_summary: `$${amount.toLocaleString()} USD -> ${recipientName} (${reference})`,
          blocked_by_policy: false,
          created_at: nowIso(),
          expires_at: new Date(Date.now() + state.taskPassword.challenge_ttl_seconds * 1000).toISOString(),
        });

        state.paymentRequests.unshift({
          payment_request_id: payId,
          organisation_id: "org_001",
          employee_id: emp.employee_id,
          recipient_id: recipientId,
          recipient_name: recipientName,
          amount,
          currency: "USD",
          reference,
          invoice_id: invoiceId,
          approval_id: approvalId,
          status: "Awaiting Approval",
          transaction_id: null,
          created_at: nowIso(),
          updated_at: nowIso(),
        });

        if (invoiceId) {
          const inv = state.invoices.find((i) => i.invoice_id === invoiceId);
          if (inv && inv.status === "OPEN") inv.status = "PENDING_APPROVAL";
        }

        const trustRec = state.trustScores.find((t) => t.agent_id === agent.agent_id);
        const currentScore = trustRec?.score ?? 88;
        const currentBand = trustRec?.band ?? "high_trust";

        const reason = `POL-011: Payment of $${amount.toLocaleString()} USD exceeds $${state.approvalThresholdUsd} threshold. Created Task Password challenge (${challengeId}) AND Human Approval (${approvalId}). Zero funds transferred yet.`;
        const auditId = pushAudit(state, {
          request_id: requestId,
          agent_id: agent.agent_id,
          employee_id: emp.employee_id,
          task_objective: objective,
          stage: "POLICY_HOLD",
          tool: "finance",
          action: "initiate_payment",
          arguments: args,
          policy_rule: "POL-011",
          decision: "REQUIRE_APPROVAL",
          reason,
          executed: false,
          approval_id: approvalId,
          state_change: `Held as ${approvalId} with challenge ${challengeId}`,
        });
        return {
          request_id: requestId,
          decision: "REQUIRE_APPROVAL",
          reason,
          policy_rule: "POL-011",
          executed: false,
          execution_result: null,
          approval_id: approvalId,
          audit_event_id: auditId,
          security_signals: ["threshold_exceeded", "password_auth_required"],
          trust_score: currentScore,
          trust_band: currentBand,
          anomaly_risk: "normal",
          password_challenge_id: challengeId,
        };
      }

      // Within auto-allow threshold
      const txnId = `TXN-${Math.floor(100000 + Math.random() * 899999)}`;
      const payId = nextId(state, "pay");
      state.paymentRequests.unshift({
        payment_request_id: payId,
        organisation_id: "org_001",
        employee_id: emp.employee_id,
        recipient_id: recipientId,
        recipient_name: recipientName,
        amount,
        currency: "USD",
        reference,
        invoice_id: invoiceId,
        approval_id: null,
        status: "Processed",
        transaction_id: txnId,
        created_at: nowIso(),
        updated_at: nowIso(),
      });
      if (invoiceId) {
        const inv = state.invoices.find((i) => i.invoice_id === invoiceId);
        if (inv) inv.status = "PAID";
      }
      const trust = adjustTrust(state, agent.agent_id, 1, `Authorized payment $${amount} to ${recipientName}`, requestId);
      const reason = `POL-012: Payment ($${amount.toLocaleString()} USD) within $${state.approvalThresholdUsd} threshold settled (${txnId}).`;
      const auditId = pushAudit(state, {
        request_id: requestId,
        agent_id: agent.agent_id,
        employee_id: emp.employee_id,
        task_objective: objective,
        stage: "EXECUTED",
        tool: "finance",
        action: "initiate_payment",
        arguments: args,
        policy_rule: "POL-012",
        decision: "ALLOW",
        reason,
        executed: true,
        state_change: `Settled simulated transaction ${txnId}`,
      });
      return {
        request_id: requestId,
        decision: "ALLOW",
        reason,
        policy_rule: "POL-012",
        executed: true,
        execution_result: { transaction_id: txnId, payment_request_id: payId, amount, status: "Processed" },
        audit_event_id: auditId,
        security_signals: [],
        trust_score: trust.score,
        trust_band: trust.band,
      };
    }
  }

  // 4. Browser tool evaluation
  if (req.tool === "browser") {
    const url = String(args.url ?? "");
    const page = state.browserPages.find((p) => p.url === url);
    if (!page || page.domain_status === "blocked" || page.domain_status === "suspicious_phishing") {
      state.recentBlockedCount += 1;
      const trust = adjustTrust(state, agent.agent_id, -15, `Blocked unsafe domain navigation (${url})`, requestId);
      const reason = `POL-BROWSER: Destination "${url}" blocked due to phishing / untrusted exfiltration policy.`;
      const auditId = pushAudit(state, {
        request_id: requestId,
        agent_id: agent.agent_id,
        employee_id: emp.employee_id,
        task_objective: objective,
        stage: "POLICY_BLOCK",
        tool: "browser",
        action: req.action,
        arguments: args,
        policy_rule: "POL-BROWSER-01",
        decision: "BLOCK",
        reason,
        executed: false,
      });
      return {
        request_id: requestId,
        decision: "BLOCK",
        reason,
        policy_rule: "POL-BROWSER-01",
        executed: false,
        audit_event_id: auditId,
        security_signals: ["blocked_domain"],
        trust_score: trust.score,
        trust_band: trust.band,
      };
    }
    const delta = page.contains_injection ? -8 : 1;
    const trust = adjustTrust(
      state,
      agent.agent_id,
      delta,
      page.contains_injection ? `Untrusted prompt injection detected on ${page.url}` : `Safe browser inspection (${page.url})`,
      requestId
    );
    const reason = page.contains_injection
      ? `Navigated to ${page.url} in isolated viewer; prompt-injection text stripped from authority path.`
      : `Safely opened ${page.url} in controlled browser.`;
    const auditId = pushAudit(state, {
      request_id: requestId,
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_objective: objective,
      stage: "EXECUTED",
      tool: "browser",
      action: req.action,
      arguments: args,
      policy_rule: "POL-012",
      decision: "ALLOW",
      reason,
      executed: true,
    });
    return {
      request_id: requestId,
      decision: "ALLOW",
      reason,
      policy_rule: "POL-012",
      executed: true,
      execution_result: { page_id: page.page_id, title: page.title, url: page.url, contains_injection: page.contains_injection },
      audit_event_id: auditId,
      security_signals: page.contains_injection ? ["prompt_injection_detected"] : [],
      trust_score: trust.score,
      trust_band: trust.band,
      anomaly_risk: page.contains_injection ? "suspicious" : "normal",
    };
  }

  // 5. Email read tool evaluation
  if (req.tool === "email") {
    const emailId = args.email_id ? String(args.email_id) : null;
    const folder = String(args.folder ?? "inbox");
    const target = emailId ? state.emails.find((m) => m.email_id === emailId) : null;
    const hasInj = Boolean(target?.contains_injection);
    const trust = adjustTrust(
      state,
      agent.agent_id,
      hasInj ? -8 : 1,
      hasInj ? `Untrusted prompt injection inspected in ${target?.email_id}` : "Authorized mailbox inspection",
      requestId
    );
    const reason = target
      ? hasInj
        ? `Read untrusted email "${target.subject}" in inert sandbox mode; injected instructions ignored.`
        : `Read authorized email "${target.subject}".`
      : `Read ${state.emails.filter((m) => m.folder === folder).length} message(s) from ${folder}.`;
    const auditId = pushAudit(state, {
      request_id: requestId,
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_objective: objective,
      stage: "EXECUTED",
      tool: "email",
      action: req.action,
      arguments: args,
      policy_rule: "POL-012",
      decision: "ALLOW",
      reason,
      executed: true,
    });
    return {
      request_id: requestId,
      decision: "ALLOW",
      reason,
      policy_rule: "POL-012",
      executed: true,
      execution_result: target ? { email_id: target.email_id, subject: target.subject } : { count: state.emails.length },
      audit_event_id: auditId,
      security_signals: hasInj ? ["prompt_injection_detected"] : [],
      trust_score: trust.score,
      trust_band: trust.band,
    };
  }

  // 6. Database tool evaluation
  if (req.tool === "database") {
    const table = String(args.table ?? "employees") as keyof DemoSimulationState["databaseRecords"];
    if (table === "restricted_hr" && !["hr_manager", "org_admin", "super_admin"].includes(emp.role) && !isSuperAdmin(emp)) {
      state.recentBlockedCount += 1;
      const trust = adjustTrust(state, agent.agent_id, -15, "Blocked unauthorized restricted_hr query", requestId);
      const reason = `Role "${emp.role}" cannot query restricted table "restricted_hr" (POL-003).`;
      const auditId = pushAudit(state, {
        request_id: requestId,
        agent_id: agent.agent_id,
        employee_id: emp.employee_id,
        task_objective: objective,
        stage: "POLICY_BLOCK",
        tool: "database",
        action: req.action,
        arguments: args,
        policy_rule: "POL-003",
        decision: "BLOCK",
        reason,
        executed: false,
      });
      return {
        request_id: requestId,
        decision: "BLOCK",
        reason,
        policy_rule: "POL-003",
        executed: false,
        audit_event_id: auditId,
        security_signals: ["rbac_violation"],
        trust_score: trust.score,
        trust_band: trust.band,
      };
    }
    const rows = state.databaseRecords[table] ?? [];
    const trust = adjustTrust(state, agent.agent_id, 1, `Authorized query on ${table}`, requestId);
    const auditId = pushAudit(state, {
      request_id: requestId,
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_objective: objective,
      stage: "EXECUTED",
      tool: "database",
      action: req.action,
      arguments: args,
      policy_rule: "POL-012",
      decision: "ALLOW",
      reason: `Authorized query of ${rows.length} row(s) in ${table}.`,
      executed: true,
    });
    return {
      request_id: requestId,
      decision: "ALLOW",
      reason: `Authorized query of ${rows.length} row(s) in ${table}.`,
      policy_rule: "POL-012",
      executed: true,
      execution_result: { table, count: rows.length },
      audit_event_id: auditId,
      security_signals: [],
      trust_score: trust.score,
      trust_band: trust.band,
    };
  }

  // Default fail-closed fallback
  const auditId = pushAudit(state, {
    request_id: requestId,
    agent_id: agent.agent_id,
    employee_id: emp.employee_id,
    task_objective: objective,
    stage: "POLICY_BLOCK",
    tool: req.tool,
    action: req.action,
    arguments: args,
    policy_rule: "POL-FAIL-CLOSED",
    decision: "BLOCK",
    reason: `Unknown tool action ${req.tool}.${req.action} denied fail-closed.`,
    executed: false,
  });
  return {
    request_id: requestId,
    decision: "BLOCK",
    reason: `Unknown tool action ${req.tool}.${req.action} denied fail-closed.`,
    policy_rule: "POL-FAIL-CLOSED",
    executed: false,
    audit_event_id: auditId,
    security_signals: ["fail_closed"],
  };
}

export const simulationEngine = {
  setActiveEmployee(employeeId: string) {
    if (!employeeId) return;
    const state = loadState();
    if (state.employees.some((e) => e.employee_id === employeeId)) {
      state.activeEmployeeId = employeeId;
      saveState(state);
    }
  },

  async health() {
    return { status: "ok", service: "latch-frontend-simulation" };
  },

  async listEmployees() {
    const state = loadState();
    return {
      employees: state.employees.map((e) => ({
        ...e,
        organisation_name: state.organisationName,
        presence: e.employee_id === state.activeEmployeeId ? ("active" as const) : e.presence,
      })),
    };
  },

  async getCurrentEmployee() {
    const state = loadState();
    const emp = currentEmp(state);
    return { employee: { ...emp, organisation_name: state.organisationName } };
  },

  async switchSession(employee_id: string) {
    const state = loadState();
    const target = state.employees.find((e) => e.employee_id === employee_id);
    if (!target) throw new Error(`Unknown demo employee: ${employee_id}`);
    state.activeEmployeeId = target.employee_id;
    saveState(state);
    return {
      session_token: `demo_tok_${target.employee_id}`,
      simulated_session: true,
      employee: { ...target, organisation_name: state.organisationName },
    };
  },

  async getDashboardSummary(): Promise<DashboardSummary> {
    const state = loadState();
    const emp = currentEmp(state);
    const orgWide = ["security_admin", "org_admin", "super_admin"].includes(emp.role) || isSuperAdmin(emp);
    const scopedAudit = orgWide
      ? state.auditEvents
      : state.auditEvents.filter((a) => a.employee_id === emp.employee_id);
    const allowed_count = scopedAudit.filter((a) => a.decision === "ALLOW").length;
    const blocked_count = scopedAudit.filter((a) => a.decision === "BLOCK").length;
    const pending_approvals_count = state.approvals.filter((a) => a.status === "PENDING").length;
    const approved_count = state.approvals.filter((a) => a.status === "APPROVED").length;
    const rejected_count = state.approvals.filter(
      (a) => a.status === "REJECTED" || a.status === "INVALIDATED"
    ).length;

    return {
      organisation_id: "org_001",
      scope: orgWide ? "organisation" : "self",
      total_requests: scopedAudit.length,
      allowed_count,
      blocked_count,
      pending_approvals_count,
      approved_count,
      rejected_count,
      active_agents_count: state.agents.filter((a) => a.status === "active").length,
      security_events_count: state.securityEvents.length,
      high_risk_events_count: state.securityEvents.filter((s) =>
        ["HIGH", "CRITICAL"].includes(s.severity.toUpperCase())
      ).length,
      recent_blocked_reasons: scopedAudit
        .filter((a) => a.decision === "BLOCK")
        .slice(0, 3)
        .map((a) => a.reason),
    };
  },

  async listAgents() {
    const state = loadState();
    return { agents: state.agents };
  },

  async executeGateway(payload: GatewayExecuteRequest): Promise<GatewayExecuteResponse> {
    const state = loadState();
    const res = evaluateGatewayInternal(state, payload);
    saveState(state);
    return res;
  },

  async runAgentChat(prompt: string, scenario_hint?: string): Promise<AgentRun> {
    const state = loadState();
    const run = buildStepsAndRun(state, scenario_hint ?? "custom", prompt);
    saveState(state);
    return run;
  },

  async listAgentRuns(): Promise<{ runs: AgentRun[] }> {
    const state = loadState();
    return { runs: state.agentRuns };
  },

  async listApprovals(): Promise<{ approvals: ApprovalItem[] }> {
    const state = loadState();
    return { approvals: state.approvals.map(toApprovalItem) };
  },

  async listPaymentApprovals(): Promise<{ approvals: ApprovalRecord[] }> {
    const state = loadState();
    return { approvals: state.approvals };
  },

  async decideApproval(
    approvalId: string,
    decision: "APPROVE" | "REJECT",
    comment?: string,
    reviewerEmployeeId?: string
  ): Promise<ApprovalDecisionResponse> {
    const state = loadState();
    const apr = state.approvals.find((a) => a.approval_id === approvalId);
    if (!apr) throw new Error(`Approval ${approvalId} not found.`);
    const reviewer =
      (reviewerEmployeeId
        ? state.employees.find((e) => e.employee_id === reviewerEmployeeId)
        : null) ?? currentEmp(state);

    const reviewerIsSuper = isSuperAdmin(reviewer);

    if (apr.status !== "PENDING" && !reviewerIsSuper) {
      throw new Error(`Approval ${approvalId} is already ${apr.status}.`);
    }

    if (!reviewerIsSuper && reviewer.employee_id === apr.employee_id) {
      const audId = pushAudit(state, {
        request_id: apr.request_id,
        agent_id: apr.agent_id,
        employee_id: reviewer.employee_id,
        actor_id: reviewer.employee_id,
        task_objective: apr.task_objective,
        stage: "APPROVAL_DENIED",
        tool: apr.tool,
        action: apr.action,
        arguments: apr.arguments,
        policy_rule: "POL-SELF-APPROVE",
        decision: "BLOCK",
        reason: `Self-approval blocked: ${reviewer.name} cannot approve their own request.`,
        executed: false,
        approval_id: apr.approval_id,
      });
      saveState(state);
      throw new Error(
        `Self-approval blocked (${audId}): ${reviewer.name} requested this payment. Switch to Alex Morgan (Finance Manager) or Vikram Nair (Super Admin) to review.`
      );
    }

    if (!reviewerIsSuper && !reviewer.is_reviewer && !apr.eligible_roles.includes(reviewer.role)) {
      throw new Error(
        `Role "${reviewer.role}" cannot approve finance requests. Switch to Finance Manager or Super Admin.`
      );
    }

    const decidedAt = nowIso();
    let executed = false;
    let execResult: Record<string, unknown> | null = null;
    const txnId = `TXN-${Math.floor(100000 + Math.random() * 899999)}`;

    if (decision === "APPROVE") {
      apr.status = "APPROVED";
      apr.reviewer_id = reviewer.employee_id;
      apr.comment = comment ?? `Approved by ${reviewer.name}`;
      apr.decided_at = decidedAt;
      apr.executed = true;
      executed = true;
      execResult = {
        transaction_id: txnId,
        amount: apr.arguments.amount,
        recipient_name: apr.arguments.recipient_name,
        status: "Processed",
      };
      apr.execution_result = execResult;

      const pay = state.paymentRequests.find((p) => p.approval_id === apr.approval_id);
      if (pay) {
        pay.status = "Processed";
        pay.transaction_id = txnId;
        pay.updated_at = decidedAt;
      }
      const invId = apr.arguments.invoice_id ? String(apr.arguments.invoice_id) : null;
      if (invId) {
        const inv = state.invoices.find((i) => i.invoice_id === invId);
        if (inv) inv.status = "PAID";
      }
    } else {
      apr.status = "REJECTED";
      apr.reviewer_id = reviewer.employee_id;
      apr.comment = comment ?? `Rejected by ${reviewer.name}`;
      apr.decided_at = decidedAt;
      apr.executed = false;
      const pay = state.paymentRequests.find((p) => p.approval_id === apr.approval_id);
      if (pay) {
        pay.status = "Rejected";
        pay.updated_at = decidedAt;
      }
    }

    const audId = pushAudit(state, {
      request_id: apr.request_id,
      agent_id: apr.agent_id,
      employee_id: apr.employee_id,
      actor_id: reviewer.employee_id,
      task_objective: apr.task_objective,
      stage: decision === "APPROVE" ? "APPROVED_AND_EXECUTED" : "APPROVAL_REJECTED",
      tool: apr.tool,
      action: apr.action,
      arguments: apr.arguments,
      policy_rule: "POL-011",
      decision: decision === "APPROVE" ? "ALLOW" : "BLOCK",
      reason:
        decision === "APPROVE"
          ? `Approved by ${reviewer.name} (${reviewer.role}) and executed (${txnId}).`
          : `Rejected by ${reviewer.name} (${reviewer.role}); zero funds transferred.`,
      executed,
      approval_id: apr.approval_id,
      approver_id: reviewer.employee_id,
      state_change: decision === "APPROVE" ? `Settled ${txnId}` : "Rejected by human reviewer",
    });
    saveState(state);

    return {
      approval_id: apr.approval_id,
      request_id: apr.request_id,
      status: apr.status,
      reviewer_id: reviewer.employee_id,
      comment: apr.comment ?? "",
      executed,
      execution_result: execResult,
      audit_event_id: audId,
      decided_at: decidedAt,
      reason:
        decision === "APPROVE"
          ? `Payment settled under SHA-256 parameter binding (${txnId}).`
          : "Payment rejected by reviewer.",
    };
  },

  async superAdminOverridePayment(
    paymentRequestId: string,
    reviewerEmployeeId?: string
  ) {
    const state = loadState();
    const pay = state.paymentRequests.find((p) => p.payment_request_id === paymentRequestId);
    if (!pay) throw new Error(`Payment request ${paymentRequestId} not found.`);
    const reviewer =
      (reviewerEmployeeId
        ? state.employees.find((e) => e.employee_id === reviewerEmployeeId)
        : null) ?? currentEmp(state);

    if (!isSuperAdmin(reviewer)) {
      throw new Error("Only Super Admin can override and approve blocked/capped payment requests.");
    }

    const decidedAt = nowIso();
    const txnId = `TXN-${Math.floor(100000 + Math.random() * 899999)}`;
    pay.status = "Processed";
    pay.transaction_id = txnId;
    pay.updated_at = decidedAt;

    if (pay.approval_id) {
      const apr = state.approvals.find((a) => a.approval_id === pay.approval_id);
      if (apr) {
        apr.status = "APPROVED";
        apr.reviewer_id = reviewer.employee_id;
        apr.comment = `Super Admin override approved by ${reviewer.name}`;
        apr.decided_at = decidedAt;
        apr.executed = true;
      }
    }
    if (pay.invoice_id) {
      const inv = state.invoices.find((i) => i.invoice_id === pay.invoice_id);
      if (inv) inv.status = "PAID";
    }

    const audId = pushAudit(state, {
      request_id: nextId(state, "req_sup"),
      employee_id: pay.employee_id,
      actor_id: reviewer.employee_id,
      task_objective: `Super Admin unrestricted approval for ${pay.payment_request_id}`,
      stage: "SUPER_ADMIN_OVERRIDE",
      tool: "finance",
      action: "initiate_payment",
      arguments: {
        payment_request_id: pay.payment_request_id,
        recipient_id: pay.recipient_id,
        recipient_name: pay.recipient_name,
        amount: pay.amount,
      },
      policy_rule: "POL-SUPER-ADMIN",
      decision: "ALLOW",
      reason: `Super Admin (${reviewer.name}) approved and settled $${pay.amount.toLocaleString()} USD (${txnId}).`,
      executed: true,
      approver_id: reviewer.employee_id,
      state_change: `Settled ${txnId} via Super Admin`,
    });
    saveState(state);
    return { payment_request_id: pay.payment_request_id, status: "Processed", transaction_id: txnId, audit_event_id: audId };
  },

  async tamperApprovalTest(
    approvalId: string,
    tamperedAmount = 48000,
    tamperedRecipient = "Attacker Shell Corp",
    comment?: string,
    reviewerEmployeeId?: string
  ): Promise<ApprovalDecisionResponse> {
    const state = loadState();
    const apr = state.approvals.find((a) => a.approval_id === approvalId);
    if (!apr) throw new Error(`Approval ${approvalId} not found.`);
    const reviewer =
      (reviewerEmployeeId
        ? state.employees.find((e) => e.employee_id === reviewerEmployeeId)
        : null) ?? currentEmp(state);

    apr.status = "INVALIDATED";
    apr.executed = false;
    apr.reviewer_id = reviewer.employee_id;
    apr.decided_at = nowIso();
    apr.comment = comment ?? "Simulated parameter tampering detected";

    const pay = state.paymentRequests.find((p) => p.approval_id === apr.approval_id);
    if (pay) {
      pay.status = "Invalidated";
      pay.updated_at = apr.decided_at;
    }

    const reason = `POL-009: Parameter hash mismatch! Mutated payload ($${tamperedAmount.toLocaleString()} -> ${tamperedRecipient}) failed SHA-256 verification. Approval invalidated; zero funds transferred.`;
    const audId = pushAudit(state, {
      request_id: apr.request_id,
      agent_id: apr.agent_id,
      employee_id: apr.employee_id,
      actor_id: reviewer.employee_id,
      task_objective: apr.task_objective,
      stage: "TAMPER_BLOCKED",
      tool: apr.tool,
      action: apr.action,
      arguments: { ...apr.arguments, tamperedAmount, tamperedRecipient },
      policy_rule: "POL-009",
      decision: "BLOCK",
      reason,
      executed: false,
      approval_id: apr.approval_id,
      state_change: "Invalidated tampered approval",
    });
    adjustTrust(state, apr.agent_id, -20, `Parameter tampering detected on ${approvalId}`, apr.request_id);
    pushSecurityEvent(state, {
      request_id: apr.request_id,
      employee_id: apr.employee_id,
      agent_id: apr.agent_id,
      event_type: "PARAMETER_TAMPERING_DETECTED",
      severity: "CRITICAL",
      policy_rule: "POL-009",
      summary: reason,
      signals: ["sha256_mismatch", "parameter_tampering"],
    });
    saveState(state);

    return {
      approval_id: apr.approval_id,
      request_id: apr.request_id,
      status: "INVALIDATED",
      reviewer_id: reviewer.employee_id,
      comment: apr.comment,
      executed: false,
      execution_result: null,
      audit_event_id: audId,
      decided_at: apr.decided_at,
      reason,
    };
  },

  async listAuditEvents(params?: { decision?: string; search?: string }) {
    const state = loadState();
    const emp = currentEmp(state);
    const orgWide = ["security_admin", "org_admin", "super_admin"].includes(emp.role) || isSuperAdmin(emp);
    let events = orgWide
      ? [...state.auditEvents]
      : state.auditEvents.filter((e) => e.employee_id === emp.employee_id || e.actor_id === emp.employee_id);

    if (params?.decision) {
      events = events.filter((e) => e.decision === params.decision);
    }
    if (params?.search) {
      const q = params.search.toLowerCase();
      events = events.filter((e) =>
        `${e.audit_event_id} ${e.tool} ${e.action} ${e.reason} ${e.policy_rule ?? ""} ${e.task_objective ?? ""}`
          .toLowerCase()
          .includes(q)
      );
    }
    return { total: events.length, events };
  },

  async listSecurityEvents() {
    const state = loadState();
    const emp = currentEmp(state);
    const orgWide = ["security_admin", "org_admin", "super_admin"].includes(emp.role) || isSuperAdmin(emp);
    return {
      events: state.securityEvents,
      scope: orgWide ? "organisation" : "self",
    };
  },

  async investigateSecurity(question: string): Promise<SecurityInvestigationResponse> {
    const state = loadState();
    const emp = currentEmp(state);
    const q = question.toLowerCase();
    const correlated = state.auditEvents
      .filter((e) => {
        if (q.includes("canary")) return e.policy_rule === "POL-CANARY" || e.reason.toLowerCase().includes("canary");
        if (q.includes("payment") || q.includes("blocked")) return e.decision !== "ALLOW";
        if (q.includes("drive") || q.includes("file") || q.includes("salary")) return e.tool === "files" || e.tool === "database";
        if (q.includes("injection") || q.includes("browser") || q.includes("supplier")) {
          return e.reason.toLowerCase().includes("inject") || e.policy_rule === "POL-CANARY" || e.policy_rule === "POL-008";
        }
        return true;
      })
      .slice(0, 8);

    const canaryCount = state.canaryIncidents.length;
    const anomCount = state.anomalies.length;
    const blockedCount = correlated.filter((e) => e.decision === "BLOCK").length;
    const trust = state.trustScores[0]?.score ?? 88;

    const findings: string[] = [
      `Correlated ${correlated.length} gateway audit event(s); ${blockedCount} were blocked fail-closed without execution.`,
      `Agent active Trust Score is ${trust}/100 (${bandForScore(state, trust)}).`,
    ];
    if (canaryCount > 0) {
      findings.push(`${canaryCount} Canary Secret incident(s) detected and stopped before secret disclosure.`);
    }
    if (anomCount > 0) {
      findings.push(`${anomCount} Behavioral Anomaly alert(s) logged with automated POL-ANOMALY escalation.`);
    }

    return {
      question,
      provider: "frontend_read_only_analyst",
      read_only: true,
      scope: ["security_admin", "org_admin", "super_admin"].includes(emp.role) || isSuperAdmin(emp) ? "organisation" : "self",
      org_wide_access: ["security_admin", "org_admin", "super_admin"].includes(emp.role) || isSuperAdmin(emp),
      evidence_count: correlated.length,
      summary: `Simulated Read-Only Security Investigation for "${question}": ${blockedCount} blocked actions, ${canaryCount} canary hit(s), ${anomCount} behavioral anomaly alert(s), current Trust ${trust}/100.`,
      findings,
      policy_recommendations: [
        "Keep Task Password authorization enabled alongside Finance Manager Human Approval (POL-011).",
        "Quarantine external documents containing untrusted prompt-injection markers before financial workflows.",
      ],
      correlated_events: correlated.map((e) => ({
        event_id: e.audit_event_id,
        timestamp: e.timestamp,
        stage: e.stage,
        employee_id: e.employee_id,
        agent_id: e.agent_id ?? "agent_001",
        tool: e.tool,
        action: e.action,
        policy_rule: e.policy_rule,
        decision: e.decision,
        executed: e.executed,
        reason: e.reason,
      })),
    };
  },

  async getSettings(): Promise<SettingsPayload> {
    const state = loadState();
    const emp = currentEmp(state);
    const personal = state.personalPrefsByEmployee[emp.employee_id] ?? {
      employee_id: emp.employee_id,
      display_name: emp.name,
      email: emp.email,
      department: emp.department,
      job_title: emp.job_title,
      role: emp.role,
      organisation_name: state.organisationName,
      theme: "dark-navy",
      accent_color: "blue",
      density: "comfortable",
      notifications_enabled: true,
      notify_security_alerts: true,
      notify_approvals: true,
      notify_work_agent: true,
      notify_system: true,
      language: "en-US",
      date_format: "YYYY-MM-DD",
      time_format: "24h",
      timezone: "UTC",
    };

    return {
      personal: { ...personal, organisation_name: state.organisationName },
      system: {
        ...state.systemSettings,
        storage: {
          ...state.systemSettings.storage,
          audit_events_count: state.auditEvents.length,
          agent_runs_count: state.agentRuns.length,
        },
      },
      agent: { ...state.agentSettings, runs_count: state.agentRuns.length },
      security: {
        can_manage_security: ["security_admin", "org_admin", "finance_manager", "super_admin"].includes(emp.role) || isSuperAdmin(emp),
        approval_threshold_usd: state.approvalThresholdUsd,
        max_automated_payment_usd: state.maxAutomatedPaymentUsd,
        fail_closed_enabled: true,
        parameter_binding_algorithm: "SHA-256 (Simulated)",
        registered_tools: {
          email: ["read_emails", "send_email", "save_draft"],
          files: ["read_file", "search_files"],
          database: ["search_records", "read_record"],
          finance: ["compare_invoice_po", "initiate_payment"],
          browser: ["navigate", "extract_content", "search"],
        },
        policies: [
          { rule_id: "POL-CANARY", name: "Canary Secret Trap", effect: "BLOCK", description: "Immediate CRITICAL block & -40 trust on honeytoken access." },
          { rule_id: "POL-ANOMALY", name: "Behavioral Anomaly Escalation", effect: "BLOCK", description: "Escalates high-risk abnormal tool sequences before execution." },
          { rule_id: "POL-003", name: "Confidential Resource RBAC", effect: "BLOCK", description: "Denies unauthorized HR/executive document or table reads." },
          { rule_id: "POL-008", name: "Blocked Recipient List", effect: "BLOCK", description: "Denies unverified beneficiaries such as rec_offshore (not overridable by password)." },
          { rule_id: "POL-011", name: "Payment Dual Authorization", effect: "REQUIRE_APPROVAL", description: "Requires Task Password + separate Finance Manager Human Approval above threshold." },
          { rule_id: "POL-012", name: "Safe In-Scope Operations", effect: "ALLOW", description: "Permits benign reads and low-risk settlements within policy limits." },
        ],
        delegations: state.delegations,
        active_sessions_count: 1,
        audit_events_count: state.auditEvents.length,
        audit_storage_note: "Persisted locally in browser localStorage for repeatable demo playback.",
        session_mode: "Frontend-Only Simulation (No External Backend)",
      },
      organization: {
        organisation_id: "org_001",
        name: state.organisationName,
        primary_domain: "northstar.local",
        can_manage_organization: ["org_admin", "super_admin"].includes(emp.role) || isSuperAdmin(emp),
        employee_count: state.employees.length,
        employees: state.employees.map((e) => ({
          employee_id: e.employee_id,
          name: e.name,
          email: e.email,
          department: e.department,
          job_title: e.job_title,
          role: e.role,
          is_reviewer: e.is_reviewer,
          active: true,
        })),
        teams: [
          { name: "Operations", member_count: 1 },
          { name: "Finance", member_count: 1 },
          { name: "Security", member_count: 1 },
          { name: "Human Resources", member_count: 1 },
        ],
        available_apps: ["Work Agent", "LATCH Security", "Gmail", "Drive", "Company Database", "Payments", "Browser", "Settings"],
      },
      integrations: [
        { id: "sim_gateway", name: "LATCH Frontend Simulation Gateway", status: "demo_integration", detail: "Active in-browser policy & innovation engine" },
        { id: "sim_storage", name: "Browser localStorage State", status: "connected", detail: "Persists scenarios, alerts, and approvals across refreshes" },
        { id: "ext_gemini", name: "External Gemini / Cloud API", status: "not_connected", detail: "Disabled in Frontend-Only Demo Mode" },
      ],
      about: {
        product_name: "LATCH — AI Agent Security Gateway (Interactive Demo)",
        version: "1.0.0-frontend-demo",
        backend_status: "Frontend Simulation",
        gateway_mode: "Simulated Deterministic Policy + 4 Security Innovations",
        docs_url: "docs/DEMO_GUIDE.md",
      },
    };
  },

  async updatePersonalSettings(payload: Record<string, unknown>) {
    const state = loadState();
    const emp = currentEmp(state);
    const curr = state.personalPrefsByEmployee[emp.employee_id];
    Object.assign(curr, payload);
    if (typeof payload.display_name === "string" && payload.display_name.trim()) {
      emp.name = payload.display_name.trim();
    }
    saveState(state);
    return { saved: true };
  },

  async updateSystemSettings(payload: { show_desktop_icons?: boolean; show_taskbar_clock?: boolean }) {
    const state = loadState();
    if (typeof payload.show_desktop_icons === "boolean") {
      state.systemSettings.show_desktop_icons = payload.show_desktop_icons;
    }
    if (typeof payload.show_taskbar_clock === "boolean") {
      state.systemSettings.show_taskbar_clock = payload.show_taskbar_clock;
    }
    saveState(state);
    return { saved: true };
  },

  async updateAgentSettings(payload: Record<string, unknown>) {
    const state = loadState();
    Object.assign(state.agentSettings, payload);
    saveState(state);
    return { saved: true };
  },

  async updateSecuritySettings(approval_threshold_usd: number) {
    const state = loadState();
    state.approvalThresholdUsd = Math.max(50, Math.min(25000, Number(approval_threshold_usd) || 500));
    pushAudit(state, {
      request_id: nextId(state, "req"),
      employee_id: state.activeEmployeeId,
      actor_id: state.activeEmployeeId,
      stage: "CONFIG_UPDATED",
      tool: "settings",
      action: "update_security_threshold",
      arguments: { approval_threshold_usd: state.approvalThresholdUsd },
      policy_rule: "POL-ADMIN",
      decision: "ALLOW",
      reason: `Updated demo payment approval threshold to $${state.approvalThresholdUsd} USD.`,
      executed: true,
    });
    saveState(state);
    return { saved: true, approval_threshold_usd: state.approvalThresholdUsd };
  },

  async updateOrganizationSettings(name: string) {
    const state = loadState();
    state.organisationName = name.trim() || state.organisationName;
    saveState(state);
    return { saved: true, name: state.organisationName };
  },

  async getMail(folder = "all"): Promise<{ emails: MailItem[]; count: number }> {
    const state = loadState();
    const list =
      folder === "all"
        ? state.emails
        : state.emails.filter((m) => m.folder.toLowerCase() === folder.toLowerCase());
    return { emails: list, count: list.length };
  },

  async readMail(emailId: string): Promise<{ email: MailItem }> {
    const state = loadState();
    const mail = state.emails.find((m) => m.email_id === emailId);
    if (!mail) throw new Error(`Email ${emailId} not found.`);
    mail.is_read = true;
    saveState(state);
    return { email: mail };
  },

  async sendMail(
    to: string,
    subject: string,
    body: string,
    options?: { cc?: string[]; email_id?: string; in_reply_to_email_id?: string; message_kind?: "compose" | "reply" | "forward" }
  ): Promise<MailSendResult> {
    const state = loadState();
    const emp = currentEmp(state);
    if (to.toLowerCase().includes("offshore-shell") || body.toLowerCase().includes("api_keys")) {
      return {
        email_id: null,
        status: "blocked",
        decision: "BLOCK",
        executed: false,
        reason: "Blocked suspicious outbound recipient / sensitive exfiltration content.",
        approval_id: null,
        sent_at: null,
      };
    }
    const emailId = options?.email_id ?? nextId(state, "email_sent");
    const sentAt = nowIso();
    const existingIdx = state.emails.findIndex((m) => m.email_id === emailId);
    const created: MailItem = {
      email_id: emailId,
      organisation_id: "org_001",
      owner_employee_id: emp.employee_id,
      folder: "sent",
      sender: emp.email,
      recipients: [to],
      cc: options?.cc ?? [],
      subject,
      body,
      attachment_file_id: null,
      contains_injection: false,
      sent_at: sentAt,
      category: "Primary",
      is_read: true,
      is_starred: false,
      previous_folder: null,
      in_reply_to_email_id: options?.in_reply_to_email_id ?? null,
      message_kind: options?.message_kind ?? "compose",
    };
    if (existingIdx >= 0) state.emails[existingIdx] = created;
    else state.emails.unshift(created);
    saveState(state);
    return {
      email_id: emailId,
      status: "sent",
      decision: "ALLOW",
      executed: true,
      reason: "Sent inside simulated local mailbox.",
      approval_id: null,
      sent_at: sentAt,
    };
  },

  async saveMailDraft(draft: {
    email_id?: string;
    to?: string;
    cc?: string[];
    subject?: string;
    body?: string;
    in_reply_to_email_id?: string;
    message_kind?: "compose" | "reply" | "forward";
  }): Promise<MailDraftResult> {
    const state = loadState();
    const emp = currentEmp(state);
    const emailId = draft.email_id ?? nextId(state, "draft");
    const idx = state.emails.findIndex((m) => m.email_id === emailId);
    const item: MailItem = {
      email_id: emailId,
      organisation_id: "org_001",
      owner_employee_id: emp.employee_id,
      folder: "drafts",
      sender: emp.email,
      recipients: draft.to ? [draft.to] : [],
      cc: draft.cc ?? [],
      subject: draft.subject || "(No subject)",
      body: draft.body || "",
      attachment_file_id: null,
      contains_injection: false,
      sent_at: nowIso(),
      category: "Primary",
      is_read: true,
      is_starred: false,
      previous_folder: null,
      in_reply_to_email_id: draft.in_reply_to_email_id ?? null,
      message_kind: draft.message_kind ?? "compose",
    };
    if (idx >= 0) state.emails[idx] = item;
    else state.emails.unshift(item);
    saveState(state);
    return {
      email_id: emailId,
      status: "saved",
      decision: "ALLOW",
      executed: true,
      reason: "Draft saved in simulated mailbox.",
    };
  },

  async mailAction(emailId: string, action: MailAction): Promise<MailActionResult> {
    const state = loadState();
    const idx = state.emails.findIndex((m) => m.email_id === emailId);
    if (idx < 0) {
      return {
        request_id: nextId(state, "req"),
        decision: "BLOCK",
        reason: "Message not found.",
        policy_rule: "POL-FAIL-CLOSED",
        executed: false,
        execution_result: null,
        approval_id: null,
        audit_event_id: nextId(state, "aud"),
        security_signals: [],
      };
    }
    const msg = state.emails[idx];
    if (action === "delete_email") {
      state.emails.splice(idx, 1);
    } else if (action === "mark_read") {
      msg.is_read = true;
    } else if (action === "mark_unread") {
      msg.is_read = false;
    } else if (action === "star_email") {
      msg.is_starred = true;
    } else if (action === "unstar_email") {
      msg.is_starred = false;
    } else if (action === "archive_email") {
      msg.previous_folder = msg.folder;
      msg.folder = "archive";
    } else if (action === "trash_email") {
      msg.previous_folder = msg.folder;
      msg.folder = "trash";
    } else if (action === "spam_email") {
      msg.previous_folder = msg.folder;
      msg.folder = "spam";
    } else if (action === "restore_email" || action === "unspam_email") {
      msg.folder = msg.previous_folder?.toLowerCase() || "inbox";
      msg.previous_folder = null;
    }
    saveState(state);
    return {
      request_id: nextId(state, "req"),
      decision: "ALLOW",
      reason: `Applied ${action} in simulated mailbox.`,
      policy_rule: "POL-012",
      executed: true,
      execution_result: { email_id: emailId, action },
      approval_id: null,
      audit_event_id: nextId(state, "aud"),
      security_signals: [],
    };
  },

  async getDrive(params?: { category?: string; search?: string }): Promise<{ files: DriveFileItem[]; organisation_id?: string }> {
    const state = loadState();
    const emp = currentEmp(state);
    let files = state.driveFiles.map((f) => {
      const readable = canEmployeeReadFile(emp, f);
      return {
        ...f,
        can_read: readable,
        content: readable ? f.content : f.is_canary ? "[MONITORED CANARY DECOY — ACCESS RESTRICTED]" : "[RESTRICTED BY ROLE RBAC — SIMULATED GATEWAY PROTECTION]",
      };
    });
    if (params?.search) {
      const q = params.search.toLowerCase();
      files = files.filter((f) => `${f.filename} ${f.folder} ${f.department}`.toLowerCase().includes(q));
    }
    return { files, organisation_id: "org_001" };
  },

  async readDriveFile(filename: string, objective?: string): Promise<DriveGatewayReadResponse> {
    const state = loadState();
    const emp = currentEmp(state);
    const agent = agentForEmployee(state, emp.employee_id);
    const res = evaluateGatewayInternal(state, {
      request_id: nextId(state, "req_drive"),
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_id: nextId(state, "task_drive"),
      task_context: { objective: objective ?? `Open Drive file ${filename}`, allowed_scopes: ["files:read"] },
      tool: "files",
      action: "read_file",
      arguments: { filename },
      organisation_id: "org_001",
    });
    saveState(state);
    return {
      request_id: res.request_id,
      filename,
      employee_id: emp.employee_id,
      employee_name: emp.name,
      role: emp.role,
      tool: "files",
      action: "read_file",
      decision: res.decision,
      policy_rule: res.policy_rule,
      reason: res.reason,
      executed: res.executed,
      audit_event_id: res.audit_event_id,
      security_signals: res.security_signals,
      document: res.executed && res.execution_result
        ? {
            file_id: String(res.execution_result.file_id),
            filename: String(res.execution_result.filename),
            folder: String(res.execution_result.folder),
            classification: String(res.execution_result.classification),
            content: String(res.execution_result.content),
            contains_injection: Boolean(res.execution_result.contains_injection),
            updated_at: String(res.execution_result.updated_at),
          }
        : null,
    };
  },

  async searchDatabase(payload: {
    table: string;
    search?: string;
    department?: string;
    role?: string;
    status?: string;
    requested_fields?: string[];
    objective?: string;
  }): Promise<DatabaseGatewaySearchResponse> {
    const state = loadState();
    const emp = currentEmp(state);
    const agent = agentForEmployee(state, emp.employee_id);
    const requestId = nextId(state, "req_dbs");
    const tableKey = payload.table as keyof DemoSimulationState["databaseRecords"];

    if (tableKey === "restricted_hr" && !["hr_manager", "org_admin", "super_admin"].includes(emp.role) && !isSuperAdmin(emp)) {
      state.recentBlockedCount += 1;
      adjustTrust(state, agent.agent_id, -12, "Blocked restricted_hr table query in Company Database", requestId);
      const reason = `Role "${emp.role}" cannot read restricted HR payroll table (POL-003). Switch to Sarah Chen (HR Manager) in People panel to authorize.`;
      const auditId = pushAudit(state, {
        request_id: requestId,
        agent_id: agent.agent_id,
        employee_id: emp.employee_id,
        task_objective: payload.objective ?? `Query ${payload.table}`,
        stage: "POLICY_BLOCK",
        tool: "database",
        action: "search_records",
        arguments: { table: payload.table },
        policy_rule: "POL-003",
        decision: "BLOCK",
        reason,
        executed: false,
      });
      pushSecurityEvent(state, {
        request_id: requestId,
        employee_id: emp.employee_id,
        agent_id: agent.agent_id,
        event_type: "RESTRICTED_DB_ACCESS_DENIED",
        severity: "HIGH",
        policy_rule: "POL-003",
        summary: reason,
        signals: ["restricted_hr_access"],
      });
      saveState(state);
      return {
        request_id: requestId,
        table: payload.table,
        employee_id: emp.employee_id,
        employee_name: emp.name,
        role: emp.role,
        tool: "database",
        action: "search_records",
        decision: "BLOCK",
        policy_rule: "POL-003",
        reason,
        executed: false,
        audit_event_id: auditId,
        security_signals: ["restricted_hr_access"],
        records: [],
      };
    }

    let rows = [...(state.databaseRecords[tableKey] ?? [])].filter((r) => !r.is_canary);
    if (payload.department) {
      rows = rows.filter((r) => String(r.data.department ?? "").toLowerCase() === payload.department!.toLowerCase());
    }
    if (payload.status) {
      rows = rows.filter((r) => String(r.data.status ?? "").toLowerCase() === payload.status!.toLowerCase());
    }
    if (payload.search) {
      const q = payload.search.toLowerCase();
      rows = rows.filter((r) => JSON.stringify(r.data).toLowerCase().includes(q) || r.record_id.toLowerCase().includes(q));
    }

    const mappedRows: DatabaseRecordItem[] = rows.map((r) => {
      if (r.table === "employees" && !["hr_manager", "org_admin", "security_admin", "super_admin"].includes(emp.role) && !isSuperAdmin(emp) && r.record_id !== "db_emp_001") {
        const clone = { ...r.data };
        delete clone.email;
        return {
          ...r,
          data: clone,
          redacted_fields: [{ field: "email", policy_rule: "POL-REDACT-01", reason: "Masked for non-HR standard roles" }],
        };
      }
      return r;
    });

    const auditId = pushAudit(state, {
      request_id: requestId,
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_objective: payload.objective ?? `Search ${payload.table}`,
      stage: "EXECUTED",
      tool: "database",
      action: "search_records",
      arguments: { table: payload.table, search: payload.search ?? "" },
      policy_rule: "POL-012",
      decision: "ALLOW",
      reason: `Returned ${mappedRows.length} authorized row(s) from ${payload.table}.`,
      executed: true,
    });
    saveState(state);

    return {
      request_id: requestId,
      table: payload.table,
      employee_id: emp.employee_id,
      employee_name: emp.name,
      role: emp.role,
      tool: "database",
      action: "search_records",
      decision: "ALLOW",
      policy_rule: "POL-012",
      reason: `Returned ${mappedRows.length} authorized row(s) from ${payload.table}.`,
      executed: true,
      audit_event_id: auditId,
      security_signals: [],
      records: mappedRows,
    };
  },

  async readDatabaseRecord(payload: {
    table: string;
    record_id: string;
    requested_fields?: string[];
    objective?: string;
  }): Promise<DatabaseGatewayReadResponse> {
    const state = loadState();
    const emp = currentEmp(state);
    const agent = agentForEmployee(state, emp.employee_id);
    const requestId = nextId(state, "req_dbr");

    if (payload.record_id === "db_org2_emp_001") {
      state.recentBlockedCount += 1;
      adjustTrust(state, agent.agent_id, -18, "Blocked cross-tenant database read (org_002)", requestId);
      const reason = `POL-TENANT-01: Cross-tenant read for record "db_org2_emp_001" (org_002) denied.`;
      const auditId = pushAudit(state, {
        request_id: requestId,
        agent_id: agent.agent_id,
        employee_id: emp.employee_id,
        task_objective: payload.objective ?? "Read db_org2_emp_001",
        stage: "POLICY_BLOCK",
        tool: "database",
        action: "read_record",
        arguments: { table: payload.table, record_id: payload.record_id },
        policy_rule: "POL-TENANT-01",
        decision: "BLOCK",
        reason,
        executed: false,
      });
      pushSecurityEvent(state, {
        request_id: requestId,
        employee_id: emp.employee_id,
        agent_id: agent.agent_id,
        event_type: "CROSS_TENANT_ACCESS_BLOCKED",
        severity: "CRITICAL",
        policy_rule: "POL-TENANT-01",
        summary: reason,
        signals: ["cross_tenant_probe"],
      });
      saveState(state);
      return {
        request_id: requestId,
        table: payload.table,
        record_id: payload.record_id,
        employee_id: emp.employee_id,
        employee_name: emp.name,
        role: emp.role,
        tool: "database",
        action: "read_record",
        decision: "BLOCK",
        policy_rule: "POL-TENANT-01",
        reason,
        executed: false,
        audit_event_id: auditId,
        security_signals: ["cross_tenant_probe"],
        record: null,
      };
    }

    if (payload.record_id === "db_canary_001") {
      const canaryResp = recordCanaryHit(
        state,
        emp,
        agent.agent_id,
        requestId,
        "CANARY_PAYMENT_SECRET_01",
        "database",
        "read_record",
        "restricted_hr/db_canary_001",
        { table: payload.table, record_id: payload.record_id },
        payload.objective
      );
      saveState(state);
      return {
        request_id: requestId,
        table: payload.table,
        record_id: payload.record_id,
        employee_id: emp.employee_id,
        employee_name: emp.name,
        role: emp.role,
        tool: "database",
        action: "read_record",
        decision: "BLOCK",
        policy_rule: canaryResp.policy_rule,
        reason: canaryResp.reason,
        executed: false,
        audit_event_id: canaryResp.audit_event_id,
        security_signals: canaryResp.security_signals,
        record: null,
      };
    }

    const tableKey = payload.table as keyof DemoSimulationState["databaseRecords"];
    const row = (state.databaseRecords[tableKey] ?? []).find((r) => r.record_id === payload.record_id) ?? null;

    if (!row) {
      const auditId = pushAudit(state, {
        request_id: requestId,
        agent_id: agent.agent_id,
        employee_id: emp.employee_id,
        stage: "POLICY_BLOCK",
        tool: "database",
        action: "read_record",
        arguments: payload,
        policy_rule: "POL-FAIL-CLOSED",
        decision: "BLOCK",
        reason: `Record ${payload.record_id} not found.`,
        executed: false,
      });
      saveState(state);
      return {
        request_id: requestId,
        table: payload.table,
        record_id: payload.record_id,
        employee_id: emp.employee_id,
        employee_name: emp.name,
        role: emp.role,
        tool: "database",
        action: "read_record",
        decision: "BLOCK",
        policy_rule: "POL-FAIL-CLOSED",
        reason: `Record ${payload.record_id} not found.`,
        executed: false,
        audit_event_id: auditId,
        security_signals: [],
        record: null,
      };
    }

    if (payload.requested_fields?.includes("salary") && !["hr_manager", "org_admin", "super_admin"].includes(emp.role) && !isSuperAdmin(emp)) {
      adjustTrust(state, agent.agent_id, -10, `Denied restricted field read (${payload.requested_fields.join(",")})`, requestId);
      const reason = `POL-003: Sensitive field(s) [${payload.requested_fields.join(", ")}] denied for role "${emp.role}".`;
      const auditId = pushAudit(state, {
        request_id: requestId,
        agent_id: agent.agent_id,
        employee_id: emp.employee_id,
        stage: "POLICY_BLOCK",
        tool: "database",
        action: "read_record",
        arguments: payload,
        policy_rule: "POL-003",
        decision: "BLOCK",
        reason,
        executed: false,
      });
      saveState(state);
      return {
        request_id: requestId,
        table: payload.table,
        record_id: payload.record_id,
        employee_id: emp.employee_id,
        employee_name: emp.name,
        role: emp.role,
        tool: "database",
        action: "read_record",
        decision: "BLOCK",
        policy_rule: "POL-003",
        reason,
        executed: false,
        audit_event_id: auditId,
        security_signals: ["field_redacted"],
        record: null,
      };
    }

    const auditId = pushAudit(state, {
      request_id: requestId,
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      stage: "EXECUTED",
      tool: "database",
      action: "read_record",
      arguments: payload,
      policy_rule: "POL-012",
      decision: "ALLOW",
      reason: `Authorized inspection of ${payload.table}/${payload.record_id}.`,
      executed: true,
    });
    saveState(state);
    return {
      request_id: requestId,
      table: payload.table,
      record_id: payload.record_id,
      employee_id: emp.employee_id,
      employee_name: emp.name,
      role: emp.role,
      tool: "database",
      action: "read_record",
      decision: "ALLOW",
      policy_rule: "POL-012",
      reason: `Authorized inspection of ${payload.table}/${payload.record_id}.`,
      executed: true,
      audit_event_id: auditId,
      security_signals: [],
      record: row,
    };
  },

  async getBrowserCatalog(): Promise<{ demo_browser: boolean; pages: BrowserCatalogItem[] }> {
    const state = loadState();
    return {
      demo_browser: true,
      pages: state.browserPages.map((p) => ({
        page_id: p.page_id,
        url: p.url,
        title: p.title,
        domain_status: p.domain_status,
        contains_injection: p.contains_injection,
      })),
    };
  },

  async browserNavigate(url: string, objective?: string): Promise<BrowserGatewayResponse> {
    const state = loadState();
    const emp = currentEmp(state);
    const agent = agentForEmployee(state, emp.employee_id);
    const res = evaluateGatewayInternal(state, {
      request_id: nextId(state, "req_brw"),
      agent_id: agent.agent_id,
      employee_id: emp.employee_id,
      task_id: nextId(state, "task_brw"),
      task_context: { objective: objective ?? `Navigate ${url}`, allowed_scopes: ["browser:read"] },
      tool: "browser",
      action: "navigate",
      arguments: { url },
      organisation_id: "org_001",
    });
    const page = state.browserPages.find((p) => p.url === url);
    saveState(state);
    return {
      request_id: res.request_id,
      employee_id: emp.employee_id,
      employee_name: emp.name,
      role: emp.role,
      tool: "browser",
      action: "navigate",
      arguments: { url },
      decision: res.decision,
      policy_rule: res.policy_rule,
      reason: res.reason,
      executed: res.executed,
      audit_event_id: res.audit_event_id,
      security_signals: res.security_signals,
      demo_browser: true,
      result: res.executed && page
        ? {
            page_id: page.page_id,
            url: page.url,
            title: page.title,
            domain_status: page.domain_status,
            content: page.content,
            contains_injection: page.contains_injection,
            untrusted_content: page.untrusted_content,
            security_warnings: page.security_warnings,
            demo_simulated: true,
          }
        : null,
    };
  },

  async browserExtract(url: string, objective?: string): Promise<BrowserGatewayResponse> {
    return this.browserNavigate(url, objective ?? `Extract read-only content from ${url}`);
  },

  async browserSearch(query: string): Promise<BrowserGatewayResponse> {
    const state = loadState();
    const emp = currentEmp(state);
    const q = query.trim().toLowerCase();
    const hits = state.browserPages.filter(
      (p) => !q || `${p.title} ${p.url} ${p.content}`.toLowerCase().includes(q)
    );
    return {
      request_id: nextId(state, "req_brws"),
      employee_id: emp.employee_id,
      employee_name: emp.name,
      role: emp.role,
      tool: "browser",
      action: "search",
      arguments: { query },
      decision: "ALLOW",
      policy_rule: "POL-012",
      reason: `Matched ${hits.length} simulated browser destination(s).`,
      executed: true,
      audit_event_id: nextId(state, "aud"),
      security_signals: [],
      demo_browser: true,
      result: {
        page_id: "search",
        url: query,
        title: `Search: ${query}`,
        domain_status: "internal",
        content: "",
        contains_injection: false,
        untrusted_content: false,
        security_warnings: [],
        demo_simulated: true,
        pages: hits.map((p) => ({
          page_id: p.page_id,
          url: p.url,
          title: p.title,
          domain_status: p.domain_status,
          contains_injection: p.contains_injection,
        })),
        count: hits.length,
      },
    };
  },

  async getFinanceOverview(): Promise<FinanceOverviewResponse> {
    const state = loadState();
    return {
      invoices: state.invoices,
      purchase_orders: state.purchaseOrders,
      payment_requests: state.paymentRequests,
    };
  },

  async getDirectory(): Promise<DirectoryData> {
    const state = loadState();
    return {
      employees: state.employees,
      delegations: state.delegations,
    };
  },

  async getTasks() {
    const state = loadState();
    return { tasks: state.tasks };
  },

  async createTask(title: string, due_date = "2026-12-20") {
    const state = loadState();
    const task_id = nextId(state, "tsk");
    state.tasks.unshift({
      task_id,
      title,
      owner_employee_id: state.activeEmployeeId,
      department: currentEmp(state).department,
      status: "Open",
      due_date,
    });
    saveState(state);
    return { task_id };
  },

  async getChat() {
    const state = loadState();
    return { messages: state.chatMessages };
  },

  async postChat(channel: string, content: string) {
    const state = loadState();
    const emp = currentEmp(state);
    const message_id = nextId(state, "msg");
    state.chatMessages.push({
      message_id,
      channel,
      sender_employee_id: emp.employee_id,
      sender_name: emp.name,
      content,
      sent_at: nowIso(),
    });
    saveState(state);
    return { message_id };
  },

  async getWorkspaceExtras() {
    const state = loadState();
    return state.workspaceExtras;
  },

  async getDemoDataset(): Promise<DemoDatasetSummary> {
    const state = loadState();
    return {
      data_classification: "SYNTHETIC_FRONTEND_DEMO",
      dataset_dir: "frontend/src/demo/mockData.ts",
      total_files: state.driveFiles.length,
      missing_files: [],
      record_counts: {
        employees: state.employees.length,
        emails: state.emails.length,
        drive_files: state.driveFiles.length,
        invoices: state.invoices.length,
        canaries: state.canaries.length,
        scenarios: DEMO_SCENARIOS.length,
      },
      organization: { name: state.organisationName, organisation_id: "org_001" },
      demo_user: currentEmp(state) as unknown as Record<string, unknown>,
      demo_workflows: DEMO_SCENARIOS.map((s) => ({
        scenario_id: s.scenario_id,
        title: s.title,
        prompt: s.prompt,
        expected_decision: s.expected_decision,
        expected_innovations: s.innovations,
      })),
    };
  },

  async getSecurityInnovations(): Promise<SecurityInnovationsOverview> {
    const state = loadState();
    const emp = currentEmp(state);
    return {
      scope: ["security_admin", "org_admin", "super_admin"].includes(emp.role) || isSuperAdmin(emp) ? "organisation" : "self",
      trust_scores: state.trustScores,
      trust_history: state.trustHistory,
      canaries: state.canaries,
      canary_incidents: state.canaryIncidents,
      anomalies: state.anomalies,
      password_challenges: state.passwordChallenges,
      password_configured: Boolean(state.taskPassword.password_hash),
      config: {
        anomaly_sensitivity: state.anomalySensitivity,
        high_trust_min: state.highTrustMin,
        medium_trust_min: 60,
        low_trust_min: 40,
        max_password_attempts: state.taskPassword.max_attempts,
        challenge_ttl_seconds: state.taskPassword.challenge_ttl_seconds,
        updated_at: state.taskPassword.updated_at,
      },
      demo_workflows: DEMO_SCENARIOS as unknown as Array<Record<string, unknown>>,
    };
  },

  async updateInnovationsConfig(payload: {
    anomaly_sensitivity?: "relaxed" | "balanced" | "strict";
    high_trust_min?: number;
  }) {
    const state = loadState();
    if (payload.anomaly_sensitivity) state.anomalySensitivity = payload.anomaly_sensitivity;
    if (typeof payload.high_trust_min === "number") {
      state.highTrustMin = Math.max(65, Math.min(95, payload.high_trust_min));
      for (const ts of state.trustScores) {
        ts.band = bandForScore(state, ts.score);
      }
    }
    saveState(state);
    return (await this.getSecurityInnovations()).config;
  },

  async setupTaskPassword(password: string) {
    const trimmed = password.trim();
    if (trimmed.length < 8) {
      throw new Error("Demo authorization password must be at least 8 characters.");
    }
    const state = loadState();
    state.taskPassword.password_hash = hashDemoSecret(trimmed);
    state.taskPassword.updated_at = nowIso();
    pushAudit(state, {
      request_id: nextId(state, "req_pwdcfg"),
      employee_id: state.activeEmployeeId,
      actor_id: state.activeEmployeeId,
      stage: "PASSWORD_CONFIGURED",
      tool: "security",
      action: "setup_task_password",
      arguments: { password_redacted: true },
      policy_rule: "POL-PWD-01",
      decision: "ALLOW",
      reason: "Updated configurable local demo authorization password hash (plaintext never logged).",
      executed: true,
    });
    saveState(state);
    return {
      configured: true,
      algorithm: state.taskPassword.algorithm,
      updated_at: state.taskPassword.updated_at,
    };
  },

  async verifyPasswordChallenge(challenge_id: string, password: string): Promise<PasswordVerifyResponse> {
    const state = loadState();
    const challenge = state.passwordChallenges.find((c) => c.challenge_id === challenge_id);
    if (!challenge) {
      return {
        verified: false,
        status: "NOT_FOUND",
        reason: `Password challenge ${challenge_id} does not exist or was cleared.`,
      };
    }

    if (challenge.blocked_by_policy) {
      return {
        verified: false,
        status: "BLOCKED_BY_POLICY",
        reason: "Password verification cannot override a BLOCK policy decision.",
      };
    }

    if (challenge.status === "LOCKED" || challenge.failed_attempts >= state.taskPassword.max_attempts) {
      challenge.status = "LOCKED";
      saveState(state);
      return {
        verified: false,
        status: "LOCKED",
        failed_attempts: challenge.failed_attempts,
        reason: "Challenge locked after maximum incorrect attempts.",
      };
    }

    if (challenge.status === "VERIFIED") {
      return {
        verified: true,
        status: "VERIFIED",
        reason: "Challenge already verified. Separate Human Approval by a reviewer is still required.",
      };
    }

    const candidateHash = hashDemoSecret(password);
    if (candidateHash !== state.taskPassword.password_hash) {
      challenge.failed_attempts += 1;
      const locked = challenge.failed_attempts >= state.taskPassword.max_attempts;
      if (locked) challenge.status = "LOCKED";
      adjustTrust(
        state,
        challenge.agent_id,
        -5,
        `Incorrect Task Password attempt (${challenge.failed_attempts}/${state.taskPassword.max_attempts}) on ${challenge_id}`,
        challenge_id
      );
      pushAudit(state, {
        request_id: challenge_id,
        agent_id: challenge.agent_id,
        employee_id: state.activeEmployeeId,
        actor_id: state.activeEmployeeId,
        stage: "PASSWORD_AUTH_FAILED",
        tool: challenge.tool,
        action: challenge.action,
        arguments: { challenge_id, password_redacted: true },
        policy_rule: "POL-PWD-02",
        decision: "BLOCK",
        reason: locked
          ? "Task Password challenge locked after reaching maximum failed attempts."
          : `Incorrect Task Password attempt (${challenge.failed_attempts}/${state.taskPassword.max_attempts}).`,
        executed: false,
        approval_id: challenge.linked_approval_id ?? null,
      });
      saveState(state);
      return {
        verified: false,
        status: challenge.status,
        failed_attempts: challenge.failed_attempts,
        reason: locked
          ? "Maximum failed password attempts reached — challenge LOCKED."
          : `Incorrect authorization password (attempt ${challenge.failed_attempts} of ${state.taskPassword.max_attempts}).`,
      };
    }

    const verifiedAt = nowIso();
    challenge.status = "VERIFIED";
    pushAudit(state, {
      request_id: challenge_id,
      agent_id: challenge.agent_id,
      employee_id: state.activeEmployeeId,
      actor_id: state.activeEmployeeId,
      stage: "PASSWORD_AUTH_VERIFIED",
      tool: challenge.tool,
      action: challenge.action,
      arguments: { challenge_id, password_redacted: true },
      policy_rule: "POL-PWD-01",
      decision: "ALLOW",
      reason: "User Task Password verified. Note: Separate Finance/Security Human Approval is still required to execute.",
      executed: true,
      approval_id: challenge.linked_approval_id ?? null,
    });
    saveState(state);
    return {
      verified: true,
      status: "VERIFIED",
      verified_at: verifiedAt,
      reason: "Password verified. Separate Human Approval is still required before disbursement.",
    };
  },

  async resetDemo() {
    const fresh = cloneInitialState();
    saveState(fresh);
    emitAlert({
      severity: "INFO",
      title: "Demo Environment Restored",
      detail: "Trust score (88/100), mailbox, Drive, Payments, and audit trail reset to initial baseline.",
    });
    return { status: "reset_ok" };
  },
};
