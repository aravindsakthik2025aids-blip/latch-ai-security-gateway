import { latchApi } from "../../../services/api";

export const settingsApi = {
  getSettings: () => latchApi.getSettings(),
  updatePersonal: (payload: Parameters<typeof latchApi.updatePersonalSettings>[0]) =>
    latchApi.updatePersonalSettings(payload),
  updateAgent: (payload: Parameters<typeof latchApi.updateAgentSettings>[0]) =>
    latchApi.updateAgentSettings(payload),
  updateSecurityThreshold: (approvalThresholdUsd: number) =>
    latchApi.updateSecuritySettings(approvalThresholdUsd),
};
