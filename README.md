# WebSTPA

WebSTPA is a local-first web app for **System-Theoretic Process Analysis (STPA)**, **STRIDE** threat modeling, and comparing safety, security, and business requirements across seven shared resources. It needs no account or application server. Projects are stored in the browser's Origin Private File System (OPFS).

## Use the workspace

- **Read the User Guide:** Open **Resources → User Guide** for step-by-step instructions, worked examples, and troubleshooting. Search or browse **Contents** while working. The guide follows the selected language and works offline. Collapse the left sidebar to keep only the icons. On narrow screens, close the full-width guide to return to your work; reopen it to resume reading.
- **Choose your language and theme:** Use the top-right controls to switch between **English** and **Português (BR)** or between light and dark. Initially, WebSTPA uses Brazilian Portuguese when your browser is set to Portuguese and English otherwise. It follows your system appearance until you choose a theme and remembers both selections in this browser. Switching languages does not translate text already saved in a project.
- **Create or open a project:** From Projects, create a project, open or drop a `.stpa` file, or load one of the four bundled examples.
- **Analyze:** Work through the four STPA steps, inspect traceability, map STRIDE data flows, and record business requirements and resource trade-offs.
- **Keep a portable copy:** Edits are saved to the browser automatically. Use **Save**, **Save As**, or **Ctrl/Cmd+S** to write a `.stpa` file containing one project, including its diagram layout and attachments. Chromium can remember a linked file and save to it in place; Firefox and Safari download a copy.
- **Back up the workspace:** **Workspace backup** downloads a SQLite file containing every project. Restoring it replaces all projects in the current workspace. Export a backup before clearing site data or moving to another browser profile or deployment.
- **Work offline:** After opening WebSTPA online, wait for **Offline ready** before disconnecting. You can install WebSTPA if your browser supports PWA installation. Only one tab can edit the workspace at a time; use **Take Over** to switch tabs.
- **Report:** Preview, print, or download the STPA, STRIDE, or Performance & Conflict report without a network connection.

Use a current Chromium, Firefox, or Safari browser in a secure context (HTTPS or localhost). If persistent workspace storage is blocked, WebSTPA disables editing instead of storing work temporarily.

## Develop and test

Use Node.js 22.17 or later. Install dependencies and open the URL printed by Vite:

```sh
npm ci
npm run dev
```

Run the type checks and unit tests:

```sh
npm run check
npm run test:unit
```

To test offline behavior and routing at the GitHub Pages subpath, build the production bundle and run Playwright against it:

```sh
BASE_PATH=/webstpa npm run build
npx playwright install --with-deps chromium firefox webkit
BASE_PATH=/webstpa npm run test:e2e
```

CI runs all three browsers on Ubuntu. Playwright serves `build/`; rebuild after changing the app. For a root deployment, omit `BASE_PATH` from both commands. To preview the subpath build manually, run `BASE_PATH=/webstpa npm run preview`.

### Maintain the User Guide

When a workflow changes, update both editions in `src/lib/guide/en.ts` and `pt-br.ts` using the labels shown in the app. Add topics to the shared outline in `types.ts` and related links in `catalog.ts`. Keep the same IDs in both languages. Test the procedures against a fresh project or a copy of the example, including the expected result and any destructive steps. Run the checks above to verify structure, search, localization, and browser behavior.

## Deploy

The [GitHub Pages workflow](.github/workflows/deploy.yml) checks and tests the app, then publishes `build/` on pushes to `main` or when run manually. It sets `BASE_PATH` to `/<repository-name>`. Set the repository's Pages source to **GitHub Actions**.

## Regenerate the bundled examples

From the current checkout, run the extractor with Python 3 and pass a separate checkout of the `v3.0.1-legacy-desktop` tag:

```sh
python3 scripts/extract-legacy-examples.py /path/to/legacy/checkout
```

The script rewrites the four `.stpa` files in `static/examples/`. The Medical Ventilator example uses the legacy **Ventilator – Breath** analysis; the tag also preserves the separate energy model. Run `npm run test:unit` to verify that the examples validate and round-trip through SQLite.

## Credits and license

WebSTPA is distributed under the [GNU General Public License v3.0](LICENSE). It is a rewrite of [AppSTPA](https://github.com/andrei-carniel/Onto_Analysis_Clean), developed by [Andrei Carniel](https://github.com/andrei-carniel) during his doctoral research at Instituto Tecnológico de Aeronáutica (ITA), supervised by Prof. Celso Massaki Hirata. The safety methodology follows Nancy G. Leveson and John P. Thomas's *STPA Handbook*. The examples and methodology images derive from AppSTPA.

Earlier releases: [AppSTPA with security](https://github.com/andrei-carniel/AppSTPA-with-security), [first AppSTPA release](https://github.com/andrei-carniel/AppSTPA), and [first-release source](https://github.com/andrei-carniel/AppSTPA-source_code).
