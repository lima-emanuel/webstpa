# Implementation progress

## 2026-12-02 — Legacy snapshot and reference fixtures

- Tagged the unmodified desktop snapshot (`8650451`) as `v3.0.1-legacy-desktop`.
- Added `scripts/extract-legacy-examples.py`, four normalized projects in `static/examples/`, and nine original methodology images in `static/help/`.
- Verified all four fixtures with the strict portable schema and a row-for-row SQLite WASM round-trip. The original snapshot contains two ventilator projects; the gallery uses the Breath analysis and the tag preserves both.
- Next: finish the web application cutover and run production-bundle browser checks.

## 2026-12-02 — Static web cutover, persistence, and portable files

- Removed the legacy desktop runtime and release workflow after preserving the original tag and verifying the converted fixtures. Kept the GPLv3 license and documented credits and local development in `README.md`.
- Added the SvelteKit hash-routed PWA, GitHub Pages workflow, subpath configuration, manifest and app icons, offline asset cache, and prompted updates in `package.json`, `vite.config.ts`, `.github/workflows/deploy.yml`, and `static/`.
- Added SQLite WASM schema/migrations, OPFS workspace persistence, guarded initialization, and cooperative tab handoff in `src/lib/db/`. Added strict portable file validation, deterministic copy remapping, native-handle persistence, drag-and-drop, launch handling, workspace backup/restore, and project CRUD in the domain, workspace, and root routes.
- Verified SQLite migrations, cascades, backup staging, portable round-trips, file handle reuse, and reload durability. Initial testing exposed duplicate service-worker navigation entries; using the hash router's generated entry eliminated the duplicate.

## 2026-12-02 — Complete analysis workflows and report center

- Added Step 1 trace links, Step 2 control structure and sanity checks, process variable editing, the Step 3 virtualized context matrix, all 14 Step 4 causal patterns, controller constraints, and end-to-end coverage in `src/routes/projects/[id]/` and `src/lib/domain/`.
- Added STRIDE scope, templates and requirement reuse, business requirements, seven-resource allocation, conflict/reinforcement records, inline comparison, and cross-domain requirement search.
- Added contextual reference drawers, credits, the example gallery, attachment slots, and three live report views with lazy PDF generation and captured diagrams in `src/lib/reports/` and the Reports route.
- Reviewed the production dashboard and an exported control-structure capture in Chromium. Checked report downloads and edits while offline, including cross-domain records and all four golden fixtures.

## 2026-12-02 — Release verification

- A clean `npm ci` completed, and the dependency audit reported zero known vulnerabilities.
- `npm run check` reported zero errors and warnings; all 18 Vitest tests passed. Re-extracting the four examples from the legacy tag produced byte-identical fixtures.
- Root and `/webstpa` production builds passed. Verified the root deployment in Chromium and the `/webstpa` build in Chromium, Firefox, and WebKit. The release suite passed 22 browser tests; the two skips were the Chromium-only native file handle test on Firefox and WebKit.
- WebKit's first handoff probe reproduced an acknowledgment arriving before another tab could immediately acquire the released Web Lock. The corrected queue-on-acknowledgment flow passed the full suite on all three engines. WebKit ran in a persistent browser profile; the no-OPFS editing guard was tested separately.
- No failing checks remain. No more implementation steps are pending. The GitHub Pages workflow is configured, but deployment and pushing the local commits or legacy tag are outside this local coding run.

## 2026-12-02 — Rewrite QA remediation

- Fixed Step 3 context evolution in `uca-matrix.ts` and the Step 3 route: invalid filters no longer hide rows, and exact cell marks with obsolete contexts stay in the project and can be re-scoped without replacing their IDs.
- Serialized backup replacement with project mutations and file saves in `workspace.svelte.ts` and the root layout. SQLite validation remains read-only and staged in `worker.ts` and `repositories/backup.ts`; successful restores clear old file links, including links for projects restored with the same ID and revision.
- Matched three portable uniqueness checks to SQLite in `stpa-schema.ts`, recognized a subordinate-controller-to-actuator path in `causal-scenarios.ts`, and deduplicated controller-to-controller sections in `stride-pdf.ts`. Polished import errors, Step 2 responsibility and node-dimension validation, STRIDE sharing notices, and wrapped OPFS contention detection.
- Expanded `tests/` with direct workspace sequencing, real SQLite cascade parity, invalid backup rejection, requirement search, traceability, allocation filters, report models, and browser coverage for re-scoping, restore cleanup, STRIDE reuse and detach, attachments, all seven resource allocations, Step 2 checks, and portable project entry points.
- Recompressed all nine `static/help/*.png` images without changing any decoded pixels (25,222,393 to 15,162,601 bytes; 39.9% smaller). Updated `vite.config.ts` and `AGENTS.md` to reflect the 4.25 MiB per-file limit, and confirmed Workbox includes all nine images and retains the hash-router entry.
- `npm run check`: zero errors and warnings. Vitest: 56 passed. `BASE_PATH=/webstpa npm run build` succeeded, and `404.html` matches the generated hash entry. Chromium/Firefox: 25 passed and one expected skip; six final focused regression cases also passed.
- Native Fedora cannot start the Ubuntu WebKit binary because it lacks libraries such as `libicu74` and `libgtk-4-1`. Next: finish the browser matrix in the matching Ubuntu Playwright container. The existing GitHub Pages deployment workflow remains unchanged.
- Completed the full three-browser suite against the final production bundle in the official Playwright 1.65.2 Ubuntu (Noble) container: 37 passed, two expected skips for the Chromium-only native file-handle test. No failing checks or remediation steps remain. No GitHub Actions deployment was run.

## 2026-12-09 17:01 BRT — Typed catalogs and generated analysis

- Added the base locale, enum dictionaries, and typed domain templates in `src/lib/i18n/`. Localized generated UCA and constraint text, causal scenarios, control-structure diagnostics, and STRIDE templates in `src/lib/domain/`.
- Added Portuguese coverage for all seven UCA types, all 14 causal patterns, six STRIDE categories, and sanity checks in `tests/domain.test.ts`. Existing English callers and portable fixtures remain unchanged.
- Verification: `npm run check` found zero errors and warnings; all 58 unit tests pass. The first new UCA assertion expected conditional wording for a fixture that had no conditions; the test now exercises a real condition. No failing checks remain.
- Next: localize workspace/file and validation boundaries, then wire preference controllers, shell, routes, reports, and themes. Remove legacy display helpers once their UI callers migrate.

## 2026-12-09 17:07 BRT — Workspace, file, and validation messages

- Updated the workspace, file I/O, and worker/client modules for localized notices, validation feedback, file picker labels, download fallback names, and duplicate import suffixes; updated the root layout's toast dismissal and restore handling accordingly.
- Extended the catalogs and added locale detection, catalog parity, worker/SQLite/OPFS and portable validation coverage in `tests/i18n.test.ts`, plus localized notice and rejection coverage in `tests/workspace.test.ts`.
- Verification: `npm run check` found zero errors and warnings; all 85 unit tests pass. The first pass identified an intentionally identical technical term in the catalogs and a missing mock for the tested error path; both were corrected. No failing checks remain.
- Next: wire the preference controllers and localized header, then finish the shared components, analysis routes, report exports, and the three-browser matrix. The matching Ubuntu Playwright image is available locally.

## 2026-12-09 17:15 BRT — Preference controls, shell, and dashboard

- Added the locale/theme controllers and head bootstrap, a responsive header with native language names and a pressed-state theme button, and semantic light/dark/print styles in `src/app.css`.
- Localized the workspace shell, dashboard, project navigation, search, methodology captions, and shared dialog controls. Updated the Playwright fixture to apply browser locale and color scheme to persistent profiles.
- Verification: `npm run check` is clean, all 85 unit tests pass, and the `/webstpa` build passes. The first type check caught Intl's numeric-string typing; the helper now uses its supported numeric input type. Nine focused browser tests pass across Chromium, Firefox, and WebKit.
- The build retains the standard Vite warning for the existing large PDF/font chunks; offline precaching and the build both succeed. Next: finish the analysis routes, graph and matrix styling, and report export.

## 2026-12-09 17:32 BRT — Localized analysis routes and diagram/matrix styling

- Localized Step 1–4, Traceability, STRIDE, Business, and Resources & Conflicts, including generated analysis, menus, validation, summaries, and editor labels. Migrated option callers to explicit typed formatters and kept the seven resource IDs in their original order.
- Updated ControlGraph and SystemNode for both palettes and localized zoom controls, connection descriptions, fallbacks, and badges. Localized and themed ContextMatrix and localized ProcessVariables.
- Verification: clean `npm run check`, 85 passing unit tests, successful `/webstpa` build, and 15 focused Chromium/Firefox/WebKit tests, including the Portuguese analysis route walkthrough and unchanged English analysis tests.
- Next: localize report previews, print and PDF, exercise the graph's scoped light capture, retire the legacy report display helpers, document the feature, and run the final test matrix.

## 2026-12-09 17:39 BRT — Localized previews, print, and PDF

- Localized all three report builders, the Reports route, attachment fields and captions, and the lazy PDF export. Added graph-only light capture and removed the obsolete English-only helpers in the domain modules after migrating their final callers.
- Added Portuguese report unit assertions and a browser test that checks PDF image embedding and samples actual light node/background pixels in the print preview while the document stays dark.
- Verification: zero errors or warnings in `npm run check`, 86 unit tests passed, and the `/webstpa` build succeeded. Two checks against the same pre-fix source reported `Property 'component' does not exist` because a STRIDE label name shadowed the link's variable array; renamed the label binding and verified. WebKit also normalizes filename spaces to underscores; the corrected browser assertion and all nine focused report tests pass across the three engines.
- Next: finish the documentation, visual and responsive audit, and run the complete production test matrix.

## 2026-12-09 17:45 BRT — Final localization and theme verification

- Updated `README.md` and `AGENTS.md` with language/theme usage, catalog parity, preference keys, and light export guidance. Updated the editor and its callers to relabel live drafts, the error catalog to display worker-side project validation, and `src/app.css` to improve dark control contrast and compact mobile spacing.
- Extended `tests/e2e/workspace.spec.ts` to verify preferences before hydration, report options in both languages, and localized validation plus draft preservation during cross-tab language changes.
- Final verification: `npm run check` reported zero errors and warnings; `npm run test:unit` passed all 86 tests; `BASE_PATH=/webstpa npm run build` succeeded, with 71 precache entries and a byte-identical hash fallback. The pre-existing Vite large-chunk advisory for PDF code/fonts is non-failing.
- The full production Playwright suite passed 58 tests in Chromium, Firefox, and WebKit. The only two skips are the expected Firefox/WebKit skips for the Chromium-native file handle test. Reviewed screenshots of all nine dark analysis routes and shared editor chrome; verified no horizontal page overflow at 375px, checked 28 dark text/control contrast pairs, and inspected a real Portuguese PDF with a light graph.
- No failing checks or required implementation steps remain. No changes to the examples, methodology PNGs, SQLite migration, or build configuration. Local commits only; no push or deployment.

## 2026-12-17 15:26 BRT — Guide content

- Added the bilingual guide and search in src/lib/guide, localized controls in src/lib/i18n and content checks in tests/guide.test.ts. Six stages, 46 topics per language.
- npm run check: clean. Focused guide and i18n suites: 28 passed.
- Next: mount the guide and collapsible navigation, then verify workflows and responsive behavior.

## 2026-12-17 15:44 BRT — Reader, shell and verification

- Mounted the two guide components from src/routes/+layout.svelte. Updated src/app.css and Icon.svelte for responsive controls, guide sizing, rail and print. Added tests/e2e/guide.spec.ts, extended workspace.spec.ts, updated README.md and saved the plan and QA report.
- Fixed initial Svelte import suffixes, tooltip binding initialization and missing tooltip role. npm run check: zero errors and warnings. npm run test:unit -- --maxWorkers=2: 88 passed. BASE_PATH=/webstpa npm run build: 71 precache entries, matching index/404, existing large-chunk advisory.
- Initial standalone browser server was terminated mid-run. Verified the rebuilt site with BASE_PATH=/webstpa npm run test:e2e -- --workers=2 and targeted completion after a process time limit. Checked the combined 66 unique test/browser pairs: 64 passed, two expected native-handle skips. The cached browser runtimes required local library paths and skipping host checks for missing multimedia support.
- Replayed all three exercises in both languages with Chromium; checked all 92 articles and all nine modules for horizontal overflow. The online dependency audit was blocked by automatic approval review due to metadata disclosure; no dependency changes. No application checks remain failing. No push or deployment.

## 2026-12-17 17:09 BRT — Give workspace dialogs priority over the narrow guide

- Reproduced QA issue 1 on the baseline production build in tests/e2e/guide.spec.ts: the project name became inactive at 1,050 px. Added checks for continued typing, saving, pointer dismissal, separate Escape actions, focus return and article position.
- Updated src/lib/components/layout/Modal.svelte and src/lib/components/guide/UserGuide.svelte to coordinate focus, dialog mounting and scrolling. A WebKit trace showed a 240 px offset changing to 359 px during reflow; verified the anchoring fix with a browser probe.
- npm run check: clean. BASE_PATH=/webstpa npm run build passed. The focused draft test passed in Chromium, Firefox and WebKit using cached browsers and approved loopback access. No outstanding failures.
- Next: fix and test project header and banner bounds in both languages.

## 2026-12-17 17:11 BRT — Size project text and banner copy by available space

- Fixed QA issues 2–3 in src/app.css. Added English and Brazilian Portuguese element-bound checks to tests/e2e/guide.spec.ts for the dashboard at 1,344–1,346 and 1,440 px and long project text with the save indicator at 1,440 px.
- npm run check and the /webstpa build passed. All six focused production browser cases passed across Chromium, Firefox and WebKit. No outstanding failures.
- Next: update both manuals and verify warning order and exact labels.

## 2026-12-17 17:12 BRT — Warn before replacing a workspace or attachment

- Fixed QA issues 4–5 in src/lib/guide/en.ts and pt-br.ts. Compared instructions with the restore handler, SQLite validation, attachment editor and localized fields. Added warning-order, control-label and item-count checks in tests/guide.test.ts.
- npm run check: 0 errors, 0 warnings. npm run test:unit -- --maxWorkers=2: 90 passed. BASE_PATH=/webstpa npm run build passed with the existing large-chunk advisory, 71 precache entries and identical index.html and 404.html. No outstanding failures.
- Next: finish the full production Playwright run and document the separate lockfile scan and PDF migration assessment.

## 2026-12-17 17:18 BRT — Verify the production build and assess the PDF dependency path

- BASE_PATH=/webstpa npm run test:e2e -- --workers=2: 73 passed, two expected skips for the Chromium-only file-handle case, 5.5 minutes. Used the cached playwright-browsers directory with host validation skipped and approved loopback binding. Offline exports, image replacement, PDF and print passed. The generated worker caches the guide and both large chunks with /webstpa/ as the only navigation fallback.
- In isolated Chromium profiles, replayed both editions’ attachment replacement and SQLite restore procedures. Each 598,016-byte backup restored the replacement image and removed a project added after export. Also verified a focused draft and 320 px guide offset through five breakpoint crossings and pointer cancellation.
- Scanned all 252 package-lock.json dependency entries (249 distinct name/version pairs) locally against 234,552 OSV npm records downloaded December 17, 2026 (archive SHA-256 a2815acd9a6b981caa66983781ea2bdfc0184dc43fadd74184f106c4bc7d505d). Ignored withdrawn entries, checked explicit versions and all 246 matching package ranges with npm semver, including prereleases and inclusive last-affected bounds. Zero affected locked versions in this snapshot; this does not rule out unknown issues. No dependency metadata uploaded.
- Recorded scan scope, PDF upgrade considerations and final verification in .agents/DECISIONS.md and .agents/PROGRESS.md only. No dependency, storage, routing or configuration changes. All five QA issues addressed; no failing checks or further implementation steps in scope. Local commits only.

## 2026-12-17 17:55 BRT — Restore file link integrity (security audit F1)

- Added migration 002, generation verification in file-io.ts and workspace.svelte.ts, and transactional rotation in the backup repository/worker. Version 1 backups remain restorable. Updated both catalogs and the shell to explain file reselection and report incomplete cleanup without implying the restore failed.
- Added SQLite tests for migration stability, version 1 and 2 restore, rejected backups, and transactional rollback. Updated workspace sequencing tests and added Chromium coverage that rejects IndexedDB deletion, reopens a same-revision project, and verifies Save leaves the old file unchanged.
- Type checks, all 93 unit tests, the /webstpa build, and the Chromium backup, native-handle reuse, and failed-cleanup tests pass. The new browser test initially hit a Chromium protocol error issuing a reload immediately after hash navigation; reopening the dashboard before reselecting the project resolved it. The sandbox denied default loopback binding; the browser run used approved local execution.
- Next: bind duplicate overwrite confirmation to the matched local revision and verify both locales.

## 2026-12-17 17:58 BRT — Identify and verify the duplicate overwrite target (security audit F2)

- Updated workspace.svelte.ts, the project repository, and the worker to bind overwrite to the displayed record and reject stale or missing matches. The shell and both catalogs distinguish the local and incoming projects, including their shared ID and revisions. Cancel and Copy remain available when a target disappears.
- Verified SQLite rejects stale and mismatched confirmations and changes only the displayed project after reconfirmation. Workspace tests also ensure a queued second confirmation cannot accept a target it did not display. The browser regression checks both languages, Cancel, fresh copy ID, and confirmed replacement while another project is selected.
- npm run check passed without diagnostics; all 95 unit tests passed. The /webstpa production build passed with the existing large-chunk advisory, 71 precache entries, and a byte-identical hash fallback. The bilingual import regression passed in Chromium and Firefox. The full three-browser run is in progress.
- Next: finish the browser matrix and verify the file-write boundary during lock handoff.

## 2026-12-17 18:05 BRT — Verify the file-write boundary and close F1 and F2

- Updated workspace.svelte.ts so in-place Save checks generation and holds the lease through the file write and link update. Added workspace.test.ts checks for generation mismatch and handoff rejection. Selecting a fresh destination does not hold the lock while the picker is open.
- The full Chromium, Firefox, and WebKit suite passed before this last lease refinement: 74 passed and four expected native-handle skips. On the final build, Playwright reran the focused handoff, duplicate import, backup, and native-file cases: 11 passed and four expected skips. The new handle-cleanup regression passed in Chromium after a hard reload, with the original file unchanged.
- Final npm run check: zero errors and warnings; Vitest: 97 passed. The /webstpa build passed with the existing large-chunk advisory and 71 precache entries; index.html and 404.html match. No failing checks or in-scope next steps remain. Local commits only; the input audit and pre-existing QA note are unchanged.
