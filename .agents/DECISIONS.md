# Implementation decisions

## 2026-12-02 — Preserve and normalize desktop examples

**Context:** The plan requires four portable starter projects, but the legacy ventilator database contains both a Breath and an Energy analysis. It also predates the normalized portable schema and can contain duplicate allocation rows and missing causal classifications.

**Decision:** Use Ventilator – Breath as the single Medical Ventilator example. Extract the three named projects from the main database, keep the original methodology images, and pin the desktop source to `v3.0.1-legacy-desktop`. Generate stable UUIDv7 fixture keys from each legacy identity, consolidate duplicate allocations without dropping different requirement text, and infer an unclassified legacy scenario's category from the causal component and direction.

**Rationale:** This yields exactly four compatible, reproducible examples with their traceability and available attachments while retaining the original databases and unmodified alternative analyses under the tag.

## 2026-12-02 — Static hash routing, OPFS tenancy, and backup validation

**Context:** WebSTPA must serve from a GitHub Pages subpath, keep projects on the device, and allow tabs to transfer exclusive access safely.

**Decision:** Use SvelteKit's current static hash-router entry and 404 fallback, with one precache URL for that entry. Scope Web Locks, BroadcastChannel, the OPFS pool, and saved file handles to the deployment path. Retain SQLite pool files explicitly on initialization failure. Stage workspace backups under a separate filename, check the schema, integrity, and portable project records, and replace the active records in one SQLite transaction.

**Rationale:** Static assets work without special headers or a backend. A second tab cannot initialize against an active pool, and invalid or interrupted imports cannot replace an existing workspace. SvelteKit already generates the hash entry; configuring a second fallback entry for the same URL would prevent Workbox activation.

## 2026-12-02 — Model constraints and cross-domain analysis

**Context:** The legacy workflow combines normalized relations, generated safety/security prompts, and reusable resource requirements.

**Decision:** Use project-scoped validation and SQLite cascades, including triggers for interaction pairs and dependent context marks. Match responsibilities to unsafe actions by both controller and linked hazard; infer SC display numbering from the sorted hazardous marks. Run context products in the worker and paginate products above 2,000 rows. Use three STRIDE loci with defensive countermeasure prompts, and store reused link references separately from the original recommendation.

**Rationale:** Deleting a context value does not widen a rule. Projects retain traceability when components or associations change, and analysts can compare safety, security, and business requirements without duplicating shared recommendations.

## 2026-12-02 — Framework and offline asset compatibility

**Context:** The plan's example configuration targeted an earlier SvelteKit/PWA API. Current npm advisories affect those earlier dependencies. Two original methodology PNGs also exceed the planned 6 MiB Workbox asset limit.

**Decision:** Use SvelteKit 3, the current `withPwa` integration, and patched Vitest; retain Bits UI with a Kit-compatible Runed override. Use 8 MiB as the Workbox per-file ceiling rather than altering the two legacy diagrams. Keep PDF code and its fonts lazy-loaded and precached.

**Rationale:** This maintains the selected stack and install/offline behavior while preserving the original help images. The resolved dependency audit reports no known vulnerabilities.

## 2026-12-02 — Cross-browser tab handoff

**Context:** WebKit's ephemeral profiles do not expose usable OPFS. In persistent profiles, the claimed Web Lock may still look busy at the time the other tab receives a handoff acknowledgment.

**Decision:** Run the WebKit suite in isolated, normal persistent profiles, and test the unavailable-storage guard separately. On handoff, drain RPCs, close SQLite, release the pool's handles, terminate the worker, and acknowledge. The requester then queues a bounded lock request rather than polling for immediate availability or stealing the lock.

**Rationale:** The workflow exercises real persistence and addresses WebKit's lock publication timing without weakening exclusivity or accepting temporary storage.

## 2026-12-02 19:35 BRT — Keep exact cell marks after a change in matrix scope

**Context:** A new context dimension can make a previously exact cell mark impossible to locate, while deletion of a filtered value can make the matrix appear empty.

**Decision:** Check cell marks against the current set of variables and values. Keep out-of-scope marks and their trace links, but ask the analyst to re-scope each mark to one complete context. Clear stale filters in the UI and ignore them in the worker.

**Rationale:** Expanding an old mark across every new value would silently change the analysis. Re-scoping preserves the mark's identity, notes, and linked scenarios without assuming whether the added dimension matters.

## 2026-12-02 19:41 BRT — Serialize restores and invalidate portable file links

**Context:** A workspace restore replaces the contents under project IDs, potentially reusing a revision that still points to an unrelated portable file.

**Decision:** Queue restores with project mutations and exclude in-flight file saves. After SQLite commits, discard file links for the union of previous and restored project IDs, refresh the list, and clear the selection. Test the existing staged-backup validation with real SQLite, independently of OPFS.

**Rationale:** A rejected backup leaves both the workspace and its file links intact. A successful restore cannot make a stale local file appear up to date or silently direct the next Save to it.

## 2026-12-02 19:44 BRT — Validate before persistence and report each signal link once

**Context:** Three SQLite uniqueness constraints were missing from portable validation. STRIDE report groups also repeated controller-to-controller flows, and the causal engine only found direct subordinate control paths.

**Decision:** Validate the SQL-equivalent composite keys with readable errors. Keep a STRIDE flow under its eligible source controller, or its eligible target if the source is outside scope. Recognize a subordinate controller's directed path through one actuator to an affected process.

**Rationale:** Portable files fail early with useful messages, reports remain complete without duplicating recommendation bodies, and indirect control routes surface the same conflicting-command scenario as direct routes.

## 2026-12-02 19:44 BRT — Preserve methodology pixels with a smaller offline cache

**Context:** The chosen desktop snapshots preserve the original PNG bytes, but the PWA was precaching 25.0 MB of those diagrams.

**Decision:** Recompress the PNGs losslessly, remove fully opaque alpha channels where applicable, and retain the original paths and dimensions. Lower the Workbox per-file ceiling to 4.25 MiB.

**Rationale:** All nine diagrams remain available offline and decode to the same pixels. Two originals are 16,384 pixels wide, which exceeds the single-image WebP dimension limit; keeping PNG avoids resizing or tiling. The original files remain in the desktop tag.

## 2026-12-09 17:01 BRT — Localize generated analysis without changing stored records

**Context:** Generated analysis needs Brazilian Portuguese wording while preserving English behavior, canonical identifiers, and imported or authored text.

**Decision:** Pass an optional locale to the pure analysis functions and use typed catalogs for display labels and templates. Keep structural pattern classification and eligibility logic independent of locale.

**Rationale:** An analyst can switch languages without mutating a project or introducing a runtime dependency. Translating persisted free text would be lossy; only newly adopted suggestions are saved in the language in which they were generated.

## 2026-12-09 17:07 BRT — Translate failures at the workspace boundary

**Context:** SQLite, the worker, and portable validation are shared with English callers and may return diagnostics across Comlink.

**Decision:** Keep those APIs' English diagnostics and map known errors at the presentation boundary. Retain the original workspace failure and store success notices by key so active notices react to language changes. Keep portable field identifiers and unrecognized diagnostics intact.

**Rationale:** This preserves existing validation, SQL behavior, and support information without globally changing Zod's locale or reconfiguring the worker. Copy names receive the selected suffix while keeping the schema's 500-character limit.

## 2026-12-09 17:15 BRT — Resolve UI preferences before paint

**Context:** The header must render in the correct language and theme on first paint, stay available without OPFS, and synchronize origin-level preferences across tabs.

**Decision:** Use a synchronous head bootstrap followed by Svelte context controllers. Keep interactive preferences outside the live status group. Put dark CSS overrides in non-print media so the original light variables remain the single source of truth for printing.

**Rationale:** This avoids theme flashes, preserves the document's locale metadata, and leaves portable project data and storage leases untouched. Browsers that block preference storage still support an in-memory selection.

## 2026-12-09 17:32 BRT — Localize interactive analysis without changing model keys

**Context:** STPA, STRIDE, traceability, business, and resource views display machine identifiers, generated prose, and labels with distinct localization needs.

**Decision:** Keep control values, resource IDs, record codes, and project text canonical while using typed dictionaries and explicit templates for visible text. Keep graph node initialization independent of language and color changes; use a scoped palette for XYFlow, including a light-only capture option.

**Rationale:** Switching preferences does not remount the analysis or discard graph interaction state. Explicit labels avoid grammatical concatenation, and the report can capture readable light nodes and edges without changing the application theme.

## 2026-12-09 17:39 BRT — Keep report exports light and localized

**Context:** Report previews follow the app theme, but printing or embedding a dark diagram makes the output harder to read on white paper.

**Decision:** Build each report model in the selected locale and apply light styling to the report diagram only while capturing it. Allow two animation frames for the light graph and markers to settle before rasterizing; restore the effective UI theme in `finally`.

**Rationale:** The capture works offline and maintains readable node and edge colors in the PDF and print output without flipping the page theme. Report text retains canonical codes and original project content.

## 2026-12-09 17:45 BRT — Preserve draft state across preference synchronization

**Context:** Another tab can change the origin's language while an editor is open. Some initial project validation failures also arrive from the worker as serialized Zod issues rather than portable-file errors.

**Decision:** Resolve editor labels from a reactive factory but initialize draft values only when opening a record. Use the existing error mapping to present known serialized Zod issues and keep unknown failures readable. Tune dark control borders and mobile header spacing based on the final visual and contrast audit.

**Rationale:** Open dialogs switch language without discarding unsaved work, and project metadata errors use the active language without changing the validation or persistence contracts.

## 2026-12-17 15:26 BRT — Keep the guide separate from analysis messages

**Context:** Both languages must cover the same tasks without translating project data or routing away from an editor.

**Decision:** Use a shared typed outline, related topics and structured bilingual articles. Keep only shell labels in Messages. Search the active edition locally with normalized accents.

**Rationale:** Unlike URLs or raw HTML, stable IDs and text blocks support hash routing, escaped rendering, offline access and structural parity checks without adding manual text to the database worker.

## 2026-12-17 15:44 BRT — Keep the workspace interactive alongside documentation

**Context:** The existing Methodology dialog blocks edits. The user selected a left icon rail and a full-width narrow-screen guide.

**Decision:** Use a sibling sticky aside above 1,050 px and a native modal dialog at smaller widths. Retain the same reader state across both. Use the existing Bits UI tooltip library for the rail and container queries for the workspace. Only the left collapse preference is persisted.

**Rationale:** A desktop overlay would obscure controls. A narrow third column would leave too little room for the graph and tables. The article survives navigation without adding project fields or new hash routes.

## 2026-12-17 17:09 BRT — Give workspace dialogs priority over the narrow guide

**Context:** Resizing could put the native guide on top of a Bits UI editor while the editor still owned pointer events and Escape.

**Decision:** Track mounted workspace modals in the shared Modal component. Defer the narrow guide until the last one closes and skip desktop guide autofocus while one is active. Disable scroll anchoring inside the reader.

**Rationale:** A z-index change cannot coordinate two focus traps. Keeping the reader state mounted preserves the topic without touching drafts. WebKit otherwise adjusts the saved offset during the transient layout before the media query changes.

## 2026-12-17 17:11 BRT — Size project text and banner copy by available space

**Context:** A long unbroken description pushed the status behind the guide, and the banner had no sizing rule between 730 and 731 CSS pixels.

**Decision:** Allow the project title flex child to shrink and wrap at all widths. Constrain banner copy above 730 px, exactly complementing the rule that hides the diagram.

**Rationale:** This keeps project text readable without truncation and covers fractional widths without changing the sidebar geometry.

## 2026-12-17 17:12 BRT — Warn before replacing a workspace or attachment

**Context:** A SQLite export can exceed the restore limit. Restoring replaces all projects, and selecting a file for an occupied attachment slot replaces the image immediately.

**Decision:** Put a warning before each procedure in both languages. Describe how to check the downloaded backup, preserve the source and confirm the intended file. Match Business and Step 3 editor labels, using NH-1 as an example rather than a fixed mark.

**Rationale:** Readers need to know what to preserve before acting. The guide can explain the existing limits without changing file handling, data or UI behavior.

## 2026-12-17 17:18 BRT — Verify the production build and assess the PDF dependency path

**Context:** The QA report could not verify the entire lockfile. The installed pdfmake 0.2.23 pulls deprecated crypto-js 4.2.0 and jpeg-exif 1.1.4 through @foliojs-fork/pdfkit 0.15.3.

**Decision:** Download the public [OSV npm dataset](https://google.github.io/osv.dev/data/#per-ecosystem-downloads) with approved access and match it locally instead of uploading the dependency tree. Keep this change limited to assessment. [pdfmake 0.3.16](https://github.com/bpampuch/pdfmake/blob/0.3.16/package.json) uses [pdfkit 0.21.x](https://github.com/foliojs/pdfkit/blob/v0.21.0/package.json), which drops both dependencies from that path.

**Rationale:** No locked version matched the scan, but the deprecations merit a separate migration. The [0.3 migration guide](https://pdfmake.github.io/docs/0.3/migration-from-0.1/) rules out a drop-in bump. Update the types and src/lib/reports/download-pdf.ts together: register the bundled fonts with addVirtualFileSystem and await the download promise instead of passing a callback. Retain lazy imports, then check the new lockfile, precache sizes, offline reports, attachment images and light PDF/print captures on all three engines.

## 2026-12-17 17:55 BRT — Bind portable file links to the live SQLite generation (F1)

**Context:** A restore can replace a project under the same ID and revision, and IndexedDB cleanup can fail independently.

**Decision:** Initialize a deployment-local file-link generation with migration 002 and rotate it in the same transaction that replaces the projects. Require the generation on IndexedDB reads, including revision-only records. Ignore pre-migration links rather than trusting associations that cannot be verified. Continue accepting schema-validated version 1 backups and never restore a generation from backup metadata.

**Rationale:** A successful commit revokes the old association, including across reload and failed cleanup, whereas a failed restore leaves both the generation and its links intact. Best-effort IndexedDB deletion remains useful for housekeeping but no longer gates safe file selection.

## 2026-12-17 17:58 BRT — Confirm the specific local import target (F2)

**Context:** The currently selected project can differ from the ID matched by an import. A previously displayed local revision can change before the worker handles confirmation.

**Decision:** Display the local and incoming names and exact revision timestamps separately, with their shared ID. Retain the displayed local record and compare it with the current row inside the overwrite transaction. If the row changed, return the new target without writing and require a new Overwrite; if it disappeared, keep only Copy and Cancel.

**Rationale:** Reading a fresh revision in the UI alone would leave a gap before the write. Keeping the check with the mutation ensures consent applies to the displayed row, not the selected project or the incoming name.

## 2026-12-17 18:05 BRT — Keep linked saves inside the workspace lease (F1 follow-up)

**Context:** A tab can start to yield before its moved notification clears the selected file link. An in-memory check alone would not cover this interval.

**Decision:** Recheck the current worker generation before an in-place save and keep the write and link update in one tracked operation. Keep the explicit destination picker outside that operation, but only persist the chosen link if the generation still matches.

**Rationale:** A handoff now either rejects the linked write before it starts or waits for it to finish before a second tab can restore. An open Save As picker does not hold up handoff.
