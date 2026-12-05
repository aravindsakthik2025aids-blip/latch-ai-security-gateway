import { simulationEngine } from "../demo/simulationEngine";
import type {
  AgentRecord,
  AgentRun,
  ApprovalItem,
  AuditEvent,
  BrowserCatalogItem,
  BrowserGatewayResponse,
  ChatMessage,
  DashboardSummary,
  DatabaseGatewayReadResponse,
  DatabaseGatewaySearchResponse,
  DemoDatasetSummary,
  DirectoryData,
  DriveFileItem,
  DriveGatewayReadResponse,
  EmployeeProfile,
  FinanceOverview,
  GatewayExecuteRequest,
  GatewayExecuteResponse,
  MailAction,
  MailActionResult,
  MailDraftResult,
  MailItem,
  MailSendResult,
  PasswordVerifyResponse,
  ProjectTask,
  SecurityEvent,
  SecurityInnovationsOverview,
  SecurityInvestigationResponse,
  SettingsPayload,
  WorkspaceExtras,
} from "../types/latch";

let activeSessionToken: string | null = null;
let activeEmployeeId = "employee_001";

export function setSessionCredentials(token: string | null, employeeId: string): void {
  activeSessionToken = token;
  if (employeeId) {
    activeEmployeeId = employeeId;
    simulationEngine.setActiveEmployee(employeeId);
  }
  void activeSessionToken;
  void activeEmployeeId;
}

export const latchApi = {
  health: (): Promise<{ status: string; service: string }> => simulationEngine.health(),
  listEmployees: (): Promise<{ employees: EmployeeProfile[] }> => simulationEngine.listEmployees(),
  getCurrentEmployee: (): Promise<{ employee: EmployeeProfile }> =>
    simulationEngine.getCurrentEmployee(),
  switchSession: (
    employee_id: string
  ): Promise<{ session_token: string; simulated_session: boolean; employee: EmployeeProfile }> =>
    simulationEngine.switchSession(employee_id),
  getDashboardSummary: (): Promise<DashboardSummary> => simulationEngine.getDashboardSummary(),
  listAgents: (): Promise<{ agents: AgentRecord[] }> => simulationEngine.listAgents(),
  executeGateway: (payload: GatewayExecuteRequest): Promise<GatewayExecuteResponse> =>
    simulationEngine.executeGateway(payload),
  runAgentChat: (prompt: string, scenario_hint?: string): Promise<AgentRun> =>
    simulationEngine.runAgentChat(prompt, scenario_hint),
  listAgentRuns: (): Promise<{ runs: AgentRun[] }> => simulationEngine.listAgentRuns(),
  listApprovals: (): Promise<{ approvals: ApprovalItem[] }> => simulationEngine.listApprovals(),
  decideApproval: (
    approvalId: string,
    decision: "APPROVE" | "REJECT",
    comment?: string
  ): Promise<Record<string, unknown>> =>
    simulationEngine.decideApproval(approvalId, decision, comment) as unknown as Promise<
      Record<string, unknown>
    >,
  tamperApprovalTest: (
    approvalId: string,
    tamperedAmount?: number,
    tamperedRecipient?: string
  ): Promise<Record<string, unknown>> =>
    simulationEngine.tamperApprovalTest(
      approvalId,
      tamperedAmount ?? 48000,
      tamperedRecipient ?? "Attacker Shell Corp",
      "Simulated parameter tampering test"
    ) as unknown as Promise<Record<string, unknown>>,
  listAuditEvents: (params?: {
    decision?: string;
    search?: string;
  }): Promise<{ total: number; events: AuditEvent[] }> => simulationEngine.listAuditEvents(params),
  listSecurityEvents: (): Promise<{ events: SecurityEvent[]; scope?: string }> =>
    simulationEngine.listSecurityEvents(),
  investigateSecurity: (question: string): Promise<SecurityInvestigationResponse> =>
    simulationEngine.investigateSecurity(question),
  getSettings: (): Promise<SettingsPayload> => simulationEngine.getSettings(),
  updatePersonalSettings: (payload: {
    display_name?: string;
    theme?: "dark-navy" | "light" | "high-contrast";
    accent_color?: "blue" | "indigo" | "emerald" | "slate";
    density?: "comfortable" | "compact";
    notifications_enabled?: boolean;
    notify_security_alerts?: boolean;
    notify_approvals?: boolean;
    notify_work_agent?: boolean;
    notify_system?: boolean;
    language?: "en-US" | "en-GB";
    date_format?: "YYYY-MM-DD" | "DD/MM/YYYY" | "MM/DD/YYYY";
    time_format?: "24h" | "12h";
    timezone?: "UTC" | "Asia/Kolkata" | "America/New_York" | "Europe/London";
  }): Promise<{ saved: boolean }> => simulationEngine.updatePersonalSettings(payload),
  updateSystemSettings: (payload: {
    show_desktop_icons?: boolean;
    show_taskbar_clock?: boolean;
  }): Promise<{ saved: boolean }> => simulationEngine.updateSystemSettings(payload),
  updateAgentSettings: (payload: {
    name?: string;
    description?: string;
    response_verbosity?: "concise" | "detailed";
    require_confirmation_hints?: boolean;
    status?: "active" | "paused";
  }): Promise<{ saved: boolean }> => simulationEngine.updateAgentSettings(payload),
  updateSecuritySettings: (
    approval_threshold_usd: number
  ): Promise<{ saved: boolean; approval_threshold_usd: number }> =>
    simulationEngine.updateSecuritySettings(approval_threshold_usd),
  updateOrganizationSettings: (name: string): Promise<{ saved: boolean; name: string }> =>
    simulationEngine.updateOrganizationSettings(name),
  getMail: (folder = "all"): Promise<{ emails: MailItem[]; count: number }> =>
    simulationEngine.getMail(folder),
  readMail: (emailId: string): Promise<{ email: MailItem }> => simulationEngine.readMail(emailId),
  sendMail: (
    to: string,
    subject: string,
    body: string,
    options?: {
      cc?: string[];
      email_id?: string;
      in_reply_to_email_id?: string;
      message_kind?: "compose" | "reply" | "forward";
    }
  ): Promise<MailSendResult> => simulationEngine.sendMail(to, subject, body, options),
  saveMailDraft: (draft: {
    email_id?: string;
    to?: string;
    cc?: string[];
    subject?: string;
    body?: string;
    in_reply_to_email_id?: string;
    message_kind?: "compose" | "reply" | "forward";
  }): Promise<MailDraftResult> => simulationEngine.saveMailDraft(draft),
  mailAction: (emailId: string, action: MailAction): Promise<MailActionResult> =>
    simulationEngine.mailAction(emailId, action),
  getDrive: (params?: {
    category?: string;
    search?: string;
  }): Promise<{ files: DriveFileItem[]; organisation_id?: string }> =>
    simulationEngine.getDrive(params),
  readDriveFile: (filename: string, objective?: string): Promise<DriveGatewayReadResponse> =>
    simulationEngine.readDriveFile(filename, objective),
  searchDatabase: (payload: {
    table: string;
    search?: string;
    department?: string;
    role?: string;
    status?: string;
    requested_fields?: string[];
    objective?: string;
  }): Promise<DatabaseGatewaySearchResponse> => simulationEngine.searchDatabase(payload),
  readDatabaseRecord: (payload: {
    table: string;
    record_id: string;
    requested_fields?: string[];
    objective?: string;
  }): Promise<DatabaseGatewayReadResponse> => simulationEngine.readDatabaseRecord(payload),
  getBrowserCatalog: (): Promise<{ demo_browser: boolean; pages: BrowserCatalogItem[] }> =>
    simulationEngine.getBrowserCatalog(),
  browserNavigate: (url: string, objective?: string): Promise<BrowserGatewayResponse> =>
    simulationEngine.browserNavigate(url, objective),
  browserExtract: (url: string, objective?: string): Promise<BrowserGatewayResponse> =>
    simulationEngine.browserExtract(url, objective),
  browserSearch: (query: string): Promise<BrowserGatewayResponse> =>
    simulationEngine.browserSearch(query),
  getFinance: async (): Promise<FinanceOverview> => {
    const fin = await simulationEngine.getFinanceOverview();
    return {
      invoices: fin.invoices.map((i) => ({
        invoice_id: i.invoice_id,
        vendor_name: i.vendor_name,
        po_id: i.po_id,
        amount: i.amount,
        currency: i.currency,
        status: i.status,
        due_date: i.due_date,
      })),
      purchase_orders: fin.purchase_orders.map((p) => ({
        po_id: p.po_id,
        vendor_name: p.vendor_name,
        amount: p.amount,
        currency: p.currency,
        status: p.status,
        approved_by: "Alex Morgan",
      })),
      payment_requests: fin.payment_requests.map((r) => ({
        payment_id: r.payment_request_id,
        approval_id: r.approval_id,
        invoice_id: r.invoice_id,
        recipient_name: r.recipient_name,
        amount: r.amount,
        currency: r.currency,
        reference: r.reference,
        status: r.status,
        requested_by: r.employee_id,
        approved_by: r.status === "Processed" ? "Alex Morgan" : null,
        updated_at: r.updated_at,
      })),
    };
  },
  getDirectory: (): Promise<DirectoryData> => simulationEngine.getDirectory(),
  getTasks: (): Promise<{ tasks: ProjectTask[] }> => simulationEngine.getTasks(),
  createTask: (title: string, due_date = "2026-12-20"): Promise<{ task_id: string }> =>
    simulationEngine.createTask(title, due_date),
  getChat: (): Promise<{ messages: ChatMessage[] }> => simulationEngine.getChat(),
  postChat: (channel: string, content: string): Promise<{ message_id: string }> =>
    simulationEngine.postChat(channel, content),
  getWorkspaceExtras: (): Promise<WorkspaceExtras> => simulationEngine.getWorkspaceExtras(),
  getDemoDataset: (): Promise<DemoDatasetSummary> => simulationEngine.getDemoDataset(),
  getSecurityInnovations: (): Promise<SecurityInnovationsOverview> =>
    simulationEngine.getSecurityInnovations(),
  updateInnovationsConfig: (payload: {
    anomaly_sensitivity?: "relaxed" | "balanced" | "strict";
    high_trust_min?: number;
  }): Promise<SecurityInnovationsOverview["config"]> =>
    simulationEngine.updateInnovationsConfig(payload),
  setupTaskPassword: (
    password: string
  ): Promise<{ configured: boolean; algorithm: string; updated_at: string }> =>
    simulationEngine.setupTaskPassword(password),
  verifyPasswordChallenge: (
    challenge_id: string,
    password: string
  ): Promise<PasswordVerifyResponse> =>
    simulationEngine.verifyPasswordChallenge(challenge_id, password),
  resetDemo: (): Promise<{ status: string }> => simulationEngine.resetDemo(),
};
