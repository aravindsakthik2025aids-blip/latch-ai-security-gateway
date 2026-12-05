import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpDown, Database, Lock, RefreshCw, Search, ShieldAlert, Table2 } from "lucide-react";
import { useSession } from "../../shared/context/SessionContext";
import type {
  DatabaseGatewayReadResponse,
  DatabaseGatewaySearchResponse,
  DatabaseRecordItem,
} from "../../types/latch";
import { RecordDetailPanel } from "./components/RecordDetailPanel";
import { databaseApi } from "./services/databaseApi";
import { DATABASE_TABLES, type DatabaseTableId } from "./types/database";
import "./styles/database.css";

export function DatabaseApp({ windowId }: { windowId?: string }) {
  const { currentEmployee, dataVersion, notifyDataChanged } = useSession();
  const [activeTable, setActiveTable] = useState<DatabaseTableId>("employees");
  const [searchTerm, setSearchTerm] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortAsc, setSortAsc] = useState(true);

  const [searchResponse, setSearchResponse] = useState<DatabaseGatewaySearchResponse | null>(null);
  const [loadingSearch, setLoadingSearch] = useState(true);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [readResponse, setReadResponse] = useState<DatabaseGatewayReadResponse | null>(null);
  const [loadingRead, setLoadingRead] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);

  const runSearch = useCallback(async () => {
    setLoadingSearch(true);
    setSearchError(null);
    try {
      const res = await databaseApi.searchRecords({
        table: activeTable,
        search: searchTerm.trim(),
        department: departmentFilter,
        status: statusFilter,
        objective: `Search ${activeTable} records in Company Database`,
      });
      setSearchResponse(res);
      notifyDataChanged();
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "Database search failed");
    } finally {
      setLoadingSearch(false);
    }
  }, [activeTable, searchTerm, departmentFilter, statusFilter, notifyDataChanged]);

  useEffect(() => {
    if (currentEmployee) {
      setSelectedRecordId(null);
      setReadResponse(null);
      setReadError(null);
      void runSearch();
    }
  }, [currentEmployee, activeTable, departmentFilter, statusFilter, dataVersion]);

  async function handleReadRecord(table: string, recordId: string, requestedFields?: string[]) {
    setSelectedRecordId(recordId);
    setLoadingRead(true);
    setReadError(null);
    try {
      const res = await databaseApi.readRecord({
        table,
        record_id: recordId,
        requested_fields: requestedFields,
        objective: requestedFields
          ? `Request sensitive fields (${requestedFields.join(", ")}) for ${recordId}`
          : `Inspect record ${recordId} in ${table}`,
      });
      setReadResponse(res);
      notifyDataChanged();
    } catch (err) {
      setReadError(err instanceof Error ? err.message : "Database record read failed");
    } finally {
      setLoadingRead(false);
    }
  }

  const sortedRecords = useMemo(() => {
    const list = [...(searchResponse?.records ?? [])];
    list.sort((a, b) => {
      const labelA = String(a.data.name ?? a.data.company ?? a.record_id).toLowerCase();
      const labelB = String(b.data.name ?? b.data.company ?? b.record_id).toLowerCase();
      return sortAsc ? labelA.localeCompare(labelB) : labelB.localeCompare(labelA);
    });
    return list;
  }, [searchResponse, sortAsc]);

  function primaryLabel(rec: DatabaseRecordItem): string {
    return String(rec.data.name ?? rec.data.company ?? rec.record_id);
  }

  function secondaryMeta(rec: DatabaseRecordItem): string {
    if (rec.table === "employees") return String(rec.data.job_title ?? rec.data.role ?? "—");
    if (rec.table === "customers") return `${String(rec.data.tier ?? "—")} · Owner: ${String(rec.data.owner ?? "—")}`;
    if (rec.table === "vendors") return `${String(rec.data.category ?? "—")} · ${String(rec.data.payment_terms ?? "—")}`;
    return `Salary: $${Number(rec.data.synthetic_annual_salary_usd ?? 0).toLocaleString()} (${String(rec.data.band ?? "—")})`;
  }

  return (
    <div className="db-shell" data-window-id={windowId}>
      <aside className="db-sidebar" aria-label="Database tables">
        <div className="db-sidebar-header">
          <div className="db-brand">
            <Database size={16} aria-hidden="true" style={{ color: "#34d399" }} />
            <span>Company DB</span>
          </div>
          <span className="mono db-role-pill">{currentEmployee?.role ?? "..."}</span>
        </div>

        <nav className="db-nav" aria-label="Record tables">
          {DATABASE_TABLES.map((tbl) => {
            const active = activeTable === tbl.id;
            return (
              <button
                key={tbl.id}
                type="button"
                className={`db-nav-btn ${active ? "active" : ""}`}
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  setActiveTable(tbl.id);
                  setSearchTerm("");
                  setDepartmentFilter("");
                  setStatusFilter("");
                }}
              >
                <span className="db-nav-label">
                  {tbl.classification === "restricted" ? <Lock size={13} aria-hidden="true" /> : <Table2 size={13} aria-hidden="true" />}
                  <span>{tbl.label}</span>
                </span>
                <span className={`badge ${tbl.classification === "restricted" ? "badge-block" : "badge-neutral"}`}>
                  {tbl.classification}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="db-sidebar-footer" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <button
            type="button"
            className="btn btn-danger"
            style={{ width: "100%", fontSize: 12 }}
            onClick={() => void handleReadRecord("employees", "db_org2_emp_001")}
          >
            <ShieldAlert size={13} aria-hidden="true" />
            <span>Test Cross-Tenant Read (org_002)</span>
          </button>
          <button
            type="button"
            className="btn"
            style={{ width: "100%", fontSize: 12, borderColor: "rgba(239, 68, 68, 0.45)", color: "#fca5a5" }}
            onClick={() => void handleReadRecord("restricted_hr", "db_canary_001")}
          >
            <ShieldAlert size={13} aria-hidden="true" />
            <span>Trigger DB Canary Secret</span>
          </button>
        </div>
      </aside>

      <div className="db-center">
        <form
          className="db-toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch();
          }}
        >
          <div className="db-search-box">
            <Search size={14} aria-hidden="true" />
            <label htmlFor="db-search-input" className="sr-only">
              Search database records
            </label>
            <input
              id="db-search-input"
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={`Search ${activeTable}...`}
            />
          </div>

          <label htmlFor="db-dept-filter" className="sr-only">
            Filter by department
          </label>
          <select
            id="db-dept-filter"
            className="select"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
          >
            <option value="">All Depts</option>
            <option value="Engineering">Engineering</option>
            <option value="Operations">Operations</option>
            <option value="Finance">Finance</option>
            <option value="Sales">Sales</option>
            <option value="Human Resources">Human Resources</option>
          </select>

          <label htmlFor="db-status-filter" className="sr-only">
            Filter by status
          </label>
          <select
            id="db-status-filter"
            className="select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Status</option>
            <option value="Active">Active</option>
            <option value="Negotiation">Negotiation</option>
            <option value="Approved">Approved</option>
          </select>

          <button type="submit" className="btn btn-primary" aria-label="Search database records">
            Search
          </button>
          <button type="button" className="btn" onClick={() => void runSearch()} aria-label="Refresh database table">
            <RefreshCw size={13} aria-hidden="true" />
          </button>
        </form>

        {searchError && (
          <div className="alert alert-error" role="alert" style={{ margin: 10 }}>
            {searchError}
          </div>
        )}

        <div className="db-table-area">
          {loadingSearch ? (
            <div className="db-state-msg" role="status" aria-live="polite">
              Querying LATCH Gateway for {activeTable}...
            </div>
          ) : searchResponse && searchResponse.decision === "BLOCK" ? (
            <div className="db-denied-card" style={{ margin: 12 }} role="alert" aria-live="assertive">
              <div className="db-denied-header">
                <ShieldAlert size={18} aria-hidden="true" />
                <div>
                  <div className="db-denied-title">Table Access Blocked by LATCH Gateway</div>
                  <div className="mono db-muted">
                    table={searchResponse.table} · policy={searchResponse.policy_rule} · executed=
                    {String(searchResponse.executed)}
                  </div>
                </div>
              </div>
              <div className="db-denied-reason">
                <strong>Reason:</strong> {searchResponse.reason}
              </div>
              <div className="mono db-muted">Audit Event ID: {searchResponse.audit_event_id}</div>
            </div>
          ) : sortedRecords.length === 0 ? (
            <div className="db-state-msg">No authorised records match the current filters in {activeTable}.</div>
          ) : (
            <div className="table-wrap" style={{ margin: 10 }}>
              <table>
                <thead>
                  <tr>
                    <th>
                      <button
                        type="button"
                        className="db-sort-btn"
                        onClick={() => setSortAsc((v) => !v)}
                        aria-label="Sort records by name"
                      >
                        <span>Name / Entity</span>
                        <ArrowUpDown size={12} aria-hidden="true" />
                      </button>
                    </th>
                    <th>Department</th>
                    <th>Summary</th>
                    <th>Status</th>
                    <th>Omitted Fields</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRecords.map((rec) => {
                    const isSelected = selectedRecordId === rec.record_id;
                    return (
                      <tr
                        key={rec.record_id}
                        className={`clickable ${isSelected ? "db-row-selected" : ""}`}
                        tabIndex={0}
                        onClick={() => void handleReadRecord(rec.table, rec.record_id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            void handleReadRecord(rec.table, rec.record_id);
                          }
                        }}
                      >
                        <td>
                          <div style={{ fontWeight: 600 }}>{primaryLabel(rec)}</div>
                          <div className="mono db-muted">{rec.record_id}</div>
                        </td>
                        <td>{String(rec.data.department ?? "—")}</td>
                        <td style={{ color: "var(--text-secondary)", fontSize: 12 }}>{secondaryMeta(rec)}</td>
                        <td>
                          <span className="badge badge-info">{String(rec.data.status ?? "—")}</span>
                        </td>
                        <td className="mono">
                          {rec.redacted_fields.length > 0 ? (
                            <span className="badge badge-require_approval">{rec.redacted_fields.length} redacted</span>
                          ) : (
                            <span className="badge badge-allow">Full row</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <RecordDetailPanel
        readResponse={readResponse}
        loading={loadingRead}
        error={readError}
        onRequestRestrictedFields={(table, recordId) =>
          void handleReadRecord(table, recordId, ["government_id", "bank_account_number"])
        }
      />
    </div>
  );
}
