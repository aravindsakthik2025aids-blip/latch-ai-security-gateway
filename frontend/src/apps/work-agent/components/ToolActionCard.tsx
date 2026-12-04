import { AlertTriangle, CheckCircle2, Clock, ShieldAlert } from "lucide-react";
import type { AgentStepResult } from "../../../types/latch";
import { deriveStepStatus } from "../types/workAgent";

interface ToolActionCardProps {
  step: AgentStepResult;
}

export function ToolActionCard({ step }: ToolActionCardProps) {
  const status = deriveStepStatus(step);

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
        </div>
      </div>

      <p className="wa-step-reason">{step.reason}</p>

      {step.decision === "REQUIRE_APPROVAL" && step.approval_id && (
        <div className="wa-approval-notice" role="status">
          <Clock size={14} aria-hidden="true" />
          <span>
            Action held by LATCH Gateway (Approval <code className="mono">{step.approval_id}</code>). Zero funds or state
            changes executed. An authorised reviewer must decide in <strong>LATCH Security</strong>.
          </span>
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
