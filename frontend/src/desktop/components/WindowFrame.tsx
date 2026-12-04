import { Maximize2, Minimize2, Minus, X } from "lucide-react";
import { useWindowManager } from "../context/WindowManagerContext";
import { useWindowDrag } from "../hooks/useWindowDrag";
import { getAppManifest } from "../registry/appRegistry";
import { DESKTOP_LAYOUT, type WindowInstance } from "../types/desktop";

interface WindowFrameProps {
  win: WindowInstance;
}

export function WindowFrame({ win }: WindowFrameProps) {
  const {
    focusedWindowId,
    focusWindow,
    closeWindow,
    minimizeWindow,
    toggleMaximizeWindow,
    moveWindow,
  } = useWindowManager();

  const manifest = getAppManifest(win.appId);
  const Icon = manifest.icon;
  const AppComponent = manifest.component;
  const isFocused = focusedWindowId === win.windowId;

  const dragHandlers = useWindowDrag({
    windowId: win.windowId,
    x: win.bounds.x,
    y: win.bounds.y,
    width: win.bounds.width,
    isMaximized: win.isMaximized,
    onFocus: focusWindow,
    onMove: moveWindow,
  });

  const frameStyle = win.isMaximized
    ? {
        top: 0,
        left: 0,
        width: "100%",
        height: `calc(100% - ${DESKTOP_LAYOUT.TASKBAR_HEIGHT}px)`,
        zIndex: win.zIndex,
        display: win.isMinimized ? "none" : "flex",
      }
    : {
        top: win.bounds.y,
        left: win.bounds.x,
        width: win.bounds.width,
        height: win.bounds.height,
        minWidth: manifest.minSize.width,
        minHeight: manifest.minSize.height,
        zIndex: win.zIndex,
        display: win.isMinimized ? "none" : "flex",
      };

  return (
    <section
      className={`desktop-window ${isFocused ? "focused" : ""} ${win.isMaximized ? "maximized" : ""}`}
      style={frameStyle}
      role="dialog"
      aria-label={win.title}
      onPointerDown={() => {
        if (!isFocused) focusWindow(win.windowId);
      }}
    >
      <header
        className="desktop-window-titlebar"
        {...dragHandlers}
        onDoubleClick={(e) => {
          const target = e.target as HTMLElement | null;
          if (target?.closest("[data-window-control='true']")) return;
          toggleMaximizeWindow(win.windowId);
        }}
      >
        <div className="desktop-window-title-group">
          <span className="desktop-window-app-icon" style={{ color: manifest.accentColor }}>
            <Icon size={15} />
          </span>
          <span className="desktop-window-title">{win.title}</span>
        </div>

        <div className="desktop-window-controls" data-window-control="true">
          <button
            type="button"
            className="desktop-win-btn"
            data-window-control="true"
            aria-label={`Minimize ${win.title}`}
            title="Minimize"
            onClick={(e) => {
              e.stopPropagation();
              minimizeWindow(win.windowId);
            }}
          >
            <Minus size={14} />
          </button>
          <button
            type="button"
            className="desktop-win-btn"
            data-window-control="true"
            aria-label={win.isMaximized ? `Restore ${win.title}` : `Maximize ${win.title}`}
            title={win.isMaximized ? "Restore" : "Maximize"}
            onClick={(e) => {
              e.stopPropagation();
              toggleMaximizeWindow(win.windowId);
            }}
          >
            {win.isMaximized ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
          <button
            type="button"
            className="desktop-win-btn close"
            data-window-control="true"
            aria-label={`Close ${win.title}`}
            title="Close"
            onClick={(e) => {
              e.stopPropagation();
              closeWindow(win.windowId);
            }}
          >
            <X size={14} />
          </button>
        </div>
      </header>

      <div className="desktop-window-body">
        <AppComponent windowId={win.windowId} />
      </div>
    </section>
  );
}
