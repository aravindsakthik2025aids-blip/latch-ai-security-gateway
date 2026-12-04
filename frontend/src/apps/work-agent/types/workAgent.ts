import type { AgentStepResult } from "../../../types/latch";

export type ToolStepLifecycleStatus =
  | "Proposed"
  | "Evaluating"
  | "Allowed"
  | "Blocked"
  | "Waiting for approval"
  | "Executing"
  | "Completed"
  | "Failed";

export interface QuickEnterpriseTask {
  id: string;
  label: string;
  category: string;
  prompt: string;
  scenarioHint?: string;
}

export function deriveStepStatus(step: AgentStepResult): ToolStepLifecycleStatus {
  if (step.decision === "BLOCK") return "Blocked";
  if (step.decision === "REQUIRE_APPROVAL") return "Waiting for approval";
  if (step.decision === "ALLOW" && step.executed) return "Completed";
  if (step.decision === "ALLOW" && !step.executed) return "Failed";
  return "Proposed";
}
