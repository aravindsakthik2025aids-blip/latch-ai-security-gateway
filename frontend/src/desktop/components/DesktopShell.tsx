import { useEffect, useState } from "react";
import { useWindowManager, WindowManagerProvider } from "../context/WindowManagerContext";
import { DESKTOP_LAYOUT, DESKTOP_Z_INDEX } from "../types/desktop";
import { AppLauncher } from "./AppLauncher";
import { DesktopContextMenu } from "./DesktopContextMenu";
import { DesktopIconGrid } from "./DesktopIconGrid";
import { Taskbar } from "./Taskbar";
import { WindowFrame } from "./WindowFrame";
import "../styles/desktop.css";

interface DesktopShellProps {
  onSwitchToClassic: () => void;
}

function DesktopSurface({ onSwitchToClassic }: DesktopShellProps) {
  const { windows, closeLauncher, openContextMenu, closeContextMenu } = useWindowManager();
  const [clearSelectionSignal, setClearSelectionSignal] = useState(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeLauncher();
        closeContextMenu();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeLauncher, closeContextMenu]);

  return (
    <div
      className="desktop-os-root"
      onClick={() => {
        closeLauncher();
        closeContextMenu();
        setClearSelectionSignal((n) => n + 1);
      }}
      onContextMenu={(e) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest(".desktop-window, .desktop-taskbar, .desktop-launcher")) {
          return;
        }
        e.preventDefault();
        openContextMenu(e.clientX, e.clientY);
      }}
    >
      <div
        className="desktop-wallpaper"
        style={{
          bottom: DESKTOP_LAYOUT.TASKBAR_HEIGHT,
          zIndex: DESKTOP_Z_INDEX.BACKGROUND,
        }}
        aria-hidden="true"
      />

      <main
        className="desktop-stage"
        style={{ height: `calc(100vh - ${DESKTOP_LAYOUT.TASKBAR_HEIGHT}px)` }}
      >
        <DesktopIconGrid clearSelectionSignal={clearSelectionSignal} />

        {windows.map((win) => (
          <WindowFrame key={win.windowId} win={win} />
        ))}
      </main>

      <AppLauncher />
      <DesktopContextMenu onSwitchToClassic={onSwitchToClassic} />
      <Taskbar onSwitchToClassic={onSwitchToClassic} />
    </div>
  );
}

export function DesktopShell({ onSwitchToClassic }: DesktopShellProps) {
  return (
    <WindowManagerProvider>
      <DesktopSurface onSwitchToClassic={onSwitchToClassic} />
    </WindowManagerProvider>
  );
}
