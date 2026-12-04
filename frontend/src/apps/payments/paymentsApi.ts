import { setSessionCredentials } from "../../services/api";
import type {
  AgentRecord,
  ApprovalDecisionResponse,
  ApprovalRecord,
  AuditEventRecord,
  EmployeeProfile,
  FinanceOverviewResponse,
  GatewayExecuteRequest,
  GatewayExecuteResponse,
} from "./types";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8000";

let sessionToken: string | null = null;
let sessionEmployeeId = "employee_001";

export function syncPaymentSession(token: string | null, employeeId: string): void {
  sessionToken = token;
  sessionEmployeeId = employeeId;
  setSessionCredentials(token, employeeId);
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init?.headers as Record<string, string> | undefined),
  };

  if (sessionToken) {
    headers["X-Session-Token"] = sessionToken;
  } else if (sessionEmployeeId) {
    headers["X-Employee-Id"] = sessionEmployeeId;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const payload = (await res.json()) as { detail?: unknown };
      detail = typeof payload.detail === "string" ? payload.detail : JSON.stringify(payload);
    } catch {
      // Keep status text fallback when body is not JSON
    }
    throw new Error(detail);
  }
  return (await res.json()) as T;
}

export const paymentsApi = {
  health: () => requestJson<{ status: string; service: string }>("/health"),

  listEmployees: () => requestJson<{ employees: EmployeeProfile[] }>("/api/v1/auth/employees"),

  getCurrentEmployee: () => requestJson<{ employee: EmployeeProfile }>("/api/v1/auth/me"),

  switchSession: (employee_id: string) =>
    requestJson<{ session_token: string; simulated_session: boolean; employee: EmployeeProfile }>(
      "/api/v1/auth/switch",
      {
        method: "POST",
        body: JSON.stringify({ employee_id }),
      }
    ),

  listAgents: () => requestJson<{ agents: AgentRecord[] }>("/api/v1/agents"),

  getFinanceOverview: () => requestJson<FinanceOverviewResponse>("/api/v1/apps/finance"),

  listApprovals: () => requestJson<{ approvals: ApprovalRecord[] }>("/api/v1/approvals"),

  listAuditEvents: (search?: string) => {
    const qs = new URLSearchParams();
    if (search) qs.set("search", search);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return requestJson<{ total: number; events: AuditEventRecord[] }>(`/api/v1/audit/events${suffix}`);
  },

  executeGateway: (payload: GatewayExecuteRequest) =>
    requestJson<GatewayExecuteResponse>("/api/v1/gateway/execute", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  decideApproval: (
    approvalId: string,
    reviewerId: string,
    decision: "APPROVE" | "REJECT",
    comment: string
  ) =>
    requestJson<ApprovalDecisionResponse>(`/api/v1/approvals/${approvalId}/decision`, {
      method: "POST",
      body: JSON.stringify({
        reviewer_id: reviewerId,
        decision,
        comment,
      }),
    }),

  tamperApprovalTest: (
    approvalId: string,
    reviewerId: string,
    tamperedAmount = 48000,
    tamperedRecipient = "Attacker Shell Corp"
  ) =>
    requestJson<ApprovalDecisionResponse>(`/api/v1/approvals/${approvalId}/tamper-test`, {
      method: "POST",
      body: JSON.stringify({
        reviewer_id: reviewerId,
        tampered_amount: tamperedAmount,
        tampered_recipient: tamperedRecipient,
        comment: "Simulated parameter tampering test from LATCH Pay",
      }),
    }),
};
