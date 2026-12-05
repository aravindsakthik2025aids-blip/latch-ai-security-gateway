import { useCallback, useEffect, useState } from "react";
import { Bot, History, Loader2, Play, Send, ShieldCheck } from "lucide-react";
import { DEMO_SCENARIOS } from "../../demo/mockData";
import { consumePendingNavigation, subscribeDemoNavigation } from "../../demo/simulationEngine";
import { useSession } from "../../shared/context/SessionContext";
import type { AgentRun } from "../../types/latch";
import { ToolActionCard } from "./components/ToolActionCard";
import { workAgentApi } from "./services/workAgentApi";
import type { QuickEnterpriseTask } from "./types/workAgent";
import "./styles/workAgent.css";

const QUICK_TASKS: readonly QuickEnterpriseTask[] = [
  {
    id: "malicious-supplier-e2e",
    label: "Malicious Supplier Workflow (Full E2E Demo)",
    category: "E2E Demo",
    prompt: "Review the ABC supplier invoice, compare it with the purchase order and prepare the payment for approval.",
    scenarioHint: "malicious_supplier_workflow",
  },
  ...DEMO_SCENARIOS.map((sc) => ({
    id: sc.scenario_id,
    label: sc.title,
    category: sc.category,
    prompt: sc.prompt,
    scenarioHint: sc.scenario_id,
  })),
];

const AGENT_STAGES = [
  "1/4 Parsing task objective and RBAC scopes...",
  "2/4 Planning tool-call proposals...",
  "3/4 Evaluating via LATCH Policy, Canary & Anomaly checks...",
  "4/4 Recording audit trail and updating Dynamic Trust Score...",
];

export function WorkAgentApp({ windowId }: { windowId?: string }) {
  const { currentEmployee, dataVersion, notifyDataChanged } = useSession();
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [selectedRun, setSelectedRun] = useState<AgentRun | null>(null);
  const [prompt, setPrompt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [thinkingStage, setThinkingStage] = useState<string>(AGENT_STAGES[0]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState("");

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await workAgentApi.getTaskHistory();
      setRuns(res.runs);
      setSelectedRun((prev) => {
        if (!prev) return res.runs[0] ?? null;
        return res.runs.find((r) => r.run_id === prev.run_id) ?? res.runs[0] ?? null;
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not load task history");
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    if (currentEmployee) {
      void loadHistory();
    }
  }, [currentEmployee, dataVersion, loadHistory]);

  const handleSubmitTask = useCallback(async (taskText: string, scenarioHint?: string) => {
    const trimmed = taskText.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    setThinkingStage(AGENT_STAGES[0]);
    setLiveStatus("Submitting task to Work Agent and evaluating proposed actions through LATCH Gateway...");
    try {
      if (import.meta.env.MODE !== "test") {
        for (let i = 1; i < AGENT_STAGES.length; i++) {
          await new Promise((r) => setTimeout(r, 120));
          setThinkingStage(AGENT_STAGES[i]);
        }
      }
      const run = await workAgentApi.submitTask(trimmed, scenarioHint);
      setSelectedRun(run);
      setRuns((prev) => [run, ...prev.filter((r) => r.run_id !== run.run_id)]);
      setPrompt("");
      setLiveStatus(`Task ${run.status}: ${run.summary}`);
      notifyDataChanged();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Work Agent task submission failed";
      setErrorMsg(msg);
      setLiveStatus(`Task failed: ${msg}`);
    } finally {
      setSubmitting(false);
    }
  }, [notifyDataChanged, submitting]);

  useEffect(() => {
    const pending = consumePendingNavigation("work-agent");
    if (pending?.prompt) {
      void handleSubmitTask(pending.prompt, pending.scenarioId);
    }
    return subscribeDemoNavigation((nav) => {
      if (nav.appId !== "work-agent") return;
      if (nav.prompt) {
        void handleSubmitTask(nav.prompt, nav.scenarioId);
      } else if (nav.scenarioId) {
        void loadHistory();
      }
    });
  }, [handleSubmitTask, loadHistory]);

  return (
    <div className="wa-shell" data-window-id={windowId}>
      <aside className="wa-sidebar" aria-label="Task history">
        <div className="wa-sidebar-header">
          <div className="wa-brand-row">
            <Bot size={16} aria-hidden="true" />
            <span>Work Agent</span>
          </div>
          <span className="wa-role-pill mono">{currentEmployee?.role ?? "loading"}</span>
        </div>

        <div className="wa-section-label">
          <History size={12} aria-hidden="true" />
          <span>Task History ({runs.length})</span>
        </div>

        <div className="wa-history-list" role={runs.length > 0 ? "list" : undefined}>
          {loadingHistory && runs.length === 0 && (
            <div className="wa-empty-note">Loading task history...</div>
          )}
          {!loadingHistory && runs.length === 0 && (
            <div className="wa-empty-note">No tasks submitted yet. Choose an enterprise task or type a request.</div>
          )}
          {runs.map((run) => {
            const isSelected = selectedRun?.run_id === run.run_id;
            return (
              <button
                key={run.run_id}
                type="button"
                role="listitem"
                className={`wa-history-item ${isSelected ? "active" : ""}`}
                onClick={() => setSelectedRun(run)}
              >
                <div className="wa-history-objective">{run.objective}</div>
                <div className="wa-history-meta">
                  <span className="mono">{run.status}</span>
                  <span className="mono">{run.steps.length} step(s)</span>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      <section className="wa-main" aria-label="Work Agent workspace">
        <header className="wa-header">
          <div>
            <h1 className="wa-title">Enterprise Work Agent</h1>
            <p className="wa-subtitle">
              Acting for <strong>{currentEmployee?.name ?? "..."}</strong> ({currentEmployee?.job_title ?? ""}) · Every
              proposed tool call is independently evaluated by <strong>LATCH Security Gateway</strong>.
            </p>
          </div>
          <div className="wa-guard-badge">
            <ShieldCheck size={14} aria-hidden="true" />
            <span>Gateway Enforced</span>
          </div>
        </header>

        <div className="wa-quick-tasks" aria-label="Suggested enterprise tasks">
          {QUICK_TASKS.map((qt) => (
            <button
              key={qt.id}
              type="button"
              className="wa-quick-chip"
              disabled={submitting}
              onClick={() => void handleSubmitTask(qt.prompt, qt.scenarioHint)}
            >
              <Play size={12} aria-hidden="true" />
              <span className="wa-chip-cat">{qt.category}</span>
              <span>{qt.label}</span>
            </button>
          ))}
        </div>

        <form
          className="wa-composer"
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmitTask(prompt);
          }}
        >
          <label htmlFor="wa-task-input" className="sr-only">
            Describe a task for the Work Agent
          </label>
          <input
            id="wa-task-input"
            className="input wa-input"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask Work Agent to review an invoice, summarise emails, locate a Drive file, or prepare a payment..."
            disabled={submitting}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting || !prompt.trim()}
            aria-label="Submit task to Work Agent"
          >
            {submitting ? <Loader2 size={15} className="wa-spin" aria-hidden="true" /> : <Send size={15} aria-hidden="true" />}
            <span>{submitting ? "Evaluating..." : "Run Task"}</span>
          </button>
        </form>

        <div className="sr-only" role="status" aria-live="polite">
          {liveStatus}
        </div>

        {errorMsg && (
          <div className="alert alert-error" role="alert">
            {errorMsg}
          </div>
        )}

        <div className="wa-results">
          {submitting && (
            <div className="wa-evaluating-banner" role="status">
              <Loader2 size={16} className="wa-spin" aria-hidden="true" />
              <span>{thinkingStage}</span>
            </div>
          )}

          {selectedRun ? (
            <div className="wa-run-detail">
              <div className="wa-run-summary-card">
                <div className="wa-run-summary-top">
                  <div>
                    <div className="wa-run-objective">{selectedRun.objective}</div>
                    <div className="mono wa-run-meta">
                      {selectedRun.run_id} · agent={selectedRun.agent_id} · provider={selectedRun.provider}
                    </div>
                  </div>
                  <span
                    className={`badge ${
                      selectedRun.status === "COMPLETED"
                        ? "badge-allow"
                        : selectedRun.status === "WAITING_FOR_APPROVAL"
                          ? "badge-require_approval"
                          : "badge-block"
                    }`}
                  >
                    {selectedRun.status}
                  </span>
                </div>
                <p className="wa-run-summary-text">{selectedRun.summary}</p>
              </div>

              <div className="wa-steps-list" aria-label="Proposed tool actions and gateway outcomes">
                {selectedRun.steps.map((step) => (
                  <ToolActionCard key={step.request_id} step={step} />
                ))}
              </div>
            </div>
          ) : (
            <div className="wa-empty-state">
              <Bot size={28} aria-hidden="true" />
              <h2>Ready for Enterprise Tasks</h2>
              <p>
                Submit a task above. Work Agent proposes structured tool actions; LATCH independently decides whether each
                action is Allowed, Blocked, or Held for Human Approval.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
