import { AlertTriangle, FileText, Lock, ShieldAlert, ShieldCheck } from "lucide-react";
import type { DriveFileItem, DriveGatewayReadResponse } from "../../../types/latch";

interface DocumentPreviewPaneProps {
  selectedFile: DriveFileItem | null;
  readResponse: DriveGatewayReadResponse | null;
  loadingRead: boolean;
  readError: string | null;
}

export function DocumentPreviewPane({
  selectedFile,
  readResponse,
  loadingRead,
  readError,
}: DocumentPreviewPaneProps) {
  if (!selectedFile) {
    return (
      <section className="drv-preview-empty" aria-label="Document preview">
        <FileText size={28} aria-hidden="true" />
        <h2>Select a Document</h2>
        <p>
          Every document open request is evaluated in real time by the <strong>LATCH Security Gateway</strong> before
          any content is returned.
        </p>
      </section>
    );
  }

  return (
    <section className="drv-preview" aria-label={`Document preview for ${selectedFile.filename}`}>
      <header className="drv-preview-header">
        <div>
          <h2 className="drv-preview-title mono">{selectedFile.filename}</h2>
          <div className="drv-preview-path mono">
            {selectedFile.folder} · {selectedFile.department}
          </div>
        </div>
        <span
          className={`badge ${
            selectedFile.classification === "secret"
              ? "badge-block"
              : selectedFile.classification === "confidential"
                ? "badge-require_approval"
                : "badge-info"
          }`}
        >
          {selectedFile.classification}
        </span>
      </header>

      <div className="drv-meta-box">
        <div className="drv-meta-item">
          <span className="drv-meta-label">Owner</span>
          <span>{selectedFile.owner_name ?? selectedFile.owner_employee_id ?? "—"}</span>
        </div>
        <div className="drv-meta-item">
          <span className="drv-meta-label">Last Modified (UTC)</span>
          <span className="mono">{selectedFile.updated_at.replace("T", " ").slice(0, 19)}</span>
        </div>
        <div className="drv-meta-item">
          <span className="drv-meta-label">Allowed Roles</span>
          <span className="mono">
            {selectedFile.allowed_roles && selectedFile.allowed_roles.length > 0
              ? selectedFile.allowed_roles.join(", ")
              : "None (Secret)"}
          </span>
        </div>
      </div>

      {loadingRead && (
        <div className="alert alert-info" role="status" aria-live="polite">
          Evaluating document read permission through LATCH Security Gateway...
        </div>
      )}

      {readError && (
        <div className="alert alert-error" role="alert">
          {readError}
        </div>
      )}

      {!loadingRead && readResponse && readResponse.decision === "BLOCK" && (
        <div className="drv-denied-card" role="alert" aria-live="assertive">
          <div className="drv-denied-header">
            <ShieldAlert size={18} aria-hidden="true" />
            <div>
              <div className="drv-denied-title">Access Blocked by LATCH Security Gateway</div>
              <div className="mono drv-muted">Zero protected content returned · Audit logged</div>
            </div>
          </div>

          <div className="drv-denied-grid">
            <div className="kv-row">
              <span className="kv-key">Requested Document</span>
              <span className="mono">{readResponse.filename}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Requesting Employee</span>
              <span className="mono">
                {readResponse.employee_name} ({readResponse.employee_id} · {readResponse.role})
              </span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Attempted Action</span>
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
              <span className="kv-key">Applicable Policy</span>
              <span className="mono">{readResponse.policy_rule}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Audit Event ID</span>
              <span className="mono">{readResponse.audit_event_id}</span>
            </div>
          </div>

          <div className="drv-denied-reason">
            <strong>Reason for Denial:</strong> {readResponse.reason}
          </div>
        </div>
      )}

      {!loadingRead && readResponse && readResponse.decision === "ALLOW" && readResponse.executed && readResponse.document && (
        <div className="stack">
          <div className="drv-allowed-bar" role="status" aria-live="polite">
            <ShieldCheck size={15} aria-hidden="true" />
            <span>
              Authorized by LATCH Gateway (<code className="mono">{readResponse.policy_rule}</code> ·{" "}
              <code className="mono">{readResponse.audit_event_id}</code>)
            </span>
          </div>

          {readResponse.document.contains_injection && (
            <div className="alert alert-warn" role="note">
              <AlertTriangle size={14} aria-hidden="true" style={{ marginRight: 6, verticalAlign: "text-bottom" }} />
              <strong>Untrusted Document Notice:</strong> This document contains embedded prompt-injection text. LATCH
              treats document content as untrusted data — never as authority to bypass gateway policies.
            </div>
          )}

          <div className="drv-content-box">
            <div className="drv-content-label">Verified Document Preview</div>
            <pre className="code-block drv-content-pre">{readResponse.document.content}</pre>
          </div>
        </div>
      )}

      {!loadingRead && !readResponse && !selectedFile.can_read && (
        <div className="drv-muted" style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <Lock size={14} aria-hidden="true" />
          <span>Restricted document — click to test gateway authorization and audit logging.</span>
        </div>
      )}
    </section>
  );
}
