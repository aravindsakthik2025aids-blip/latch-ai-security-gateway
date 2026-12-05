import { useEffect, useState } from "react";
import { Bell, Shield, Sparkles } from "lucide-react";
import { navigateToDemoTarget } from "../../demo/simulationEngine";
import { latchApi } from "../../services/api";
import { useSession } from "../../shared/context/SessionContext";
import { useWindowManager } from "../context/WindowManagerContext";
import { DESKTOP_LAYOUT, DESKTOP_Z_INDEX } from "../types/desktop";

interface DesktopTopBarProps {
  onToggleNotifications: () => void;
  notificationsOpen: boolean;
  scenariosOpen?: boolean;
  onToggleScenarios?: () => void;
}

export function DesktopTopBar({
  onToggleNotifications,
  notificationsOpen,
  scenariosOpen = false,
  onToggleScenarios,
}: DesktopTopBarProps) {
  const { currentEmployee, backendHealthy, dataVersion } = useSession();
  const { openApp } = useWindowManager();
  const [trustScore, setTrustScore] = useState<number>(88);
  const [trustBand, setTrustBand] = useState<string>("high_trust");

  useEffect(() => {
    let active = true;
    const req = latchApi.getSecurityInnovations?.();
    if (!req) return;
    void req
      .then((res) => {
        if (!active || !res) return;
        const primary = res.trust_scores?.[0];
        if (primary) {
          setTrustScore(primary.score);
          setTrustBand(primary.band);
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [dataVersion]);

  const trustTone =
    trustBand === "high_trust"
      ? "allow"
      : trustBand === "medium_trust"
        ? "warn"
        : "block";

  return (
    <header
      className="desktop-topbar"
      style={{
        height: DESKTOP_LAYOUT.TOP_BAR_HEIGHT,
        zIndex: DESKTOP_Z_INDEX.TOP_BAR,
      }}
      aria-label="Desktop system bar"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="topbar-left">
        <button
          type="button"
          className="topbar-brand-btn"
          onClick={() => openApp("latch-security")}
          title="Open LATCH Security Gateway"
        >
          <Shield size={13} aria-hidden="true" className="topbar-shield" />
          <span className="topbar-brand">LATCH OS</span>
        </button>
        <span className="topbar-sep" aria-hidden="true">/</span>
        <span className="topbar-org">
          {currentEmployee?.organisation_name ?? "Northstar Meridian Technologies"}
        </span>
      </div>

      <div className="topbar-right">
        {onToggleScenarios && (
          <button
            type="button"
            className={`topbar-scenarios-btn ${scenariosOpen ? "active" : ""}`}
            onClick={onToggleScenarios}
            aria-expanded={scenariosOpen}
            aria-label="Toggle Demo Scenarios launcher"
            title="Launch 6 interactive security demo scenarios"
          >
            <Sparkles size={12} aria-hidden="true" />
            <span>Demo Scenarios</span>
          </button>
        )}

        <button
          type="button"
          className={`topbar-trust-pill ${trustTone}`}
          onClick={() => {
            openApp("latch-security");
            navigateToDemoTarget({ appId: "latch-security", securityTab: "innovations" });
          }}
          title="Open Dynamic Trust Score & Security Innovations"
        >
          <span>Trust {trustScore}/100</span>
        </button>

        <span className="topbar-demo-pill" title="Active frontend demo session">
          <span className={`topbar-dot ${backendHealthy ? "online" : "offline"}`} aria-hidden="true" />
          <span>{currentEmployee ? `${currentEmployee.name} · ${currentEmployee.role}` : "Initializing..."}</span>
        </span>

        <button
          type="button"
          className={`topbar-icon-btn ${notificationsOpen ? "active" : ""}`}
          onClick={onToggleNotifications}
          aria-expanded={notificationsOpen}
          aria-label="Toggle system notifications"
          title="System notifications"
        >
          <Bell size={13} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
