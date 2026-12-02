# WebSTPA (AppSTPA Web Rewrite) — Complete Architecture & Delivery Plan

## 1. Executive Summary & Architectural Decisions

This document defines the complete architecture and phased delivery plan to rewrite **AppSTPA** (legacy PyQt5 + SQLite + ReportLab desktop application, v3.0.1) into **WebSTPA**: a modern, **local-first, zero-backend static Progressive Web App (PWA)** deployed on **GitHub Pages** from this repository (`lima-emanuel/webstpa`).

### Verified Legacy Audit Findings

Direct inspection of the full legacy repository confirmed:

* **Static ontology lowering (no runtime OWL reasoner needed):** Although `PyQt5/Qt5/bin/libOSA-5.owl` (and identical `libOSA-5.bin`, 2,647 lines of RDF/OWL XML) exists in the repository, `Constant.py:3` points to a non-existent `Ontologies\safety_security_10.owl`, no OWL/JVM packages exist in `pyproject.toml`, and `owlready2` is commented out in `app.py:9,62-64` (`onto = None`). All ontology class/property relationships were already statically lowered into Python lookup functions in `Tools/General_tools.py`, `Tools/Safety_tools_new.py`, and `Tools/Security_tools_new.py` (including one legacy dead-branch bug in `Tools/General_tools.py:52` that WebSTPA will fix).
* **No hidden backend & dead prototype modules:** `flask` and `werkzeug` in `pyproject.toml:14,28` are unused PyInstaller/dependency bloat. Likewise, `Database/conflict/DB_Conflict.py` is **100% dead code**—never imported or called anywhere in `app.py`.
* **Actual runtime surface:**
  1. **STPA Steps 1–4 (`app.py`, `Database/safety/`, `Tools/Safety_tools_new.py`):** Purpose of Analysis (`Loss ↔ Hazard ↔ System-Level Safety Constraint`), Control Structure with auto-created subcomponents (`Algorithm`, `Process Model`, `Input`, `Output`, `Environmental Disturbances`), multi-signal links, `Responsibility ↔ SSC` traceability, and a live Control Structure Sanity Checker; a **7-column** UCA Context Matrix supporting Rule (`UCA_R-n`), Cell (`UCA_C-n`), and Not-Hazardous (`NH-n`) markings with contradiction highlighting and auto-inverted Controller Constraints (`SC-n`); and automated Step 4 Causal Scenario generation across 4 STPA Handbook categories.
  2. **STRIDE Security (`Database/security/`, `Tools/Security_tools_new.py`):** DFD element mapping directly over non-human STPA Control Structure components, Trust Boundary flags on links, 3-locus (`source`, `link`, `target`) threat & countermeasure templates, and cross-link requirement reuse (`sec_stride_requirement_import`).
  3. **Business, 7-Resource Performance & Conflict/Reinforcement Analysis (`app.py:1590-3040`, `Database/business/`, `Database/performance/`):** Per-controller Business requirements; decomposition of Safety, Security, and Business requirements onto **7 shared computational/physical resources** (`Application`, `Interface I/O`, `Memory`, `Operating system`, `Physical link`, `Processor`, `Storage`); a 3-way `Controller × Resource` comparison workspace; and consolidated resource requirements (`RQ-n`).
  4. **Three PDF Reports & Reference Assets (`Tools/PdfTools.py`, `Database/*.db`, `Files/`, `Ontologies/`):** Separate `STPA`, `STRIDE`, and `Performance` PDF reports, in-app report previews, 3-slot project diagram attachments, methodology help diagrams (`Ontologies/*.png`, `Images/new_loss_scenarios_division.png`), and real-world sample analyses (*Insulin Pump with Smartphone*, *Small Satellite System*, *Drone Landing System*, *Ventilator*) inside `Database/*.db`.

### Locked-In Decision Log

| Decision Area | Final Choice | Rationale |
| :--- | :--- | :--- |
| **App Architecture** | **Static Local-First Web App (No Backend)** | Zero server costs forever; keeps sensitive aerospace, automotive, medical, and defense safety/security analyses strictly on the engineer's machine. |
| **Repository Cutover** | **In-Place Root Cutover (`v3.0.1-legacy-desktop` tag + delete legacy tree)** | Places the SvelteKit app directly at the root of `lima-emanuel/webstpa`. Tagging preserves the Python v3.0.1 snapshot in git while keeping `main` clean of legacy Python/PyQt5/SQLite binaries and `.github/workflows/release.yml`. |
| **Distribution** | **Installable PWA (`@vite-pwa/sveltekit`, `registerType: 'prompt'`)** | Runs in any modern browser or installs as an offline-capable standalone window; prompts before applying updates so active editing sessions never reload unexpectedly. |
| **Frontend & Routing** | **Svelte 5 + SvelteKit (`@sveltejs/adapter-static`, `router.type = 'hash'`)** | Runes reactivity suits dense engineering matrices and split views; native hash routing (`/#/projects/<id>/...`) serves `index.html` with `200 OK` on every route and avoids GitHub Pages `404.html` / PWA precache pitfalls. |
| **WebAssembly (WASM)** | **SQLite WASM only** (no Go/Rust/Pyodide WASM) | TypeScript handles UI and STPA/STRIDE domain rules natively; WASM is used strictly where it wins—running real relational SQLite in the browser. |
| **Database Engine** | **`@sqlite.org/sqlite-wasm` (`opfs-sahpool` VFS in Singleton Worker)** | Full SQL with `FOREIGN KEY` cascades and persistent OPFS storage. `opfs-sahpool` requires **no `COOP`/`COEP` headers**, working natively on GitHub Pages. |
| **Data Model** | **Strongly-Typed Relational Schema + `unified_requirements_view`** | Preserves strict `ON DELETE CASCADE` integrity, M:N STPA traceability, 7 UCA types, normalized context conditions, and 7-resource allocations while exposing a SQL `VIEW` for cross-domain search and conflict linking. |
| **Conflict & Performance** | **3-Way `Controller × 7 Shared Resources` + Explicit `conflict`/`reinforcement` Links** | Retains AppSTPA's core resource-contention workflow (`Safety × Security × Business` + consolidated `RQ-n` requirements) and adds structured pairwise conflict/reinforcement trade-off records. |
| **Portable Save / Open & Onboarding** | **Excalidraw-Style `.stpa` Files (`browser-fs-access` + `zod` + `idb-keyval`) + Bundled Examples** | In-place `Ctrl+S` overwrite on Chromium (persisting `FileSystemFileHandle` in IndexedDB across reloads) with seamless download/upload fallback on Firefox/Safari, plus curated `static/examples/*.stpa` extracted from legacy `.db` files. |
| **Deployment** | **GitHub Pages (`/webstpa`) via GitHub Actions** | $0 static hosting on every push to `main` with subpath-safe base configuration and `.nojekyll`. |
| **Licensing** | **GNU GPLv3 (`LICENSE` preserved)** | Matches existing repository `LICENSE` and `README.md` attribution to Andrei Carniel & Prof. Celso Massaki Hirata (ITA) and Leveson/Thomas (*STPA Handbook*), while omitting the contradictory anti-sharing popup in `app.py:1527-1530`. |

---

## 2. Target Technology Stack

| Layer | Package / Tool | Purpose |
| :--- | :--- | :--- |
| **Framework** | `svelte` (v5), `@sveltejs/kit`, `@sveltejs/adapter-static` | Core UI with Svelte 5 runes, client-side hash routing, static SPA bundle generation. |
| **Language** | TypeScript (strict mode) | End-to-end type safety across UI state, Comlink Worker RPC, domain generators, and SQL repositories. |
| **PWA** | `@vite-pwa/sveltekit` | Service worker generation, asset + `.wasm` + example `.stpa` precaching, prompt-based updates, and `.stpa` manifest `file_handlers`. |
| **Database** | `@sqlite.org/sqlite-wasm` | Embedded relational SQLite engine (`opfs-sahpool` VFS) inside a dedicated Singleton Web Worker. |
| **Worker RPC** | `comlink` | Typed `async/await` RPC proxy between the main thread and `db.worker.ts`. |
| **Local File I/O** | `browser-fs-access` + `idb-keyval` + `zod` | Excalidraw-style `.stpa` Save, Save As, Open, and Drag-and-Drop with IndexedDB handle persistence and strict `zod` import validation. |
| **Diagrams** | `@xyflow/svelte` + `html-to-image` | Interactive Step 2 Control Structure and STRIDE DFD editors, plus offline DOM-to-PNG/SVG capture (`getNodesBounds` + `getViewportForBounds`) for PDF reports. |
| **PDF Export** | `pdfmake` (lazy-loaded) + `@media print` CSS | Offline client-side replacement for `reportlab` (`Tools/PdfTools.py`) across all 3 reports (`STPA`, `STRIDE`, `Performance`), dynamically imported on demand. |
| **ID Generation** | `uuidv7` | Time-sortable, collision-free `TEXT` primary keys across workspace and `.stpa` imports. |
| **Styling / UI** | Tailwind CSS v4 + `bits-ui` (v1+) + `@tanstack/svelte-virtual` | Dense accessible engineering tables, dialogs, command palettes, split panes, and virtualized UCA Context Matrices. |
| **Testing** | Vitest (unit/integration) + Playwright (E2E) | Domain generators, SQL migrations, `.stpa` golden round-trips, OPFS reload durability, multi-tab lock handoff, offline resilience, and cross-browser E2E checks. |
| **CI/CD & Hosting** | GitHub Actions + GitHub Pages | Automated lint, typecheck, test, subpath static build, and GitHub Pages deployment. |

---

## 3. System, Persistence, Multi-Tab Handoff & File Architecture

### Execution Model

All SQLite I/O and heavy Cartesian UCA matrix computations execute inside a single dedicated Web Worker so tables and `@xyflow/svelte` canvases remain responsive at 60 FPS:

```text
┌────────────────────────────────────────────────────────────────────┐
│  Main Thread (SvelteKit SPA + Svelte Flow + lazy-loaded pdfmake)   │
│  - Svelte 5 runes reactive workspace state                         │
│  - Cooperative Tab Lock Coordinator (BroadcastChannel + Web Locks) │
│  - Portable .stpa File I/O (browser-fs-access + zod)               │
│  - IndexedDB FileHandle Store (idb-keyval, Chromium Save-in-Place) │
└───────────────────────────────┬────────────────────────────────────┘
                                │ Comlink RPC (typed async)
┌───────────────────────────────▼────────────────────────────────────┐
│  Dedicated Singleton Web Worker (src/lib/db/worker.ts)             │
│  - @sqlite.org/sqlite-wasm                                         │
│  - opfs-sahpool VFS (no COOP/COEP headers required)                │
│  - PRAGMA foreign_keys = ON + PRAGMA user_version migrations       │
│  - Transactional .stpa import/export & Cartesian context generator │
└───────────────────────────────┬────────────────────────────────────┘
                                │
┌───────────────────────────────▼────────────────────────────────────┐
│  Origin Private File System (OPFS)                                 │
│  - /workspace.db (auto-saved projects, diagrams & attachments)     │
└────────────────────────────────────────────────────────────────────┘
```

### Continuity & Offline Resilience Guarantees

1. **Immediate OPFS Auto-Save:** Every create, update, and delete commits directly to `/workspace.db` in OPFS. Users can close the tab, quit the browser, or reboot and resume immediately without manually clicking Save. On startup, the client calls `navigator.storage.persist()` to guard against automatic browser storage eviction.
2. **100% Offline Operation After First Load:** `@vite-pwa/sveltekit` precaches all HTML, JS, CSS, icons, help diagrams, bundled `static/examples/*.stpa` files, and the `sqlite3.wasm` binary (with `pdfmake` chunks also precached by the Service Worker while remaining lazy-loaded at runtime). Zero network requests occur while editing, importing/exporting `.stpa` files, or generating PDFs. New deployments download silently in the background (`registerType: 'prompt'`) and display a non-intrusive *"Update available — Reload"* toast.
3. **Cooperative Single-Tab Lock & Take Over Protocol:** Because `opfs-sahpool` holds exclusive OS/browser-level `FileSystemSyncAccessHandle` locks on its pool files inside the active worker, stealing a `navigator.locks` token alone cannot release the pool. WebSTPA implements a cooperative two-step handoff over `BroadcastChannel('webstpa-db-lock')` + `navigator.locks('webstpa-opfs')`:
   * On boot, Tab B attempts `navigator.locks.request('webstpa-opfs', { ifAvailable: true })`. If `null` (or if `installOpfsSAHPoolVfs()` reports contention), Tab B renders a blocking modal: *"WebSTPA is active in another tab — Close the other tab or click Take Over."*
   * When the user clicks **Take Over**, Tab B posts `{ type: 'REQUEST_TAKEOVER', requesterId }` on `BroadcastChannel`.
   * Tab A awaits any in-flight Comlink transaction, invokes `db.close()` inside its worker, **terminates `db.worker.ts`** (releasing all `FileSystemSyncAccessHandle`s and its `navigator.locks` lease), transitions Tab A's UI to a passive *"Session moved to another tab — Click Resume Here"* screen, and broadcasts `{ type: 'TAKEOVER_ACK', requesterId }`.
   * Upon receiving `TAKEOVER_ACK`, Tab B acquires `navigator.locks('webstpa-opfs')` and spawns its own `db.worker.ts` + `installOpfsSAHPoolVfs()` cleanly.
4. **No Silent `:memory:` Fallback:** If OPFS is unavailable (e.g., restricted private/incognito context), workspace creation/editing is blocked behind an explicit warning banner so engineers never author safety/security analyses that vanish on refresh.

### Excalidraw-Style Portable `.stpa` Workflow & Onboarding Examples

* **Portable Project File Format (`.stpa`):** Self-contained, human-diffable JSON (`schemaVersion: 1`, `exportedAt`, `appVersion`, `project`, all STPA Steps 1–4 entities, `ui_json` diagram coordinates, STRIDE, Business, 7-Resource allocations, consolidated `RQ-n` requirements, `requirement_interactions`, and Base64-encoded `project_attachments`).
* **Save (`Ctrl+S` / `Cmd+S`) & Save As Across Browser Reloads:**
  * **Chromium (Chrome, Edge, Brave):** Uses `browser-fs-access` (`FileSystemFileHandle`) and persists the structured-clone `FileSystemFileHandle` in IndexedDB (`idb-keyval`) keyed by `project.id`. Even after a full browser restart, pressing `Ctrl+S` checks `handle.queryPermission({ mode: 'readwrite' })` / `requestPermission()` and overwrites the exact linked `.stpa` file in place without duplicate `project (1).stpa` downloads.
  * **Firefox & Safari:** Degrades transparently via `browser-fs-access` to standard file download on Save and `<input type="file">` on Open.
  * **Unsaved-to-Disk Indicator:** Tracks `dirtySinceLastFileExport` per project so engineers always see whether local OPFS edits have been written back to their portable `.stpa` file.
* **Validated Open, Drag-and-Drop & UUID Conflict Resolution:**
  * Opening or dropping a `.stpa` file validates the payload through a strict **`zod` schema** (checking `schemaVersion`, enum constraints, internal UUID foreign-key closure, and attachment byte caps) before starting a single atomic SQLite transaction.
  * If `project.id` already exists in `/workspace.db`, prompt the user to either **Overwrite existing project** or **Import as a copy** (deterministically remapping all internal UUIDv7 primary and foreign keys).
* **Desktop File Association (Chromium Progressive Enhancement):** Register `.stpa` under `file_handlers` in the Web App Manifest (prefixed with SvelteKit's `paths.base`) and attach a `window.launchQueue.setConsumer(...)` listener at startup so double-clicking a `.stpa` file on desktop Chromium opens it directly in the installed PWA.
* **Bundled Starter Examples (`static/examples/*.stpa`):** Provide a one-click **"Load Example Project"** gallery on the dashboard backed by real analyses extracted from the legacy SQLite databases (*Insulin Pump with Smartphone*, *Small Satellite System*, *Drone Landing System*, *Ventilator*).
* **Full Workspace Backup (`.sqlite`):** Provide a Settings action to export/restore the raw `/workspace.db` binary via `PoolUtil.exportFile()` and `PoolUtil.importDb()`.

### Proposed Root Repository Structure (`lima-emanuel/webstpa`)

```text
webstpa/
├── .agents/
│   └── plans/
│       └── appstpa_web_rewrite_plan.md
├── .github/
│   └── workflows/
│       └── deploy.yml                        # Lint, test, build & deploy static PWA to GitHub Pages
├── static/
│   ├── .nojekyll                             # Prevents GitHub Pages Jekyll underscore filtering
│   ├── examples/                             # Curated .stpa starter projects extracted from legacy DBs
│   │   ├── insulin-pump-smartphone.stpa
│   │   ├── small-satellite-system.stpa
│   │   ├── drone-landing-system.stpa
│   │   └── medical-ventilator.stpa
│   └── help/                                 # Offline STPA & STRIDE methodology reference diagrams
├── src/
│   ├── lib/
│   │   ├── db/
│   │   │   ├── worker.ts                     # SQLite WASM + opfs-sahpool + migration runner
│   │   │   ├── client.ts                     # Comlink proxy + BroadcastChannel/WebLocks coordinator
│   │   │   ├── migrations/
│   │   │   │   └── 001_initial.sql           # Complete relational schema + views + seed resources
│   │   │   └── repositories/                 # Typed repositories (projects, stpa, stride, business, performance)
│   │   ├── domain/
│   │   │   ├── control-structure-checker.ts  # Step 2 completeness & orphan sanity checks
│   │   │   ├── uca-matrix.ts                 # 7-type Rule/Cell/NH Cartesian matrix, contradictions & SC-n inversion
│   │   │   ├── causal-scenarios.ts           # Step 4 14-pattern causal scenario & recommendation generator
│   │   │   ├── stride-engine.ts              # DFD mapping, 3-locus STRIDE templates & countermeasure catalog
│   │   │   ├── stpa-schema.ts                # Zod schema & version migrator for .stpa files
│   │   │   └── file-io.ts                    # browser-fs-access + idb-keyval + launchQueue integration
│   │   ├── reports/
│   │   │   ├── diagram-capture.ts            # html-to-image Svelte Flow viewport snapshotter
│   │   │   ├── stpa-pdf.ts                   # Lazy-loaded pdfmake STPA report builder
│   │   │   ├── stride-pdf.ts                 # Lazy-loaded pdfmake STRIDE report builder
│   │   │   └── performance-pdf.ts            # Lazy-loaded pdfmake Performance & Conflict report builder
│   │   └── components/
│   │       ├── diagrams/                     # Svelte Flow Control Structure & Trust-Boundary DFD editors
│   │       ├── tables/                       # Virtualized Context Matrix, CRUD grids & Traceability Matrix
│   │       └── layout/                       # App shell, save-state badge, Help drawers, lock/OPFS banners
│   └── routes/
│       ├── +layout.ts                        # export const ssr = false; export const prerender = false;
│       ├── +layout.svelte                    # Worker bootstrap, global Ctrl+S, drag-drop & launchQueue
│       ├── +page.svelte                      # Dashboard: Projects, Open/Drop .stpa, Load Example gallery
│       └── projects/[id]/
│           ├── step1/                        # Goals, Assumptions, Losses, Hazards, System Safety Constraints
│           ├── step2/                        # Control Structure (Svelte Flow), Responsibilities, Actions, Variables, Sanity Check
│           ├── step3/                        # 7-Type UCA Rule/Cell/NH Context Matrix & Controller Constraints (SC-n)
│           ├── step4/                        # Loss Scenarios & Safety Recommendations (4 STPA categories)
│           ├── traceability/                 # End-to-end Loss ↔ Hazard ↔ SSC ↔ Resp ↔ UCA ↔ Scenario ↔ Req matrix
│           ├── stride/                       # DFD Element/Trust-Boundary mapping, STRIDE elicitation & cross-link reuse
│           ├── business/                     # Per-controller Business requirements
│           ├── performance/                  # Safety/Security/Business → 7-Resource allocations & 3-way Conflict/Reinforcement view
│           └── reports/                      # Live @media print previews & offline PDF/.stpa export center
├── LICENSE                                   # GNU GPLv3 (preserved)
├── README.md                                 # WebSTPA docs + ITA / STPA Handbook attribution
├── package.json
├── svelte.config.js
└── vite.config.ts
```

---

## 4. Clean Modern Relational Database Schema

### Schema Design Principles

* **UUIDv7 Primary Keys:** All entity IDs use `TEXT PRIMARY KEY` (UUIDv7) for deterministic chronological sorting and collision-free `.stpa` import/copy remapping.
* **Strict Referential Integrity:** `PRAGMA foreign_keys = ON;` executes on every worker startup. Domain entities live in strongly-typed tables with real `FOREIGN KEY ... ON DELETE CASCADE` constraints rather than untyped polymorphic columns.
* **Unified Cross-Domain Querying via SQL View:** `unified_requirements_view` projects System-Level Safety Constraints (`SSC`), Step 4 Safety Recommendations, STRIDE Recommendations, Business Requirements, and Consolidated Resource Requirements (`RQ-n`) into one queryable surface for global search and conflict/reinforcement pickers without sacrificing foreign-key enforcement.
* **Normalized Context & Signal Topology:** `link_control_actions` and `link_variables` model multiple control actions and feedback variables per directed link (distinguishing data links from physical energy links), while `uca_context_conditions` normalizes Step 3 variable-value predicates so variable renames/deletions never silently corrupt JSON blobs.
* **Visual Separation:** `@xyflow/svelte` node positions, dimensions, and edge handles live in `ui_json` columns so relational STPA/STRIDE queries stay pure.

### Core DDL Blueprint (`src/lib/db/migrations/001_initial.sql`)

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
    sort_order  INTEGER NOT NULL,
    code        TEXT NOT NULL, -- G-1, G-2...
    description TEXT NOT NULL
);

CREATE TABLE project_assumptions (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    sort_order  INTEGER NOT NULL,
    code        TEXT NOT NULL, -- A-1, A-2...
    description TEXT NOT NULL
);

CREATE TABLE project_attachments (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    slot_order  INTEGER NOT NULL DEFAULT 1,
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
    sort_order  INTEGER NOT NULL,
    code        TEXT NOT NULL, -- L-1, L-2...
    description TEXT NOT NULL
);

CREATE TABLE hazards (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    sort_order  INTEGER NOT NULL,
    code        TEXT NOT NULL, -- H-1, H-2...
    description TEXT NOT NULL
);

CREATE TABLE hazard_losses (
    hazard_id   TEXT NOT NULL REFERENCES hazards(id) ON DELETE CASCADE,
    loss_id     TEXT NOT NULL REFERENCES losses(id) ON DELETE CASCADE,
    PRIMARY KEY (hazard_id, loss_id)
);

CREATE TABLE safety_constraints (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    sort_order  INTEGER NOT NULL,
    code        TEXT NOT NULL, -- SSC-1, SSC-2...
    description TEXT NOT NULL
);

CREATE TABLE safety_constraint_hazards (
    constraint_id TEXT NOT NULL REFERENCES safety_constraints(id) ON DELETE CASCADE,
    hazard_id     TEXT NOT NULL REFERENCES hazards(id) ON DELETE CASCADE,
    PRIMARY KEY (constraint_id, hazard_id)
);

-- ==========================================
-- 3. STPA STEP 2: CONTROL STRUCTURE & DFD MAPPING
-- ==========================================
CREATE TABLE components (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    parent_id   TEXT REFERENCES components(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    kind        TEXT NOT NULL CHECK (kind IN (
                    'controller', 'controlled_process', 'actuator', 'sensor', 'external_system',
                    'algorithm', 'process_model', 'input', 'output', 'environmental_disturbance'
                )),
    is_human    INTEGER NOT NULL DEFAULT 0 CHECK (is_human IN (0, 1)),
    is_external INTEGER NOT NULL DEFAULT 0 CHECK (is_external IN (0, 1)),
    dfd_kind    TEXT CHECK (dfd_kind IN ('external_entity', 'process', 'data_store')),
    description TEXT NOT NULL DEFAULT '',
    ui_json     TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE component_links (
    id                TEXT PRIMARY KEY,
    project_id        TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    source_id         TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    target_id         TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    is_trust_boundary INTEGER NOT NULL DEFAULT 0 CHECK (is_trust_boundary IN (0, 1)),
    dfd_kind          TEXT NOT NULL DEFAULT 'data_flow' CHECK (dfd_kind IN ('data_flow')),
    label             TEXT NOT NULL DEFAULT '',
    ui_json           TEXT NOT NULL DEFAULT '{}',
    UNIQUE (project_id, source_id, target_id)
);

CREATE TABLE responsibilities (
    id            TEXT PRIMARY KEY,
    project_id    TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    controller_id TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    sort_order    INTEGER NOT NULL,
    code          TEXT NOT NULL, -- R-1, R-2...
    description   TEXT NOT NULL
);

CREATE TABLE responsibility_constraints (
    responsibility_id TEXT NOT NULL REFERENCES responsibilities(id) ON DELETE CASCADE,
    constraint_id     TEXT NOT NULL REFERENCES safety_constraints(id) ON DELETE CASCADE,
    PRIMARY KEY (responsibility_id, constraint_id)
);

CREATE TABLE control_actions (
    id            TEXT PRIMARY KEY,
    project_id    TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    controller_id TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    name          TEXT NOT NULL,
    description   TEXT NOT NULL DEFAULT ''
);

CREATE TABLE link_control_actions (
    link_id           TEXT NOT NULL REFERENCES component_links(id) ON DELETE CASCADE,
    control_action_id TEXT NOT NULL REFERENCES control_actions(id) ON DELETE CASCADE,
    PRIMARY KEY (link_id, control_action_id)
);

CREATE TABLE process_variables (
    id           TEXT PRIMARY KEY,
    project_id   TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    component_id TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    name         TEXT NOT NULL
);

CREATE TABLE variable_values (
    id          TEXT PRIMARY KEY,
    variable_id TEXT NOT NULL REFERENCES process_variables(id) ON DELETE CASCADE,
    sort_order  INTEGER NOT NULL DEFAULT 0,
    value       TEXT NOT NULL
);

CREATE TABLE link_variables (
    link_id     TEXT NOT NULL REFERENCES component_links(id) ON DELETE CASCADE,
    variable_id TEXT NOT NULL REFERENCES process_variables(id) ON DELETE CASCADE,
    PRIMARY KEY (link_id, variable_id)
);

-- ==========================================
-- 4. STPA STEP 3: UNSAFE CONTROL ACTIONS (UCAs)
-- ==========================================
CREATE TABLE ucas (
    id                         TEXT PRIMARY KEY,
    project_id                 TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    controller_id              TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    control_action_id          TEXT NOT NULL REFERENCES control_actions(id) ON DELETE CASCADE,
    sort_order                 INTEGER NOT NULL DEFAULT 0,
    code                       TEXT NOT NULL, -- UCA_R-n, UCA_C-n, or NH-n
    origin                     TEXT NOT NULL CHECK (origin IN ('rule', 'cell')),
    is_hazardous               INTEGER NOT NULL DEFAULT 1 CHECK (is_hazardous IN (0, 1)),
    uca_type                   TEXT NOT NULL CHECK (uca_type IN (
                                   'not_provided', 'provided', 'provided_too_early', 'provided_too_late',
                                   'provided_in_wrong_order', 'stopped_too_soon', 'applied_too_long'
                               )),
    description                TEXT NOT NULL DEFAULT '',
    safety_constraint_override TEXT
);

CREATE TABLE uca_context_conditions (
    uca_id      TEXT NOT NULL REFERENCES ucas(id) ON DELETE CASCADE,
    variable_id TEXT NOT NULL REFERENCES process_variables(id) ON DELETE CASCADE,
    value_id    TEXT NOT NULL REFERENCES variable_values(id) ON DELETE CASCADE,
    PRIMARY KEY (uca_id, variable_id)
);

CREATE TABLE uca_hazards (
    uca_id      TEXT NOT NULL REFERENCES ucas(id) ON DELETE CASCADE,
    hazard_id   TEXT NOT NULL REFERENCES hazards(id) ON DELETE CASCADE,
    PRIMARY KEY (uca_id, hazard_id)
);

-- ==========================================
-- 5. STPA STEP 4: LOSS SCENARIOS & SAFETY RECOMMENDATIONS
-- ==========================================
CREATE TABLE loss_scenario_requirements (
    id                  TEXT PRIMARY KEY,
    project_id          TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    controller_id       TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    uca_id              TEXT NOT NULL REFERENCES ucas(id) ON DELETE CASCADE,
    causal_component_id TEXT REFERENCES components(id) ON DELETE SET NULL,
    source_component_id TEXT REFERENCES components(id) ON DELETE SET NULL,
    target_component_id TEXT REFERENCES components(id) ON DELETE SET NULL,
    code                TEXT NOT NULL,
    category            TEXT NOT NULL CHECK (category IN (
                            'unsafe_controller_behavior',
                            'inadequate_feedback',
                            'control_path',
                            'controlled_process_factors'
                        )),
    priority            TEXT NOT NULL DEFAULT 'high' CHECK (priority IN ('high', 'medium', 'low')),
    cause               TEXT NOT NULL,
    recommendation      TEXT NOT NULL,
    mechanism           TEXT NOT NULL DEFAULT '',
    performance_req     TEXT NOT NULL DEFAULT ''
);

-- ==========================================
-- 6. STRIDE SECURITY ANALYSIS
-- ==========================================
CREATE TABLE stride_requirements (
    id                 TEXT PRIMARY KEY,
    project_id         TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    link_id            TEXT NOT NULL REFERENCES component_links(id) ON DELETE CASCADE,
    locus              TEXT NOT NULL CHECK (locus IN ('source', 'link', 'target')),
    component_id       TEXT REFERENCES components(id) ON DELETE CASCADE,
    dfd_kind           TEXT NOT NULL CHECK (dfd_kind IN ('external_entity', 'data_flow', 'data_store', 'process')),
    stride_category    TEXT NOT NULL CHECK (stride_category IN ('S', 'T', 'R', 'I', 'D', 'E')),
    priority           TEXT NOT NULL DEFAULT 'high' CHECK (priority IN ('high', 'medium', 'low')),
    code               TEXT NOT NULL,
    title              TEXT NOT NULL,
    threat_description TEXT NOT NULL,
    recommendation     TEXT NOT NULL,
    mechanism          TEXT NOT NULL DEFAULT '',
    controls_json      TEXT NOT NULL DEFAULT '[]',
    performance_req    TEXT NOT NULL DEFAULT ''
);

CREATE TABLE stride_requirement_imports (
    link_id               TEXT NOT NULL REFERENCES component_links(id) ON DELETE CASCADE,
    stride_requirement_id TEXT NOT NULL REFERENCES stride_requirements(id) ON DELETE CASCADE,
    PRIMARY KEY (link_id, stride_requirement_id)
);

-- ==========================================
-- 7. BUSINESS, PERFORMANCE RESOURCES & CONFLICTS / REINFORCEMENTS
-- ==========================================
CREATE TABLE business_requirements (
    id              TEXT PRIMARY KEY,
    project_id      TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    controller_id   TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    code            TEXT NOT NULL,
    requirement     TEXT NOT NULL,
    mechanism       TEXT NOT NULL DEFAULT '',
    performance_req TEXT NOT NULL DEFAULT ''
);

CREATE TABLE performance_resources (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    sort_order INTEGER NOT NULL
);

INSERT INTO performance_resources (id, name, sort_order) VALUES
    ('application',      'Application',      1),
    ('interface_io',     'Interface I/O',    2),
    ('memory',           'Memory',           3),
    ('operating_system', 'Operating system', 4),
    ('physical_link',    'Physical link',    5),
    ('processor',        'Processor',        6),
    ('storage',          'Storage',          7);

CREATE TABLE resource_requirement_allocations (
    id                      TEXT PRIMARY KEY,
    project_id              TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    controller_id           TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    resource_id             TEXT NOT NULL REFERENCES performance_resources(id),
    domain                  TEXT NOT NULL CHECK (domain IN ('safety', 'security', 'business')),
    safety_requirement_id   TEXT REFERENCES loss_scenario_requirements(id) ON DELETE CASCADE,
    stride_requirement_id   TEXT REFERENCES stride_requirements(id) ON DELETE CASCADE,
    business_requirement_id TEXT REFERENCES business_requirements(id) ON DELETE CASCADE,
    resource_requirement    TEXT NOT NULL,
    CHECK (
        (domain = 'safety'   AND safety_requirement_id IS NOT NULL AND stride_requirement_id IS NULL AND business_requirement_id IS NULL) OR
        (domain = 'security' AND stride_requirement_id IS NOT NULL AND safety_requirement_id IS NULL AND business_requirement_id IS NULL) OR
        (domain = 'business' AND business_requirement_id IS NOT NULL AND safety_requirement_id IS NULL AND stride_requirement_id IS NULL)
    )
);

CREATE TABLE consolidated_resource_requirements (
    id            TEXT PRIMARY KEY,
    project_id    TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    controller_id TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    resource_id   TEXT NOT NULL REFERENCES performance_resources(id),
    code          TEXT NOT NULL, -- RQ-1, RQ-2...
    requirement   TEXT NOT NULL
);

CREATE TABLE requirement_interactions (
    id               TEXT PRIMARY KEY,
    project_id       TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    controller_id    TEXT NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    resource_id      TEXT REFERENCES performance_resources(id),
    kind             TEXT NOT NULL CHECK (kind IN ('conflict', 'reinforcement')),
    severity         TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
    req_a_domain     TEXT NOT NULL CHECK (req_a_domain IN ('safety', 'security', 'business', 'consolidated_resource')),
    req_a_id         TEXT NOT NULL,
    req_b_domain     TEXT NOT NULL CHECK (req_b_domain IN ('safety', 'security', 'business', 'consolidated_resource')),
    req_b_id         TEXT NOT NULL,
    rationale        TEXT NOT NULL DEFAULT '',
    resolution_notes TEXT NOT NULL DEFAULT ''
);

-- Unified read-only view for global requirement search, traceability & interaction pickers
CREATE VIEW unified_requirements_view AS
SELECT id, project_id, NULL AS controller_id, 'safety_constraint' AS domain, code, 'high' AS priority,
       description AS requirement_text, '' AS mechanism, '' AS performance_req
  FROM safety_constraints
UNION ALL
SELECT id, project_id, controller_id, 'safety' AS domain, code, priority,
       recommendation AS requirement_text, mechanism, performance_req
  FROM loss_scenario_requirements
UNION ALL
SELECT sr.id, sr.project_id,
       CASE WHEN c_src.kind = 'controller' THEN c_src.id
            WHEN c_dst.kind = 'controller' THEN c_dst.id
            ELSE sr.component_id END AS controller_id,
       'security' AS domain, sr.code, sr.priority,
       sr.recommendation AS requirement_text, sr.mechanism, sr.performance_req
  FROM stride_requirements sr
  JOIN component_links cl ON cl.id = sr.link_id
  JOIN components c_src ON c_src.id = cl.source_id
  JOIN components c_dst ON c_dst.id = cl.target_id
UNION ALL
SELECT id, project_id, controller_id, 'business' AS domain, code, 'medium' AS priority,
       requirement AS requirement_text, mechanism, performance_req
  FROM business_requirements
UNION ALL
SELECT id, project_id, controller_id, 'consolidated_resource' AS domain, code, 'high' AS priority,
       requirement AS requirement_text, '' AS mechanism, '' AS performance_req
  FROM consolidated_resource_requirements;

-- Performance indexes for traceability & resource conflict queries
CREATE INDEX idx_hazards_project ON hazards(project_id);
CREATE INDEX idx_components_project_kind ON components(project_id, kind);
CREATE INDEX idx_links_project ON component_links(project_id);
CREATE INDEX idx_ucas_action ON ucas(control_action_id);
CREATE INDEX idx_loss_req_uca ON loss_scenario_requirements(uca_id);
CREATE INDEX idx_stride_req_link ON stride_requirements(link_id);
CREATE INDEX idx_res_alloc_ctrl_res ON resource_requirement_allocations(controller_id, resource_id);
CREATE INDEX idx_interactions_project ON requirement_interactions(project_id, controller_id, resource_id);
```

---

## 5. Extracted Legacy Domain Specifications

All domain rules from the legacy codebase have been extracted and verified so engineers can implement Milestones 1–4 directly without legacy code archaeology:

### 5.1 Step 2: Control Structure Subcomponents, Link Rules & Sanity Checker
* **Automatic Subcomponents (`Database/safety/DB_Components.py:34-110`):**
  * Creating a `controller` automatically provisions two child components (`parent_id = controller.id`): `<Name> Algorithm/Logic` (`kind = 'algorithm'`) and `<Name> Process Model` (`kind = 'process_model'`), keeping names and `is_external` / `is_human` flags synchronized on update.
  * Creating a `controlled_process` automatically provisions three child components: `<Name> Input` (`kind = 'input'`), `<Name> Output` (`kind = 'output'`), and `<Name> Environmental_disturbances` (`kind = 'environmental_disturbance'`), each initialized with a corresponding `process_variables` entry.
* **Allowed Directed Link Topology (`Tools/General_tools.py:3-18`):**
  * `Controller → {Actuator, Controlled Process, Controller (HLC↔Controller), External System}`
  * `Actuator → {Controlled Process}`
  * `Controlled Process → {Sensor, Controller}`
  * `Sensor → {Controller}`
  * `External System → {Controller}`
* **Physical vs. Signal Links (`Database/safety/DB_Components_Links.py:757-800`):**
  * Links between `Actuator → Controlled Process` and `Controlled Process → Sensor` with zero attached `link_control_actions` or `link_variables` are valid **physical/energy links** (listed under *"Physical / Energy Links"* in STPA and STRIDE reports and omitted from STRIDE threat elicitation).
* **Live Control Structure Sanity Checker (`app.py:7684-7711`):**
  * Flag top-level components (`kind NOT IN ('algorithm', 'process_model', 'input', 'output', 'environmental_disturbance')`) missing incoming or outgoing connections.
  * Flag `controller` components without at least one Control Action or without at least one Feedback Process Variable.
  * Flag non-physical links that carry neither a Control Action nor a Process Variable.
  * Flag Controller Process Variables having `< 2` discrete `variable_values`.
  * Flag Controller `responsibilities` with zero linked `safety_constraints` (`SSC`).

### 5.2 Step 3: 7-Type UCA Context Matrix (`Rule`, `Cell`, `NH`) & Auto `SC-n` Inversion
* **Controller Context Variable Scope (`Database/safety/DB_Variables.py:310-347`):**
  * For any non-external `controller` (`is_external = 0`), Step 3 aggregates all `process_variables` (having $\ge 1$ value) belonging to: (1) the Controller itself, (2) any External System child components, and (3) the project's Controlled Processes.
* **Cartesian Context Table & Rule/Cell Projection (`app.py:4875-5456`, `Tools/Safety_tools_new.py:10-37`):**
  * Columns = `[Variable_1, ..., Variable_k, provided_in_wrong_order, provided_too_early, provided_too_late, not_provided, provided, applied_too_long, stopped_too_soon]`.
  * Rows = Cartesian product $V_1 \times V_2 \times \dots \times V_k$ computed inside `db.worker.ts` (rendered with `@tanstack/svelte-virtual`, switching to filtered/paginated mode with an explicit analyst banner when $\prod |V_i| > 2{,}000$).
  * **Rule UCAs (`origin = 'rule'`, `is_hazardous = 1`, `UCA_R-n`):** Analyst selects a UCA Type, optional variable values (`"Any"` omits that variable from `uca_context_conditions`), and $\ge 1$ Hazard; projects `UR-n` across every matching row in the table.
  * **Cell UCAs (`origin = 'cell'`, `UCA_C-n` or `NH-n`):** Clicking a matrix cell records all row variable values in `uca_context_conditions` as either Hazardous (`is_hazardous = 1`, `UC-n`, requiring $\ge 1$ Hazard) or Not-Hazardous (`is_hazardous = 0`, `NH-n`).
  * **Rule-vs-Safe Contradiction Alert:** Any cell matched by both a Hazardous Rule (`UR-n`) and a Not-Hazardous cell mark (`NH-n`) highlights in red (`#efc6c6`) so contradictions are immediately visible.
  * **Phrasing Format:** `<Controller> <uca_type phrase> <Control Action> [when <Var1 is Val1, ...> | in any context]. [H-x]`.
* **Automatic Controller Safety Constraint (`SC-n`) Inversion (`Tools/PdfTools.py:401-419`):**
  * Unless `safety_constraint_override` is set, derive `SC-n` automatically:
    * `not_provided` $\rightarrow$ `"shall provide"`
    * `provided` $\rightarrow$ `"shall not provide"`
    * `provided_too_early` $\rightarrow$ `"shall not provide too early"`
    * `provided_too_late` $\rightarrow$ `"shall not provide too late"`
    * `provided_in_wrong_order` $\rightarrow$ `"shall not provide in wrong order"`
    * `applied_too_long` $\rightarrow$ `"shall not provide too long"`
    * `stopped_too_soon` $\rightarrow$ `"shall not stop too soon"` *(fixing legacy typo `"not provide to soon"`)*

### 5.3 Step 4: Causal Scenario & Recommendation Generator
* **4 STPA Handbook Categories & 14 Structural Patterns (`Tools/Safety_tools_new.py:38-530`, `Tools/General_tools.py:20-64`):**
  * **Unsafe controller behavior (`unsafe_controller_behavior`):**
    * `Algorithm` (`incorrect`, `ineffective`, `updated`)
    * `Process_model` (`wrong`)
    * `Controller` (`failure`)
  * **Causes of inadequate feedback/information (`inadequate_feedback`):**
    * `Sensor` (`delayed`, `wrong`, `missing`, `failure`)
    * `Feedback_of_CP` (`inadequate`, `missing`, `delayed`)
    * `Feedback_of_controller` (`delayed`, `missing`)
    * `External-information-received` (`wrong`, `missing`)
  * **Control path (`control_path`):**
    * `Actuator` (`delayed`, `executed`, `not-executed`, `failure`)
    * `Control_action_actuator` (`missing`, `inappropriate` — **explicitly fixing** the legacy dead-branch bug at `General_tools.py:52` where `Saf_Causal_factor_A` prevented actuator control-action scenarios from firing!)
    * `Control_action_CP` (`missing`, `inappropriate`)
    * `Control_action_HLC_CP` (`conflicting`)
    * `Control_action_HLC_controller` (`inappropriate`, `missing`, `conflicting`)
  * **Other factors related to the controlled process (`controlled_process_factors`):**
    * `Environmental_disturbances` (`unidentified-disturbance`)
    * `Input` (`missing`, `wrong`)
* Analysts can adopt any generated causal scenario with one click or customize `cause`, `recommendation`, `mechanism`, `priority`, and `performance_req` before saving.

### 5.4 STRIDE Security Analysis, Trust Boundaries & Cross-Link Reuse
* **Scope Filter (`Database/safety/DB_Components.py:295-309,727-751`):** Analyzes non-external, non-human Controllers (`is_external = 0 AND is_human = 0`) and their signal-carrying links (`link_control_actions` or `link_variables` non-empty).
* **DFD Mapping & Trust Boundaries (`Tools/Security_tools_new.py:4-57`):**
  * Allowed component `dfd_kind`: `Controller → {'data_store', 'external_entity', 'process'}`; `Controlled Process / Sensor / Actuator → {'data_store', 'process'}`; `Link → 'data_flow'` with boolean `is_trust_boundary` (highlighted visually in red on Svelte Flow edges and STRIDE panels).
  * Applicable STRIDE categories per `dfd_kind`:
    * `external_entity` $\rightarrow$ `Spoofing (S)`, `Repudiation (R)`
    * `data_flow` $\rightarrow$ `Tampering (T)`, `Information disclosure (I)`, `Denial of service (D)`
    * `process` $\rightarrow$ `S`, `T`, `R`, `I`, `D`, `Elevation of privilege (E)`
    * `data_store` $\rightarrow$ `T`, `R`, `I`, `D`
* **3-Locus Templates & Countermeasure Catalog (`Tools/Security_tools_new.py:59-185`, `Tools/Dictionary.py:100-113`):**
  * Generates distinct threat descriptions and `must/shall have` countermeasure prompts depending on whether the analyst inspects the link's `source`, `link` (data flow), or `target`, pre-populated with the link's carried Control Actions and Process Variables as context.
* **Cross-Link Requirement Import (`Database/security/DB_Sec_Stride_Requirement_Import.py`):**
  * Allows importing existing STRIDE requirements onto additional links (`stride_requirement_imports`). Editing an original/imported requirement warns which other links share it; deleting an imported link association detaches only that link without deleting the source requirement.

### 5.5 Business, 7-Resource Performance & Conflict/Reinforcement Analysis
* **Business Requirements (`Database/business/DB_Bus_Requirement.py`):** Scoped per non-external, non-human `controller` with `requirement`, `mechanism`, and `performance_req`.
* **7-Resource Decomposition (`Database/performance/*`, `app.py:2169-2943`):**
  * Analysts map Safety recommendations (defaulting filter to timing-sensitive UCA types `not_provided`, `provided_too_early`, `stopped_too_soon` per `DB_Saf_Pef_Requirement.py:76-77`, with a UI toggle to include all UCA types), STRIDE recommendations (filterable by priority), and Business requirements onto the 7 seeded `performance_resources` (`Application`, `Interface I/O`, `Memory`, `Operating system`, `Physical link`, `Processor`, `Storage`) via `resource_requirement_allocations`.
* **3-Way `Controller × Resource` Conflict & Reinforcement Workspace (`app.py:1590-2168`):**
  * Selecting `Controller × Resource` displays all allocated `Safety × Security × Business` requirements side-by-side with toggles for Cause/Requirement, Mechanism, Performance Requirement, and Resource Allocation, supporting inline editing of any underlying requirement.
  * Analysts synthesize consolidated resource requirements (`RQ-1, RQ-2...` in `consolidated_resource_requirements`) **and** record explicit pairwise `conflict` or `reinforcement` links (`requirement_interactions` with `severity`, `rationale`, and `resolution_notes`).

### 5.6 Three Offline Reports & Live Preview (`Tools/PdfTools.py:18-593`)
* **STPA Report:** Project header, Step 1 (`G-n`, `A-n`, `L-n`, `H-n [L-x]`, `SSC-n [H-x]`), Step 2 per-component breakdown (`Controller` responsibilities `[SSC-x]`, outgoing/incoming links with Control Actions & Feedback Variable values, `CP` Input/Output/Environmental Disturbances), Step 3 (`UCA-n`, description, auto/overridden `SC-n`), Step 4 (`R-n`, interaction, category, cause, recommendation, mechanism), Physical/Energy Links, and embedded Svelte Flow Control Structure snapshot (`html-to-image`) + uploaded `project_attachments`.
* **STRIDE Report:** Project header, omitted Physical/Empty Links, per-controller & per-link breakdown (link kind, Trust Boundary status, `IMPORTED` badge, priority, component/link locus, STRIDE category, DFD type, title, threat description, recommendation, mechanism).
* **Performance & Conflict Report:** Project header, per-controller × per-resource breakdown across Safety (`R_Saf`), Security (`R_Sec`), and Business (`R_Bus`) allocations, Consolidated Resource Requirements (`RQ-n`), and recorded Conflict/Reinforcement interactions & resolutions.

---

## 6. Phased Delivery Roadmap

### Milestone 1: Legacy Fixture Extraction, Repo Cutover, Persistence & GitHub Pages Pipeline
* **Goal:** Cleanly transition `lima-emanuel/webstpa` from the legacy Python tree to a deployed, offline-capable SvelteKit + OPFS SQLite PWA with golden example fixtures preserved.
* **Deliverables:**
  * Tag current legacy commit as `v3.0.1-legacy-desktop`.
  * Run a one-time conversion script reading `Database/Ontology_DB.db`, `Database/Ontology_DB_ventilator.db`, and `Files/*` to emit curated `.stpa` v1 example files under `static/examples/` (*Insulin Pump with Smartphone*, *Small Satellite System*, *Drone Landing System*, *Medical Ventilator*), and copy methodology help images (`Ontologies/*.png`, `Images/new_loss_scenarios_division.png`) into `static/help/`.
  * Remove legacy Python/PyQt5/SQLite files (`app.py`, `Constant.py`, `mainwindow.ui`, `ui_mainwindow.py`, `pyproject.toml`, `uv.lock`, `.python-version`, `Database/`, `Objects/`, `Tools/`, `PyQt5/`, `Files/`, `Images/`, `Ontologies/`) and `.github/workflows/release.yml`; replace `.gitignore` for Node/SvelteKit/Playwright while keeping `LICENSE` (GPLv3) and updating `README.md`.
  * Configure SvelteKit (`adapter-static`, `router.type = 'hash'`, `ssr = false`) + `@vite-pwa/sveltekit` (`registerType: 'prompt'`, `.wasm` precaching) + `vite.config.ts` (`optimizeDeps.exclude`, `worker.format = 'es'`).
  * Implement `src/lib/db/worker.ts` (`@sqlite.org/sqlite-wasm` + `opfs-sahpool` + `PRAGMA foreign_keys = ON` + `001_initial.sql` migration runner) bridged via `comlink`, `navigator.storage.persist()`, OPFS unavailability guard, and the cooperative `BroadcastChannel` + `navigator.locks` Multi-Tab Lock & Take Over handoff.
  * Implement Project CRUD dashboard, `zod`-validated `.stpa` Save / Save As / Open / Drag-and-Drop (`browser-fs-access`), raw `.sqlite` workspace backup/restore, and `.github/workflows/deploy.yml` publishing live to GitHub Pages (`/webstpa`).

### Milestone 2: Core STPA Workflow (Steps 1–4 & End-to-End Traceability)
* **Goal:** Complete, standalone STPA safety engineering workflow with interactive diagrams and full legacy rule parity.
* **Deliverables:**
  * **Step 1:** Goals (`G-n`), Assumptions (`A-n`), Losses (`L-n`), Hazards (`H-n`), System-Level Safety Constraints (`SSC-n`), and M:N `Loss ↔ Hazard ↔ SSC` selectors.
  * **Step 2:** `@xyflow/svelte` Control Structure editor (custom Controller/CP/Actuator/Sensor/External nodes, `is_human` & `is_external` badges, auto-provisioned `Algorithm`/`Process Model` and `Input`/`Output`/`Environmental Disturbances` subcomponents, multi-signal `link_control_actions` & `link_variables` assignment, `Responsibility ↔ SSC` M:N editor, and live Control Structure Sanity Checker).
  * **Step 3:** Process Variables & Values editor, worker-computed 7-type Cartesian Context Matrix (`@tanstack/svelte-virtual` + 2,000-row guard), Rule (`UCA_R-n` with `"Any"` wildcards) + Cell (`UCA_C-n` / `NH-n`) workflows, `#efc6c6` contradiction highlighting, and automatic 7-type `SC-n` inversion with override support.
  * **Step 4:** 14-pattern Causal Scenario generator across all 4 STPA Handbook categories (with the `Control_action_actuator` fix) and safety recommendation editor.
  * **Traceability View:** Interactive end-to-end coverage matrix (`Loss ↔ Hazard ↔ SSC ↔ Responsibility ↔ UCA ↔ Loss Scenario ↔ Recommendation`) highlighting orphan items.

### Milestone 3: Extended AppSTPA Modules (STRIDE, Business, Performance & Conflicts)
* **Goal:** Feature parity and UX upgrade across security, business, resource performance, and trade-off analysis.
* **Deliverables:**
  * **STRIDE Security:** DFD element mapping & red Trust Boundary edge styling on the Control Structure graph, 3-locus (`source`, `link`, `target`) threat & countermeasure generator, and cross-link requirement import (`stride_requirement_imports`) with shared-impact warnings.
  * **Business Module:** Per-controller Business requirements (`requirement`, `mechanism`, `performance_req`).
  * **7-Resource Performance Allocations:** Dedicated Safety (timing-UCA filter + show-all toggle), STRIDE (priority filter), and Business allocation views targeting the 7 shared resources.
  * **Conflict & Reinforcement Workspace:** 3-way `Controller × Resource` side-by-side comparison (`Safety × Security × Business`) with inline editing, consolidated `RQ-n` resource requirements (`consolidated_resource_requirements`), and structured `conflict` / `reinforcement` interaction records (`requirement_interactions`).

### Milestone 4: Offline 3-Report Center, Starter Gallery & Desktop File Polish
* **Goal:** Complete offline PDF/print reporting, zero-friction onboarding, and native-feeling desktop file handling.
* **Deliverables:**
  * Lazy-loaded `pdfmake` builders + `@media print` views for all **3** reports (**STPA Report**, **STRIDE Report**, **Performance & Conflict Report**), embedding crisp offline `@xyflow/svelte` snapshots via `html-to-image` alongside `project_attachments`.
  * Dashboard **"Load Example Project"** gallery (`static/examples/*.stpa`), contextual slide-over STPA/STRIDE Help drawers (`static/help/`), and GPLv3 About modal with ITA & STPA Handbook credits.
  * `idb-keyval` persistent `FileSystemFileHandle` Save-in-place across browser restarts (`Ctrl+S` / `Cmd+S` + unsaved-to-disk badge), Overwrite-vs-Import-as-Copy UUID remapping dialog, and Chromium PWA `file_handlers` + `window.launchQueue` integration.

### Milestone 5: Hardening, Testing & v1.0 GPLv3 Release
* **Goal:** Verified production reliability across browsers, large models, and air-gapped/offline sessions.
* **Deliverables:**
  * **Vitest Suite:** SQL migrations & cascade integrity, 7-type UCA Rule/Cell/NH projection & contradiction detection, all 14 Step 4 causal patterns, STRIDE DFD/threat rules, `zod` `.stpa` validation, UUID-remapping copy import, and golden round-trip tests on all 4 bundled example `.stpa` projects.
  * **Playwright E2E Suite:**
    * OPFS auto-save durability across hard reloads.
    * Full offline workflow: load once $\rightarrow$ disconnect network $\rightarrow$ create/edit STPA + STRIDE + Resource Conflicts + export `.stpa` + generate all 3 PDFs $\rightarrow$ zero errors or data loss.
    * Cooperative Multi-Tab Lock contention and **Take Over** worker handoff without `NoModificationAllowedError`.
    * Cross-profile `.stpa` export and re-import (both Overwrite and Copy modes) + `/webstpa` subpath routing checks.
  * Cross-browser verification on Chromium, Firefox, and Safari/WebKit.

---

## 7. Build, PWA & GitHub Pages Deployment Configuration

### SvelteKit Configuration (`svelte.config.js`)

Use SvelteKit's native hash router (`router.type = 'hash'`) with `fallback: 'index.html'` (plus a postbuild copy `cp build/index.html build/404.html` for accidental non-hash URLs) so GitHub Pages always serves `200 OK` on `index.html`, Workbox precaches `start_url` cleanly without HTTP 404 errors, and local `vite preview` / Playwright runs work at `/` without environment overrides:

```js
import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),
	kit: {
		adapter: adapter({
			pages: 'build',
			assets: 'build',
			fallback: 'index.html',
			precompress: false,
			strict: true
		}),
		router: {
			type: 'hash'
		},
		paths: {
			base: process.argv.includes('dev') ? '' : (process.env.BASE_PATH ?? '')
		}
	}
};

export default config;
```

### Vite, SQLite-WASM & PWA Configuration (`vite.config.ts`)

Exclude `@sqlite.org/sqlite-wasm` from Vite's dependency pre-bundler, emit ES module workers, set `registerType: 'prompt'`, and raise Workbox's 2 MiB default file-size ceiling so `sqlite3.wasm` and lazy-loaded `pdfmake` font chunks never fail CI precache generation:

```ts
import { sveltekit } from '@sveltejs/kit/vite';
import { SvelteKitPWA } from '@vite-pwa/sveltekit';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit(),
		SvelteKitPWA({
			registerType: 'prompt',
			includeAssets: ['help/**/*', 'examples/*.stpa'],
			manifest: {
				name: 'WebSTPA — Safety, Security & Conflict Analysis',
				short_name: 'WebSTPA',
				display: 'standalone',
				file_handlers: [
					{
						action: './',
						accept: {
							'application/json': ['.stpa']
						}
					}
				]
			},
			workbox: {
				maximumFileSizeToCacheInBytes: 6 * 1024 * 1024, // 6 MiB for sqlite3.wasm & pdfmake vfs_fonts
				globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,webmanifest,wasm,stpa}']
			}
		})
	],
	optimizeDeps: {
		exclude: ['@sqlite.org/sqlite-wasm']
	},
	worker: {
		format: 'es'
	}
});
```

Include an empty `static/.nojekyll` file so GitHub Pages serves `_app/` assets without Jekyll filtering.

### GitHub Actions Workflow (`.github/workflows/deploy.yml`)

```yaml
name: Build, Test & Deploy WebSTPA to GitHub Pages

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
      - run: npm run check
      - run: npm run test:unit
      - run: npm run build && cp build/index.html build/404.html
        env:
          BASE_PATH: /${{ github.event.repository.name }}
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with:
          path: build
      - id: deployment
        uses: actions/deploy-pages@v4
```

---

## 8. Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **`opfs-sahpool` Multi-Tab `SyncAccessHandle` Contention** | Opening a second tab throws `NoModificationAllowedError` even if a Web Lock is stolen. | Coordinate ownership via `BroadcastChannel('webstpa-db-lock')` + `navigator.locks`: Tab A flushes RPCs, calls `db.close()`, and terminates `db.worker.ts` before sending `TAKEOVER_ACK` to Tab B. |
| **Workbox 2 MiB Precache Limit & `pdfmake` Bundle Bloat** | Production build fails on `sqlite3.wasm` / `vfs_fonts.js`, or initial page load stalls on a 2.2 MB PDF bundle. | Set `workbox.maximumFileSizeToCacheInBytes: 6 * 1024 * 1024`, include `.wasm` in `globPatterns`, and dynamically `import('pdfmake/...')` only when generating PDFs. |
| **GitHub Pages Subpath & Deep-Link HTTP 404s** | Broken `.wasm`, manifest, or Workbox `start_url` precaching when hosted at `/webstpa`. | Use SvelteKit `router: { type: 'hash' }` + `fallback: 'index.html'` (plus `404.html` copy), `static/.nojekyll`, and `BASE_PATH: /webstpa` in CI, verified by Playwright subpath tests. |
| **Browser OPFS Storage Eviction (Safari / Site Data Clear)** | Auto-saved OPFS projects could be lost if the user clears browser storage. | Request `navigator.storage.persist()` on first launch, block silent `:memory:` fallback when OPFS is unavailable, and surface a prominent `dirtySinceLastFileExport` badge encouraging `Ctrl+S` `.stpa` saves. |
| **File System Access API Browser Differences** | Firefox and Safari lack in-place `FileSystemFileHandle` overwriting and PWA `file_handlers`. | Use `browser-fs-access` + `idb-keyval` for seamless Save-in-place across reloads on Chromium and automatic download/upload fallback everywhere else; treat `launchQueue` as progressive enhancement. |
| **Large Step 3 UCA Cartesian Explosion** | UI freeze if a controller has many variables with many discrete values. | Generate Cartesian rows inside `db.worker.ts`, render via `@tanstack/svelte-virtual`, and enforce filtered/paginated mode above 2,000 combinations. |
| **GPLv3 License & Attribution Compliance** | Legal or academic attribution non-compliance when porting AppSTPA domain templates and examples. | Keep WebSTPA licensed under **GNU GPLv3** (`LICENSE`), credit Andrei Carniel, Prof. Celso Massaki Hirata (ITA), and Leveson/Thomas (*STPA Handbook*) in `README.md` and the About modal, and omit the contradictory anti-sharing popup from `app.py:1527-1530`. |
