import { useEffect, useState } from "react";
import { LayoutGrid, Layers, RotateCcw } from "lucide-react";
import { useSession } from "../../shared/context/SessionContext";
import { useWindowManager } from "../context/WindowManagerContext";
import { getAppManifest } from "../registry/appRegistry";
import { DESKTOP_LAYOUT, DESKTOP_Z_INDEX } from "../types/desktop";

interface TaskbarProps {
  onSwitchToClassic: () => void;
}

export function Taskbar({ onSwitchToClassic }: TaskbarProps) {
  const {
    windows,
    focusedWindowId,
    isLauncherOpen,
    toggleLauncher,
    focusWindow,
    minimizeWindow,
  } = useWindowManager();

  const { employees, currentEmployee, backendHealthy, showTaskbarClock, switchEmployee, resetDemo } = useSession();

  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    }, 15000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <footer
      className="desktop-taskbar"
      style={{ height: DESKTOP_LAYOUT.TASKBAR_HEIGHT, zIndex: DESKTOP_Z_INDEX.TASKBAR }}
      aria-label="Desktop taskbar"
    >
      <div className="taskbar-left">
        <button
          type="button"
          className={`taskbar-launcher-btn ${isLauncherOpen ? "active" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            toggleLauncher();
          }}
          aria-expanded={isLauncherOpen}
          aria-label="Open application launcher"
        >
          <LayoutGrid size={16} aria-hidden="true" />
          <span>LATCH</span>
        </button>
      </div>

      <div className="taskbar-windows" role={windows.length > 0 ? "list" : "group"} aria-label="Open application windows">
        {windows.map((win) => {
          const manifest = getAppManifest(win.appId);
          const Icon = manifest.icon;
          const isFocused = focusedWindowId === win.windowId && !win.isMinimized;

          return (
            <button
              key={win.windowId}
              type="button"
              role="listitem"
              className={`taskbar-window-btn ${isFocused ? "focused" : ""} ${win.isMinimized ? "minimized" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                if (isFocused) {
                  minimizeWindow(win.windowId);
                } else {
                  focusWindow(win.windowId);
                }
              }}
              aria-label={win.isMinimized ? `Restore ${win.title}` : `Focus ${win.title}`}
              title={win.isMinimized ? `Restore ${win.title}` : win.title}
            >
              <span className="taskbar-window-icon" style={{ color: manifest.accentColor }}>
                <Icon size={15} aria-hidden="true" />
              </span>
              <span className="taskbar-window-label">{manifest.shortName}</span>
            </button>
          );
        })}
      </div>

      <div className="taskbar-right">
        {employees.length > 0 && (
          <div className="taskbar-session" onClick={(e) => e.stopPropagation()}>
            <label htmlFor="taskbar-role-select" className="sr-only">
              Active employee demo session
            </label>
            <select
              id="taskbar-role-select"
              className="taskbar-session-select"
              value={currentEmployee?.employee_id ?? "employee_001"}
              onChange={(e) => void switchEmployee(e.target.value)}
              aria-label="Switch demo employee session"
            >
              {employees.map((emp) => (
                <option key={emp.employee_id} value={emp.employee_id}>
                  {emp.name} ({emp.role})
                </option>
              ))}
            </select>
          </div>
        )}

        <button
          type="button"
          className="taskbar-classic-btn"
          onClick={(e) => {
            e.stopPropagation();
            void resetDemo();
          }}
          aria-label="Reset demo database"
          title="Reset demo state"
        >
          <RotateCcw size={13} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="taskbar-classic-btn"
          onClick={(e) => {
            e.stopPropagation();
            onSwitchToClassic();
          }}
          title="Open Classic Workspace"
        >
          <Layers size={14} aria-hidden="true" />
          <span>Classic</span>
        </button>

        <span
          role="status"
          className={`taskbar-status-dot ${backendHealthy ? "online" : "offline"}`}
          title={backendHealthy ? "LATCH Gateway Live" : "LATCH Gateway Offline"}
          aria-label={backendHealthy ? "LATCH Gateway Live" : "LATCH Gateway Offline"}
        />

        {showTaskbarClock && <span className="taskbar-clock mono">{clock}</span>}
      </div>
    </footer>
  );
}
