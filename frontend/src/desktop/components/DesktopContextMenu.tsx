import { useWindowManager } from "../context/WindowManagerContext";
import { DESKTOP_Z_INDEX } from "../types/desktop";

interface DesktopContextMenuProps {
  onSwitchToClassic: () => void;
}

export function DesktopContextMenu({ onSwitchToClassic }: DesktopContextMenuProps) {
  const { contextMenu, windows, openApp, minimizeAllWindows, closeAllWindows, closeContextMenu } =
    useWindowManager();

  if (!contextMenu.isOpen) return null;

  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const left = Math.min(contextMenu.x, Math.max(8, vw - 220));
  const top = Math.min(contextMenu.y, Math.max(8, vh - 210));

  return (
    <div
      className="desktop-context-menu"
      style={{ left, top, zIndex: DESKTOP_Z_INDEX.CONTEXT_MENU }}
      role="menu"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        role="menuitem"
        className="context-menu-item"
        onClick={() => openApp("work-agent")}
      >
        Open Work Agent
      </button>
      <button
        type="button"
        role="menuitem"
        className="context-menu-item"
        onClick={() => openApp("latch-security")}
      >
        Open LATCH Security
      </button>
      <button
        type="button"
        role="menuitem"
        className="context-menu-item"
        onClick={() => openApp("settings")}
      >
        Desktop Settings
      </button>
      <div className="context-menu-divider" />
      <button
        type="button"
        role="menuitem"
        className="context-menu-item"
        disabled={windows.length === 0}
        onClick={minimizeAllWindows}
      >
        Minimize All Windows
      </button>
      <button
        type="button"
        role="menuitem"
        className="context-menu-item"
        disabled={windows.length === 0}
        onClick={closeAllWindows}
      >
        Close All Windows
      </button>
      <div className="context-menu-divider" />
      <button
        type="button"
        role="menuitem"
        className="context-menu-item"
        onClick={() => {
          closeContextMenu();
          onSwitchToClassic();
        }}
      >
        Open Classic Workspace
      </button>
    </div>
  );
}
