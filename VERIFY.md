# VERIFY — Probability Portal verification checklist

Every automated check is runnable and states its pass condition. Run:

```bash
npm run build      # regenerate dist/ (deterministic)
npm run smoke      # lab math/simulation smoke tests (Python + numpy)
npm run verify     # Deliverable C: all automated checks below
```

`npm run verify` prints `PASS`/`FAIL` per check and exits non-zero on any
failure. The checks it implements map to sections A–G here.

---

## A. Static artifact audit

| # | Check | Command | Pass condition |
|---|---|---|---|
| A1 | No mirror artifacts or placeholder markers in the source tree | `npm run verify` (section A) | No file matches `hts-cache`, `*.whtt`, `hts-log.txt`, `cdn-cgi`, `${base}`, HTTrack banners, or word-boundary `TODO` / `FIXME` / "not implemented". Exception, by design: `docs/tutorial/*.md` (the Part 1 audit narrative) may *name* the audited artifacts in prose to document their remediation — those files are still path-scanned and placeholder-scanned, and the shipped tree may not contain any artifact name |
| A2 | dist/ exists | `npm run build` | build exits 0 |
| A3 | Exactly one `index.html` in dist (no duplicate root wrappers) | `npm run verify` (A3) | single match for `(^|/)index\.html$` under dist/ |
| A4 | No mirror artifacts inside dist | `grep -rniE 'hts-cache\|cdn-cgi\|\$\{base\}' dist/` | grep finds nothing |
| A5 | No placeholders in core runners/build scripts | `grep -rniE '\btodo\b\|not implemented' build.mjs validator.mjs scripts/` | nothing (verify.mjs is the auditor and exempt from its own self-scan) |

## B. Bundle budget

Ceilings are stated once, in `build.mjs` (`BUDGETS`) and mirrored into
`dist/manifest.json.budgets`; `npm run verify` enforces them.

| # | Budget | Ceiling | Measurement |
|---|---|---|---|
| B1 | Core JS total (all `js/*.js`) | 180,000 bytes | `node verify.mjs` (B1) or `du -cb js/*.js \| tail -1` |
| B3 | Per-phase content JSON | 120,000 bytes each | `node verify.mjs` (B3) |
| B4 | All assets | 4.0 MB | `node verify.mjs` (B4) |

Current build: 80,578 B core JS · 24–31 KB per phase · 0.83 MB assets — all within budget.

## C. Offline / fallback contract

Automated contract checks (C1–C14 in `npm run verify`): pinned Pyodide
version in the manifest, version embedded in the CDN URL (cache-safe
upgrade), SRI recorded, bounded timeout, Worker + main-thread paths, retry
button, actionable fallback text, lazy loading, per-lab pinned expected
outputs (17 labs).

**Manual offline drill (the only way to truly block the CDN):**

1. Serve the built site: `npm run serve` → http://localhost:8765.
2. Open DevTools → Network → set throttling to **Offline**, or block
   `cdn.jsdelivr.net` in the browser's request blocker.
3. Open `learn.html?phase=1`, press **Run lab**.
4. Pass condition: within 15 s a warning panel appears — "Runtime
   unavailable" with the cause, a **Retry loading the runtime** button, the
   full lab code under "View lab code", and the pinned expected output. No
   spinner, no silent failure. Restore the network and click Retry: the lab
   runs and the output area streams the seeded results.
5. Repeat on `learn.html?phase=6` for the seed-discipline lab.

**Worker timeout drill:** in `js/labrunner.js` temporarily set
`manifest.loadTimeoutMs` to `1` (or block the worker via a Content-Security-
Policy header `worker-src 'none'` in `deploy/_headers`), reload, run a lab.
Pass condition: the runner falls back to the main-thread path, and if that is
also blocked, degrades to the same fallback panel.

## D. localStorage / export checks

Automated behaviorally (D1–D8 in `npm run verify`): the mastery module is
loaded in a sandboxed runtime and driven through record → export → schema
validation → reset → re-import → merge, plus rejection of unknown schema
names. Pass condition: all D checks pass.

Manual drill: open the site, visit topics, run a lab, answer a self-check,
then **Export progress (JSON)** → clear localStorage (or press **Reset**) →
**Import** the file. Pass condition: the progress bar, visited dots, and
counters return exactly; the export validates against
`schemas/masteryState.schema.json`. Confirm in DevTools → Application →
Local Storage that only `pp:mastery:v1` and `pp:prefs:v1` exist — no cookies,
no network calls to anything but the two pinned CDNs (Pyodide, KaTeX) on
first lab/math use.

## E. Keyboard / ARIA checks

Automated (E1–E10): skip links, radiogroup semantics with roving tabindex,
arrow/Home/End handling, `aria-pressed` theme toggle, `aria-live` lab output
and self-check feedback, `:focus-visible` styles, reduced-motion support,
dismissible warn-only prereq notices, horizontally scrollable tables.

Manual drill (keyboard only, no mouse):
1. Tab through `index.html`: order is skip-link → brand → nav → rigor
   radios → theme → phase cards. Pass: visible focus ring on every stop.
2. On the rigor radiogroup: ←/→/Home/End move and apply the mode; the page
   re-filters instantly and the choice survives reload (persisted).
3. On `learn.html`: arrow through phases via the select; Tab reaches every
   **Run lab** and **Check** button; activating **Run lab** announces progress
   in the live region (test with a screen reader if available — NVDA/VoiceOver
   pass is a manual-only gate).
4. Pass condition: no keyboard trap; every control operable with Enter/Space.

## F. Math / simulation smoke tests

`npm run smoke` runs every lab in `content/labs/` and compares its `result`
dict to `content/labs/expected-outputs.json` within tolerance (numeric:
relative 2e-3 or absolute 1e-4; booleans/strings exact). Pass condition:
`ALL PASS: 17/17 labs within tolerance`, plus the three spot invariants in
`npm run verify` (F2–F4):

- F2: Bayes PPV exact value = 0.268657 ± 0.002 (prevalence 2%, sens 0.90, spec 0.95).
- F3: two-exponential convolution tail P(S > 3) = 0.097095 ± 0.001.
- F4: seed-bug lab's same-seed loop yields across-replication SD = 0 exactly, and the spawned fix yields SD > 0.05.

All labs use `numpy.random.default_rng(<fixed seed>)` (PCG64 — stream-stable
across numpy releases), so reruns are byte-identical; tolerances guard only
float formatting.

## G. Build integrity

Automated (G1–G7): every manifest entry matches dist on disk (sha256), every
hashed reference in the built HTML resolves, pre-rendered worksheets carry a
valid `worksheetExport` JSON companion and a print-paginated answer key, CSV
headers match the documented columns, buildId is content-derived, timestamp
is the fixed default or SOURCE_DATE_EPOCH, and KaTeX is pinned with SRI.

**Determinism drill:**

```bash
npm run build && cp -r dist /tmp/d1 && npm run build && diff -r /tmp/d1 dist && rm -rf /tmp/d1
```

Pass condition: `diff` reports no differences (byte-identical builds).

---

## Manual-only gates (cannot be automated here)

| # | Check | Pass condition |
|---|---|---|
| M1 | Screen-reader pass (NVDA or VoiceOver) on `learn.html` | rigor change, lab progress, and self-check feedback are announced; no unlabeled controls |
| M2 | Print `worksheets/phase-1-worksheet.html` on paper | problems paginate without splitting a work box; answer key starts on its own page; no header/nav chrome |
| M3 | Print `learn.html?phase=3` | blocks avoid page-break splits; lab panels hide their output areas |
| M4 | 375 px viewport spot check (phone) | no horizontal page scroll; sidebar stacks above content; tables scroll inside their container |
| M5 | CDN-blocked drill of §C performed on a real network tool | fallback panel appears within 15 s with retry + expected output |
