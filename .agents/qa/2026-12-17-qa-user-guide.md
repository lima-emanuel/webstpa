# QA review: WebSTPA User Guide and collapsible sidebars

#### Summary

The reader and the two navigation modes implement the agreed plan in .agents/plans/2026-12-17-webstpa-user-guide-and-collapsible-sidebars.md. Desktop users can work while reading, and the full-width dialog on narrow screens restores the previous workspace. Both languages have 46 articles. **Overall: 9/10.** The new behavior is covered across browser engines; live dependency advisories and assistive technology behavior on physical devices remain unverified.

#### Requirements coverage

| Requirement | Status | Evidence |
| --- | --- | --- |
| Resources entry, independent collapsible bars and retained Methodology | Met | src/routes/+layout.svelte:124–176,249 and src/app.css:218–244,340–362 |
| Nonmodal reader on desktop, full-width on narrow screens | Met | src/lib/components/guide/UserGuide.svelte:109–159; tests/e2e/guide.spec.ts |
| Localized English and Brazilian Portuguese content | Met | src/lib/guide/{en,pt-br}.ts and src/lib/i18n/{en,pt-br,types}.ts; live switch and cross-tab checks |
| Six stages, all modules, examples, advanced features and troubleshooting | Met | src/lib/guide/types.ts:1–22; walkthrough verification below |
| Search, topic links and position retention | Met | src/lib/guide/catalog.ts and src/lib/components/guide/UserGuide.svelte; accent-insensitive searches and collapse/reopen assertions |
| Offline use, unavailable storage, printing and PDF | Met | tests/e2e/workspace.spec.ts:158–223,575–602,666–720 |

#### Code quality and best practices

The layout keeps presentation state separate from project selection and the modal switch. A shared outline controls the localized articles instead of generating routes from translated text. CSS container queries let narrow project views reflow without resizing the entire viewport. The existing i18n parity test already walks all control keys, so the new content tests supplement it rather than duplicating it. The guide ships in the client bundle and needs no runtime loader, remote service or configuration.

#### Security review

GuideArticle.svelte renders text and semantic lists/tables without HTML injection. Searches read only the static catalog, not project data. The new storage key contains a boolean preference, and failure to access it does not enable editing. No changes to authorization, secrets, worker APIs, file handling or project formats.

#### Dependency vulnerability audit

No package or lockfile changes. The offline npm audit reported zero vulnerabilities, but that result is not evidence of current advisory coverage. Automatic approval review rejected the online npm audit because it would disclose dependency metadata to the external registry. Current vulnerability and outdated-package status: **uncertain**. No new dependencies require remediation based on the available evidence.

#### Test coverage and quality

- npm run check: zero errors or warnings. npm run test:unit -- --maxWorkers=2: 88 tests passed.
- BASE_PATH=/webstpa npm run build: 71 precache entries; index.html and 404.html identical. The existing large-chunk advisory is non-fatal.
- Browser verification: 64 passed, two expected Chromium-only skips; combined logs from a time-limited full run and the remaining Firefox/WebKit runs cover 66 distinct browser/test pairs. Local Playwright binaries came from the preinstalled cache; host dependency validation was disabled for the unavailable multimedia plugin. Tests ran against the actual production build.
- Additional Chromium checks: keyboard tooltip and focus, navigation through all 46 articles in each language without horizontal overflow, and all nine module widths at 375 and 1,051 px. Inspected desktop, icon rail, mobile and Portuguese dark-mode screenshots.
- Replayed the three exercises in both languages, including creating the cooling loop, following the trace, inspecting the satellite command, linking the two processor allocations, recording the conflict and downloading three PDF types, both project files and a workspace backup. Used fresh browser contexts for the sample.
- Initial development checks exposed missing module suffixes, an undefined bindable tooltip reference, and missing tooltip semantics. Corrected those defects before final verification. An earlier run lost its standalone server; its partial results were discarded.

#### Concrete issues and recommendations

1. **Low — future content drift.** tests/guide.test.ts verifies structure and search, not the accuracy of each sentence. Follow README.md’s guide maintenance instructions whenever labels or validation rules change.
2. **Low — assistive technology coverage.** tests/e2e/guide.spec.ts covers focus, roles and viewport changes. A physical screen-reader test would add confidence in announcements when changing topics.
3. **Low — advisory visibility.** Check the lockfile through an approved dependency-monitoring system when available. No source change is indicated by the local audit.

#### Score breakdown

Requirements 10/10; code quality 9/10; security 9/10; tests 9/10; dependencies 8/10 (limited evidence). Final: **9/10**.

#### Instructions for the coding agent

No blocking code issue remains. Keep the tooltip role explicit, maintain the two editions together, and keep guide interaction checks in the production browser suite. Do not relax the workspace storage guard or modify routing to support documentation.
