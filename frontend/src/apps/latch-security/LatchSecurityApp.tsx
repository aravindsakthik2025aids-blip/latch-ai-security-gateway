import { useCallback, useEffect, useState } from "react";
import { Activity, RefreshCw, Shield, ShieldAlert } from "lucide-react";
import { useSession } from "../../shared/context/SessionContext";
import type { ApprovalItem, AuditEvent, DashboardSummary, SecurityEvent } from "../../types/latch";
import { InvestigationDrawer } from "./components/InvestigationDrawer";
import { securityApi } from "./services/securityApi";
import { ApprovalsView } from "./views/ApprovalsView";
import { SecurityAgentView } from "./views/SecurityAgentView";
import "./styles/latchSecurity.css";

type SecurityTab = "overview" | "monitor" | "analyst" | "approvals" | "events";

export function LatchSecurityApp({ windowId }: { windowId?: string }) {
  const { currentEmployee, dataVersion, notifyDataChanged, switchEmployee } = useSession();
  const [tab, setTab] = useState<SecurityTab>("overview");
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [securityEvents, setSecurityEvents] = useState<SecurityEvent[]>([]);
  const [approvals, setApprovals] = useState<ApprovalItem[]>([]);
  const [decisionFilter, setDecisionFilter] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [pollingEnabled, setPollingEnabled] = useState(true);
  const [lastRefreshed, setLastRefreshed] = useState<string>("");
  const [selectedEvent, setSelectedEvent] = useState<AuditEvent | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [sumRes, audRes, secRes, aprRes] = await Promise.all([
        securityApi.getSummary(),
        securityApi.getAuditEvents({
          decision: decisionFilter || undefined,
          search: searchTerm.trim() || undefined,
        }),
        securityApi.getSecurityEvents(),
        securityApi.getApprovals(),
      ]);
      setSummary(sumRes);
      setAuditEvents(audRes.events);
      setSecurityEvents(secRes.events);
      setApprovals(aprRes.approvals);
      setLastRefreshed(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load LATCH Security telemetry");
    }
  }, [decisionFilter, searchTerm]);

  useEffect(() => {
    if (currentEmployee) {
      void loadAll();
    }
  }, [currentEmployee, dataVersion, loadAll]);

  useEffect(() => {
    if (!pollingEnabled || !currentEmployee) return;
    const id = window.setInterval(() => {
      void loadAll();
    }, 10000);
    return () => window.clearInterval(id);
  }, [pollingEnabled, currentEmployee, loadAll]);

  const pendingCount = approvals.filter((a) => a.status === "PENDING").length;
  const scopeLabel = summary?.scope === "organisation" ? "Organisation-Wide Scope" : "Self-Only Scope (Employee RBAC)";

  return (
    <div className="ls-shell" data-window-id={windowId}>
      <header className="ls-header">
        <div>
          <div className="ls-title-row">
            <Shield size={18} aria-hidden="true" style={{ color: "var(--accent)" }} />
            <h1 className="ls-title">LATCH Security Operations</h1>
            <span className="badge badge-info">{scopeLabel}</span>
          </div>
          <p className="ls-subtitle">
            Independent deterministic gateway monitoring, read-only analyst investigation, and parameter-bound approvals
          </p>
        </div>

        <div className="ls-header-actions">
          <label className="ls-poll-toggle">
            <input
              type="checkbox"
              checked={pollingEnabled}
              onChange={(e) => setPollingEnabled(e.target.checked)}
            />
            <span>Periodic refresh (10s)</span>
          </label>
          <button
            type="button"
            className="btn"
            onClick={() => void loadAll()}
            aria-label="Refresh security data"
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      <nav className="subnav" role="tablist" aria-label="LATCH Security views">
        {(
          [
            ["overview", "Security Overview"],
            ["monitor", `Live Monitor (${auditEvents.length})`],
            ["analyst", "Security Agent"],
            ["approvals", `Approvals (${pendingCount})`],
            ["events", `Security Events (${securityEvents.length})`],
          ] as Array<[SecurityTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`subnav-tab ${tab === id ? "active" : ""}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </nav>

      {errorMsg && (
        <div className="alert alert-error" role="alert">
          {errorMsg}
        </div>
      )}

      <div className="ls-body">
        {tab === "overview" && (
          <div className="stack">
            <div className="kpi-grid">
              <div className="kpi-card">
                <div className="kpi-label">Evaluated Actions</div>
                <div className="kpi-value">{summary?.total_requests ?? 0}</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Allowed</div>
                <div className="kpi-value" style={{ color: "var(--allow)" }}>
                  {summary?.allowed_count ?? 0}
                </div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Blocked</div>
                <div className="kpi-value" style={{ color: "var(--block)" }}>
                  {summary?.blocked_count ?? 0}
                </div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Pending Approvals</div>
                <div className="kpi-value" style={{ color: "var(--warn)" }}>
                  {summary?.pending_approvals_count ?? 0}
                </div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">High-Risk Events</div>
                <div className="kpi-value" style={{ color: "var(--invalid)" }}>
                  {summary?.high_risk_events_count ?? securityEvents.length}
                </div>
              </div>
            </div>

            <div className="grid-2">
              <div className="card stack">
                <div className="card-title">Current Security Posture</div>
                <div className="kv-row">
                  <span className="kv-key">Enforcement Mode</span>
                  <span className="badge badge-allow">Fail-Closed Deterministic</span>
                </div>
                <div className="kv-row">
                  <span className="kv-key">Active Agents</span>
                  <span className="mono">{summary?.active_agents_count ?? 0}</span>
                </div>
                <div className="kv-row">
                  <span className="kv-key">Last Polled</span>
                  <span className="mono">{lastRefreshed || "—"}</span>
                </div>
                <div className="kv-row">
                  <span className="kv-key">Authorised Scope</span>
                  <span className="mono">{scopeLabel}</span>
                </div>
              </div>

              <div className="card stack">
                <div className="card-title">Recent Suspicious / Blocked Activity</div>
                {summary && summary.recent_blocked_reasons.length > 0 ? (
                  summary.recent_blocked_reasons.map((reason, idx) => (
                    <div key={idx} className="step-card decision-block" style={{ padding: "8px 11px", fontSize: 12 }}>
                      {reason}
                    </div>
                  ))
                ) : (
                  <p className="ls-muted">No blocked activity recorded in your authorised scope.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === "monitor" && (
          <div className="stack">
            <div className="card ls-filter-bar">
              <label htmlFor="ls-search" className="sr-only">
                Filter audit events
              </label>
              <input
                id="ls-search"
                className="input"
                style={{ flex: 1, minWidth: 200 }}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search tool, action, employee, objective, or policy reason..."
              />
              <label htmlFor="ls-decision-filter" className="sr-only">
                Filter by gateway decision
              </label>
              <select
                id="ls-decision-filter"
                className="select"
                value={decisionFilter}
                onChange={(e) => setDecisionFilter(e.target.value)}
              >
                <option value="">All Decisions</option>
                <option value="ALLOW">ALLOW</option>
                <option value="BLOCK">BLOCK</option>
                <option value="REQUIRE_APPROVAL">REQUIRE_APPROVAL</option>
                <option value="INFO">INFO</option>
              </select>
              <span className="mono ls-muted">
                <Activity size={12} aria-hidden="true" style={{ marginRight: 4 }} />
                Polled: {lastRefreshed || "—"}
              </span>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>UTC Timestamp</th>
                    <th>User / Org</th>
                    <th>Agent</th>
                    <th>Tool &amp; Action</th>
                    <th>Policy</th>
                    <th>Decision</th>
                    <th>Executed</th>
                  </tr>
                </thead>
                <tbody>
                  {auditEvents.map((ev) => (
                    <tr
                      key={ev.audit_event_id}
                      className="clickable"
                      tabIndex={0}
                      onClick={() => setSelectedEvent(ev)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedEvent(ev);
                        }
                      }}
                    >
                      <td className="mono">{ev.timestamp.replace("T", " ").slice(0, 19)}</td>
                      <td className="mono">
                        {ev.employee_id} · {ev.organisation_id}
                      </td>
                      <td className="mono">{ev.agent_id ?? "—"}</td>
                      <td className="mono">
                        {ev.tool}.{ev.action}
                      </td>
                      <td className="mono">{ev.policy_rule ?? "—"}</td>
                      <td>
                        <span className={`badge badge-${ev.decision.toLowerCase()}`}>{ev.decision}</span>
                      </td>
                      <td className="mono">{String(ev.executed)}</td>
                    </tr>
                  ))}
                  {auditEvents.length === 0 && (
                    <tr>
                      <td colSpan={7} className="ls-muted" style={{ textAlign: "center", padding: 20 }}>
                        No gateway events match the current filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="ls-muted">Click or press Enter on any row to inspect full forensic details.</p>
          </div>
        )}

        {tab === "analyst" && <SecurityAgentView />}

        {tab === "approvals" && currentEmployee && (
          <ApprovalsView
            currentEmployee={currentEmployee}
            approvals={approvals}
            onRefresh={async () => {
              await loadAll();
              notifyDataChanged();
            }}
            onSwitchToFinanceManager={async () => {
              await switchEmployee("emp_fin_001");
            }}
          />
        )}

        {tab === "events" && (
          <div className="stack">
            {securityEvents.length === 0 ? (
              <div className="card ls-empty">
                <ShieldAlert size={24} aria-hidden="true" />
                <p>No security alerts recorded in your authorised scope.</p>
              </div>
            ) : (
              securityEvents.map((sev) => (
                <article key={sev.event_id} className="step-card decision-block">
                  <div className="ls-approval-top">
                    <strong>{sev.event_type}</strong>
                    <div style={{ display: "flex", gap: 6 }}>
                      <span className="mono">{sev.policy_rule ?? "—"}</span>
                      <span className="badge badge-block">{sev.severity}</span>
                    </div>
                  </div>
                  <p style={{ marginTop: 6, fontSize: 13 }}>{sev.summary}</p>
                  <div className="mono ls-muted" style={{ marginTop: 6 }}>
                    {sev.event_id} · employee={sev.employee_id ?? "—"} · {sev.created_at}
                    {sev.signals.length > 0 ? ` · signals=[${sev.signals.join(", ")}]` : ""}
                  </div>
                </article>
              ))
            )}
          </div>
        )}
      </div>

      <InvestigationDrawer
        event={selectedEvent}
        allEvents={auditEvents}
        onClose={() => setSelectedEvent(null)}
      />
    </div>
  );
}
