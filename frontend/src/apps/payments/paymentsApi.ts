import { simulationEngine } from "../../demo/simulationEngine";
import { setSessionCredentials } from "../../services/api";
import type { PasswordVerifyResponse, SecurityInnovationsOverview } from "../../types/latch";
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

export function syncPaymentSession(token: string | null, employeeId: string): void {
  setSessionCredentials(token, employeeId);
}

export const paymentsApi = {
  health: (): Promise<{ status: string; service: string }> => simulationEngine.health(),

  listEmployees: async (): Promise<{ employees: EmployeeProfile[] }> => {
    const res = await simulationEngine.listEmployees();
    return {
      employees: res.employees.map((e) => ({
        ...e,
        active: e.active ?? true,
      })),
    };
  },

  getCurrentEmployee: async (): Promise<{ employee: EmployeeProfile }> => {
    const res = await simulationEngine.getCurrentEmployee();
    return {
      employee: {
        ...res.employee,
        active: res.employee.active ?? true,
      },
    };
  },

  switchSession: async (
    employee_id: string
  ): Promise<{ session_token: string; simulated_session: boolean; employee: EmployeeProfile }> => {
    const res = await simulationEngine.switchSession(employee_id);
    return {
      ...res,
      employee: {
        ...res.employee,
        active: res.employee.active ?? true,
      },
    };
  },

  listAgents: async (): Promise<{ agents: AgentRecord[] }> => {
    const res = await simulationEngine.listAgents();
    return {
      agents: res.agents.map((a) => ({
        ...a,
        role: "Work Agent",
      })),
    };
  },

  getFinanceOverview: (): Promise<FinanceOverviewResponse> => simulationEngine.getFinanceOverview(),

  listApprovals: (): Promise<{ approvals: ApprovalRecord[] }> =>
    simulationEngine.listPaymentApprovals(),

  listAuditEvents: async (
    search?: string
  ): Promise<{ total: number; events: AuditEventRecord[] }> => {
    const res = await simulationEngine.listAuditEvents({ search });
    return {
      total: res.total,
      events: res.events.map((e) => ({
        audit_event_id: e.audit_event_id,
        organisation_id: e.organisation_id,
        request_id: e.request_id,
        run_id: e.run_id ?? null,
        agent_id: e.agent_id ?? "agent_001",
        employee_id: e.employee_id,
        actor_id: e.actor_id,
        task_id: e.task_id ?? "task_pay",
        task_objective: e.task_objective ?? "",
        stage: e.stage,
        tool: e.tool,
        action: e.action,
        arguments: e.arguments,
        policy_rule: e.policy_rule,
        decision: e.decision,
        reason: e.reason,
        executed: e.executed,
        approval_id: e.approval_id,
        reviewer_id: e.approver_id,
        state_change: e.state_change,
        timestamp: e.timestamp,
      })),
    };
  },

  executeGateway: (payload: GatewayExecuteRequest): Promise<GatewayExecuteResponse> =>
    simulationEngine.executeGateway(payload),

  decideApproval: (
    approvalId: string,
    reviewerId: string,
    decision: "APPROVE" | "REJECT",
    comment: string
  ): Promise<ApprovalDecisionResponse> =>
    simulationEngine.decideApproval(approvalId, decision, comment, reviewerId),

  tamperApprovalTest: (
    approvalId: string,
    reviewerId: string,
    tamperedAmount = 48000,
    tamperedRecipient = "Attacker Shell Corp"
  ): Promise<ApprovalDecisionResponse> =>
    simulationEngine.tamperApprovalTest(
      approvalId,
      tamperedAmount,
      tamperedRecipient,
      "Simulated parameter tampering test from LATCH Pay",
      reviewerId
    ),

  getSecurityInnovations: (): Promise<SecurityInnovationsOverview> =>
    simulationEngine.getSecurityInnovations(),

  verifyPasswordChallenge: (
    challenge_id: string,
    password: string
  ): Promise<PasswordVerifyResponse> =>
    simulationEngine.verifyPasswordChallenge(challenge_id, password),

  superAdminOverridePayment: (
    paymentRequestId: string,
    reviewerEmployeeId?: string
  ): Promise<{ payment_request_id: string; status: string; transaction_id: string; audit_event_id: string }> =>
    simulationEngine.superAdminOverridePayment(paymentRequestId, reviewerEmployeeId),
};
