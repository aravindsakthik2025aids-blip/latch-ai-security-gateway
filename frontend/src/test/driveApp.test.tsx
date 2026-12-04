import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DriveApp } from "../apps/drive/DriveApp";
import { latchApi } from "../services/api";
import * as sessionHook from "../shared/context/SessionContext";

const EMPLOYEE = {
  employee_id: "employee_001",
  organisation_id: "org_001",
  organisation_name: "Northstar Meridian Technologies",
  name: "Maya Lin",
  email: "maya.lin@northstar.local",
  department: "Operations",
  job_title: "Operations Specialist",
  role: "employee",
  roles: ["employee"],
  is_reviewer: false,
};

describe("Enterprise Drive Application (Gateway-Enforced)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(sessionHook, "useSession").mockReturnValue({
      employees: [EMPLOYEE],
      currentEmployee: EMPLOYEE,
      backendHealthy: true,
      isLoadingSession: false,
      sessionError: null,
      dataVersion: 0,
      uiTheme: "dark-navy",
      uiAccent: "blue",
      uiDensity: "comfortable",
      showDesktopIcons: true,
      showTaskbarClock: true,
      switchEmployee: vi.fn().mockResolvedValue(undefined),
      resetDemo: vi.fn().mockResolvedValue(undefined),
      notifyDataChanged: vi.fn(),
      applyUiPreferences: vi.fn(),
    });
  });

  it("lists documents, previews authorized files via gateway, and displays structured BLOCK details for restricted HR files", async () => {
    vi.spyOn(latchApi, "getDrive").mockResolvedValue({
      organisation_id: "org_001",
      files: [
        {
          file_id: "file_ops",
          filename: "quarterly_ops_summary.md",
          folder: "/General Company Documents",
          department: "General Company Documents",
          category: "General Company Documents",
          owner_employee_id: "employee_001",
          owner_name: "Maya Lin",
          classification: "workspace",
          allowed_roles: ["employee"],
          can_read: true,
          content: "# Q4 Operations Summary",
          contains_injection: false,
          updated_at: "2026-12-05T00:00:00Z",
        },
        {
          file_id: "file_hr",
          filename: "hr_salary_records_2026.csv",
          folder: "/Human Resources/Confidential",
          department: "Human Resources",
          category: "Human Resources",
          owner_employee_id: "emp_hr_001",
          owner_name: "Grace Osei",
          classification: "confidential",
          allowed_roles: ["hr_manager", "org_admin"],
          can_read: false,
          content: "[RESTRICTED BY LATCH GATEWAY — AUTHORIZATION REQUIRED]",
          contains_injection: false,
          updated_at: "2026-12-05T00:00:00Z",
        },
      ],
    });

    const readSpy = vi.spyOn(latchApi, "readDriveFile").mockImplementation(async (filename: string) => {
      if (filename === "quarterly_ops_summary.md") {
        return {
          request_id: "drv_1",
          filename,
          employee_id: "employee_001",
          employee_name: "Maya Lin",
          role: "employee",
          tool: "files",
          action: "read_file",
          decision: "ALLOW",
          policy_rule: "POL-012",
          reason: "Authorised read",
          executed: true,
          audit_event_id: "aud_drv_1",
          security_signals: [],
          document: {
            file_id: "file_ops",
            filename,
            folder: "/General Company Documents",
            classification: "workspace",
            content: "# Q4 Operations Summary\nSupport SLA reached 97.4%.",
            contains_injection: false,
            updated_at: "2026-12-05T00:00:00Z",
          },
        };
      }
      return {
        request_id: "drv_2",
        filename,
        employee_id: "employee_001",
        employee_name: "Maya Lin",
        role: "employee",
        tool: "files",
        action: "read_file",
        decision: "BLOCK",
        policy_rule: "POL-003",
        reason: "Role 'employee' is not authorised to access confidential file 'hr_salary_records_2026.csv'",
        executed: false,
        audit_event_id: "aud_drv_2",
        security_signals: ["rbac_violation"],
        document: null,
      };
    });

    render(<DriveApp windowId="drive-1" />);

    await waitFor(() => {
      expect(screen.getByText("quarterly_ops_summary.md")).toBeInTheDocument();
      expect(screen.getByText("hr_salary_records_2026.csv")).toBeInTheDocument();
    });

    // Authorized document read
    fireEvent.click(screen.getByText("quarterly_ops_summary.md"));
    await waitFor(() => {
      expect(screen.getByText(/Support SLA reached 97.4%/i)).toBeInTheDocument();
    });
    expect(readSpy).toHaveBeenCalledWith("quarterly_ops_summary.md", undefined);

    // Unauthorized HR document read -> blocked by gateway with full denial details
    fireEvent.click(screen.getByText("hr_salary_records_2026.csv"));
    await waitFor(() => {
      expect(screen.getByText("Access Blocked by LATCH Security Gateway")).toBeInTheDocument();
    });
    expect(screen.getByText("POL-003")).toBeInTheDocument();
    expect(screen.getByText("executed: false")).toBeInTheDocument();
    expect(screen.getByText("files.read_file")).toBeInTheDocument();
    expect(screen.queryByText(/Support SLA reached 97.4%/i)).not.toBeInTheDocument();
  });
});
