# WebSTPA User Guide and Collapsible Sidebars

#### Change summary

Add an offline English and Brazilian Portuguese User Guide under Resources. Readers should be able to follow a procedure alongside a live analysis. Support independent sidebar controls and responsive layouts.

##### Current-state findings

References below use the pre-change revision 8ae3ece.

- `src/routes/+layout.svelte:18-55,107-195` — The shared layout owns workspace startup, navigation and locale selection. Resources already offers Methodology and About.
- `src/lib/components/layout/Modal.svelte:13-24` — The existing dialog overlay blocks interaction; desktop documentation needs a separate region.
- `src/app.css:218-249,329-359` — The grid, sticky sidebar, 1,050 and 730 px breakpoints and print exclusions belong to the shared stylesheet.
- `src/lib/i18n/index.svelte.ts:20-64` — Locale changes are reactive and synchronized across tabs.
- `src/routes/projects/[id]/+layout.svelte:14-47` — The project contains nine analysis modules.
- `src/lib/workspace.svelte.ts:120-189` — Local edits, file saves and whole-workspace restoration are distinct operations.
- `src/lib/domain/uca-matrix.ts:5-46` and `src/lib/domain/edits.ts:16-41` — Explain matrix context, rule scope and deletion consequences.
- `src/lib/domain/stride-engine.ts:8-36` and `src/lib/domain/performance.ts:23-33` — Document controller eligibility, mappings, reuse and allocation filters.
- `src/routes/projects/[id]/reports/+page.svelte:20-107` — Reports support three formats of analysis, offline output and diagram attachments.
- `tests/e2e/workspace.spec.ts:158-219,254-349,383-475` — Valve analysis, satellite examples, STRIDE and conflict operations provide realistic tutorials.
- `vite.config.ts:14-43` — Bundled content works with the hash router and Workbox precache.
- `.github/workflows/deploy.yml:23-38` — Pages deployment is already gated on checks, tests and a production build.

#### Proposed design

Keep Methodology available separately. Add User Guide as the first Resources action. When expanded, the desktop guide occupies a sticky, independently scrolling right column, clamped to 340–460 px at 28vw. Compress the main column rather than overlaying it. Reflow forms, examples and resource comparisons by available content width; keep wide tables locally scrollable. Hide both bars in print.

Collapse left navigation to a 64 px icon rail with translated names and hover/focus tooltips; use a compact toolbar on phones. At 1,050 px or less use a full-width guide dialog with an explicit close control, Escape dismissal and focus return. Preserve the article through route changes, language changes, sidebar toggles and resizing. Reset reading offset for a new article or language.

Use a shared typed outline and structured, escaped article blocks. Do not add raw HTML, remote content, a Markdown dependency, routes, analytics or a separate language setting. Show one article with a collapsible contents tree, local case- and accent-insensitive search, related topics and sequential controls. Match the application's actual labels in each language. Leave record codes and stored text intact.

| Stage | Editorial requirements |
| --- | --- |
| Discover | Explain STPA, STRIDE, trade-offs, engineering judgment, local storage and the four examples. |
| Onboard | Navigate, configure preferences, create and manage projects, import, save, back up, restore and work offline. |
| Learn | Teach common record operations, all four STPA steps, traceability, STRIDE, business requirements, resources and conflicts, reporting, search and methodology references. |
| Apply | Work through a cooling valve from loss to report. Inspect the Ground Station → Satellite controller signal in Small Satellite System and record a defensive requirement. Compare processor budgets, record a conflict and export results. |
| Master | Distinguish rules from cells, resolve contradictions, filter large matrices, review diagrams, reuse shared requirements, prepare a review package and document supported shortcuts. |
| Resolve | Diagnose storage and tab ownership, missing projects, file and backup errors, matrix and scenario gaps, missing threats or allocations, trace gaps, export issues and offline readiness. |

Write direct, professional instructions. Give each procedure a reason, prerequisites, exact actions and an observable result. Put warnings before destructive steps. Use examples and comparison tables where helpful. Write idiomatic Brazilian Portuguese.

#### Implementation plan

1. `src/lib/guide/{types,catalog}.ts` — Outline and navigation
   - Change: Define stage and topic IDs, article blocks, ordering, related links and search.
   - Rationale: Keep navigation independent of translated text and application routes.
   - Dependencies: None.
2. `src/lib/guide/{en,pt-br}.ts` — Manual
   - Change: Write both editions following the six stages and verify each procedure against the UI.
   - Rationale: Support new and experienced users in either locale.
   - Dependencies: 1.
3. `src/lib/i18n/{types,en,pt-br}.ts` — Controls
   - Change: Add localized guide, sidebar, accessibility and search labels.
   - Rationale: Reuse the shared locale context and parity checks.
   - Dependencies: 1.
4. `src/lib/components/guide/{GuideArticle,UserGuide}.svelte` — Reader
   - Change: Implement semantic article rendering, search, navigation, scrolling, focus and responsive presentation.
   - Rationale: Preserve reading position without changing active projects.
   - Dependencies: 1–3.
5. `src/routes/+layout.svelte`, `src/lib/components/layout/Icon.svelte`, `src/app.css` — Shell
   - Change: Add both controls, rail tooltips, responsive grid, container rules and print exclusions.
   - Rationale: Keep workspace editing independent of documentation.
   - Dependencies: 3–4.
6. `tests/guide.test.ts`, `tests/e2e/{guide,workspace}.spec.ts`, `README.md` — Verification and maintenance
   - Change: Exercise the acceptance criteria and document guide access and updates.
   - Rationale: Guard against incomplete translations, inaccessible navigation or regressions.
   - Dependencies: 1–5.

#### Data and migration plan

Keep collapse preference in origin-level webstpa-sidebar-collapsed with an in-memory fallback. Start expanded by default. Start the guide closed at Discover, with reading state local to the root layout session. No project, database, worker, backup or permission changes. Earlier versions ignore the preference; no migration or backfill.

#### Test plan

- Unit: verify both editions, IDs, stages, module coverage, valid links, translated labels and search including accents. Retain the existing message parity suite.
- Browser: test both bars independently, keyboard controls, width changes, editor and dialog coexistence, topic and offset retention, mobile dismissal, cross-tab language changes and themes.
- Compatibility: check 375, 730, 1,050, 1,280, 1,440 and 1,920 px; inspect diagrams, matrices, tables, reports, print and PDF. Test blocked storage and offline reload.
- Editorial: follow the three examples in both languages and verify saved records and outputs.
- Run npm run check, npm run test:unit, BASE_PATH=/webstpa npm run build and BASE_PATH=/webstpa npm run test:e2e across Chromium, Firefox and WebKit.

#### Rollout and operations

Release as one static application update through existing CI. Check precache inclusion, fallback consistency and bundle sizes. No flags, service, configuration, secrets or telemetry. Use browser traces and CI failures to diagnose regressions. Restore the preceding frontend if navigation, edits, offline use or reports break.

#### Risks and mitigations

| Risk | Likelihood | Impact | Mitigation | Detection |
| --- | ---: | ---: | --- | --- |
| Workspace overflow | High | High | Container-based reflow | Width checks |
| Blocking edits | Medium | High | Nonmodal desktop guide | Editing tests |
| Documentation drift | Medium | High | Shared IDs and bilingual maintenance | Parity tests and tutorial runs |
| Data loss through misunderstood restore | Medium | High | Explain scope and preservation first | Editorial review |
| Inaccessible rail | Medium | High | Names, tooltips and keyboard handling | Browser role checks |
| Offline or print regression | Low | High | Bundle locally, exclude from print | Offline and report tests |

#### Open questions

None. The user selected a full-width guide on narrow screens and an icon rail for collapsed navigation.

#### Files likely affected

| File | Action | Reason |
| --- | --- | --- |
| src/lib/guide/* | Add | Content and navigation |
| src/lib/components/guide/* | Add | Reader |
| src/lib/i18n/{types,en,pt-br}.ts | Modify | Interface labels |
| src/routes/+layout.svelte, src/lib/components/layout/Icon.svelte, src/app.css | Modify | Navigation and layout |
| tests/guide.test.ts, tests/e2e/guide.spec.ts | Add | Guide verification |
| tests/e2e/workspace.spec.ts | Modify | Integration coverage |
| README.md | Modify | Usage and maintenance |
