import { useState } from "react";
import { useSession } from "../../shared/context/SessionContext";
import { useWindowManager } from "../context/WindowManagerContext";
import { APP_REGISTRY } from "../registry/appRegistry";
import { DESKTOP_Z_INDEX, type DesktopAppId } from "../types/desktop";
import { DesktopIcon } from "./DesktopIcon";

interface DesktopIconGridProps {
  clearSelectionSignal: number;
}

export function DesktopIconGrid({ clearSelectionSignal }: DesktopIconGridProps) {
  const { windows, openApp } = useWindowManager();
  const { showDesktopIcons } = useSession();
  const [selectedState, setSelectedState] = useState<{ appId: DesktopAppId | null; signal: number }>({
    appId: null,
    signal: clearSelectionSignal,
  });

  if (!showDesktopIcons) return null;

  const selectedAppId = selectedState.signal === clearSelectionSignal ? selectedState.appId : null;

  return (
    <section
      className="desktop-icon-grid"
      style={{ zIndex: DESKTOP_Z_INDEX.DESKTOP_ICONS }}
      aria-label="Desktop applications"
    >
      {APP_REGISTRY.map((manifest) => {
        const isOpen = windows.some((w) => w.appId === manifest.id);
        return (
          <DesktopIcon
            key={manifest.id}
            manifest={manifest}
            isSelected={selectedAppId === manifest.id}
            isOpen={isOpen}
            onSelect={() => setSelectedState({ appId: manifest.id, signal: clearSelectionSignal })}
            onOpen={() => openApp(manifest.id)}
          />
        );
      })}
    </section>
  );
}
