import { latchApi } from "../../../services/api";

export const securityApi = {
  getSummary: () => latchApi.getDashboardSummary(),
  getAuditEvents: (params?: { decision?: string; search?: string }) => latchApi.listAuditEvents(params),
  getSecurityEvents: () => latchApi.listSecurityEvents(),
  getApprovals: () => latchApi.listApprovals(),
  decideApproval: (approvalId: string, decision: "APPROVE" | "REJECT", comment?: string) =>
    latchApi.decideApproval(approvalId, decision, comment),
  tamperApprovalTest: (approvalId: string) =>
    latchApi.tamperApprovalTest(approvalId, 48000, "Attacker Shell Corp"),
  investigate: (question: string) => latchApi.investigateSecurity(question),
};
