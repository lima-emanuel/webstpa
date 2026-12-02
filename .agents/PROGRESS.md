# Implementation progress

## 2026-12-02 — Legacy snapshot and reference fixtures

- Tagged the unmodified desktop snapshot (`8650451`) as `v3.0.1-legacy-desktop`.
- Added `scripts/extract-legacy-examples.py`, four normalized projects in `static/examples/`, and nine original methodology images in `static/help/`.
- Verified all four fixtures with the strict portable schema and a row-for-row SQLite WASM round-trip. The original snapshot contains two ventilator projects; the gallery uses the Breath analysis and the tag preserves both.
- Next: finish the web application cutover and run production-bundle browser checks.
