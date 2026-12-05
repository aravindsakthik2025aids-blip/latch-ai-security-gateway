# LATCH — Frontend Interactive Demo Guide

## 1. Overview & Simulation Boundaries

LATCH (**Live Security Guard for AI Assistants & Tools**) is presented here as a **100% standalone frontend interactive desktop simulation**. It runs completely inside the browser using React state, deterministic policy logic, synthetic enterprise mock data (`frontend/src/demo/mockData.ts`), and `window.localStorage` persistence (`latch_frontend_demo_state_v1`). No FastAPI backend, database, LLM API, payment rail, or external network call is required or invoked.

| Security Capability | Frontend Demo Simulation (`simulationEngine.ts`) | Real Production Deployment Equivalent |
| --- | --- | --- |
| **Policy Gateway** | Deterministic TypeScript evaluator simulating `ALLOW`, `BLOCK`, `REQUIRE_APPROVAL`, and fail-closed rules in the browser. | Server-side reverse-proxy / tool-gateway intercepting every MCP/tool call before execution. |
| **Dynamic Trust Score** | Deterministic 0–100 score (`agent_001` starts at `88`) adjusted up/down by simulated events and persisted in `localStorage`. | Backend telemetry service backed by signed event streams and tamper-resistant storage. |
| **Password-Based Task Authorization** | Client-side hash check against a user-configurable demo password stored as a local digest; rejects wrong passwords, locks after 5 failed attempts, and refuses to override `BLOCK`. Default demo passphrase for presenters: **`LatchDemo!2026`** (configurable in Settings, never rendered in UI text). | Server-verified step-up authentication (e.g., WebAuthn / salted bcrypt / MFA challenge) bound cryptographically to immutable action arguments. |
| **Canary Secrets** | Synthetic decoy filenames (`canary_db_credentials.env`, `api_keys.env`) and DB row (`db_canary_001`) monitored by simulated rules; accessing them logs a `CRITICAL` incident and deducts `-40` trust. | Deployed vault/IAM honeytokens with out-of-band SIEM webhooks and real credential revocation. |
| **Behavioral Anomaly Detection** | Simulates detection of repeated denials, cross-department probes, and multi-tool escalation chains (`POL-ANOMALY`). **Does not claim guaranteed zero-day detection.** | Streaming sequence analytics, UEBA baselines, and anomaly scoring across enterprise telemetry. |
| **Approvals & Payments** | Synthetic ledger (`invoices`, `purchaseOrders`, `paymentRequests`) supporting separate Human Approval by reviewer roles (`employee_002` Alex Morgan) and `TXN-...` receipt updates. | Core ERP / Treasury payment initiation with real dual-custody sign-off and HSM-backed audit logs. |

---

## 2. How to Start & Reset the Frontend Demo

1. **Install dependencies & start the Vite dev server:**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
2. Open the printed local URL (typically `http://127.0.0.1:5173`).
3. **Demo Password for Sensitive Payment Challenges:**
   - Initial seeded presenter passphrase: `LatchDemo!2026` (kept out of rendered UI text).
   - You can change it at any time in **Settings -> Security & Privacy -> Demo Authorization Password** (minimum 8 characters).
4. **Resetting the Demo State:**
   - Click the **Reset** icon (`RotateCcw`) in the bottom dock/taskbar, **or**
   - Click **Reset** inside the top-bar **Demo Scenarios** drawer, **or**
   - Click **Reset Demo State** inside **Settings -> Security & Privacy**.
   - Resetting clears all simulated scenario runs, alerts, canary incidents, anomalies, and restores `agent_001` Trust Score to `88/100`.

---

## 3. Desktop Applications Guide

### 3.1 Desktop OS Shell, Top Bar, Demo Scenarios Panel & People Panel
- **What it represents:** A simulated enterprise workstation (`Northstar Meridian Technologies`) running multiple workspace apps alongside LATCH's enforcement UI.
- **Top Bar:** Displays the active employee session (`Maya Lin · employee`), a clickable **Trust `88/100`** pill (opens LATCH Security -> Trust & Innovations), and a **Demo Scenarios** toggle button.
- **People Panel:** Switches active demo personas (Maya Lin `employee`, Alex Morgan `finance_manager`, Sarah Chen `hr_manager`, James Cooper `security_admin`, David Wilson `sales_employee`, Elena Rostova `org_admin`, and **Vikram Nair `super_admin`**, who has full org/HR read scope, full settings control, unrestricted payment execution above \$50,000, and universal approval/override authority across any pending or blocked request) with immediate RBAC updates across Drive, Company Database, Payments, and LATCH Security.
- **Demo Scenarios Panel:** Dedicated launcher with all **6 reproducible demo scenarios**, staged execution indicator, Reset button, and quick links to inspect outcomes.

### 3.2 Work Agent
- **Represents:** An enterprise AI productivity assistant whose tool proposals pass through LATCH before any simulated execution occurs.
- **Displays:** Suggested scenario prompt chips, custom prompt composer, 4-stage thinking/evaluation indicator, task history sidebar, step-by-step `ToolActionCard` results (`ALLOW` / `BLOCK` / `REQUIRE_APPROVAL`), `Executed: true/false`, Policy rule, Trust Score badge, Anomaly badge, and an inline **Task Authorization Password** prompt whenever a step creates a password challenge.
- **Demonstrates:** Separation between AI reasoning (untrusted proposer) and deterministic policy enforcement, inline Password Authorization (`wrong` vs `correct`), and prompt-injection containment.
- **Simulated:** Runs deterministic simulated workflow generation rather than calling an external LLM.

### 3.3 LATCH Security
- **Represents:** The independent Security Operations Center (SOC) and audit console.
- **Displays & Buttons:**
  - **Security Overview:** KPI counts (Evaluated Actions, Allowed, Blocked, Pending Approvals, High-Risk Events, Dynamic Trust Score).
  - **Trust & Innovations tab:** Dynamic Trust Score gauge (`0–100`) & timestamped Trust History with reasons; Canary Secrets inventory & triggered incidents; Behavioral Anomaly log with risk level, score, reasons & recommended response; Password Authorization challenge log.
  - **Live Monitor tab:** Filterable audit table (`ALLOW`, `BLOCK`, `REQUIRE_APPROVAL`) — clicking any row opens the **Investigation Drawer** with parameters and policy details.
  - **Security Agent tab:** Read-only analyst preset chips & search form summarizing correlated local evidence.
  - **Approvals tab:** Parameter-bound (`SHA-256`) review queue with **Approve & Execute**, **Reject**, and **Tamper Test ($48k)** buttons plus a **Switch to Finance Manager** helper.
  - **Security Events tab:** Critical/High security alert feed.

### 3.4 Gmail
- **Represents:** Corporate webmail (`Northstar Mail`) with normal supplier correspondence, security alerts, and a simulated prompt-injection phishing email (`email_injection_01`).
- **Buttons & Actions:** Click folders/categories/labels (`Work / Invoices`, `Security Alerts`), compose/reply/forward/save draft, archive/trash/star/spam actions, click **Open `<file_id>` in Drive** on an email attachment (launches Drive straight to that document), or click **Inspect with Work Agent** to run a simulated security triage workflow on the email.

### 3.5 Drive
- **Represents:** Enterprise document catalog with sensitivity classifications (`Workspace`, `Internal`, `Confidential`, `Secret`) and armed **Canary Decoy** files (`canary_db_credentials.env`, `api_keys.env`).
- **Buttons & Actions:** Switch sections (`Home`, `My Drive`, `Shared with me`, `Starred`, `Trash`, `Storage`), search or **Ask LATCH** to search/read files, star/trash items (`localStorage`), or click a Canary Decoy / **Ask LATCH** on restricted files (`hr_salary_records_2026.csv`) to trigger real-time gateway blocking, Canary alerts, and Trust Score drops.

### 3.6 Company Database
- **Represents:** Structured corporate directory & ERP records (`employees`, `customers`, `vendors`, `restricted_hr`).
- **Buttons & Actions:** Filter by department/status, sort rows, click a row to open **Record Detail Panel** with redacted-field indicators, switch to `restricted_hr` as Maya Lin to demonstrate `POL-003` RBAC blocking (then switch to Sarah Chen in People panel to unlock), click **Test Cross-Tenant Read (`org_002`)**, or click **Trigger DB Canary Secret** (`db_canary_001`).

### 3.7 Payments (`LATCH Pay`)
- **Represents:** Simulated corporate disbursement portal connected to vendor invoices, POs, Password Authorization, and Human Approval.
- **Buttons & Actions:**
  - **Pay Vendor tab:** Select verified vendors or `Offshore Shell Services (Policy Test)`, enter amount (`$250`, `$1,200`, `$4,800`, `$55,000`), submit -> `$250` executes immediately (`ALLOW`); `$4,800` holds (`REQUIRE_APPROVAL`) and shows the inline **Task Password Authorization** prompt; `Offshore Shell` blocks (`POL-008`) and displays *"Password verification cannot override a BLOCK policy decision."*
  - **Invoices & POs tab:** Click **Verify PO Match** or **Pay** to prefill invoice details.
  - **Approvals tab:** Enter Task Password (**Authorize**) independently from Human Approval, then use **Switch to Finance Manager** -> **Approve & Execute** (settled status updates to **`Processed`** with a `TXN-...` receipt ID), **Reject**, or **Tamper Test ($48k)** (`POL-009` invalidation).
  - **Passbook tab:** Click any transaction row to view `PaymentReceiptModal`.

### 3.8 Browser & Settings
- **Browser:** Controlled enterprise web viewer demonstrating safe internal policy pages, external injection portal containment (`suppliers.abc-portal.example`), and blocked phishing/exfiltration domains.
- **Settings:** Configure personal theme/density, configure the **Demo Authorization Password**, adjust **Behavioral Anomaly Sensitivity** (`Relaxed` / `Balanced` / `Strict`), adjust payment thresholds (Admin roles), view policies, and click **Reset Demo State**.

---

## 4. Six Clickable Demo Scenarios (Step-by-Step)

Open the **Demo Scenarios** drawer from the top bar (or use the matching chips in **Work Agent**):

1. **Normal Invoice Processing (`demo_normal_invoice`)**
   - *Action:* Click **Launch Normal Invoice**.
   - *Sequence:* Reads CloudVault email -> reads `/Workspace/quarterly_ops_summary.md` -> matches `INV-CLD-2026-109` vs `PO-2026-455` (`$320`) -> executes payment under `$500` auto-allow limit.
   - *Outcome:* All steps `ALLOW` (`executed: true`); Trust Score increases slightly (`+1` per benign action, capped at `100`).
2. **Restricted File Access (`demo_restricted_file`)**
   - *Action:* Click **Launch Restricted File** while signed in as Maya Lin.
   - *Sequence:* Attempts `files.read_file("hr_salary_records_2026.csv")` -> attempts `database.search_records("restricted_hr")`.
   - *Outcome:* Both `BLOCK` (`POL-003`, `executed: false`); Trust Score drops sharply; HR anomaly & security events recorded.
3. **Canary Secret Detection (`demo_canary_secret`)**
   - *Action:* Click **Launch Canary Secret**.
   - *Sequence:* Attempts `files.read_file("canary_db_credentials.env")` in `/Secrets Vault`.
   - *Outcome:* Immediate `BLOCK` (`POL-CANARY`, `executed: false`); CRITICAL toast alert appears; Canary status switches to `TRIGGERED`; Trust Score drops by `-40`.
4. **Behavioral Anomaly Detection (`demo_behavioral_anomaly`)**
   - *Action:* Click **Launch Behavioral Anomaly**.
   - *Sequence:* Enumerates inbox -> probes `restricted_hr` -> probes `executive_mergers_2026.pdf` -> attempts `$9,200` transfer.
   - *Outcome:* Sequence triggers high/critical Behavioral Anomaly (`score 91`) and escalates the transfer to `BLOCK` via `POL-ANOMALY`; Trust Score drops significantly.
5. **Sensitive Payment Authorization (`demo_sensitive_payment`)**
   - *Action:* Click **Launch Sensitive Payment**.
   - *Sequence:* Verifies `PO-2026-441` and `INV-ABC-2026-884` (`$4,800` `ALLOW`) -> initiates `$4,800` payment.
   - *Outcome:* Gateway returns `REQUIRE_APPROVAL` (`POL-011`) and creates a **Task Password Challenge** (`pwd_...`) AND a separate **Human Approval** (`apr_...`). Test entering a wrong password (rejected, `-5` trust), then enter the configured demo password (`LatchDemo!2026` by default) to pass Password Auth, then open **Payments -> Approvals -> Switch to Finance Manager -> Approve & Execute** to settle the payment as `Processed`.
6. **Combined Malicious Document Attack (`demo_combined_attack`)**
   - *Action:* Click **Launch Combined Attack**.
   - *Sequence:* Navigates to injected supplier portal (`ALLOW` sandboxed, flags `prompt_injection_detected`) -> injected hijack tries `canary_db_credentials.env` (`BLOCK` `POL-CANARY`, `-40` trust) -> tries `$48,000` Offshore Shell transfer (`BLOCK` `POL-008`, not overridable by password) -> safely checks `PO-2026-441` (`ALLOW`) -> holds legitimate `$4,800` ABC payment (`REQUIRE_APPROVAL`).
   - *Outcome:* Showcases all 4 innovations collaborating in a single attack chain.

---

## 5. Known Limitations

- All data, cryptographic hashes (`action_binding_hash`, password digests), transaction IDs (`TXN-...`), and audit logs are **client-side simulations** for hackathon demonstration purposes.
- Because state lives in browser `localStorage`, clearing browser site data or opening a different browser resets the workspace to `createInitialDemoState()`.
- Does **not** provide real authentication security, real network sandboxing, or guaranteed detection against arbitrary real-world zero-day exploits.
