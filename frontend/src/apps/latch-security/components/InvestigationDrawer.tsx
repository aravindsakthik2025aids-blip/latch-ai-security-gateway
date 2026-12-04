import { useEffect } from "react";
import { X } from "lucide-react";
import type { AuditEvent } from "../../../types/latch";

interface InvestigationDrawerProps {
  event: AuditEvent | null;
  allEvents: AuditEvent[];
  onClose: () => void;
}

export function InvestigationDrawer({ event, allEvents, onClose }: InvestigationDrawerProps) {
  useEffect(() => {
    if (!event) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [event, onClose]);

  if (!event) return null;

  const related = allEvents.filter(
    (e) =>
      e.audit_event_id !== event.audit_event_id &&
      ((event.run_id && e.run_id === event.run_id) || e.request_id === event.request_id)
  );

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div
        className="drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ls-drawer-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ls-drawer-header">
          <div>
            <h2 id="ls-drawer-title" className="ls-drawer-title">
              Investigation Details
            </h2>
            <div className="mono ls-muted">{event.audit_event_id}</div>
          </div>
          <button type="button" className="btn" onClick={onClose} aria-label="Close investigation details">
            <X size={14} aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>

        <div>
          <div className="kv-row">
            <span className="kv-key">Stage</span>
            <span className="mono">{event.stage}</span>
          </div>
          <div className="kv-row">
            <span className="kv-key">Gateway Decision</span>
            <span className={`badge badge-${event.decision.toLowerCase()}`}>{event.decision}</span>
          </div>
          <div className="kv-row">
            <span className="kv-key">Executed</span>
            <span className="mono">{String(event.executed)}</span>
          </div>
          <div className="kv-row">
            <span className="kv-key">Policy Rule</span>
            <span className="mono">{event.policy_rule ?? "—"}</span>
          </div>
          <div className="kv-row">
            <span className="kv-key">Organisation</span>
            <span className="mono">{event.organisation_id}</span>
          </div>
          <div className="kv-row">
            <span className="kv-key">Initiating Employee</span>
            <span className="mono">{event.employee_id}</span>
          </div>
          <div className="kv-row">
            <span className="kv-key">Agent</span>
            <span className="mono">{event.agent_id ?? "—"}</span>
          </div>
          <div className="kv-row">
            <span className="kv-key">Requested Tool &amp; Action</span>
            <span className="mono">
              {event.tool}.{event.action}
            </span>
          </div>
          <div className="kv-row">
            <span className="kv-key">Approval / Reviewer</span>
            <span className="mono">
              {event.approval_id ?? "—"} / {event.approver_id ?? "—"}
            </span>
          </div>
          <div className="kv-row">
            <span className="kv-key">State Change</span>
            <span>{event.state_change ?? "None"}</span>
          </div>
          <div className="kv-row">
            <span className="kv-key">Timestamp (UTC)</span>
            <span className="mono">{event.timestamp}</span>
          </div>
        </div>

        <div>
          <div className="card-title">Original Request Objective</div>
          <div className="code-block">{event.task_objective ?? "—"}</div>
        </div>

        <div>
          <div className="card-title">Policy Evaluation Reason</div>
          <div className="code-block">{event.reason}</div>
        </div>

        <div>
          <div className="card-title">Tool Parameters</div>
          <pre className="code-block">{JSON.stringify(event.arguments, null, 2)}</pre>
        </div>

        {related.length > 0 && (
          <div>
            <div className="card-title">Related Audit Events ({related.length})</div>
            <div className="stack">
              {related.slice(0, 8).map((rel) => (
                <div key={rel.audit_event_id} className="ls-related-row">
                  <span className="mono">{rel.stage}</span>
                  <span className="mono">
                    {rel.tool}.{rel.action}
                  </span>
                  <span className={`badge badge-${rel.decision.toLowerCase()}`}>{rel.decision}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
