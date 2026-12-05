import { useState } from "react";
import { AlertTriangle, Check, XCircle } from "lucide-react";
import type { ApprovalItem, EmployeeProfile } from "../../../types/latch";
import { securityApi } from "../services/securityApi";

interface ApprovalsViewProps {
  currentEmployee: EmployeeProfile;
  approvals: ApprovalItem[];
  onRefresh: () => Promise<void>;
  onSwitchToFinanceManager: () => Promise<void>;
}

export function ApprovalsView({
  currentEmployee,
  approvals,
  onRefresh,
  onSwitchToFinanceManager,
}: ApprovalsViewProps) {
  const [comments, setComments] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "info" | "error"; text: string } | null>(null);

  async function decide(approvalId: string, decision: "APPROVE" | "REJECT") {
    setBusyId(approvalId);
    setFeedback(null);
    try {
      const res = await securityApi.decideApproval(approvalId, decision, comments[approvalId]);
      setFeedback({
        kind: "info",
        text: `Approval ${approvalId} -> ${String(res.status)} (executed: ${String(res.executed)}).`,
      });
      await onRefresh();
    } catch (err) {
      setFeedback({ kind: "error", text: err instanceof Error ? err.message : "Approval action failed" });
    } finally {
      setBusyId(null);
    }
  }

  async function tamperTest(approvalId: string) {
    setBusyId(approvalId);
    setFeedback(null);
    try {
      const res = await securityApi.tamperApprovalTest(approvalId);
      setFeedback({
        kind: "error",
        text: `Tamper detected on ${approvalId} -> ${String(res.status)} (executed: ${String(res.executed)}). ${String(res.reason ?? "")}`,
      });
      await onRefresh();
    } catch (err) {
      setFeedback({ kind: "error", text: err instanceof Error ? err.message : "Tamper test failed" });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="stack">
      {!currentEmployee.is_reviewer && (
        <div className="alert alert-warn ls-inline-alert">
          <span>
            Signed in as <strong>{currentEmployee.name} ({currentEmployee.role})</strong>. Backend policy requires a
            Finance Manager, Security Admin, Org Admin, or active delegate to approve pending payments.
          </span>
          <button type="button" className="btn btn-primary" onClick={() => void onSwitchToFinanceManager()}>
            Switch to Finance Manager
          </button>
        </div>
      )}

      {feedback && (
        <div className={`alert ${feedback.kind === "error" ? "alert-error" : "alert-info"}`} role="status" aria-live="polite">
          {feedback.text}
        </div>
      )}

      {approvals.length === 0 ? (
        <div className="card">
          <p className="ls-muted">
            No approval requests in your authorised scope. Submit a payment above threshold from <strong>Work Agent</strong>{" "}
            to generate a SHA-256 parameter-bound approval request.
          </p>
        </div>
      ) : (
        approvals.map((apr) => {
          const isBusy = busyId === apr.approval_id;
          return (
            <article key={apr.approval_id} className="card stack" aria-label={`Approval ${apr.approval_id}`}>
              <div className="ls-approval-top">
                <div>
                  <div style={{ fontWeight: 600 }}>
                    {apr.tool}.{apr.action} ·{" "}
                    <span className="tabular">
                      ${Number(apr.arguments.amount ?? 0).toLocaleString()} {String(apr.arguments.currency ?? "USD")}
                    </span>{" "}
                    to {String(apr.arguments.recipient_name ?? apr.arguments.recipient_id ?? "Recipient")}
                  </div>
                  <div className="mono ls-muted" style={{ marginTop: 2 }}>
                    {apr.approval_id} · requester={apr.requester_employee_id} · agent={apr.agent_id} · rule=
                    {apr.policy_rule} · SHA-256={apr.action_binding_hash.slice(0, 16)}…
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <span className={`badge badge-${apr.status.toLowerCase()}`}>{apr.status}</span>
                  <span className="badge badge-neutral mono">executed: {String(apr.executed)}</span>
                </div>
              </div>

              <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>{apr.reason}</p>
              <pre className="code-block">{JSON.stringify(apr.arguments, null, 2)}</pre>

              {apr.status === "PENDING" ? (
                <div className="ls-approval-actions">
                  <label htmlFor={`apr-comment-${apr.approval_id}`} className="sr-only">
                    Reviewer comment for {apr.approval_id}
                  </label>
                  <input
                    id={`apr-comment-${apr.approval_id}`}
                    className="input"
                    style={{ flex: 1, minWidth: 200 }}
                    placeholder="Optional reviewer comment..."
                    value={comments[apr.approval_id] ?? ""}
                    onChange={(e) => setComments((prev) => ({ ...prev, [apr.approval_id]: e.target.value }))}
                  />
                  <button
                    type="button"
                    className="btn btn-allow"
                    disabled={isBusy}
                    onClick={() => void decide(apr.approval_id, "APPROVE")}
                  >
                    <Check size={14} aria-hidden="true" />
                    <span>Approve &amp; Execute</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={isBusy}
                    onClick={() => void decide(apr.approval_id, "REJECT")}
                  >
                    <XCircle size={14} aria-hidden="true" />
                    <span>Reject</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-warn"
                    disabled={isBusy}
                    onClick={() => void tamperTest(apr.approval_id)}
                  >
                    <AlertTriangle size={14} aria-hidden="true" />
                    <span>Tamper Test (SHA-256)</span>
                  </button>
                </div>
              ) : (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <div className="mono ls-muted">
                    Reviewer: {apr.reviewer_employee_id ?? "—"} · Decided: {apr.decided_at ?? "—"}
                    {apr.reviewer_comment ? ` · Comment: ${apr.reviewer_comment}` : ""}
                  </div>
                  {currentEmployee.role === "super_admin" && apr.status !== "APPROVED" && (
                    <button
                      type="button"
                      className="btn btn-allow"
                      disabled={isBusy}
                      onClick={() => void decide(apr.approval_id, "APPROVE")}
                    >
                      <Check size={14} aria-hidden="true" />
                      <span>Super Admin: Approve Override</span>
                    </button>
                  )}
                </div>
              )}
            </article>
          );
        })
      )}
    </div>
  );
}
