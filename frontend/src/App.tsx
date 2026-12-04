import { useCallback, useEffect, useState } from "react";
import { LatchAgentApp } from "./components/LatchAgentApp";
import { SimulatedApps } from "./components/SimulatedApps";
import { DesktopShell } from "./desktop/components/DesktopShell";
import { SessionProvider } from "./shared/context/SessionContext";
import { latchApi, setSessionCredentials } from "./services/api";
import type {
  AgentRecord,
  AgentRun,
  AppId,
  ApprovalItem,
  AuditEvent,
  ChatMessage,
  DashboardSummary,
  DirectoryData,
  DriveFileItem,
  EmployeeProfile,
  FinanceOverview,
  MailItem,
  ProjectTask,
  SecurityEvent,
  WorkspaceExtras,
} from "./types/latch";

const CORE_APPS: Array<{ id: AppId; label: string }> = [
  { id: "latch", label: "LATCH Agent" },
  { id: "mail", label: "Mail" },
  { id: "drive", label: "Drive" },
  { id: "finance", label: "Finance" },
  { id: "directory", label: "Company Directory" },
  { id: "tasks", label: "Tasks / Projects" },
  { id: "chat", label: "Team Chat" },
];

const EXTRA_APPS: Array<{ id: AppId; label: string }> = [
  { id: "crm", label: "CRM" },
  { id: "calendar", label: "Calendar" },
  { id: "kb", label: "Knowledge Base" },
  { id: "browser", label: "Controlled Browser" },
  { id: "dev", label: "Developer Workspace" },
];

function ClassicWorkspace({ onReturnToDesktop }: { onReturnToDesktop: () => void }) {
  const [activeApp, setActiveApp] = useState<AppId>("latch");
  const [backendHealthy, setBackendHealthy] = useState(false);
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [currentEmployee, setCurrentEmployee] = useState<EmployeeProfile | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [agents, setAgents] = useState<AgentRecord[]>([]);
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [approvals, setApprovals] = useState<ApprovalItem[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [securityEvents, setSecurityEvents] = useState<SecurityEvent[]>([]);
  const [mail, setMail] = useState<MailItem[]>([]);
  const [drive, setDrive] = useState<DriveFileItem[]>([]);
  const [finance, setFinance] = useState<FinanceOverview | null>(null);
  const [directory, setDirectory] = useState<DirectoryData | null>(null);
  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [extras, setExtras] = useState<WorkspaceExtras | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const refreshAll = useCallback(async () => {
    try {
      const [
        healthRes,
        sumRes,
        agRes,
        runsRes,
        aprRes,
        audRes,
        secRes,
        mailRes,
        driveRes,
        finRes,
        dirRes,
        tasksRes,
        chatRes,
        extRes,
      ] = await Promise.all([
        latchApi.health(),
        latchApi.getDashboardSummary(),
        latchApi.listAgents(),
        latchApi.listAgentRuns(),
        latchApi.listApprovals(),
        latchApi.listAuditEvents(),
        latchApi.listSecurityEvents(),
        latchApi.getMail(),
        latchApi.getDrive(),
        latchApi.getFinance(),
        latchApi.getDirectory(),
        latchApi.getTasks(),
        latchApi.getChat(),
        latchApi.getWorkspaceExtras(),
      ]);
      setBackendHealthy(healthRes.status === "ok");
      setSummary(sumRes);
      setAgents(agRes.agents);
      setRuns(runsRes.runs);
      setApprovals(aprRes.approvals);
      setAuditEvents(audRes.events);
      setSecurityEvents(secRes.events);
      setMail(mailRes.emails);
      setDrive(driveRes.files);
      setFinance(finRes);
      setDirectory(dirRes);
      setTasks(tasksRes.tasks);
      setChat(chatRes.messages);
      setExtras(extRes);
      setErrorBanner(null);
    } catch (err) {
      setBackendHealthy(false);
      setErrorBanner(err instanceof Error ? err.message : "Unable to connect to LATCH backend at http://127.0.0.1:8000");
    }
  }, []);

  const switchEmployee = useCallback(
    async (employeeId: string) => {
      const sw = await latchApi.switchSession(employeeId);
      setSessionCredentials(sw.session_token, sw.employee.employee_id);
      setCurrentEmployee(sw.employee);
      await refreshAll();
    },
    [refreshAll]
  );

  useEffect(() => {
    void (async () => {
      try {
        const listRes = await latchApi.listEmployees();
        setEmployees(listRes.employees);
        await switchEmployee("employee_001");
      } catch (err) {
        setBackendHealthy(false);
        setErrorBanner(err instanceof Error ? err.message : "Backend unreachable");
      }
    })();
  }, [switchEmployee]);

  const pendingCount = approvals.filter((a) => a.status === "PENDING").length;

  return (
    <div className="desktop-shell">
      <header className="topbar">
        <div className="brand-group">
          <div className="brand-mark">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="3" y="3" width="18" height="18" rx="4" stroke="#3B82F6" strokeWidth="2" />
              <path d="M8 12H16M12 8V16" stroke="#93C5FD" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <span>LATCH</span>
          </div>
          <span className="org-pill">
            {currentEmployee?.organisation_name ?? "Northstar Meridian Technologies"}
          </span>
        </div>

        <div className="topbar-controls">
          <div className="role-switcher">
            <label htmlFor="emp-select">Demo Session</label>
            <select
              id="emp-select"
              value={currentEmployee?.employee_id ?? "employee_001"}
              onChange={(e) => void switchEmployee(e.target.value)}
            >
              {employees.map((e) => (
                <option key={e.employee_id} value={e.employee_id}>
                  {e.name} — {e.job_title} ({e.role})
                </option>
              ))}
            </select>
          </div>

          <button className="btn" onClick={onReturnToDesktop}>
            Desktop OS
          </button>

          <button
            className="btn"
            onClick={async () => {
              await latchApi.resetDemo();
              await switchEmployee(currentEmployee?.employee_id ?? "employee_001");
            }}
          >
            Reset Demo
          </button>

          <span className={`health-pill ${backendHealthy ? "" : "offline"}`}>
            <span className="health-dot" />
            {backendHealthy ? "Gateway Live" : "Gateway Offline"}
          </span>
        </div>
      </header>

      <div className="desktop-body">
        <aside className="app-dock">
          <div className="dock-section-label">Core Workspace</div>
          {CORE_APPS.map((app) => (
            <button
              key={app.id}
              className={`dock-btn ${activeApp === app.id ? "active" : ""}`}
              onClick={() => setActiveApp(app.id)}
            >
              <span>{app.label}</span>
              {app.id === "latch" && pendingCount > 0 && <span className="dock-badge">{pendingCount}</span>}
            </button>
          ))}

          <div className="dock-section-label">Enterprise Apps</div>
          {EXTRA_APPS.map((app) => (
            <button
              key={app.id}
              className={`dock-btn ${activeApp === app.id ? "active" : ""}`}
              onClick={() => setActiveApp(app.id)}
            >
              <span>{app.label}</span>
            </button>
          ))}
        </aside>

        <main className="workspace-main">
          {errorBanner && <div className="alert alert-error">{errorBanner}</div>}

          {activeApp === "latch" && currentEmployee ? (
            <LatchAgentApp
              currentEmployee={currentEmployee}
              summary={summary}
              agents={agents}
              runs={runs}
              approvals={approvals}
              auditEvents={auditEvents}
              securityEvents={securityEvents}
              onRefreshAll={refreshAll}
              onSwitchEmployee={switchEmployee}
            />
          ) : activeApp !== "latch" ? (
            <SimulatedApps
              activeApp={activeApp}
              mail={mail}
              drive={drive}
              finance={finance}
              directory={directory}
              tasks={tasks}
              chat={chat}
              extras={extras}
              onRefreshAll={refreshAll}
            />
          ) : (
            <div className="card">Initialising LATCH Virtual Employee Desktop...</div>
          )}
        </main>
      </div>
    </div>
  );
}

export function App() {
  const [workspaceMode, setWorkspaceMode] = useState<"desktop" | "classic">("desktop");

  return (
    <SessionProvider>
      {workspaceMode === "classic" ? (
        <ClassicWorkspace onReturnToDesktop={() => setWorkspaceMode("desktop")} />
      ) : (
        <DesktopShell onSwitchToClassic={() => setWorkspaceMode("classic")} />
      )}
    </SessionProvider>
  );
}

export default App;
