import { useCallback, useEffect, useState } from "react";
import { Activity, KeyRound, Radar, RefreshCw, Shield, ShieldAlert, TrendingUp } from "lucide-react";
import { consumePendingNavigation, subscribeDemoNavigation } from "../../demo/simulationEngine";
import { latchApi } from "../../services/api";
import { useSession } from "../../shared/context/SessionContext";
import type {
  ApprovalItem,
  AuditEvent,
  DashboardSummary,
  SecurityEvent,
  SecurityInnovationsOverview,
} from "../../types/latch";
import { InvestigationDrawer } from "./components/InvestigationDrawer";
import { securityApi } from "./services/securityApi";
import { ApprovalsView } from "./views/ApprovalsView";
import { SecurityAgentView } from "./views/SecurityAgentView";
import "./styles/latchSecurity.css";

type SecurityTab = "overview" | "innovations" | "monitor" | "analyst" | "approvals" | "events";

export function LatchSecurityApp({ windowId }: { windowId?: string }) {
  const { currentEmployee, dataVersion, notifyDataChanged, switchEmployee } = useSession();
  const [tab, setTab] = useState<SecurityTab>("overview");
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [securityEvents, setSecurityEvents] = useState<SecurityEvent[]>([]);
  const [approvals, setApprovals] = useState<ApprovalItem[]>([]);
  const [innovations, setInnovations] = useState<SecurityInnovationsOverview | null>(null);
  const [decisionFilter, setDecisionFilter] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [pollingEnabled, setPollingEnabled] = useState(true);
  const [lastRefreshed, setLastRefreshed] = useState<string>("");
  const [selectedEvent, setSelectedEvent] = useState<AuditEvent | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [sumRes, audRes, secRes, aprRes, innRes] = await Promise.all([
        securityApi.getSummary(),
        securityApi.getAuditEvents({
          decision: decisionFilter || undefined,
          search: searchTerm.trim() || undefined,
        }),
        securityApi.getSecurityEvents(),
        securityApi.getApprovals(),
        latchApi.getSecurityInnovations ? latchApi.getSecurityInnovations().catch(() => null) : Promise.resolve(null),
      ]);
      setSummary(sumRes);
      setAuditEvents(audRes.events);
      setSecurityEvents(secRes.events);
      setApprovals(aprRes.approvals);
      if (innRes) setInnovations(innRes);
      setLastRefreshed(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load LATCH Security telemetry");
    }
  }, [decisionFilter, searchTerm]);

  useEffect(() => {
    const pending = consumePendingNavigation("latch-security");
    if (pending?.securityTab) setTab(pending.securityTab);
    return subscribeDemoNavigation((nav) => {
      if (nav.appId === "latch-security" && nav.securityTab) {
        setTab(nav.securityTab);
      }
    });
  }, []);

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
            ["innovations", `Trust & Innovations (${innovations?.trust_scores?.[0]?.score ?? 88}/100)`],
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
              <div className="kpi-card">
                <div className="kpi-label">Dynamic Trust Score</div>
                <div className="kpi-value" style={{ color: "var(--accent)" }}>
                  {innovations?.trust_scores?.[0]?.score ?? 88}/100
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

        {tab === "innovations" && (
          <div className="stack">
            <div className="grid-2">
              <div className="card stack">
                <div className="card-title">
                  <TrendingUp size={15} aria-hidden="true" style={{ marginRight: 6 }} />
                  Dynamic Trust Score (0–100)
                </div>
                {(innovations?.trust_scores ?? []).map((ts) => (
                  <div key={ts.agent_id} className="step-card" style={{ padding: "10px 12px" }}>
                    <div className="ls-approval-top">
                      <strong>
                        {ts.agent_id} · <span className="tabular">{ts.score}/100</span>
                      </strong>
                      <span
                        className={`badge ${
                          ts.band === "high_trust"
                            ? "badge-allow"
                            : ts.band === "medium_trust"
                              ? "badge-require_approval"
                              : "badge-block"
                        }`}
                      >
                        {ts.band}
                      </span>
                    </div>
                    <div
                      style={{
                        height: 7,
                        borderRadius: 999,
                        background: "rgba(148, 163, 184, 0.2)",
                        overflow: "hidden",
                        marginTop: 8,
                      }}
                    >
                      <div
                        style={{
                          width: `${ts.score}%`,
                          height: "100%",
                          background: ts.score >= 80 ? "#22c55e" : ts.score >= 60 ? "#f59e0b" : "#ef4444",
                        }}
                      />
                    </div>
                    <div className="mono ls-muted" style={{ marginTop: 6, fontSize: 11.5 }}>
                      Last change: {ts.last_delta >= 0 ? `+${ts.last_delta}` : ts.last_delta} ({ts.last_reason})
                    </div>
                  </div>
                ))}
                <div className="card-title" style={{ marginTop: 4 }}>Trust Score Change History</div>
                <div style={{ maxHeight: 220, overflowY: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
                  {(innovations?.trust_history ?? []).slice(0, 10).map((entry) => (
                    <div key={entry.history_id} className="kv-row" style={{ fontSize: 12 }}>
                      <span>
                        <strong className="mono" style={{ color: entry.delta < 0 ? "var(--block)" : "var(--allow)" }}>
                          {entry.delta >= 0 ? `+${entry.delta}` : entry.delta}
                        </strong>{" "}
                        · {entry.reason}
                      </span>
                      <span className="mono">{entry.previous_score} → {entry.new_score}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card stack">
                <div className="card-title">
                  <Radar size={15} aria-hidden="true" style={{ marginRight: 6 }} />
                  Canary Secrets ({innovations?.canary_incidents?.length ?? 0} triggered)
                </div>
                {(innovations?.canaries ?? []).map((can) => (
                  <div key={can.canary_id} className="kv-row" style={{ fontSize: 12 }}>
                    <span>
                      <strong className="mono">{can.canary_name}</strong>
                      <div className="ls-muted">{can.resource_path}</div>
                    </span>
                    <span className={`badge ${can.status === "TRIGGERED" ? "badge-block" : "badge-allow"}`}>
                      {can.status}
                    </span>
                  </div>
                ))}
                {(innovations?.canary_incidents ?? []).length > 0 && (
                  <div className="stack" style={{ marginTop: 6 }}>
                    {(innovations?.canary_incidents ?? []).map((inc) => (
                      <div key={inc.incident_id} className="step-card decision-block" style={{ padding: "8px 10px", fontSize: 12 }}>
                        <strong>{inc.canary_name}</strong> triggered by <span className="mono">{inc.employee_id}</span> ({inc.tool}.{inc.action})
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="grid-2">
              <div className="card stack">
                <div className="card-title">
                  <ShieldAlert size={15} aria-hidden="true" style={{ marginRight: 6 }} />
                  Behavioral Anomaly Detections ({innovations?.anomalies?.length ?? 0})
                </div>
                <p className="ls-muted" style={{ fontSize: 11.5 }}>
                  Simulated pattern detection for repeated denials, abnormal sequences, and unexpected resource probes (not guaranteed zero-day detection).
                </p>
                {(innovations?.anomalies ?? []).length === 0 ? (
                  <p className="ls-muted">No behavioral anomalies recorded yet. Launch Scenario 4 or probe restricted resources to test.</p>
                ) : (
                  (innovations?.anomalies ?? []).map((an) => (
                    <article key={an.anomaly_id} className="step-card decision-block" style={{ padding: "9px 11px", fontSize: 12 }}>
                      <div className="ls-approval-top">
                        <strong>Risk: {an.risk_level.toUpperCase()} (score {an.anomaly_score})</strong>
                        <span className="badge badge-block">{an.decision_taken}</span>
                      </div>
                      <div style={{ marginTop: 4 }}>{an.reasons.join("; ")}</div>
                      {an.recommended_response && (
                        <div className="ls-muted" style={{ marginTop: 4 }}>
                          <strong>Recommended:</strong> {an.recommended_response}
                        </div>
                      )}
                    </article>
                  ))
                )}
              </div>

              <div className="card stack">
                <div className="card-title">
                  <KeyRound size={15} aria-hidden="true" style={{ marginRight: 6 }} />
                  Password-Based Task Authorization Challenges ({innovations?.password_challenges?.length ?? 0})
                </div>
                <p className="ls-muted" style={{ fontSize: 11.5 }}>
                  Separate user confirmation gate for sensitive actions. Cannot override BLOCK policy decisions or substitute for Human Approval.
                </p>
                {(innovations?.password_challenges ?? []).map((ch) => (
                  <div key={ch.challenge_id} className="kv-row" style={{ fontSize: 12 }}>
                    <span>
                      <strong className="mono">{ch.challenge_id}</strong> · {ch.arguments_summary ?? `${ch.tool}.${ch.action}`}
                      <div className="ls-muted">Failed attempts: {ch.failed_attempts}</div>
                    </span>
                    <span
                      className={`badge ${
                        ch.status === "VERIFIED"
                          ? "badge-allow"
                          : ch.status === "LOCKED" || ch.status === "BLOCKED_BY_POLICY"
                            ? "badge-block"
                            : "badge-require_approval"
                      }`}
                    >
                      {ch.status}
                    </span>
                  </div>
                ))}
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
              await switchEmployee("employee_002");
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
