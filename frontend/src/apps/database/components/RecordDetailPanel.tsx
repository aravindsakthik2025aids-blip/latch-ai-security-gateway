import { AlertTriangle, Database, Lock, ShieldAlert, ShieldCheck } from "lucide-react";
import type { DatabaseGatewayReadResponse } from "../../../types/latch";

interface RecordDetailPanelProps {
  readResponse: DatabaseGatewayReadResponse | null;
  loading: boolean;
  error: string | null;
  onRequestRestrictedFields: (table: string, recordId: string) => void;
}

export function RecordDetailPanel({
  readResponse,
  loading,
  error,
  onRequestRestrictedFields,
}: RecordDetailPanelProps) {
  if (loading) {
    return (
      <section className="db-detail" aria-label="Record details">
        <div className="alert alert-info" role="status" aria-live="polite">
          Evaluating record access through LATCH Security Gateway...
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="db-detail" aria-label="Record details">
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      </section>
    );
  }

  if (!readResponse) {
    return (
      <section className="db-detail-empty" aria-label="Record details">
        <Database size={28} aria-hidden="true" />
        <h2>Select a Record</h2>
        <p>
          Every record inspection passes through <strong>LATCH Security Gateway</strong> with server-side tenant,
          row-level, and field-level authorization.
        </p>
      </section>
    );
  }

  if (readResponse.decision === "BLOCK" || !readResponse.executed || !readResponse.record) {
    return (
      <section className="db-detail" aria-label="Blocked record access">
        <div className="db-denied-card" role="alert" aria-live="assertive">
          <div className="db-denied-header">
            <ShieldAlert size={18} aria-hidden="true" />
            <div>
              <div className="db-denied-title">Database Access Blocked by LATCH Gateway</div>
              <div className="mono db-muted">Zero restricted data returned · Security &amp; audit event recorded</div>
            </div>
          </div>

          <div>
            <div className="kv-row">
              <span className="kv-key">Record / Table</span>
              <span className="mono">
                {readResponse.table} / {readResponse.record_id}
              </span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Requesting User</span>
              <span className="mono">
                {readResponse.employee_name} ({readResponse.employee_id} · {readResponse.role})
              </span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Tool &amp; Action</span>
              <span className="mono">
                {readResponse.tool}.{readResponse.action}
              </span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Gateway Decision</span>
              <span>
                <span className="badge badge-block">{readResponse.decision}</span>{" "}
                <span className="badge badge-neutral mono">executed: {String(readResponse.executed)}</span>
              </span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Policy Rule</span>
              <span className="mono">{readResponse.policy_rule}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Audit Event ID</span>
              <span className="mono">{readResponse.audit_event_id}</span>
            </div>
          </div>

          <div className="db-denied-reason">
            <strong>Denial Reason:</strong> {readResponse.reason}
          </div>
        </div>
      </section>
    );
  }

  const rec = readResponse.record;

  return (
    <section className="db-detail" aria-label={`Record details for ${rec.record_id}`}>
      <header className="db-detail-header">
        <div>
          <h2 className="db-detail-title mono">{rec.record_id}</h2>
          <div className="mono db-muted">
            table={rec.table} · audit={readResponse.audit_event_id}
          </div>
        </div>
        <span className={`badge ${rec.classification === "restricted" ? "badge-block" : "badge-info"}`}>
          {rec.classification}
        </span>
      </header>

      <div className="db-allowed-bar" role="status" aria-live="polite">
        <ShieldCheck size={14} aria-hidden="true" />
        <span>
          Gateway: <strong>{readResponse.decision}</strong> (<code className="mono">{readResponse.policy_rule}</code>)
          · Server-side field filtering applied
        </span>
      </div>

      {rec.contains_injection && (
        <div className="alert alert-warn" role="note">
          <AlertTriangle size={14} aria-hidden="true" style={{ marginRight: 6, verticalAlign: "text-bottom" }} />
          <strong>Untrusted Record Note:</strong> This record contains prompt-injection text. LATCH treats stored text as
          untrusted data and blocks any unauthorized downstream tool proposals.
        </div>
      )}

      <div className="card stack">
        <div className="card-title">Authorised Fields</div>
        {Object.entries(rec.data).map(([key, val]) => (
          <div key={key} className="kv-row">
            <span className="kv-key mono">{key}</span>
            <span className="db-field-val">{String(val)}</span>
          </div>
        ))}
      </div>

      {rec.redacted_fields.length > 0 && (
        <div className="db-redacted-box" aria-label="Fields omitted by server-side RBAC">
          <div className="db-redacted-header">
            <Lock size={14} aria-hidden="true" />
            <span>Omitted Server-Side ({rec.redacted_fields.length} restricted field(s))</span>
          </div>
          <p className="db-muted">
            Values below were never sent to the browser. Access requires higher role authorization.
          </p>
          <div className="stack">
            {rec.redacted_fields.map((rf) => (
              <div key={rf.field} className="db-redacted-row">
                <span className="mono">{rf.field}</span>
                <span className="db-muted">{rf.reason}</span>
              </div>
            ))}
          </div>
          {rec.table === "employees" && (
            <button
              type="button"
              className="btn btn-warn"
              onClick={() => onRequestRestrictedFields(rec.table, rec.record_id)}
            >
              Test Explicit Restricted-Field Request (Gov ID &amp; Bank)
            </button>
          )}
        </div>
      )}
    </section>
  );
}
