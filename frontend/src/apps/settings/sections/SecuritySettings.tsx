import { useEffect, useState } from "react";
import { KeyRound, Lock, RotateCcw, Save } from "lucide-react";
import { latchApi } from "../../../services/api";
import type { SecurityInnovationsOverview, SettingsPayload } from "../../../types/latch";
import { SettingsGroup, SettingsRow } from "../components/SettingsPrimitives";

interface SecuritySettingsProps {
  security: SettingsPayload["security"];
  role: string;
  saving: boolean;
  onSaveThreshold: (usd: number) => Promise<void>;
  onResetDemo?: () => Promise<void>;
  onNotify?: (kind: "info" | "error", text: string) => void;
}

export function SecuritySettings({
  security,
  role,
  saving,
  onSaveThreshold,
  onResetDemo,
  onNotify,
}: SecuritySettingsProps) {
  const [threshold, setThreshold] = useState(String(security.approval_threshold_usd));
  const [demoPwd, setDemoPwd] = useState("");
  const [pwdSaving, setPwdSaving] = useState(false);
  const [innovations, setInnovations] = useState<SecurityInnovationsOverview | null>(null);

  useEffect(() => {
    let active = true;
    const req = latchApi.getSecurityInnovations?.();
    if (!req) return;
    void req
      .then((res) => {
        if (active && res) setInnovations(res);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  async function handleSaveDemoPassword() {
    if (!demoPwd.trim() || pwdSaving) return;
    setPwdSaving(true);
    try {
      await latchApi.setupTaskPassword(demoPwd);
      setDemoPwd("");
      onNotify?.("info", "Updated demo task authorization password cleanly (stored only as a local hash).");
    } catch (err) {
      onNotify?.("error", err instanceof Error ? err.message : "Failed to save authorization password");
    } finally {
      setPwdSaving(false);
    }
  }

  async function handleSensitivityChange(val: "relaxed" | "balanced" | "strict") {
    try {
      const cfg = await latchApi.updateInnovationsConfig({ anomaly_sensitivity: val });
      setInnovations((prev) => (prev ? { ...prev, config: cfg } : prev));
      onNotify?.("info", `Updated behavioral anomaly sensitivity to "${val}".`);
    } catch (err) {
      onNotify?.("error", err instanceof Error ? err.message : "Failed to update sensitivity");
    }
  }

  return (
    <div className="os-set-stack">
      {!security.can_manage_security && (
        <div className="alert alert-warn" role="note">
          <Lock size={14} aria-hidden="true" style={{ marginRight: 6, verticalAlign: "text-bottom" }} />
          Read-only view for role <code className="mono">{role}</code>. Only <strong>Security Admin</strong> or{" "}
          <strong>Organisation Admin</strong> may update security thresholds.
        </div>
      )}

      <SettingsGroup
        title="Password-Based Task Authorization & Demo Controls"
        description="Configure the local authorization password used when sensitive tasks trigger step-up verification."
      >
        <SettingsRow
          title="Demo Authorization Password"
          description="Minimum 8 characters. Used in Work Agent and Payments authorization prompts; never displayed in UI text."
          htmlFor="sec-demo-password"
          control={
            <form
              className="os-inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSaveDemoPassword();
              }}
            >
              <input
                id="sec-demo-password"
                type="password"
                className="input"
                style={{ width: 190 }}
                value={demoPwd}
                onChange={(e) => setDemoPwd(e.target.value)}
                placeholder="Min 8 characters"
                disabled={pwdSaving}
              />
              <button type="submit" className="btn btn-primary" disabled={pwdSaving || demoPwd.trim().length < 8}>
                <KeyRound size={13} aria-hidden="true" />
                <span>{pwdSaving ? "Saving..." : "Set Password"}</span>
              </button>
            </form>
          }
        />

        <SettingsRow
          title="Behavioral Anomaly Sensitivity"
          description="Controls how aggressively repeated denied probes escalate to POL-ANOMALY BLOCK."
          htmlFor="sec-anomaly-sensitivity"
          control={
            <select
              id="sec-anomaly-sensitivity"
              className="select"
              value={innovations?.config?.anomaly_sensitivity ?? "balanced"}
              onChange={(e) =>
                void handleSensitivityChange(e.target.value as "relaxed" | "balanced" | "strict")
              }
            >
              <option value="relaxed">Relaxed</option>
              <option value="balanced">Balanced (Default)</option>
              <option value="strict">Strict</option>
            </select>
          }
        />

        <SettingsRow
          title="Demo Configuration & Reset"
          description={`Current Dynamic Trust Score: ${innovations?.trust_scores?.[0]?.score ?? 88}/100 · Canary Secrets armed: ${innovations?.canaries?.length ?? 3}.`}
          control={
            onResetDemo ? (
              <button
                type="button"
                className="btn"
                onClick={() => void onResetDemo()}
                disabled={saving}
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>Reset Demo State</span>
              </button>
            ) : (
              <span className="badge badge-info">Local Demo Active</span>
            )
          }
        />
      </SettingsGroup>

      <SettingsGroup title="Approval Rules" description="Parameter-bound human approvals (SHA-256) with single-use replay protection.">
        <SettingsRow
          title="Payment Human Approval Threshold (USD)"
          description={`Payments strictly above this amount trigger POL-011 (REQUIRE_APPROVAL). Hard cap: $${security.max_automated_payment_usd.toLocaleString()}.`}
          htmlFor="sec-threshold"
          control={
            <form
              className="os-inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                const val = Number(threshold);
                if (Number.isFinite(val)) void onSaveThreshold(val);
              }}
            >
              <input
                id="sec-threshold"
                type="number"
                min={50}
                max={50000}
                step={50}
                className="input os-input-num"
                value={threshold}
                disabled={!security.can_manage_security || saving}
                onChange={(e) => setThreshold(e.target.value)}
              />
              {security.can_manage_security && (
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  <Save size={13} aria-hidden="true" />
                  <span>Update</span>
                </button>
              )}
            </form>
          }
        />
        <SettingsRow
          title="Action-Argument Binding"
          description="Mutating recipient or amount invalidates the approval and logs an incident."
          control={<span className="badge badge-allow mono">{security.parameter_binding_algorithm}</span>}
        />
        <SettingsRow
          title="Fail-Closed Enforcement"
          description="Internal policy evaluation failures default strictly to BLOCK (POL-FAIL-CLOSED)."
          control={<span className="badge badge-allow">Active</span>}
        />
      </SettingsGroup>

      <SettingsGroup title="Sessions & Audit Retention">
        <SettingsRow title="Session Mode" control={<span className="mono">{security.session_mode}</span>} />
        <SettingsRow
          title="Active Sessions (Current Account)"
          control={<span className="mono">{security.active_sessions_count ?? 1}</span>}
        />
        <SettingsRow
          title="Recorded Audit Events"
          description={security.audit_storage_note}
          control={<span className="mono">{security.audit_events_count ?? 0}</span>}
        />
      </SettingsGroup>

      <SettingsGroup title={`Active Deterministic Policies (${security.policies.length})`}>
        <div className="os-set-table-pad">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Rule</th>
                  <th>Policy</th>
                  <th>Effect</th>
                  <th>Description</th>
                </tr>
              </thead>
              <tbody>
                {security.policies.map((p) => (
                  <tr key={p.rule_id}>
                    <td className="mono">{p.rule_id}</td>
                    <td>{p.name}</td>
                    <td>
                      <span className={`badge badge-${p.effect.toLowerCase()}`}>{p.effect}</span>
                    </td>
                    <td className="os-table-desc">{p.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </SettingsGroup>
    </div>
  );
}
