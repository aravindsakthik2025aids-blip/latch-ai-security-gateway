import { useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, Clock, KeyRound, ShieldAlert } from "lucide-react";
import { navigateToDemoTarget } from "../../../demo/simulationEngine";
import { latchApi } from "../../../services/api";
import { useOptionalSession } from "../../../shared/context/SessionContext";
import type { AgentStepResult, PasswordVerifyResponse } from "../../../types/latch";
import { deriveStepStatus } from "../types/workAgent";

interface ToolActionCardProps {
  step: AgentStepResult;
}

export function ToolActionCard({ step }: ToolActionCardProps) {
  const session = useOptionalSession();
  const status = deriveStepStatus(step);
  const [passwordInput, setPasswordInput] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<PasswordVerifyResponse | null>(null);

  const statusTone =
    status === "Completed"
      ? "allow"
      : status === "Blocked" || status === "Failed"
        ? "block"
        : "warn";

  const StatusIcon =
    status === "Completed"
      ? CheckCircle2
      : status === "Blocked"
        ? ShieldAlert
        : status === "Waiting for approval"
          ? Clock
          : AlertTriangle;

  async function handleVerifyPassword(e: FormEvent) {
    e.preventDefault();
    if (!step.password_challenge_id || !passwordInput.trim() || verifying) return;
    setVerifying(true);
    try {
      const res = await latchApi.verifyPasswordChallenge(step.password_challenge_id, passwordInput);
      setVerifyResult(res);
      setPasswordInput("");
      session?.notifyDataChanged();
    } catch (err) {
      setVerifyResult({
        verified: false,
        status: "ERROR",
        reason: err instanceof Error ? err.message : "Password verification failed",
      });
    } finally {
      setVerifying(false);
    }
  }

  return (
    <article
      className={`wa-step-card wa-tone-${statusTone}`}
      aria-label={`Step ${step.step_number}: ${step.step_title} — ${status}`}
    >
      <div className="wa-step-header">
        <div className="wa-step-title-block">
          <span className="wa-step-num mono">#{step.step_number}</span>
          <div>
            <div className="wa-step-title">{step.step_title}</div>
            <div className="wa-step-tool mono">
              Tool request: <strong>{step.tool}.{step.action}</strong> · Policy: {step.policy_rule}
            </div>
          </div>
        </div>

        <div className="wa-step-badges">
          <span className={`badge badge-${statusTone === "allow" ? "allow" : statusTone === "block" ? "block" : "require_approval"}`}>
            <StatusIcon size={12} aria-hidden="true" style={{ marginRight: 4 }} />
            {status}
          </span>
          <span className="badge badge-neutral mono">Gateway: {step.decision}</span>
          <span className="badge badge-neutral mono">Executed: {String(step.executed)}</span>
          {typeof step.trust_score === "number" && (
            <span className="badge badge-info mono">Trust: {step.trust_score}/100</span>
          )}
          {step.anomaly_risk && step.anomaly_risk !== "normal" && (
            <span className="badge badge-block mono">Anomaly: {step.anomaly_risk}</span>
          )}
        </div>
      </div>

      <p className="wa-step-reason">{step.reason}</p>

      {step.decision === "REQUIRE_APPROVAL" && step.approval_id && (
        <div className="wa-approval-notice" role="status" style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Clock size={14} aria-hidden="true" />
            <span>
              Action held by LATCH Gateway (Approval <code className="mono">{step.approval_id}</code>). Zero funds or state
              changes executed. An authorised reviewer must decide in <strong>LATCH Security</strong> or <strong>Payments</strong>.
            </span>
          </div>

          {step.password_challenge_id && (
            <form
              onSubmit={(e) => void handleVerifyPassword(e)}
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 8,
                paddingTop: 6,
                borderTop: "1px solid rgba(148, 163, 184, 0.25)",
              }}
            >
              <KeyRound size={14} aria-hidden="true" />
              <label htmlFor={`pwd-input-${step.request_id}`} style={{ fontSize: 12, fontWeight: 600 }}>
                Task Authorization Password ({step.password_challenge_id}):
              </label>
              <input
                id={`pwd-input-${step.request_id}`}
                type="password"
                className="input"
                style={{ width: 200, padding: "4px 8px", fontSize: 12 }}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Enter demo password"
                disabled={verifying || verifyResult?.verified === true || verifyResult?.status === "LOCKED"}
              />
              <button
                type="submit"
                className="btn btn-primary"
                style={{ padding: "5px 10px", fontSize: 12 }}
                disabled={verifying || !passwordInput.trim() || verifyResult?.verified === true || verifyResult?.status === "LOCKED"}
              >
                {verifying ? "Checking..." : verifyResult?.verified ? "Verified" : "Verify Password"}
              </button>
              <button
                type="button"
                className="btn"
                style={{ padding: "5px 10px", fontSize: 12 }}
                onClick={() => navigateToDemoTarget({ appId: "payments", paymentsTab: "approvals" })}
              >
                Open Payments Approvals
              </button>
              {verifyResult && (
                <span
                  role="status"
                  style={{
                    width: "100%",
                    fontSize: 11.5,
                    color: verifyResult.verified ? "#4ade80" : "#fca5a5",
                  }}
                >
                  {verifyResult.verified
                    ? "Password authorization verified. Separate Finance Manager approval is still required."
                    : verifyResult.reason ?? `Verification failed (${verifyResult.status})`}
                </span>
              )}
            </form>
          )}
        </div>
      )}

      {step.decision === "BLOCK" && (
        <div className="wa-blocked-notice" role="status">
          <ShieldAlert size={14} aria-hidden="true" />
          <span>Blocked by LATCH Security Gateway. Protected tool was not invoked.</span>
        </div>
      )}

      <details className="wa-step-details">
        <summary>Inspect proposed arguments &amp; verified outcome</summary>
        <pre className="code-block">
          {JSON.stringify(
            {
              tool: step.tool,
              action: step.action,
              arguments: step.arguments,
              gateway_decision: step.decision,
              executed: step.executed,
              execution_result: step.execution_result ?? null,
            },
            null,
            2
          )}
        </pre>
      </details>
    </article>
  );
}
