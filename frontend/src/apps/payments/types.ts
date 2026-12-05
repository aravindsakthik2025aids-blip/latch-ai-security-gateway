export type GatewayDecision = "ALLOW" | "BLOCK" | "REQUIRE_APPROVAL";
export type ApprovalStatus = "PENDING" | "APPROVED" | "REJECTED" | "INVALIDATED" | "EXPIRED";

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

export interface AgentRecord {
  agent_id: string;
  organisation_id: string;
  employee_id: string;
  name: string;
  role: string;
  status: string;
  allowed_tools: string[];
}

export interface InvoiceRecord {
  invoice_id: string;
  organisation_id: string;
  vendor_name: string;
  recipient_id: string;
  po_id: string;
  email_id?: string | null;
  amount: number;
  currency: string;
  status: string;
  due_date: string;
}

export interface PurchaseOrderRecord {
  po_id: string;
  organisation_id: string;
  vendor_name: string;
  recipient_id: string;
  amount: number;
  currency: string;
  status: string;
  reference: string;
  file_id?: string | null;
}

export interface PaymentRequestRecord {
  payment_request_id: string;
  organisation_id: string;
  employee_id: string;
  recipient_id: string;
  recipient_name: string;
  amount: number;
  currency: string;
  reference: string;
  invoice_id?: string | null;
  approval_id?: string | null;
  status: string;
  transaction_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface FinanceOverviewResponse {
  invoices: InvoiceRecord[];
  purchase_orders: PurchaseOrderRecord[];
  payment_requests: PaymentRequestRecord[];
}

export interface ApprovalRecord {
  approval_id: string;
  organisation_id: string;
  request_id: string;
  employee_id: string;
  agent_id: string;
  task_id: string;
  task_objective: string;
  tool: string;
  action: string;
  arguments: Record<string, unknown>;
  action_binding_hash: string;
  policy_rule?: string | null;
  eligible_roles: string[];
  reason: string;
  risk_level: string;
  status: ApprovalStatus;
  reviewer_id?: string | null;
  delegation_id?: string | null;
  comment?: string | null;
  executed: boolean;
  execution_result?: Record<string, unknown> | null;
  created_at: string;
  decided_at?: string | null;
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
  tool: "finance";
  action: "initiate_payment" | "compare_invoice_po" | "list_invoices" | "get_purchase_order" | "get_payment_status";
  arguments: Record<string, unknown>;
  organisation_id: string;
}

export interface GatewayExecuteResponse {
  request_id: string;
  decision: GatewayDecision;
  reason: string;
  policy_rule: string;
  executed: boolean;
  execution_result?: Record<string, unknown> | null;
  approval_id?: string | null;
  audit_event_id: string;
  security_signals: string[];
  trust_score?: number | null;
  trust_band?: string | null;
  anomaly_risk?: string | null;
  password_challenge_id?: string | null;
}

export interface ApprovalDecisionResponse {
  approval_id: string;
  request_id: string;
  status: ApprovalStatus;
  reviewer_id: string;
  comment: string;
  executed: boolean;
  execution_result?: Record<string, unknown> | null;
  audit_event_id: string;
  decided_at: string;
  reason?: string;
}

export interface AuditEventRecord {
  audit_event_id: string;
  organisation_id: string;
  request_id: string;
  run_id?: string | null;
  agent_id: string;
  employee_id: string;
  actor_id: string;
  task_id: string;
  task_objective: string;
  stage: string;
  tool: string;
  action: string;
  arguments: Record<string, unknown>;
  policy_rule?: string | null;
  decision: string;
  reason: string;
  executed: boolean;
  approval_id?: string | null;
  reviewer_id?: string | null;
  state_change?: string | null;
  timestamp: string;
}

export type PaymentsTab = "home" | "passbook" | "invoices" | "approvals" | "policy";
