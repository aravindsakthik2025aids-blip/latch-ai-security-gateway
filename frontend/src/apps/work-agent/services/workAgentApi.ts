import { latchApi } from "../../../services/api";
import type { AgentRun } from "../../../types/latch";

export const workAgentApi = {
  submitTask: (prompt: string, scenarioHint?: string): Promise<AgentRun> =>
    latchApi.runAgentChat(prompt, scenarioHint),
  getTaskHistory: (): Promise<{ runs: AgentRun[] }> => latchApi.listAgentRuns(),
};
