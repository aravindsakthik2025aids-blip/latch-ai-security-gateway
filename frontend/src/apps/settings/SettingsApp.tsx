import { useCallback, useEffect, useState } from "react";
import { Bot, Building2, Lock, Plug, Save, Shield, User } from "lucide-react";
import { useSession } from "../../shared/context/SessionContext";
import type { SettingsPayload } from "../../types/latch";
import { settingsApi } from "./services/settingsApi";
import "./styles/settings.css";

type SettingsSection = "personal" | "agent" | "security" | "organization" | "integrations";

const NAV_ITEMS: Array<{ id: SettingsSection; label: string; icon: typeof User }> = [
  { id: "personal", label: "Personal", icon: User },
  { id: "agent", label: "Agent", icon: Bot },
  { id: "security", label: "Security", icon: Shield },
  { id: "organization", label: "Organization", icon: Building2 },
  { id: "integrations", label: "Integrations", icon: Plug },
];

function integrationBadge(status: SettingsPayload["integrations"][number]["status"]): { label: string; cls: string } {
  if (status === "connected") return { label: "Connected", cls: "badge-allow" };
  if (status === "demo_integration") return { label: "Demo Integration", cls: "badge-info" };
  if (status === "not_connected") return { label: "Not Connected", cls: "badge-require_approval" };
  return { label: "Unavailable", cls: "badge-neutral" };
}

export function SettingsApp({ windowId }: { windowId?: string }) {
  const { currentEmployee, dataVersion, notifyDataChanged, applyUiPreferences } = useSession();
  const [section, setSection] = useState<SettingsSection>("personal");
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "info" | "error"; text: string } | null>(null);

  // Personal form state
  const [displayName, setDisplayName] = useState("");
  const [theme, setTheme] = useState<"dark-navy" | "high-contrast">("dark-navy");
  const [density, setDensity] = useState<"comfortable" | "compact">("comfortable");
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);

  // Agent form state
  const [agentName, setAgentName] = useState("");
  const [agentDesc, setAgentDesc] = useState("");
  const [verbosity, setVerbosity] = useState<"concise" | "detailed">("concise");
  const [confirmHints, setConfirmHints] = useState(true);

  // Security form state
  const [thresholdUsd, setThresholdUsd] = useState("500");

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await settingsApi.getSettings();
      setData(res);
      setDisplayName(res.personal.display_name);
      setTheme(res.personal.theme);
      setDensity(res.personal.density);
      setNotificationsEnabled(res.personal.notifications_enabled);
      setAgentName(res.agent.name);
      setAgentDesc(res.agent.description);
      setVerbosity(res.agent.response_verbosity);
      setConfirmHints(res.agent.require_confirmation_hints);
      setThresholdUsd(String(res.security.approval_threshold_usd));
      setFeedback(null);
    } catch (err) {
      setFeedback({ kind: "error", text: err instanceof Error ? err.message : "Failed to load settings" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (currentEmployee) {
      void loadSettings();
    }
  }, [currentEmployee, dataVersion, loadSettings]);

  async function savePersonal(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await settingsApi.updatePersonal({
        display_name: displayName.trim(),
        theme,
        density,
        notifications_enabled: notificationsEnabled,
      });
      applyUiPreferences({ theme, density });
      setFeedback({ kind: "info", text: "Personal preferences saved to backend database." });
      notifyDataChanged();
    } catch (err) {
      setFeedback({ kind: "error", text: err instanceof Error ? err.message : "Failed to save personal settings" });
    } finally {
      setSaving(false);
    }
  }

  async function saveAgent(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await settingsApi.updateAgent({
        name: agentName.trim(),
        description: agentDesc.trim(),
        response_verbosity: verbosity,
        require_confirmation_hints: confirmHints,
      });
      setFeedback({ kind: "info", text: "Work Agent settings saved to backend database." });
      notifyDataChanged();
    } catch (err) {
      setFeedback({ kind: "error", text: err instanceof Error ? err.message : "Failed to save agent settings" });
    } finally {
      setSaving(false);
    }
  }

  async function saveSecurity(e: React.FormEvent) {
    e.preventDefault();
    const numeric = Number(thresholdUsd);
    if (!Number.isFinite(numeric) || numeric < 50 || numeric > 50000) {
      setFeedback({ kind: "error", text: "Approval threshold must be between $50 and $50,000 USD." });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const res = await settingsApi.updateSecurityThreshold(numeric);
      setFeedback({
        kind: "info",
        text: `Organisation approval threshold updated to $${res.approval_threshold_usd.toLocaleString()} USD and recorded in audit log.`,
      });
      notifyDataChanged();
    } catch (err) {
      setFeedback({ kind: "error", text: err instanceof Error ? err.message : "Security update denied by server" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="st-shell" data-window-id={windowId}>
      <nav className="st-nav" role="tablist" aria-label="Settings sections" aria-orientation="vertical">
        <div className="st-nav-title">Settings</div>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`st-nav-btn ${active ? "active" : ""}`}
              onClick={() => {
                setSection(item.id);
                setFeedback(null);
              }}
            >
              <Icon size={15} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <section className="st-content" aria-label="Settings panel">
        {feedback && (
          <div
            className={`alert ${feedback.kind === "error" ? "alert-error" : "alert-info"}`}
            role={feedback.kind === "error" ? "alert" : "status"}
            aria-live="polite"
          >
            {feedback.text}
          </div>
        )}

        {loading && !data ? (
          <div className="card">Loading persisted settings...</div>
        ) : !data ? (
          <div className="card">Unable to load settings from backend.</div>
        ) : (
          <>
            {/* PERSONAL */}
            {section === "personal" && (
              <form className="card stack" onSubmit={(e) => void savePersonal(e)}>
                <h1 className="st-heading">Personal Settings</h1>
                <div className="st-meta-grid">
                  <div>
                    <span className="st-meta-label">Employee ID</span>
                    <div className="mono">{data.personal.employee_id}</div>
                  </div>
                  <div>
                    <span className="st-meta-label">Email</span>
                    <div className="mono">{data.personal.email}</div>
                  </div>
                  <div>
                    <span className="st-meta-label">Department / Role</span>
                    <div className="mono">
                      {data.personal.department} · {data.personal.role}
                    </div>
                  </div>
                </div>

                <div className="st-field">
                  <label htmlFor="st-display-name">Display Name</label>
                  <input
                    id="st-display-name"
                    className="input"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                  />
                </div>

                <div className="st-field-row">
                  <div className="st-field">
                    <label htmlFor="st-theme">Interface Theme</label>
                    <select
                      id="st-theme"
                      className="select"
                      value={theme}
                      onChange={(e) => setTheme(e.target.value as "dark-navy" | "high-contrast")}
                    >
                      <option value="dark-navy">Dark Navy (Default)</option>
                      <option value="high-contrast">High Contrast Dark</option>
                    </select>
                  </div>

                  <div className="st-field">
                    <label htmlFor="st-density">Layout Density</label>
                    <select
                      id="st-density"
                      className="select"
                      value={density}
                      onChange={(e) => setDensity(e.target.value as "comfortable" | "compact")}
                    >
                      <option value="comfortable">Comfortable</option>
                      <option value="compact">Compact</option>
                    </select>
                  </div>
                </div>

                <label className="st-checkbox">
                  <input
                    type="checkbox"
                    checked={notificationsEnabled}
                    onChange={(e) => setNotificationsEnabled(e.target.checked)}
                  />
                  <span>Show desktop notifications for pending approvals and blocked actions</span>
                </label>

                <div>
                  <button type="submit" className="btn btn-primary" disabled={saving}>
                    <Save size={14} aria-hidden="true" />
                    <span>{saving ? "Saving..." : "Save Personal Settings"}</span>
                  </button>
                </div>
              </form>
            )}

            {/* AGENT */}
            {section === "agent" && (
              <form className="card stack" onSubmit={(e) => void saveAgent(e)}>
                <h1 className="st-heading">Work Agent Settings</h1>
                <div className="st-meta-grid">
                  <div>
                    <span className="st-meta-label">Bound Agent ID</span>
                    <div className="mono">{data.agent.agent_id}</div>
                  </div>
                  <div>
                    <span className="st-meta-label">Active Model Provider</span>
                    <div className="mono">{data.agent.active_provider}</div>
                  </div>
                  <div>
                    <span className="st-meta-label">External LLM Status</span>
                    <span className="badge badge-require_approval">{data.agent.external_llm_label}</span>
                  </div>
                </div>

                <div className="st-field">
                  <label htmlFor="st-agent-name">Agent Name</label>
                  <input
                    id="st-agent-name"
                    className="input"
                    value={agentName}
                    onChange={(e) => setAgentName(e.target.value)}
                  />
                </div>

                <div className="st-field">
                  <label htmlFor="st-agent-desc">Agent Description</label>
                  <textarea
                    id="st-agent-desc"
                    className="textarea"
                    rows={2}
                    value={agentDesc}
                    onChange={(e) => setAgentDesc(e.target.value)}
                  />
                </div>

                <div className="st-field">
                  <label htmlFor="st-verbosity">Response Detail Preference</label>
                  <select
                    id="st-verbosity"
                    className="select"
                    value={verbosity}
                    onChange={(e) => setVerbosity(e.target.value as "concise" | "detailed")}
                  >
                    <option value="concise">Concise summaries</option>
                    <option value="detailed">Detailed step explanations</option>
                  </select>
                </div>

                <label className="st-checkbox">
                  <input
                    type="checkbox"
                    checked={confirmHints}
                    onChange={(e) => setConfirmHints(e.target.checked)}
                  />
                  <span>Display gateway approval hints before high-impact payment proposals</span>
                </label>

                <div className="st-note">
                  Allowed tools (server-enforced): <code className="mono">{data.agent.allowed_tools.join(", ") || "none"}</code>.
                  External API keys are never stored or exposed in frontend state.
                </div>

                <div>
                  <button type="submit" className="btn btn-primary" disabled={saving}>
                    <Save size={14} aria-hidden="true" />
                    <span>{saving ? "Saving..." : "Save Agent Settings"}</span>
                  </button>
                </div>
              </form>
            )}

            {/* SECURITY */}
            {section === "security" && (
              <div className="stack">
                <form className="card stack" onSubmit={(e) => void saveSecurity(e)}>
                  <h1 className="st-heading">Security &amp; Gateway Configuration</h1>
                  {!data.security.can_manage_security && (
                    <div className="alert alert-warn" role="note">
                      <Lock size={14} aria-hidden="true" style={{ marginRight: 6, verticalAlign: "text-bottom" }} />
                      Read-only view for role <code className="mono">{data.personal.role}</code>. Only{" "}
                      <strong>Security Admin</strong> or <strong>Organisation Admin</strong> can modify security
                      thresholds (enforced server-side).
                    </div>
                  )}

                  <div className="st-field">
                    <label htmlFor="st-threshold">Payment Human Approval Threshold (USD)</label>
                    <input
                      id="st-threshold"
                      type="number"
                      min={50}
                      max={50000}
                      step={50}
                      className="input"
                      value={thresholdUsd}
                      disabled={!data.security.can_manage_security || saving}
                      onChange={(e) => setThresholdUsd(e.target.value)}
                    />
                    <span className="st-note">
                      Payments strictly above this amount trigger <code className="mono">POL-011 (REQUIRE_APPROVAL)</code>{" "}
                      with {data.security.parameter_binding_algorithm} parameter binding. Hard automated cap: $
                      {data.security.max_automated_payment_usd.toLocaleString()}.
                    </span>
                  </div>

                  {data.security.can_manage_security && (
                    <div>
                      <button type="submit" className="btn btn-primary" disabled={saving}>
                        <Save size={14} aria-hidden="true" />
                        <span>{saving ? "Updating..." : "Update Approval Threshold"}</span>
                      </button>
                    </div>
                  )}
                </form>

                <div className="card stack">
                  <div className="card-title">Active Deterministic Policy Rules ({data.security.policies.length})</div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Rule</th>
                          <th>Name</th>
                          <th>Effect</th>
                          <th>Enforcement</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.security.policies.map((p) => (
                          <tr key={p.rule_id}>
                            <td className="mono">{p.rule_id}</td>
                            <td>{p.name}</td>
                            <td>
                              <span className={`badge badge-${p.effect.toLowerCase()}`}>{p.effect}</span>
                            </td>
                            <td style={{ color: "var(--text-secondary)", fontSize: 12 }}>{p.description}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ORGANIZATION */}
            {section === "organization" && (
              <div className="stack">
                <div className="card stack">
                  <h1 className="st-heading">Organization</h1>
                  <div className="st-meta-grid">
                    <div>
                      <span className="st-meta-label">Organization Name</span>
                      <div>{data.organization.name}</div>
                    </div>
                    <div>
                      <span className="st-meta-label">Organization ID</span>
                      <div className="mono">{data.organization.organisation_id}</div>
                    </div>
                    <div>
                      <span className="st-meta-label">Primary Domain</span>
                      <div className="mono">{data.organization.primary_domain}</div>
                    </div>
                  </div>
                  <div className="st-note">
                    Available desktop apps: {data.organization.available_apps.join(" · ")}
                  </div>
                </div>

                <div className="card stack">
                  <div className="card-title">Users &amp; Roles ({data.organization.employee_count})</div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Employee</th>
                          <th>Department</th>
                          <th>Role</th>
                          <th>Approver</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.organization.employees.map((emp) => (
                          <tr key={emp.employee_id}>
                            <td>
                              <div style={{ fontWeight: 500 }}>{emp.name}</div>
                              <div className="mono st-note">{emp.email}</div>
                            </td>
                            <td>{emp.department}</td>
                            <td className="mono">{emp.role}</td>
                            <td>
                              {emp.is_reviewer ? (
                                <span className="badge badge-allow">Authorised</span>
                              ) : (
                                <span className="badge badge-neutral">Standard</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* INTEGRATIONS */}
            {section === "integrations" && (
              <div className="card stack">
                <h1 className="st-heading">Integrations &amp; Connection Status</h1>
                <p className="st-note">
                  Honest runtime status reported by the backend. No external service is marked connected unless live.
                </p>
                <div className="stack">
                  {data.integrations.map((intg) => {
                    const badge = integrationBadge(intg.status);
                    return (
                      <div key={intg.id} className="st-integration-row">
                        <div>
                          <div style={{ fontWeight: 600 }}>{intg.name}</div>
                          <div className="st-note">{intg.detail}</div>
                        </div>
                        <span className={`badge ${badge.cls}`}>{badge.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
