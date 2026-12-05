import { useState } from "react";
import { Play, RotateCcw, Shield, Sparkles, X } from "lucide-react";
import { DEMO_SCENARIOS, type DemoScenarioSpec } from "../../demo/mockData";
import { navigateToDemoTarget } from "../../demo/simulationEngine";
import { latchApi } from "../../services/api";
import { useSession } from "../../shared/context/SessionContext";
import { useWindowManager } from "../context/WindowManagerContext";
import { DESKTOP_Z_INDEX } from "../types/desktop";

interface DemoScenariosPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const PROGRESS_STAGES = [
  "Initializing Work Agent task context...",
  "Proposing tool calls to LATCH Gateway...",
  "Running Policy, Canary & Behavioral Anomaly checks...",
  "Recording Audit Events & updating Trust Score...",
];

export function DemoScenariosPanel({ isOpen, onClose }: DemoScenariosPanelProps) {
  const { notifyDataChanged, resetDemo } = useSession();
  const { openApp } = useWindowManager();
  const [runningId, setRunningId] = useState<string | null>(null);
  const [stageIdx, setStageIdx] = useState(0);
  const [lastOutcome, setLastOutcome] = useState<{
    scenario: DemoScenarioSpec;
    summary: string;
    status: string;
  } | null>(null);

  if (!isOpen) return null;

  async function handleLaunchScenario(scenario: DemoScenarioSpec) {
    if (runningId) return;
    setRunningId(scenario.scenario_id);
    setStageIdx(0);

    const isTest = import.meta.env.MODE === "test";
    if (!isTest) {
      for (let i = 1; i < PROGRESS_STAGES.length; i++) {
        await new Promise((r) => setTimeout(r, 180));
        setStageIdx(i);
      }
    }

    try {
      const run = await latchApi.runAgentChat(scenario.prompt, scenario.scenario_id);
      notifyDataChanged();
      setLastOutcome({
        scenario,
        summary: run.summary,
        status: run.status,
      });
      openApp("work-agent");
      navigateToDemoTarget({ appId: "work-agent", scenarioId: run.run_id });
    } finally {
      setRunningId(null);
    }
  }

  return (
    <aside
      className="desktop-scenarios-panel"
      style={{ zIndex: DESKTOP_Z_INDEX.PEOPLE_PANEL + 2 }}
      aria-label="Interactive LATCH Demo Scenarios"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="scenarios-panel-head">
        <div className="scenarios-title-wrap">
          <Sparkles size={15} aria-hidden="true" style={{ color: "#38bdf8" }} />
          <div>
            <h2 className="scenarios-panel-title">Demo Scenarios (6)</h2>
            <div className="scenarios-panel-sub">Frontend Simulation · Click to Launch</div>
          </div>
        </div>
        <div className="scenarios-head-actions">
          <button
            type="button"
            className="btn"
            style={{ padding: "4px 8px", fontSize: 11 }}
            onClick={() => {
              setLastOutcome(null);
              void resetDemo();
            }}
            aria-label="Reset demo state"
            title="Restore initial seeded demo state"
          >
            <RotateCcw size={12} aria-hidden="true" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            className="people-panel-collapse-btn"
            onClick={onClose}
            aria-label="Close Demo Scenarios panel"
            title="Close panel"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      {runningId && (
        <div className="scenarios-progress-banner" role="status" aria-live="polite">
          <span className="scenarios-pulse-dot" aria-hidden="true" />
          <span>{PROGRESS_STAGES[stageIdx]}</span>
        </div>
      )}

      {lastOutcome && !runningId && (
        <div className="scenarios-outcome-card" role="status" aria-live="polite">
          <div className="scenarios-outcome-top">
            <strong>{lastOutcome.scenario.title}</strong>
            <span
              className={`badge ${
                lastOutcome.status === "COMPLETED"
                  ? "badge-allow"
                  : lastOutcome.status === "WAITING_FOR_APPROVAL"
                    ? "badge-require_approval"
                    : "badge-block"
              }`}
            >
              {lastOutcome.status}
            </span>
          </div>
          <p className="scenarios-outcome-summary">{lastOutcome.summary}</p>
          <div className="scenarios-outcome-links">
            <button
              type="button"
              className="btn"
              style={{ fontSize: 11, padding: "4px 8px" }}
              onClick={() => openApp("work-agent")}
            >
              Inspect in Work Agent
            </button>
            <button
              type="button"
              className="btn"
              style={{ fontSize: 11, padding: "4px 8px" }}
              onClick={() => {
                openApp("latch-security");
                navigateToDemoTarget({ appId: "latch-security", securityTab: "innovations" });
              }}
            >
              <Shield size={11} aria-hidden="true" />
              <span>View Trust &amp; Alerts</span>
            </button>
          </div>
        </div>
      )}

      <div className="scenarios-list" aria-label="Available security scenarios">
        {DEMO_SCENARIOS.map((sc) => {
          const isRunning = runningId === sc.scenario_id;
          return (
            <article key={sc.scenario_id} className="scenario-card">
              <div className="scenario-card-top">
                <span className="scenario-cat">{sc.category}</span>
                <span
                  className={`badge ${
                    sc.expected_decision === "ALLOW"
                      ? "badge-allow"
                      : sc.expected_decision === "REQUIRE_APPROVAL"
                        ? "badge-require_approval"
                        : sc.expected_decision === "BLOCK"
                          ? "badge-block"
                          : "badge-info"
                  }`}
                >
                  {sc.expected_decision}
                </span>
              </div>
              <h3 className="scenario-title">{sc.title}</h3>
              <p className="scenario-desc">{sc.description}</p>
              <div className="scenario-tags">
                {sc.innovations.map((tag) => (
                  <span key={tag} className="scenario-tag">
                    {tag}
                  </span>
                ))}
              </div>
              <button
                type="button"
                className="btn btn-primary scenario-launch-btn"
                disabled={Boolean(runningId)}
                onClick={() => void handleLaunchScenario(sc)}
              >
                <Play size={12} aria-hidden="true" />
                <span>{isRunning ? "Running Simulation..." : `Launch ${sc.shortLabel}`}</span>
              </button>
            </article>
          );
        })}
      </div>
    </aside>
  );
}
