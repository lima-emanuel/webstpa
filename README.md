# WebSTPA

WebSTPA is a local-first web application for **Systems-Theoretic Process Analysis (STPA)**, **STRIDE** threat modeling, and comparing safety, security, and business requirements across seven shared resources. It runs on static hosting with no account or application server. Project data stays in the browser's Origin Private File System (OPFS).

## Use the workspace

- **Create or open a project:** Start on Projects, open or drop a portable `.stpa` file, or load one of the four bundled legacy examples.
- **Analyze:** Work through the four STPA steps, inspect traceability, map STRIDE data flows, and record business requirements and resource trade-offs.
- **Keep a portable copy:** Edits are saved on this device automatically. Use **Save**, **Save As**, or **Ctrl/Cmd+S** to write a portable file. Chromium can remember a linked file and overwrite it in place; other browsers use a download. A `.stpa` file contains one project, including its diagram layout and attachments.
- **Back up the workspace:** **Workspace backup** downloads a SQLite file containing every project. Restoring it replaces all local projects. Keep backups if you clear browser data or change browser profiles.
- **Work offline:** Wait for the **Offline ready** status after loading the app online. A browser that supports PWA installation can also install WebSTPA. An active workspace can be transferred to a second tab through **Take Over**.
- **Report:** Preview, print, or download the STPA, STRIDE, or Performance & Conflict report without a network connection.

Use a current Chromium, Firefox, or Safari browser in a secure context (HTTPS or localhost). If persistent workspace storage is blocked, WebSTPA disables editing instead of storing work temporarily.

## Develop and test

Node.js 22.17 or later is required.

```sh
npm ci
npm run dev
npm run check
npm run test:unit
```

Build and test the same static subpath used by GitHub Pages:

```sh
BASE_PATH=/webstpa npm run build
npx playwright install --with-deps chromium firefox webkit
BASE_PATH=/webstpa npm run test:e2e
```

Without `BASE_PATH`, the build and preview serve from the root. The GitHub Actions workflow tests the static bundle and publishes it to GitHub Pages on pushes to `main`; the repository's Pages source must be set to GitHub Actions.

The SQLite schema is in `src/lib/db/migrations/`. The desktop snapshot is preserved under the `v3.0.1-legacy-desktop` tag. To regenerate the bundled examples from a separate checkout of that tag, run `python3 scripts/extract-legacy-examples.py /path/to/legacy/checkout`. The ventilator example uses the legacy **Ventilator – Breath** analysis; the tag preserves the separate energy model.

## Credits and license

WebSTPA is distributed under the [GNU General Public License v3.0](LICENSE). It is a rewrite of [AppSTPA](https://github.com/andrei-carniel/Onto_Analysis_Clean), developed by [Andrei Carniel](https://github.com/andrei-carniel) during his doctoral research at Instituto Tecnológico de Aeronáutica (ITA), supervised by Prof. Celso Massaki Hirata. The safety methodology follows Nancy G. Leveson and John P. Thomas's *STPA Handbook*. The examples and methodology images derive from AppSTPA.

Earlier releases: [AppSTPA with security](https://github.com/andrei-carniel/AppSTPA-with-security), [first AppSTPA release](https://github.com/andrei-carniel/AppSTPA), and [first-release source](https://github.com/andrei-carniel/AppSTPA-source_code).
