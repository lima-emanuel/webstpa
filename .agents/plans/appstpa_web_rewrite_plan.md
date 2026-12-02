# AppSTPA Web Rewrite — Complete Architecture & Delivery Plan

## 1. Executive Summary & Architectural Decisions

This document defines the complete plan to rewrite **AppSTPA** (legacy PyQt5 + SQLite + ReportLab desktop application) into a modern, **local-first, static Progressive Web App (PWA)** deployed on **GitHub Pages**.

### Legacy Audit Findings

Inspection of the `appstpa.zip` codebase (v3.0.1) confirmed:

* **No active ontology reasoner:** `owlready2` is commented out in `app.py`, `BIN_PATH` in `Constant.py` points to a non-existent `.owl` file, and no OWL/RDF/JVM dependencies exist in `pyproject.toml`.
* **No hidden backend:** `flask` in `pyproject.toml` is unused dependency bloat.
* **Actual runtime surface:** Pure relational SQLite CRUD (`Database/`), PyQt5 UI (`app.py`, `mainwindow.ui`), image attachments (`Files/`), and PDF report generation (`Tools/PdfTools.py`).

### Locked-In Decision Log

| Decision Area | Final Choice | Rationale |
| :--- | :--- | :--- |
| **App Architecture** | **Static Local-First Web App (No Backend)** | Zero server costs forever; keeps sensitive aerospace/automotive/healthcare safety models strictly on the user's machine. |
| **Distribution** | **Installable PWA** (`@vite-pwa/sveltekit`) | Runs in any modern browser or installs as a standalone desktop window with full offline support. |
| **Frontend Framework** | **SvelteKit** (`@sveltejs/adapter-static`, SPA mode) | Low-boilerplate reactivity for dense STPA tables, multi-step forms, and live traceability updates. |
| **WebAssembly (WASM)** | **SQLite WASM only** (no Go/Rust/Pyodide WASM) | JS/TS is already fast enough for UI and domain logic; WASM is used strictly where it wins—running real SQLite in the browser. |
| **Database Engine** | **`@sqlite.org/sqlite-wasm` (`opfs-sahpool` VFS)** | Full relational SQL with foreign keys and persistent OPFS storage. `opfs-sahpool` requires **no COOP/COEP headers**, so it works natively on GitHub Pages. |
| **Data Model** | **Clean Modern Relational Schema (No Backward Compatibility)** | Drops legacy academic table quirks; uses UUIDv7 keys, strict foreign keys, and a unified requirements model. NoSQL/BoltDB rejected due to heavy M:N traceability. |
| **Portable Save / Open** | **Excalidraw-Style Local Files (`.stpa`) via `browser-fs-access`** | Lets users export/save a project file to their local filesystem and open it on any other machine to continue working, with native Save/Overwrite where supported and universal fallback everywhere else. |
| **Deployment** | **GitHub Pages (Default)** | $0 static hosting via GitHub Actions with zero servers, zero sleeping containers, and no self-hosting maintenance required. |
| **Licensing** | **Verify GPLv3 Compliance** | `appstpa/LICENSE` is GPL. A clean-room rewrite of public STPA/STRIDE methodology avoids copyleft obligations; porting code/SQL directly requires GPL-compatible licensing. |

## 2. Target Technology Stack

| Layer | Package / Tool | Purpose |
| :--- | :--- | :--- |
| **Framework** | `svelte` (v5), `@sveltejs/kit`, `@sveltejs/adapter-static` | Core UI, routing, static SPA bundle generation for GitHub Pages. |
| **Language** | TypeScript (strict mode) | End-to-end type safety across UI, Worker RPC, and SQL query wrappers. |
| **PWA** | `@vite-pwa/sveltekit` | Service worker generation, asset + `.wasm` precaching, install manifest, and `.stpa` file handler registration. |
| **Database** | `@sqlite.org/sqlite-wasm` | Embedded relational SQLite engine running inside a dedicated Web Worker. |
| **Worker RPC** | `comlink` | Typed `async/await` bridge between SvelteKit UI and the SQLite Web Worker. |
| **Local File I/O** | `browser-fs-access` | Excalidraw-style local file Save, Save As, and Open using File System Access API with automatic download/upload fallback. |
| **Diagrams** | `@xyflow/svelte` (Svelte Flow) | Interactive Step 2 Control Structure editor and STRIDE Data Flow Diagrams (DFD). |
| **PDF Export** | `pdfmake` + `@media print` CSS | Client-side replacement for `reportlab` (`Tools/PdfTools.py`). |
| **ID Generation** | `uuidv7` (or `ulid`) | Time-sortable, collision-free text primary keys. |
| **Styling / UI** | Tailwind CSS + accessible headless primitives (e.g., Bits UI / Melt UI) | Dense engineering tables, modals, command palettes, and split views. |
| **Testing** | Vitest (unit) + Playwright (E2E) | Domain logic verification, OPFS persistence, offline resilience, `.stpa` round-trip, and PDF export tests. |
| **CI/CD & Hosting** | GitHub Actions + GitHub Pages | Automated build and static deployment on every push to `main`. |

## 3. System, Persistence & Offline Architecture

### Execution Model

All database I/O runs off the main thread to keep dense tables and diagram canvases at 60 FPS:

```text
┌──────────────────────────────────────────────────────────┐
│  Main Thread (SvelteKit SPA + Svelte Flow + pdfmake)     │
│  - Reactive stores / Svelte 5 runes                      │
│  - Single-tab lock monitor (BroadcastChannel / WebLocks) │
│  - Excalidraw-style File I/O (browser-fs-access)         │
└───────────────────────────┬──────────────────────────────┘
                            │ Comlink RPC (typed async)
┌───────────────────────────▼──────────────────────────────┐
│  Dedicated Web Worker (db.worker.ts)                     │
│  - @sqlite.org/sqlite-wasm                               │
│  - opfs-sahpool VFS (no COOP/COEP headers needed)        │
│  - Versioned SQL migration runner (PRAGMA user_version)  │
└───────────────────────────┬──────────────────────────────┘
                            │
┌───────────────────────────▼──────────────────────────────┐
│  Origin Private File System (OPFS)                       │
│  - /workspace.db (auto-saved active projects & blobs)    │
└──────────────────────────────────────────────────────────┘
```

### Continuity & Offline Resilience Guarantees

1. **Auto-Save to Continue Later:** Every create, update, and delete commits immediately to `/workspace.db` inside OPFS. Users can close the tab, close the browser, or restart their computer and resume exactly where they left off without manually clicking "Save". On first launch, the app calls `navigator.storage.persist()` to protect OPFS storage from automatic browser eviction.
2. **Zero Data Loss When Internet Drops:** Once the app has been loaded once, the PWA Service Worker precaches all HTML, JS, CSS, fonts, and the `.wasm` binary locally. Because there is no backend, **zero network requests occur while editing, saving, exporting `.stpa` files, or generating PDFs**. If the internet drops mid-session and reconnects later—or stays offline indefinitely—work is completely unaffected. App updates download silently in the background when online and prompt the user to reload only when convenient.
3. **Single-Tab Lock Guard:** `opfs-sahpool` allows only one active tab per origin to hold the storage pool. On startup, acquire a Web Lock (`navigator.locks`) or catch `installOpfsSAHPoolVfs()` contention and display a clean blocking screen: *"AppSTPA is open in another tab — Close the other tab or click Take Over."*
4. **No Silent `:memory:` Fallback:** If OPFS is unavailable (e.g., restricted private/incognito browsing), block workspace editing with an explicit warning banner so users never author safety analyses that vanish on refresh.

### Excalidraw-Style Local File Save & Cross-Machine Portability (`.stpa`)

To let users save their work to their local filesystem and transfer it cleanly between machines (via USB, email, cloud drive, or Git), the app implements an Excalidraw-style file workflow powered by **`browser-fs-access`**:

* **Portable Project File Format (`.stpa`):** A self-contained, human-diffable JSON file (`schemaVersion`, project metadata, all STPA/STRIDE/Business/Performance/Conflict records, Svelte Flow `ui_json` coordinates, and Base64-encoded attachments).
* **Save (`Ctrl+S` / `Cmd+S`) & Save As:**
  * **Chromium browsers (Chrome, Edge, Brave):** Uses the native File System Access API (`showSaveFilePicker` / `FileSystemFileHandle`). After the user saves or opens a `.stpa` file once, subsequent **Save** actions overwrite that exact file in place—no cluttered `project (1).stpa`, `project (2).stpa` duplicates in Downloads.
  * **Firefox & Safari:** `browser-fs-access` transparently falls back to a standard file download for Save and `<input type="file">` for Open.
  * **Unsaved File Indicator:** Track a `dirtySinceLastFileExport` flag per project so the UI shows whether local OPFS edits have been synced back to the user's linked `.stpa` disk file.
* **Open & Continue on Another Machine:**
  * Click **Open File** (`fileOpen`) or **drag-and-drop** a `.stpa` file anywhere onto the application window.
  * The importer validates `schemaVersion` and structural integrity inside a single SQLite transaction.
  * If a project with the same UUID already exists on the destination machine, prompt the user to either **Overwrite existing project** or **Import as a copy** (remapping UUIDs cleanly).
* **Desktop File Association (Installed PWA):** Declare `file_handlers` for `.stpa` in the Web App Manifest so double-clicking a `.stpa` file on desktop launches the installed AppSTPA PWA directly with that project loaded.
* **Full Workspace Backup (`.sqlite`):** In addition to single-project `.stpa` files, provide a Settings action to export/restore the entire raw `/workspace.db` via `PoolUtil.exportFile()` / `PoolUtil.importDb()`.

### Proposed Repository Structure

```text
appstpa-web/
├── .github/
│   └── workflows/
│       └── deploy.yml                # Build & deploy static PWA to GitHub Pages
├── static/
│   └── .nojekyll                     # Prevents GitHub Pages Jekyll processing
├── src/
│   ├── lib/
│   │   ├── db/
│   │   │   ├── worker.ts             # SQLite WASM + opfs-sahpool setup
│   │   │   ├── client.ts             # Comlink typed proxy + tab-lock guard
│   │   │   ├── migrations/           # 001_initial.sql, etc.
│   │   │   └── repositories/         # projects.ts, stpa.ts, stride.ts, conflicts.ts
│   │   ├── domain/
│   │   │   ├── uca-generator.ts      # Combinatorial UCA context matrix logic
│   │   │   ├── conflict-rules.ts     # Cross-domain conflict helpers
│   │   │   └── file-io.ts            # browser-fs-access .stpa save/open/validate
│   │   ├── reports/
│   │   │   └── pdf-builder.ts        # pdfmake STPA/STRIDE report definitions
│   │   └── components/
│   │       ├── diagrams/             # Svelte Flow Control Structure & DFD editors
│   │       ├── tables/               # Traceability matrices & CRUD grids
│   │       └── layout/               # App shell, drag-drop overlay, status banners
│   └── routes/
│       ├── +layout.ts                # export const ssr = false;
│       ├── +page.svelte              # Project dashboard + Open/Drop .stpa
│       └── projects/[id]/
│           ├── step1/                # Purpose, Losses, Hazards, Constraints
│           ├── step2/                # Control Structure (Svelte Flow)
│           ├── step3/                # UCAs & Process Variables
│           ├── step4/                # Loss Scenarios & Requirements
│           ├── stride/               # Security DFD & STRIDE threats
│           ├── requirements/         # Business & Performance requirements
│           ├── conflicts/            # Cross-domain conflict matrix
│           └── reports/              # PDF & .stpa export center
├── svelte.config.js
└── vite.config.ts
```

## 4. Clean Modern Database Schema

### Schema Conventions

* **Primary Keys:** `TEXT PRIMARY KEY` using UUIDv7.
* **Referential Integrity:** `PRAGMA foreign_keys = ON;` executed on every worker initialization.
* **Visual Separation:** Diagram coordinates (`x`, `y`, `width`, `height`, handles) live in `ui_json` columns, keeping STPA/STRIDE domain relationships pure.
* **Unified Requirements:** Safety Constraints, Loss Scenario Requirements, STRIDE Requirements, Business Requirements, and Performance Requirements share a single `requirements` table with a `domain` discriminator. This makes cross-domain conflict detection (`requirement_conflicts`) a single clean join table.

### Core DDL Blueprint (`001_initial.sql`)

```sql
PRAGMA foreign_keys = ON;

-- ==========================================
-- 1. CORE WORKSPACE
-- ==========================================
CREATE TABLE projects (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);

CREATE TABLE project_goals (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    code        TEXT NOT NULL,
    description TEXT NOT NULL
);

CREATE TABLE project_assumptions (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    code        TEXT NOT NULL,
    description TEXT NOT NULL
);

CREATE TABLE project_attachments (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    filename    TEXT NOT NULL,
    mime_type   TEXT NOT NULL,
    data        BLOB NOT NULL,
    created_at  TEXT NOT NULL
);

-- ==========================================
-- 2. STPA STEP 1: PURPOSE OF ANALYSIS
-- ==========================================
CREATE TABLE losses (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    code        TEXT NOT NULL,
    title       TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE hazards (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    code        TEXT NOT NULL,
    title       TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE hazard_losses (
    hazard_id   TEXT NOT NULL REFERENCES hazards(id) ON DELETE CASCADE,
    loss_id     TEXT NOT NULL REFERENCES losses(id) ON DELETE CASCADE,
    PRIMARY KEY (hazard_id, loss_id)
);

-- ==========================================
-- 3. STPA STEP 2: CONTROL STRUCTURE
-- ==========================================
CREATE TABLE components (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    parent_id   TEXT REFERENCES components(id) ON DELETE SET NULL,
    name        TEXT NOT NULL,
    kind        TEXT NOT NULL CHECK (kind IN ('controller', 'controlled_process', 'actuator', 'sensor', 'external')),
    description TEXT NOT NULL DEFAULT '',
    ui_json     TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE component_links (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    source_id   TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    target_id   TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    kind        TEXT NOT NULL CHECK (kind IN ('control_action', 'feedback', 'input', 'output')),
    label       TEXT NOT NULL,
    ui_json     TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE responsibilities (
    id           TEXT PRIMARY KEY,
    project_id   TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    component_id TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    code         TEXT NOT NULL,
    description  TEXT NOT NULL
);

CREATE TABLE control_actions (
    id            TEXT PRIMARY KEY,
    project_id    TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    controller_id TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    target_id     TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    name          TEXT NOT NULL,
    description   TEXT NOT NULL DEFAULT ''
);

-- ==========================================
-- 4. STPA STEP 3: UNSAFE CONTROL ACTIONS (UCAs)
-- ==========================================
CREATE TABLE process_variables (
    id           TEXT PRIMARY KEY,
    project_id   TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    component_id TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    name         TEXT NOT NULL
);

CREATE TABLE variable_values (
    id          TEXT PRIMARY KEY,
    variable_id TEXT NOT NULL REFERENCES process_variables(id) ON DELETE CASCADE,
    value       TEXT NOT NULL
);

CREATE TABLE ucas (
    id                TEXT PRIMARY KEY,
    project_id        TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    control_action_id TEXT NOT NULL REFERENCES control_actions(id) ON DELETE CASCADE,
    code              TEXT NOT NULL,
    uca_type          TEXT NOT NULL CHECK (uca_type IN ('not_providing', 'providing', 'too_early_late_order', 'stopped_too_soon_applied_too_long')),
    context_json      TEXT NOT NULL DEFAULT '{}',
    description       TEXT NOT NULL
);

CREATE TABLE uca_hazards (
    uca_id      TEXT NOT NULL REFERENCES ucas(id) ON DELETE CASCADE,
    hazard_id   TEXT NOT NULL REFERENCES hazards(id) ON DELETE CASCADE,
    PRIMARY KEY (uca_id, hazard_id)
);

-- ==========================================
-- 5. STPA STEP 4: LOSS SCENARIOS
-- ==========================================
CREATE TABLE loss_scenarios (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    uca_id      TEXT REFERENCES ucas(id) ON DELETE CASCADE,
    code        TEXT NOT NULL,
    category    TEXT NOT NULL,
    description TEXT NOT NULL
);

-- ==========================================
-- 6. STRIDE, UNIFIED REQUIREMENTS & CONFLICTS
-- ==========================================
CREATE TABLE stride_threats (
    id           TEXT PRIMARY KEY,
    project_id   TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    component_id TEXT REFERENCES components(id) ON DELETE SET NULL,
    link_id      TEXT REFERENCES component_links(id) ON DELETE SET NULL,
    category     TEXT NOT NULL CHECK (category IN ('S', 'T', 'R', 'I', 'D', 'E')),
    code         TEXT NOT NULL,
    description  TEXT NOT NULL,
    mitigation   TEXT NOT NULL DEFAULT ''
);

CREATE TABLE requirements (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    code        TEXT NOT NULL,
    domain      TEXT NOT NULL CHECK (domain IN ('safety_constraint', 'loss_scenario', 'security_stride', 'business', 'performance')),
    priority    TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
    source_type TEXT,   -- e.g., 'hazard', 'uca', 'loss_scenario', 'stride_threat'
    source_id   TEXT,
    description TEXT NOT NULL
);

CREATE TABLE requirement_conflicts (
    id               TEXT PRIMARY KEY,
    project_id       TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    req_a_id         TEXT NOT NULL REFERENCES requirements(id) ON DELETE CASCADE,
    req_b_id         TEXT NOT NULL REFERENCES requirements(id) ON DELETE CASCADE,
    severity         TEXT NOT NULL DEFAULT 'medium',
    description      TEXT NOT NULL DEFAULT '',
    resolution_notes TEXT NOT NULL DEFAULT '',
    CHECK (req_a_id <> req_b_id)
);

-- Performance indexes for traceability lookups
CREATE INDEX idx_hazards_project ON hazards(project_id);
CREATE INDEX idx_components_project ON components(project_id);
CREATE INDEX idx_ucas_action ON ucas(control_action_id);
CREATE INDEX idx_requirements_project_domain ON requirements(project_id, domain);
CREATE INDEX idx_conflicts_project ON requirement_conflicts(project_id);
```

## 5. Legacy Domain Extraction Checklist

Before implementing Milestones 2–4, extract the exact domain rules from the legacy repository so no engineering logic is lost:

* **`Tools/Safety_tools_new.py` (33 KB):** Verify UCA auto-generation phrasing rules, process-variable combination logic, and Loss Scenario categorization templates.
* **`Tools/Security_tools_new.py` (12 KB) & `Database/security/`:** Verify how STRIDE DFD element types map to Spoofing/Tampering/Repudiation/Info Disclosure/DoS/Elevation of Privilege checklists.
* **`Database/conflict/DB_Conflict.py` (8 KB):** Verify whether conflicts are strictly user-declared or if any automated heuristics flag potential safety-vs-security or safety-vs-performance clashes.
* **`Tools/PdfTools.py` (24 KB):** Extract the exact report sections, table columns, and traceability matrices expected by STPA practitioners.

## 6. Phased Delivery Roadmap

### Milestone 0: Domain Rules Audit & Spec Freeze

* **Goal:** Document all domain rules extracted from `Safety_tools_new.py`, `Security_tools_new.py`, `DB_Conflict.py`, and `PdfTools.py`.
* **Exit Criteria:** Finalized `001_initial.sql` DDL, `.stpa` JSON schema v1 specification, and written acceptance criteria for UCA generation and PDF report sections.

### Milestone 1: Walking Skeleton, Persistence & GitHub Pages Pipeline

* **Goal:** End-to-end working static PWA deployed to GitHub Pages with auto-saving OPFS SQLite and Excalidraw-style file Save/Open foundation.
* **Deliverables:**
  * SvelteKit (`adapter-static`, `ssr = false`, `fallback: '404.html'`, `paths.base`) + `@vite-pwa/sveltekit` configured with full offline `.wasm` precaching.
  * Dedicated Web Worker running `@sqlite.org/sqlite-wasm` (`opfs-sahpool`) exposed via `comlink`.
  * `PRAGMA user_version` migration runner applying `001_initial.sql` + `navigator.storage.persist()` request.
  * Single-tab lock guard and OPFS unavailability blocking banner.
  * Project CRUD dashboard with initial **Excalidraw-style `.stpa` Save / Save As / Open / Drag-and-Drop** via `browser-fs-access`, plus full workspace `.sqlite` backup/restore.
  * GitHub Actions workflow deploying live to GitHub Pages on push to `main`.

### Milestone 2: Core STPA Workflow (Steps 1–4)

* **Goal:** Complete, usable STPA safety analysis tool.
* **Deliverables:**
  * **Step 1:** Goals, Assumptions, Losses, Hazards, Safety Constraints, and M:N traceability selectors.
  * **Step 2:** Interactive Control Structure diagram editor built with `@xyflow/svelte` (custom nodes for Controllers/Processes/Sensors/Actuators, labeled Control Action & Feedback edges, persistent `ui_json` layout) + Responsibilities & Control Actions tables.
  * **Step 3:** Process Variables & Values editor, UCA context matrix / combinatorial generator, and UCA-to-Hazard linking.
  * **Step 4:** Loss Scenarios linked to UCAs and derived Safety Requirements.
  * **Traceability View:** Interactive matrix showing Loss $\leftrightarrow$ Hazard $\leftrightarrow$ UCA $\leftrightarrow$ Loss Scenario $\leftrightarrow$ Requirement coverage (highlighting orphan items).
  * Extend `.stpa` serializer/importer to cover all STPA Step 1–4 entities and diagram layouts.

### Milestone 3: PDF Reports & Full `.stpa` Desktop Integration

* **Goal:** Replace `reportlab` and polish the cross-machine file experience.
* **Deliverables:**
  * `pdfmake` report generator exporting formatted STPA tables, traceability matrices, and captured SVG/PNG snapshots of the Control Structure diagram (works 100% offline).
  * Print-friendly `@media print` views.
  * Complete `.stpa` conflict-resolution dialog on import (*Overwrite existing* vs. *Import as copy*), `Ctrl+S` / `Cmd+S` keyboard shortcut, unsaved-to-disk indicator, and PWA `file_handlers` registration for double-click opening on desktop.

### Milestone 4: Extended AppSTPA Modules (STRIDE, Business, Performance, Conflicts)

* **Goal:** Feature parity with the full AppSTPA suite.
* **Deliverables:**
  * **Security (STRIDE):** DFD view (reusing Svelte Flow), STRIDE threat elicitation per component/link, and Security Requirements.
  * **Business & Performance:** Dedicated views writing into the unified `requirements` table with priority tagging.
  * **Conflict Analysis:** Cross-domain Conflict Matrix allowing engineers to pair any two requirements (e.g., Safety vs. Security), record severity, and document trade-off resolutions.
  * Extend `.stpa` file serializer and PDF report builder to include STRIDE, Business, Performance, and Conflicts.

### Milestone 5: Hardening, Testing & v1.0 Release

* **Goal:** Production stability across browsers and offline environments.
* **Deliverables:**
  * Full Vitest suite for migrations, repositories, UCA generation, and `.stpa` round-trip export/import.
  * Playwright E2E suite testing:
    * OPFS auto-save across full page reloads.
    * Mid-session network disconnect $\rightarrow$ edits + `.stpa` export + PDF generation $\rightarrow$ reconnect with zero data loss.
    * Single-tab lock contention.
    * Exporting `.stpa` on one clean browser profile and importing it into a fresh profile to continue work.
  * Cross-browser verification on Chromium, Firefox, and Safari.

## 7. Deployment Strategy (GitHub Pages Default)

Because `opfs-sahpool` does not require custom `COOP`/`COEP` response headers, **GitHub Pages** hosts the entire production application for **$0** with zero servers to maintain.

### SvelteKit Configuration (`svelte.config.js`)

Configure `adapter-static` with `fallback: '404.html'` so deep SPA routes (e.g., `/projects/<id>/step2`) work seamlessly when refreshed on GitHub Pages, and set `paths.base` to the repository name (leave empty if using a custom domain or `<username>.github.io`):

```js
import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

const dev = process.argv.includes('dev');

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),
	kit: {
		adapter: adapter({
			pages: 'build',
			assets: 'build',
			fallback: '404.html',
			precompress: false,
			strict: true
		}),
		paths: {
			base: dev ? '' : process.env.BASE_PATH || '/appstpa-web'
		}
	}
};

export default config;
```

Include an empty `static/.nojekyll` file so GitHub Pages serves `_app/` immutable assets without Jekyll filtering. Ensure PWA manifest `scope`, `start_url`, and internal links respect SvelteKit's `base` path.

### GitHub Actions Workflow (`.github/workflows/deploy.yml`)

```yaml
name: Deploy AppSTPA to GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  build_and_deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run build
        env:
          BASE_PATH: /${{ github.event.repository.name }}
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with:
          path: build
      - id: deployment
        uses: actions/deploy-pages@v4
```

## 8. Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **Untangling `app.py` (368 KB)** | Missed domain rules or edge cases in UCA/STRIDE workflows. | Complete Milestone 0 audit before coding; build vertically milestone-by-milestone instead of big-bang porting. |
| **Browser storage eviction (Safari / clearing browser data)** | User loses auto-saved OPFS data if browser clears site storage. | Call `navigator.storage.persist()` on startup and emphasize the Excalidraw-style **Save to File (`.stpa`)** workflow with a clear unsaved-to-disk indicator. |
| **File System Access API browser differences** | Firefox and Safari do not support in-place file overwriting. | Use `browser-fs-access`, which provides native Save/Overwrite on Chromium and degrades seamlessly to standard file download/upload elsewhere. |
| **GitHub Pages subpath routing bugs** | Broken `.wasm`, manifest, or deep-link assets when hosted at `/<repo-name>`. | Set `paths.base` and `fallback: '404.html'`, include `static/.nojekyll`, and test production builds under a subpath in CI. |
| **Large UCA combinatorial explosion** | UI lag if a controller has many process variables with many values. | Compute combinations inside the Web Worker; paginate or virtualize UCA tables. |
| **GPLv3 License Contamination** | Legal friction if proprietary distribution is ever desired. | Perform a clean-room implementation from public STPA/STRIDE standards, or release the web rewrite under GPLv3 to match `appstpa/LICENSE`. |