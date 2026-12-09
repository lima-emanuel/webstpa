# WebSTPA agent guide

## Verification

- Use `npm run check`, not bare `tsc`: it syncs SvelteKit's generated types before running `svelte-check`. There is no separate lint script.
- Focus a unit test with `npm run test:unit -- tests/database.test.ts -t 'round-trips'`. The SQLite tests use real WASM with an in-memory database; no external service is needed.
- Playwright serves the existing `build/` on `127.0.0.1:4173`; it does not rebuild and can reuse an existing server locally. Rebuild with `BASE_PATH=/webstpa npm run build`, then use the same base for `BASE_PATH=/webstpa npm run test:e2e -- --project=chromium -g 'hands off'`. See the README for browser installation and the full suite.
- Import `test` from `tests/e2e/fixtures.ts` for browser tests that use storage. It gives WebKit a temporary persistent profile because its ephemeral contexts lack usable OPFS. The native file-handle test is Chromium-only.

## Routing and offline build

- SvelteKit and PWA configuration live in `vite.config.ts`, not `svelte.config.js`. Use `resolve()` for routes and `asset()` for static files from `$app/paths`; the app uses hash routing and `vite dev` ignores `BASE_PATH`.
- Keep the generated hash entry as the sole Workbox navigation fallback; `npm run build` copies it to `build/404.html` after Vite runs. The 4.25 MiB per-file precache limit accommodates the full-resolution, losslessly optimized help images; PDF code and fonts are precached but loaded on demand.

## Project data

- `src/routes/+layout.svelte` starts the shared workspace; `src/routes/projects/[id]/+layout.svelte` selects a project. Use `Workspace.edit()` in `src/lib/workspace.svelte.ts` for project mutations: it serializes snapshot edits and persists them through the Comlink worker with a revision check.
- The deployment path scopes the OPFS pool, tab lock and channel, and saved file handles. In `src/lib/db/client.ts`, drain RPCs and release the SQLite pool before acknowledging a takeover; the requester queues for the Web Lock rather than stealing it. Unavailable OPFS must block editing, not fall back to memory.
- For data model changes, check the numbered SQL migrations and their registration in `src/lib/db/migrations.ts`, the strict portable schema in `src/lib/domain/stpa-schema.ts`, and snapshot deletion rules in `src/lib/domain/edits.ts`. The repository uses schema table order for inserts and reverse order for deletes. `static/examples/*.stpa` are both gallery projects and golden round-trip fixtures.
- Step 3 computes its context matrix in the worker and pages products above 2,000 rows without materializing the full product. A missing rule condition means “Any,” so deleting a context value removes dependent marks rather than widening their rules.
- See [.agents/DECISIONS.md](.agents/DECISIONS.md) for implementation rationale and the [rewrite plan’s domain specifications](.agents/plans/appstpa_web_rewrite_plan.md#5-extracted-legacy-domain-specifications) for legacy rule references. The plan's build snippets are historical; use the checked-in config and workflow.

## Localization and appearance

- Keep `src/lib/i18n/en.ts` and `pt-br.ts` in parity with `Messages`. Use `useI18n()` in Svelte and an optional locale defaulting to `'en'` in pure analysis and report code. Translate displayed labels, not portable enum values, record codes, or saved project text.
- `webstpa-locale` and `webstpa-theme` are origin-level `localStorage` preferences. Keep the pre-paint bootstrap in `src/app.html` aligned with `src/lib/i18n/index.svelte.ts` and `src/lib/theme.svelte.ts`.
- Use semantic CSS tokens for light/dark surfaces. Print uses the light palette, and PDF/print diagram capture forces light styling on the graph only.
