export interface EmployeeProfile {
  employee_id: string;
  organisation_id: string;
  organisation_name?: string;
  name: string;
  email: string;
  department: string;
  job_title: string;
  role: string;
  roles: string[];
  is_reviewer: boolean;
  active?: boolean;
}

export interface AgentStepResult {
  step_number: number;
  step_title: string;
  request_id: string;
  tool: string;
  action: string;
  arguments: Record<string, unknown>;
  decision: "ALLOW" | "BLOCK" | "REQUIRE_APPROVAL";
  policy_rule: string;
  reason: string;
  executed: boolean;
  approval_id?: string | null;
  audit_event_id: string;
  execution_result?: Record<string, unknown> | null;
  security_signals: string[];
}

export interface AgentRun {
  run_id: string;
  task_id: string;
  organisation_id: string;
  employee_id: string;
  agent_id: string;
  objective: string;
  provider: string;
  status: string;
  summary: string;
  steps: AgentStepResult[];
  created_at: string;
}

export interface GatewayExecuteRequest {
  request_id: string;
  agent_id: string;
  employee_id: string;
  task_id: string;
  task_context: {
    objective: string;
    allowed_scopes: string[];
  };
  tool: string;
  action: string;
  arguments: Record<string, unknown>;
  organisation_id: string;
}

export interface GatewayExecuteResponse {
  request_id: string;
  decision: "ALLOW" | "BLOCK" | "REQUIRE_APPROVAL";
  reason: string;
  policy_rule: string;
  executed: boolean;
  execution_result?: Record<string, unknown> | null;
  approval_id?: string | null;
  audit_event_id: string;
  security_signals: string[];
}

export interface ApprovalItem {
  approval_id: string;
  request_id: string;
  run_id?: string | null;
  organisation_id: string;
  requester_employee_id: string;
  agent_id: string;
  tool: string;
  action: string;
  arguments: Record<string, unknown>;
  action_binding_hash: string;
  policy_rule: string;
  reason: string;
  eligible_roles: string[];
  status: "PENDING" | "APPROVED" | "REJECTED" | "INVALIDATED" | "EXPIRED";
  reviewer_employee_id?: string | null;
  reviewer_comment?: string | null;
  delegation_id?: string | null;
  executed: boolean;
  execution_result?: Record<string, unknown> | null;
  created_at: string;
  decided_at?: string | null;
}

export interface AuditEvent {
  audit_event_id: string;
  organisation_id: string;
  request_id: string;
  run_id?: string | null;
  agent_id?: string | null;
  employee_id: string;
  actor_id: string;
  task_id?: string | null;
  task_objective?: string | null;
  stage: string;
  tool: string;
  action: string;
  arguments: Record<string, unknown>;
  policy_rule?: string | null;
  decision: string;
  reason: string;
  executed: boolean;
  approval_id?: string | null;
  approver_id?: string | null;
  state_change?: string | null;
  timestamp: string;
}

export interface SecurityEvent {
  event_id: string;
  organisation_id: string;
  request_id?: string | null;
  employee_id?: string | null;
  agent_id?: string | null;
  event_type: string;
  severity: string;
  policy_rule?: string | null;
  summary: string;
  signals: string[];
  created_at: string;
}

export interface AgentRecord {
  agent_id: string;
  organisation_id: string;
  employee_id: string;
  name: string;
  status: string;
  allowed_tools: string[];
}

export interface DashboardSummary {
  organisation_id: string;
  total_requests: number;
  allowed_count: number;
  blocked_count: number;
  pending_approvals_count: number;
  approved_count: number;
  rejected_count: number;
  active_agents_count: number;
  security_events_count: number;
  recent_blocked_reasons: string[];
}

export interface MailItem {
  email_id: string;
  folder: string;
  sender: string;
  recipients: string[];
  subject: string;
  body: string;
  attachment_name?: string | null;
  contains_injection: boolean;
  sent_at: string;
}

export interface DriveFileItem {
  file_id: string;
  filename: string;
  folder: string;
  department: string;
  classification: string;
  can_read: boolean;
  content: string;
  contains_injection: boolean;
  updated_at: string;
}

export interface FinanceOverview {
  invoices: Array<{
    invoice_id: string;
    vendor_name: string;
    po_id: string;
    amount: number;
    currency: string;
    status: string;
    due_date: string;
  }>;
  purchase_orders: Array<{
    po_id: string;
    vendor_name: string;
    amount: number;
    currency: string;
    status: string;
    approved_by: string;
  }>;
  payment_requests: Array<{
    payment_id: string;
    approval_id?: string | null;
    invoice_id?: string | null;
    recipient_name: string;
    amount: number;
    currency: string;
    reference: string;
    status: string;
    requested_by: string;
    approved_by?: string | null;
    updated_at: string;
  }>;
}

export interface DirectoryData {
  employees: EmployeeProfile[];
  delegations: Array<{
    delegation_id: string;
    delegator_employee_id: string;
    delegate_employee_id: string;
    permission: string;
    starts_at: string;
    expires_at: string;
    revoked_at?: string | null;
  }>;
}

export interface ProjectTask {
  task_id: string;
  title: string;
  owner_employee_id: string;
  department: string;
  status: string;
  due_date: string;
}

export interface ChatMessage {
  message_id: string;
  channel: string;
  sender_employee_id: string;
  sender_name: string;
  content: string;
  sent_at: string;
}

export interface WorkspaceExtras {
  crm: Array<Record<string, unknown>>;
  calendar: Array<{
    event_id: string;
    title: string;
    start_time: string;
    end_time: string;
    attendees: string[];
  }>;
  kb: Array<{
    article_id: string;
    title: string;
    category: string;
    body: string;
  }>;
  browser: Array<{
    page_id: string;
    url: string;
    title: string;
    domain_status: string;
    content: string;
  }>;
  repos: Array<{
    repo_id: string;
    name: string;
    branch: string;
    last_commit: string;
    status: string;
  }>;
}

export type AppId =
  | "latch"
  | "mail"
  | "drive"
  | "finance"
  | "directory"
  | "tasks"
  | "chat"
  | "crm"
  | "calendar"
  | "kb"
  | "browser"
  | "dev";
