# Clear Zone

Study game for 52 board exam antibiotics. For exam study only. Not for patient care.

- `data/content.json`: every drug, use, side effect, case and source. Edit facts here only.
  `covers` and `gaps` are tested. `variable` is shown but never tested.
  `reviewedBy` and `reviewedOn` are empty until a clinician signs off each drug and case.
- `js/engine.js`: question rules, scoring, mastery. No interface code.
- `node tools/build.js`: writes `dist/site` (host anywhere, works offline after one visit) and `dist/clear-zone.html` (one file, opens by double click).
- `node tests/engine.test.js`: 12 checks, including 10,000 generated questions judged by a separate reader of the data.
- `node tests/browser.test.js`: phone to desktop layout, keyboard play, saving, offline. Needs Playwright. Set `AXE` to a copy of `axe.min.js` to add the accessibility scan.
- To host on GitHub Pages: Settings, Pages, deploy from branch `main`, folder `/ (root)`. No build step needed. Raise the number in `sw.js` whenever a file changes.

Not yet reviewed by a clinician. Fonts: Archivo and Atkinson Hyperlegible Next, SIL Open Font License (see `fonts/`).
