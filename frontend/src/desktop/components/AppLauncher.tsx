import { useState } from "react";
import { Search } from "lucide-react";
import { useWindowManager } from "../context/WindowManagerContext";
import { APP_REGISTRY } from "../registry/appRegistry";
import { DESKTOP_LAYOUT, DESKTOP_Z_INDEX } from "../types/desktop";

export function AppLauncher() {
  const { isLauncherOpen, windows, openApp } = useWindowManager();
  const [query, setQuery] = useState("");

  if (!isLauncherOpen) return null;

  const trimmed = query.trim().toLowerCase();
  const filtered = trimmed
    ? APP_REGISTRY.filter(
        (app) =>
          app.name.toLowerCase().includes(trimmed) ||
          app.description.toLowerCase().includes(trimmed) ||
          app.category.toLowerCase().includes(trimmed)
      )
    : APP_REGISTRY;

  return (
    <div
      className="desktop-launcher"
      style={{
        bottom: DESKTOP_LAYOUT.TASKBAR_HEIGHT + 10,
        zIndex: DESKTOP_Z_INDEX.LAUNCHER,
      }}
      role="dialog"
      aria-label="Application launcher"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="launcher-header">
        <div className="launcher-title">Applications</div>
        <div className="launcher-search">
          <Search size={14} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter apps..."
            aria-label="Filter applications"
            autoFocus
          />
        </div>
      </div>

      <div className="launcher-list">
        {filtered.map((app) => {
          const Icon = app.icon;
          const isOpen = windows.some((w) => w.appId === app.id);

          return (
            <button
              key={app.id}
              type="button"
              className="launcher-item"
              onClick={() => {
                setQuery("");
                openApp(app.id);
              }}
            >
              <span className="launcher-item-icon" style={{ color: app.accentColor }}>
                <Icon size={18} />
              </span>
              <span className="launcher-item-meta">
                <span className="launcher-item-name">{app.name}</span>
                <span className="launcher-item-desc">{app.description}</span>
              </span>
              {isOpen && <span className="launcher-open-pill">Open</span>}
            </button>
          );
        })}
        {filtered.length === 0 && (
          <div className="launcher-empty">No matching applications.</div>
        )}
      </div>
    </div>
  );
}
