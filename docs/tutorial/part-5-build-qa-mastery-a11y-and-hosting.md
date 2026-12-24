# Part 5 — Build, QA, Local Mastery, A11y & Static Hosting

**Series:** building the Probability Portal.
**Structure:** Objective → Architecture → Implementation → Common Pitfall → Reader Exercise.
**Requires:** Parts 1–4 — scaffold, schemas/rigor/math, labs, content/assets.

---

## Objective

Everything before this part made the site *correct*; this part makes it
*shippable and provable*. By the end you can

1. **Run the deterministic build** — validation, content hashing, manifest
   injection, pre-rendered worksheets, budget enforcement — and demonstrate
   byte-identical output across runs.
2. **Operate the 58-check verification suite** (Deliverable C) and know which
   checks are automated versus manual-only gates.
3. **Ship the local-only mastery tracker** with export/import/reset that is
   schema-validated and merge-safe, and audit its storage footprint.
4. **Deploy `dist/`** to Cloudflare Pages, Netlify, GitHub Pages, or nginx
   with a cache-invalidation story you can explain in one paragraph.

## Architecture

### The build pipeline: seven steps, zero dependencies

`build.mjs` (352 lines, Node stdlib only) is the single entry point:

1. **Validate.** Every schema is checked for unsupported keywords
   (`schemaKeywordsSupported` — an unknown keyword fails the build, per Part
   2), then `content/math-config.json`, all six `content/phase-0N.json`, and
   all six banks are validated. Cross-reference checks follow: every
   `labId`/`trapId`/`storyId` a block references must exist, every image
   `src` must exist on disk, every lab `codePath` must point at a real file,
   every phase must declare ≥ 1 reasoning trap.
2. **Hash-copy.** Every file under `css/ js/ content/ assets/` is copied to
   `dist/` under a content-hash name: `name.<sha256[:10]>.ext`. The manifest
   records `{original → {hashed, sha256, bytes}}` for all of them.
3. **Bank CSVs.** `dist/bank/phase-0N-problems.csv` with the documented
   10-column contract.
4. **Manifest assembly.** `manifest.json` gets the build metadata, phase
   summaries (topic/lab/trap counts, bank sizes, prereqs — this is what
   `index.html` renders its cards from), the Pyodide pin, the math config,
   the budgets, and the file table. `buildId` is the sha256 (first 12 hex) of
   the *content files'* hash map — content-derived, so identical content is
   the same build.
5. **HTML rewrite + injection.** Each `site/*.html` is copied to `dist/`,
   every original-path reference is rewritten to its hashed name (pairs
   sorted longest-first so `content/phase-01.json` cannot clobber
   `content/phase-0N.json` prefixes), and `<!--PP_MANIFEST-->` is replaced
   with `window.PP_MANIFEST = {…}` — the pages make **zero** requests to
   learn their own manifest. A page without the injection point fails the
   build.
6. **Pre-rendered worksheets.** Per phase: a print HTML (seed `20260101`,
   8 problems, answer key on its own page via `print.css`) and a
   `pp.worksheet.v1` JSON companion, both hashed into the manifest.
7. **Budget gate.** Core JS ≤ 180,000 B total; each phase content ≤ 120,000
   B; assets ≤ 4 MB. Breaching any ceiling is a *build failure*, not a
   warning — budgets you can override in CI are budgets you do not have.

**Determinism** is enforced at three points: the build timestamp is
`SOURCE_DATE_EPOCH` (env) or the fixed default `2026-01-01T00:00:00Z`; the
manifest is written with `canonical()` (2-space JSON, keys sorted
recursively); and no step reads wall-clock time. Two runs on one tree are
byte-identical (`diff -r` proves it), which makes the artifact diffable in
review and cacheable in deployment.

### The verification suite: 57 checks, sections A–G

`verify.mjs` grades the whole contract and exits non-zero on any failure:

| Section | Checks | What it proves |
|---|---|---|
| meta | 1 | all six schemas use only validator-supported keywords |
| **A** static audit | 5 | no mirror artifacts/placeholder markers in source; dist exists; exactly one `index.html` in dist; no artifacts in dist; core runners clean |
| **B** budgets | 9 | core JS, per-phase content ×6, assets — measured from the manifest against ceilings |
| **C** offline/fallback | 13 | Pyodide pinned + version-in-URL + SRI + bounded timeout; Worker + main-thread paths; timeouts on both; actionable fallback strings; lazy loading; per-lab pinned outputs (17) |
| **D** mastery | 8 | behavioral test: record → summary → export validates against schema → reset → re-import merges → unknown schemas rejected; key namespacing documented |
| **E** keyboard/ARIA | 10 | skip link; radiogroup with roving tabindex; arrow/Home/End; `aria-pressed` theme; `aria-live` lab output and self-check feedback; `:focus-visible`; reduced motion; dismissible warn-only prereq notice; scrollable tables |
| **F** math/simulation | 4 | all 17 lab smoke tests pass; three pinned invariants (Bayes PPV 0.268657 ± 0.002; convolution tail 0.097095 ± 0.001; seed-bug SD = 0 buggy / > 0.05 fixed) |
| **G** build integrity | 7 | every manifest entry matches dist on disk (sha256); hashed refs resolve; worksheet JSONs valid + answer keys paginate; CSV header exact; buildId content-derived; timestamp fixed; KaTeX pinned with SRI |

The D-section behavioral test is the pattern worth stealing: `loadUmd()`
loads `js/mastery.js` into Node with `window`/`localStorage`/`document`
shims, then *drives the real module* — record visits, export, wipe, import —
so the test exercises the shipped code, not a reimplementation of it.
`node verify.mjs --quick` skips F (the Python smoke) for fast loops.

### Local-only mastery: schema, merge semantics, footprint

`js/mastery.js` stores everything under `localStorage["pp:mastery:v1"]`
(preferences under `pp:prefs:v1`) — no cookies, no network calls, ever. The
shape is the documented `masteryState` schema: per phase `p1…p6`, `visited`
+ `lastSeen`, per topic `{visited, selfCheck:{attempts, correct}}`, per lab
`{completed, runs}`. Three contract details matter:

- **Normalize before trust.** `normalize(raw)` repairs any partial/corrupt
  object into a valid structure (unknown phases dropped, counters
  clamped to non-negative integers) — a hostile or truncated localStorage
  value degrades to "start clean", never a crashed page.
- **Merge, don't overwrite.** Import merges: `visited = dst OR src`,
  counters `= max(dst, src)`, `lastSeen = max` — so importing an older
  export after newer browsing loses nothing. Import rejects anything whose
  envelope `schema` is not `pp.mastery.v1` before touching state (verify D7).
- **Export is re-importable by construction.** `exportJSON()` emits
  `{schema: "pp.mastery.v1", exportedAt, data}` — the exact envelope the
  schema validates and D3 checks; the UI downloads it as
  `pp-mastery-export-v1.json` via a Blob URL (no network).

The tracker emits `pp:mastery-changed` on every write; `index.html`'s
progress strip and `learn.html`'s visited-dots subscribe to the event rather
than polling.

### Accessibility: the automated floor and the manual gates

E1–E10 encode the automatable floor. The five manual gates live in
`VERIFY.md` because no static check can honestly grade them: **M1** screen
reader pass (NVDA/VoiceOver — rigor changes, lab progress, self-check
feedback announced), **M2/M3** paper print drills, **M4** 375 px phone
spot-check, **M5** the CDN-blocked drill. The keyboard model to verify by
hand: Tab reaches skip-link → nav → rigor radios → theme → cards; the
radiogroup moves with ←/→/Home/End and applies on move; no trap; every
control fires on Enter/Space.

### Hosting: one artifact, four hosts

The deployable is `dist/` — hashed assets + three HTML entries +
`manifest.json` + pre-rendered `worksheets/` + `bank/` CSVs. `deploy/_headers`
states the cache policy (immutable one-year on the four hashed prefixes;
`max-age=300, must-revalidate` on the manifest; `max-age=0, must-revalidate`,
`nosniff`, strict referrer on HTML). Cloudflare Pages and Netlify read a
`_headers` file from the publish root, so the deploy step is
`npm run build && cp deploy/_headers dist/_headers`; GitHub Pages ignores
custom headers (defaults are correct, just less optimal); nginx/S3 owners
reproduce the same semantics natively. `deploy/hosting.md` is the full guide,
including the `file://` caveats (Chromium blocks `fetch()`; Firefox works;
pre-rendered worksheets always work) and the CDN-once-per-browser note.

## Implementation

### Step 1 — the release loop

```bash
npm run build && npm run smoke && npm run verify
npm run build && cp -r dist /tmp/d1 && npm run build && diff -r /tmp/d1 dist && rm -rf /tmp/d1
```

The second line is the determinism drill — if `diff` is ever non-empty, a
wall-clock or set-ordering leak crept into the build; fix the source (sorted
keys, fixed epochs), never normalize after the fact.

### Step 2 — deploy

```bash
npm run build && cp deploy/_headers dist/_headers
# Cloudflare Pages / Netlify: publish dist/ (or wire the cp into CI)
npm run serve                 # local proof: http://localhost:8765
```

Post-deploy spot checks: view-source shows `window.PP_MANIFEST` inline with
`buildId`; `curl -sI https://<host>/manifest.json` shows the short-TTL
header; a lab run on the deployed host succeeds (first click downloads
Pyodide v0.29.5 once, then it is cached).

### Step 3 — the mastery audit trail

In DevTools → Application → Local Storage, confirm **only** `pp:mastery:v1`
and `pp:prefs:v1` exist. Export → note the envelope's `schema` field → Reset
(confirm dialog) → Import the same file → progress bar and counters return.
This is manual drill D from `VERIFY.md`; the automated twin runs on every
`npm run verify`.

## Common Pitfall

**Pitfall 1 — budgets enforced as warnings.** A CI log line saying "assets
over budget ⚠" is ignored within a week. `build.mjs` calls `fail()` — a
budget breach exits non-zero and produces no dist. Keep that property when
you add ceilings.

**Pitfall 2 — manifest drift between page and file.** The manifest is
injected *and* served as `/manifest.json`; if you regenerate one without the
other (hand-editing dist, post-processing HTML at the edge), the hashes the
page resolves no longer exist on disk. Verify G1/G2 catch both shapes; the
operational rule is simpler: `dist/` is build output only — never
hand-edited, never post-processed.

**Pitfall 3 — merging imports by overwrite.** The naive import replaces
state, so importing an old export silently deletes a week of progress. The
merge semantics (OR for booleans, max for counters) are the whole point of
the envelope; if you change them, change the schema description and the D
checks together.

**Pitfall 4 — ARIA theater.** `role="status"` on an element that the runner
writes to via `textContent` works; on an element re-created per message it
silently stops announcing. The runner logs into one persistent output node
for exactly this reason — keep it that way when restyling.

**Pitfall 5 — hosting the source tree.** The source tree's `site/*.html`
references unhashed paths and contains no manifest; deployed as-is, it 404s
its content JSON and every lab fallback fires at once. The deploy guide's
first sentence exists because this mistake is universal: publish `dist/`,
not the repo.

**Pitfall 6 — "the CDN was up when I shipped".** Every failure path in the
runner degrades deliberately (Part 3), but only a real block proves it.
M5 is a gate, not a suggestion — run the offline drill against the deployed
host at least once.

## Reader Exercise

**Goal:** run the complete release loop and every manual gate once.

1. **Deterministic build:**

   ```bash
   npm run build && cp -r dist /tmp/d1 && npm run build && diff -r /tmp/d1 dist && rm -rf /tmp/d1 && echo BYTE-IDENTICAL
   ```

   **Pass:** `BYTE-IDENTICAL` printed; `npm run verify` G5/G6 green.

2. **Budget gate bites:**

   ```bash
   sed -i 's/coreJsMaxBytes: 180000/coreJsMaxBytes: 1000/' build.mjs && node build.mjs; sed -i 's/coreJsMaxBytes: 1000/coreJsMaxBytes: 180000/' build.mjs && node build.mjs && echo RESTORED
   ```

   **Pass:** the first build exits non-zero with `core JS over budget`; the
   second is green and prints `RESTORED`.

3. **Mastery roundtrip in the UI.** Visit a phase, run a lab, answer one
   self-check; **Export progress (JSON)**; **Reset**; **Import** the file.
   **Pass:** the progress strip and visited dots return exactly; DevTools →
   Local Storage shows only `pp:mastery:v1` and `pp:prefs:v1`; the export's
   `schema` field is `pp.mastery.v1`.

4. **Keyboard-only pass (M1-lite).** Unplug the mouse: Tab through
   `index.html`, operate the rigor radiogroup with arrows, toggle the theme
   with Enter. **Pass:** visible focus ring at every stop, mode applies and
   persists across reload, no keyboard trap.

5. **The full gate:**

   ```bash
   npm run verify
   ```

   **Pass:** `58/58 checks passed — all green`. Deploy `dist/` to any host
   from `deploy/hosting.md` and re-run the M5 offline drill against the live
   URL to finish the series.

*End of the five-part series. The repository you now understand — and can
extend, audit, and host — is the complete Deliverable A; the suite that
graded you is Deliverable C.*
