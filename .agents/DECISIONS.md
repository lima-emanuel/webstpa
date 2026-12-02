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
