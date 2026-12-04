import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { latchApi, setSessionCredentials } from "../../services/api";
import type { EmployeeProfile } from "../../types/latch";

export interface SessionContextValue {
  employees: EmployeeProfile[];
  currentEmployee: EmployeeProfile | null;
  backendHealthy: boolean;
  isLoadingSession: boolean;
  sessionError: string | null;
  dataVersion: number;
  uiTheme: "dark-navy" | "high-contrast";
  uiDensity: "comfortable" | "compact";
  switchEmployee: (employeeId: string) => Promise<void>;
  resetDemo: () => Promise<void>;
  notifyDataChanged: () => void;
  applyUiPreferences: (prefs: { theme?: "dark-navy" | "high-contrast"; density?: "comfortable" | "compact" }) => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [currentEmployee, setCurrentEmployee] = useState<EmployeeProfile | null>(null);
  const [backendHealthy, setBackendHealthy] = useState(false);
  const [isLoadingSession, setIsLoadingSession] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [dataVersion, setDataVersion] = useState(0);
  const [uiTheme, setUiTheme] = useState<"dark-navy" | "high-contrast">("dark-navy");
  const [uiDensity, setUiDensity] = useState<"comfortable" | "compact">("comfortable");

  const notifyDataChanged = useCallback(() => {
    setDataVersion((v) => v + 1);
  }, []);

  const applyUiPreferences = useCallback(
    (prefs: { theme?: "dark-navy" | "high-contrast"; density?: "comfortable" | "compact" }) => {
      if (prefs.theme) {
        setUiTheme(prefs.theme);
        document.documentElement.dataset.theme = prefs.theme;
      }
      if (prefs.density) {
        setUiDensity(prefs.density);
        document.documentElement.dataset.density = prefs.density;
      }
    },
    []
  );

  const switchEmployee = useCallback(async (employeeId: string) => {
    try {
      const sw = await latchApi.switchSession(employeeId);
      setSessionCredentials(sw.session_token, sw.employee.employee_id);
      setCurrentEmployee(sw.employee);
      setBackendHealthy(true);
      setSessionError(null);
      try {
        const settings = await latchApi.getSettings();
        applyUiPreferences({
          theme: settings.personal.theme,
          density: settings.personal.density,
        });
      } catch {
        // non-fatal preference load
      }
      setDataVersion((v) => v + 1);
    } catch (err) {
      setBackendHealthy(false);
      setSessionError(err instanceof Error ? err.message : "Failed to switch demo session");
    }
  }, [applyUiPreferences]);

  const resetDemo = useCallback(async () => {
    await latchApi.resetDemo();
    const targetId = currentEmployee?.employee_id ?? "employee_001";
    const listRes = await latchApi.listEmployees();
    setEmployees(listRes.employees);
    await switchEmployee(targetId);
  }, [currentEmployee, switchEmployee]);

  useEffect(() => {
    let active = true;
    void (async () => {
      setIsLoadingSession(true);
      try {
        const [healthRes, listRes] = await Promise.all([latchApi.health(), latchApi.listEmployees()]);
        if (!active) return;
        setBackendHealthy(healthRes.status === "ok");
        setEmployees(listRes.employees);
        await switchEmployee("employee_001");
      } catch (err) {
        if (!active) return;
        setBackendHealthy(false);
        setSessionError(err instanceof Error ? err.message : "Unable to connect to LATCH backend");
      } finally {
        if (active) setIsLoadingSession(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [switchEmployee]);

  const value = useMemo<SessionContextValue>(
    () => ({
      employees,
      currentEmployee,
      backendHealthy,
      isLoadingSession,
      sessionError,
      dataVersion,
      uiTheme,
      uiDensity,
      switchEmployee,
      resetDemo,
      notifyDataChanged,
      applyUiPreferences,
    }),
    [
      employees,
      currentEmployee,
      backendHealthy,
      isLoadingSession,
      sessionError,
      dataVersion,
      uiTheme,
      uiDensity,
      switchEmployee,
      resetDemo,
      notifyDataChanged,
      applyUiPreferences,
    ]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error("useSession must be used within SessionProvider");
  }
  return ctx;
}
