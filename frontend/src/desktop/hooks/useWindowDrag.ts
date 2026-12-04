import { useCallback, useRef } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { DESKTOP_LAYOUT } from "../types/desktop";

interface UseWindowDragOptions {
  windowId: string;
  x: number;
  y: number;
  width: number;
  isMaximized: boolean;
  onFocus: (windowId: string) => void;
  onMove: (windowId: string, x: number, y: number) => void;
}

interface DragOrigin {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  originX: number;
  originY: number;
}

export function clampWindowPosition(x: number, y: number, width: number): { x: number; y: number } {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const usableHeight = Math.max(200, vh - DESKTOP_LAYOUT.TASKBAR_HEIGHT);

  const minX = -Math.max(0, width - DESKTOP_LAYOUT.MIN_VISIBLE_TITLEBAR_X);
  const maxX = Math.max(0, vw - DESKTOP_LAYOUT.MIN_VISIBLE_TITLEBAR_X);
  const minY = 0;
  const maxY = Math.max(0, usableHeight - DESKTOP_LAYOUT.MIN_VISIBLE_TITLEBAR_Y);

  return {
    x: Math.round(Math.min(Math.max(x, minX), maxX)),
    y: Math.round(Math.min(Math.max(y, minY), maxY)),
  };
}

/**
 * Native Pointer Events drag hook for window title bars.
 * Ignores pointer interactions originating from window control buttons or interactive inputs.
 */
export function useWindowDrag({
  windowId,
  x,
  y,
  width,
  isMaximized,
  onFocus,
  onMove,
}: UseWindowDragOptions) {
  const dragRef = useRef<DragOrigin | null>(null);

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;

      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-window-control='true'], button, input, select, textarea, a")) {
        return;
      }

      onFocus(windowId);

      if (isMaximized) return;

      dragRef.current = {
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        originX: x,
        originY: y,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [windowId, x, y, isMaximized, onFocus]
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const origin = dragRef.current;
      if (!origin || origin.pointerId !== event.pointerId) return;

      const nextX = origin.originX + (event.clientX - origin.startClientX);
      const nextY = origin.originY + (event.clientY - origin.startClientY);
      const clamped = clampWindowPosition(nextX, nextY, width);
      onMove(windowId, clamped.x, clamped.y);
    },
    [windowId, width, onMove]
  );

  const finishDrag = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const origin = dragRef.current;
    if (!origin || origin.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }, []);

  return {
    onPointerDown: handlePointerDown,
    onPointerMove: handlePointerMove,
    onPointerUp: finishDrag,
    onPointerCancel: finishDrag,
  };
}
