import { AppPlaceholderView } from "../../shared/components/AppPlaceholderView";

export function SecurityCenterApp({ windowId }: { windowId: string }) {
  return (
    <AppPlaceholderView
      name="Security Center"
      phaseNote="Phase 1 Placeholder"
      description="LATCH AI Security Gateway dashboard, approvals queue, and forensic audit timeline will be migrated here in Phase 2. Use the Classic Workspace switch in the taskbar to access the live gateway immediately."
      windowId={windowId}
    />
  );
}
