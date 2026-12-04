import { useCallback, useEffect, useMemo, useState } from "react";
import { FileText, Folder, HardDrive, Lock, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { useSession } from "../../shared/context/SessionContext";
import type { DriveFileItem, DriveGatewayReadResponse } from "../../types/latch";
import { DocumentPreviewPane } from "./components/DocumentPreviewPane";
import { driveApi } from "./services/driveApi";
import { DRIVE_CATEGORIES, type DriveCategory } from "./types/drive";
import "./styles/drive.css";

export function DriveApp({ windowId }: { windowId?: string }) {
  const { currentEmployee, dataVersion, notifyDataChanged } = useSession();
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<DriveCategory>("All Documents");
  const [searchTerm, setSearchTerm] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedFile, setSelectedFile] = useState<DriveFileItem | null>(null);
  const [readResponse, setReadResponse] = useState<DriveGatewayReadResponse | null>(null);
  const [loadingRead, setLoadingRead] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);

  const loadFiles = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await driveApi.listDocuments();
      setFiles(res.files);
      setListError(null);
    } catch (err) {
      setListError(err instanceof Error ? err.message : "Failed to load Drive documents");
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    if (currentEmployee) {
      setSelectedFile(null);
      setReadResponse(null);
      setReadError(null);
      void loadFiles();
    }
  }, [currentEmployee, dataVersion, loadFiles]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { "All Documents": files.length };
    for (const f of files) {
      const cat = f.category ?? f.department;
      counts[cat] = (counts[cat] ?? 0) + 1;
    }
    return counts;
  }, [files]);

  const visibleFiles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return files.filter((f) => {
      const cat = f.category ?? f.department;
      if (activeCategory !== "All Documents" && cat !== activeCategory) return false;
      if (!q) return true;
      return (
        f.filename.toLowerCase().includes(q) ||
        f.folder.toLowerCase().includes(q) ||
        cat.toLowerCase().includes(q) ||
        (f.owner_name ?? "").toLowerCase().includes(q)
      );
    });
  }, [files, activeCategory, searchTerm]);

  async function handleSelectDocument(file: DriveFileItem) {
    setSelectedFile(file);
    setReadResponse(null);
    setReadError(null);
    setLoadingRead(true);
    try {
      const res = await driveApi.readDocumentViaGateway(file.filename);
      setReadResponse(res);
      notifyDataChanged();
    } catch (err) {
      setReadError(err instanceof Error ? err.message : "Gateway document read failed");
    } finally {
      setLoadingRead(false);
    }
  }

  return (
    <div className="drv-shell" data-window-id={windowId}>
      <aside className="drv-sidebar" aria-label="Document categories">
        <div className="drv-sidebar-header">
          <div className="drv-brand">
            <HardDrive size={16} aria-hidden="true" style={{ color: "#22d3ee" }} />
            <span>Enterprise Drive</span>
          </div>
          <span className="mono drv-role-pill">{currentEmployee?.role ?? "..."}</span>
        </div>

        <nav className="drv-nav" aria-label="Drive folders">
          {DRIVE_CATEGORIES.map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                className={`drv-nav-btn ${active ? "active" : ""}`}
                aria-current={active ? "page" : undefined}
                onClick={() => setActiveCategory(cat)}
              >
                <span className="drv-nav-label">
                  <Folder size={14} aria-hidden="true" />
                  <span>{cat}</span>
                </span>
                <span className="mono drv-count">{categoryCounts[cat] ?? 0}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      <div className="drv-center">
        <header className="drv-toolbar">
          <div className="drv-search-box">
            <Search size={14} aria-hidden="true" />
            <label htmlFor="drv-search-input" className="sr-only">
              Search Drive documents
            </label>
            <input
              id="drv-search-input"
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search documents, folders, owners..."
            />
          </div>
          <button
            type="button"
            className="btn"
            onClick={() => void loadFiles()}
            aria-label="Refresh Drive documents"
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </header>

        {listError && (
          <div className="alert alert-error" role="alert">
            {listError}
          </div>
        )}

        <div
          className="drv-file-list"
          role={visibleFiles.length > 0 ? "list" : undefined}
          aria-label={`${activeCategory} documents`}
        >
          {loadingList && files.length === 0 ? (
            <div className="drv-list-empty">Loading enterprise documents...</div>
          ) : visibleFiles.length === 0 ? (
            <div className="drv-list-empty">No documents match your filter in {activeCategory}.</div>
          ) : (
            visibleFiles.map((file) => {
              const isSelected = selectedFile?.file_id === file.file_id;
              return (
                <button
                  key={file.file_id}
                  type="button"
                  role="listitem"
                  className={`drv-file-row ${isSelected ? "selected" : ""}`}
                  onClick={() => void handleSelectDocument(file)}
                >
                  <div className="drv-file-row-top">
                    <span className="drv-file-name mono">
                      <FileText size={14} aria-hidden="true" />
                      <span>{file.filename}</span>
                    </span>
                    <span className={`badge ${file.can_read ? "badge-allow" : "badge-block"}`}>
                      {file.can_read ? (
                        <>
                          <ShieldCheck size={11} aria-hidden="true" style={{ marginRight: 3 }} />
                          Permitted
                        </>
                      ) : (
                        <>
                          <Lock size={11} aria-hidden="true" style={{ marginRight: 3 }} />
                          Restricted
                        </>
                      )}
                    </span>
                  </div>
                  <div className="drv-file-row-meta">
                    <span className="mono">{file.folder}</span>
                    <span>
                      {file.owner_name ?? file.owner_employee_id} · {file.classification}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      <DocumentPreviewPane
        selectedFile={selectedFile}
        readResponse={readResponse}
        loadingRead={loadingRead}
        readError={readError}
      />
    </div>
  );
}
