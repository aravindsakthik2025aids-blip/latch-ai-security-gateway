import { useEffect, useState } from "react";
import { ShieldAlert, X } from "lucide-react";
import {
  subscribeDemoAlerts,
  subscribeDemoNavigation,
  type DemoToastAlert,
} from "../../demo/simulationEngine";
import { useWindowManager, WindowManagerProvider } from "../context/WindowManagerContext";
import { DESKTOP_LAYOUT, DESKTOP_Z_INDEX } from "../types/desktop";
import { AppLauncher } from "./AppLauncher";
import { DemoScenariosPanel } from "./DemoScenariosPanel";
import { DesktopContextMenu } from "./DesktopContextMenu";
import { DesktopIconGrid } from "./DesktopIconGrid";
import { DesktopTopBar } from "./DesktopTopBar";
import { DesktopWallpaper } from "./DesktopWallpaper";
import { PeoplePanel } from "./PeoplePanel";
import { Taskbar } from "./Taskbar";
import { WindowFrame } from "./WindowFrame";
import "../styles/desktop.css";

interface DesktopShellProps {
  onSwitchToClassic: () => void;
}

function DesktopSurface({ onSwitchToClassic }: DesktopShellProps) {
  const { windows, openApp, closeLauncher, openContextMenu, closeContextMenu } = useWindowManager();
  const [clearSelectionSignal, setClearSelectionSignal] = useState(0);
  const [resetPositionsSignal, setResetPositionsSignal] = useState(0);
  const [peoplePanelOpen, setPeoplePanelOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 960 : true
  );
  const [scenariosOpen, setScenariosOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [activeAlert, setActiveAlert] = useState<DemoToastAlert | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeLauncher();
        closeContextMenu();
        setNotificationsOpen(false);
        setActiveAlert(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeLauncher, closeContextMenu]);

  useEffect(() => {
    const unsubNav = subscribeDemoNavigation((nav) => {
      openApp(nav.appId);
    });
    const unsubAlert = subscribeDemoAlerts((alert) => {
      setActiveAlert(alert);
    });
    return () => {
      unsubNav();
      unsubAlert();
    };
  }, [openApp]);

  return (
    <div
      className="desktop-os-root"
      onClick={() => {
        closeLauncher();
        closeContextMenu();
        setNotificationsOpen(false);
        setClearSelectionSignal((n) => n + 1);
      }}
      onContextMenu={(e) => {
        const target = e.target as HTMLElement | null;
        if (
          target?.closest(
            ".desktop-window, .desktop-taskbar, .desktop-launcher, .desktop-topbar, .desktop-people-panel, .desktop-scenarios-panel, .people-switch-dialog"
          )
        ) {
          return;
        }
        e.preventDefault();
        openContextMenu(e.clientX, e.clientY, null);
      }}
    >
      <DesktopWallpaper />

      <DesktopTopBar
        notificationsOpen={notificationsOpen}
        onToggleNotifications={() => setNotificationsOpen((v) => !v)}
        scenariosOpen={scenariosOpen}
        onToggleScenarios={() => {
          setScenariosOpen((prev) => {
            const next = !prev;
            if (next) setPeoplePanelOpen(false);
            return next;
          });
        }}
      />

      <main
        className="desktop-stage"
        style={{
          top: DESKTOP_LAYOUT.TOP_BAR_HEIGHT,
          height: `calc(100vh - ${DESKTOP_LAYOUT.TOP_BAR_HEIGHT + DESKTOP_LAYOUT.TASKBAR_HEIGHT}px)`,
        }}
      >
        <DesktopIconGrid
          clearSelectionSignal={clearSelectionSignal}
          resetPositionsSignal={resetPositionsSignal}
          peoplePanelOpen={peoplePanelOpen}
        />

        <PeoplePanel
          isOpen={peoplePanelOpen}
          onToggle={() => {
            setPeoplePanelOpen((prev) => {
              const next = !prev;
              if (next) setScenariosOpen(false);
              return next;
            });
          }}
        />

        <DemoScenariosPanel
          isOpen={scenariosOpen}
          onClose={() => setScenariosOpen(false)}
        />

        {activeAlert && (
          <div
            className={`desktop-security-toast ${activeAlert.severity.toLowerCase()}`}
            style={{ zIndex: DESKTOP_Z_INDEX.LAUNCHER }}
            role="alert"
            aria-live="assertive"
            onClick={(e) => e.stopPropagation()}
          >
            <ShieldAlert size={16} aria-hidden="true" />
            <div className="desktop-toast-copy">
              <strong>{activeAlert.title}</strong>
              <span>{activeAlert.detail}</span>
            </div>
            {activeAlert.targetApp && (
              <button
                type="button"
                className="btn"
                style={{ fontSize: 11, padding: "4px 8px", flexShrink: 0 }}
                onClick={() => {
                  openApp(activeAlert.targetApp!);
                  setActiveAlert(null);
                }}
              >
                Inspect
              </button>
            )}
            <button
              type="button"
              className="people-panel-collapse-btn"
              onClick={() => setActiveAlert(null)}
              aria-label="Dismiss security alert"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}

        {windows.map((win) => (
          <WindowFrame key={win.windowId} win={win} />
        ))}
      </main>

      <AppLauncher />
      <DesktopContextMenu
        onSwitchToClassic={onSwitchToClassic}
        onResetIconPositions={() => setResetPositionsSignal((n) => n + 1)}
        onTogglePeoplePanel={() => setPeoplePanelOpen((v) => !v)}
        peoplePanelOpen={peoplePanelOpen}
      />
      <Taskbar
        onSwitchToClassic={onSwitchToClassic}
        peoplePanelOpen={peoplePanelOpen}
        onTogglePeoplePanel={() => {
          setPeoplePanelOpen((prev) => {
            const next = !prev;
            if (next) setScenariosOpen(false);
            return next;
          });
        }}
        notificationsOpen={notificationsOpen}
        onToggleNotifications={() => setNotificationsOpen((v) => !v)}
        onToggleScenarios={() => {
          setScenariosOpen((prev) => {
            const next = !prev;
            if (next) setPeoplePanelOpen(false);
            return next;
          });
        }}
      />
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
