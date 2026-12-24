# Part 4 — Singapore Case Studies, Worksheets & Graphics

**Series:** building the Probability Portal.
**Structure:** Objective → Architecture → Implementation → Common Pitfall → Reader Exercise.
**Requires:** [Part 2](part-2-schemas-rigor-modes-and-math.md) — the schema layer; [Part 3](part-3-pyodide-labs-and-trap-widgets.md) — the lab contract.

---

## Objective

Content is the product; Parts 2–3 built the machinery that keeps it honest.
This part covers the three authoring systems that produce it: case studies
set in Singapore working-adult life, printable worksheets generated from
seeded problem banks, and every visual asset generated as code. By the end
you can

1. **Author a case study that cannot overclaim**: the schema's `marking`
   const and `tone` const make "illustrative modeling parameter" and
   "understated" structural properties, not style-guide hopes.
2. **Generate deterministic print worksheets** from a validated problem bank
   — identical `(phase, seed, count)` inputs produce identical sheets, with
   the answer key on its own printed page — at build time *and* at runtime.
3. **Produce byte-stable SVG/PNG assets from a script**: hero, phase cards,
   marks, OpenGraph cards, and the six diagrams — palette-shared with
   `tokens.css`, reproducible to the byte.

## Architecture

### Case studies: five themes, one marking rule

The build brief names five Singapore themes. Each phase carries at least one
story (8 across the six phases, every theme used):

| Theme | Phase | Story |
|---|---|---|
| `clinic.screening` | 1 | *A screening letter arrives* — the base-rate setting for the PPV trap |
| `skillsfuture.upskilling` | 2 | *Retaking a certification module* — Geometric/Negative-Binomial pass timing |
| `service.counter` | 2 | *The service counter's quiet morning* — Poisson arrivals between walk-ins |
| `transit.headway` | 3 | *The 10-minute headway that costs you 5.6 minutes* — the inspection paradox |
| `port.logistics` | 4 | *Door-to-door: adding the legs of a lead time* — convolution of stage durations |
| `transit.headway` | 5 | *A month of headways: the average settles, the tails do not* — LLN vs CLT tails |
| `clinic.screening` | 6 | *The dashboard that learns each month* — sequential Bayesian updating |

Every number attached to a public system lives in the story's `parameters[]`
array, where the schema demands `marking` fixed by `const` to
`"illustrative modeling parameter"` — the UI's parameter table
(`paramsTable` in `js/render.js`) renders a visible warning chip per row, and
the `tone` field is `const: "understated"`. The discipline is mature and
boring on purpose: no policy advice, no implied live data, no claims about
actual agencies. A story whose author "forgot" the marking does not build.

The five themes are an enum in `topics.schema.json`, so a sixth theme is a
schema change first — which is exactly where that decision belongs.

### Problem banks: one JSON, three consumers

`content/bank/phase-0N.problems.json` validates against
`schemas/exams.schema.json`: problems carry `id`, `type` (multiple-choice /
numeric), `difficulty`, `tags`, `illustrative` (whether the stem uses
marked parameters), `stem`, optional `choices`, `answer`, and `solution` (a
worked solution — not just the letter). Three consumers, one schema:

1. **The build** pre-renders `dist/worksheets/phase-0N-worksheet.html` plus a
   `pp.worksheet.v1` JSON companion, and emits `dist/bank/phase-0N-problems.csv`.
2. **The runtime page** (`worksheets.html`) lets a reader pick phase, seed,
   and count, then render/print/export.
3. **CSV export** (build-time file and runtime Blob download) uses one shared
   column contract — `id, phase, type, difficulty, tags, illustrative, stem,
   choices, answer, solution` — with `|`-joined multi-value cells and RFC-style
   quote-escaping (asserted by verify G4).

Selection is **deterministic**: `mulberry32(seed)` drives a Fisher–Yates
shuffle of the bank's problems; the first `count` are used. `mulberry32` is a
32-bit PRNG chosen because its output is identical in JS on every platform —
the same guarantee `numpy.random.default_rng` gives the labs. The build uses
seed `20260101`, count 8; the runtime page defaults to the same, and the
worksheet JSON export records `(phase, seed, problemIds)` so any sheet is
reproducible from its export.

### Worksheets: print as a first-class medium

`css/print.css` strips navigation and chrome (`@media print`), paginates
problems without splitting a work box, and forces `.answer-key` to
`break-before: page` — the key starts on its own sheet, matching the
worksheets concept preserved from the mirror. Each rendered problem carries a
`Name/Date` header and an empty work box (`ws-problem__work`); math in stems
goes through the same `mdmath` seam as everything else (build-time pages show
TeX source by design — no CDN dependency on paper — while the runtime page
renders with KaTeX before printing).

### Graphics: assets are code, palette-shared

`scripts/gen_assets.py` (538 lines, stdlib + numpy + cairosvg) generates every
asset; re-running is byte-identical because floats are formatted with fixed
precision (`f(v)`) and the only randomness (CLT animation frames) draws from a
fixed seed:

| Asset | Spec |
|---|---|
| `assets/hero/hero-{light,dark}.{svg,png}` | 16:9, 1920×1080, both themes |
| `assets/marks/site.svg`, `marks/phase-0N.svg` | square marks, SVG only |
| `assets/cards/phase-0N.{svg,png}` | 6 × 4:3 cards, 1200×900 |
| `assets/og/og-site.png`, `og/og-phase-0N.png` | 7 OpenGraph cards, 1200×630 |
| `assets/diagrams/bayes-tree.svg` | labeled Bayes tree, theme-aware |
| `assets/diagrams/{pmf,pdf,mgf}-cluster.svg` | one comparison cluster per family type |
| `assets/diagrams/markov-graph.svg` | Phase 6 transition graph |
| `assets/diagrams/clt-convergence.svg` | animated SMIL, fixed-seed frames |

The palette constants mirror `css/tokens.css` (a comment in the generator says
so; the diagrams ship `light` styling with a dark-variant hook). Editorial
rules carried over from the mirror's typography study: serif for narrative
labels, sans for chrome, monospace for numbers — no mascots, no clip-art,
mature flat geometry with the portal's two accents (`#0b6b63` teal,
`#b45309` amber in light theme).

## Implementation

### Step 1 — author a story against the schema

Minimal working example (from `story-p1-clinic-screening`, abridged):

```json
{
  "id": "story-p1-clinic-screening",
  "title": "A screening letter arrives",
  "theme": "clinic.screening",
  "setting": "A large clinic runs a screening programme for a working-adult cohort.",
  "narrative": "The letter says the test is **90% accurate**. Your posterior says otherwise…",
  "parameters": [
    { "name": "Prevalence in cohort", "value": 0.02, "unit": "share",
      "marking": "illustrative modeling parameter" },
    { "name": "Sensitivity", "value": 0.90, "unit": "probability",
      "marking": "illustrative modeling parameter" }
  ],
  "linkedTopics": ["p1-conditional-bayes"],
  "linkedLabs": ["lab-p1-bayes-clinic"],
  "linkedProblems": ["p1-q03"],
  "tone": "understated"
}
```

Author the numbers so they are *self-consistent with the labs and problems*
that reference them: the clinic parameters here are the same `PREV, SENS,
SPEC = 0.02, 0.90, 0.95` that `lab-p1-bayes-clinic.py` simulates and problem
`p1-q03` re-derives. One scenario, one set of numbers, three views — that is
what makes the case study feel authored rather than pasted.

### Step 2 — wire a bank end-to-end

```bash
node build.mjs                                    # validates bank + emits CSV/worksheet
head -1 dist/bank/phase-01-problems.csv           # the 10 documented columns
python3 -c "import json;b=json.load(open('content/bank/phase-01.problems.json'));print(len(b['problems']))"
```

Then in the UI: `worksheets.html`, phase 1, seed `20260101`, count 8 →
**Generate** → the preview matches `dist/worksheets/phase-01-worksheet.html`
problem-for-problem (same PRNG, same inputs). Print preview (`Ctrl/Cmd-P`)
should show the answer key starting on a fresh page.

### Step 3 — regenerate assets and prove stability

```bash
npm run assets                    # python3 scripts/gen_assets.py
python3 scripts/gen_assets.py && git diff --stat -- assets/
```

**Pass:** the second run changes nothing (`git diff` empty). Add a new
diagram by appending a function that builds an SVG string via the shared
`svg(w, h, body)` helper and `write(path, content)` — and, if it needs a
raster twin, the `png()` helper (cairosvg). Keep all geometry in code
parameters; hand-edited SVGs are the fastest way to lose byte-stability.

## Common Pitfall

**Pitfall 1 — parameters drifting between story, lab, and problems.** If the
story says prevalence 2% and a problem quietly uses 5%, the reader learns
mistrust. The convention here: change the number in all three places in the
same commit, and let `npm run smoke` catch lab-side drift (the pinned PPV
0.268657 is a fingerprint of exactly these parameters).

**Pitfall 2 — "illustrative" only in the UI.** Marking is enforced in the
*data* (`marking` const) so it survives re-renders, CSV exports, and JSON
downloads. Putting the disclaimer only in a CSS chip is one rebuild away
from disappearing. The CSV's `illustrative` column exists for the same
reason at the problem level.

**Pitfall 3 — time in "deterministic" output.** A `new Date()` in worksheet
or asset code breaks reproducibility. The build uses `SOURCE_DATE_EPOCH` or
the fixed default `2026-01-01T00:00:00Z`; the runtime worksheet stamps
`generatedAt` from the manifest timestamp (falling back to now only outside
the built site). If your output claims determinism, grep your own code for
`Date.now` before committing to it.

**Pitfall 4 — assets designed at one size.** An OG card cropped by a link
preview, or a hero PNG that mobile Safari downscales badly, is a design bug
even when the file is "correct". The specs (1200×630 OG, 1920×1080 hero,
1200×900 cards) exist because consuming platforms crop to those ratios; the
content generator keeps title text inside safe margins for each.

**Pitfall 5 — worksheets that paginate badly.** A work box split across a
page break is useless on paper. `print.css` solves this with
`break-inside: avoid` on problem boxes and `break-before: page` on the
answer key; if you add a new block type, give it the same rules *before*
testing in the browser, not after the paper drill (manual gate M2).

## Reader Exercise

**Goal:** exercise all three authoring systems with verifiable outputs.

1. **Byte-stable assets:**

   ```bash
   npm run assets && cp -r assets /tmp/a1 && npm run assets && diff -r /tmp/a1 assets && rm -rf /tmp/a1
   ```

   **Pass:** `diff` reports no differences.

2. **Asset specs on disk:**

   ```bash
   python3 -c "from PIL import Image; [print(p, Image.open(p).size) for p in ['assets/og/og-site.png','assets/hero/hero-light.png','assets/cards/phase-03.png']]"
   ```

   **Pass:** sizes are exactly `(1200, 630)`, `(1920, 1080)`, `(1200, 900)`.

3. **Deterministic worksheets, twice:**

   ```bash
   node build.mjs && cp dist/worksheets/phase-01-worksheet.html /tmp/w1.html && node build.mjs && diff /tmp/w1.html dist/worksheets/phase-01-worksheet.html && echo SAME
   ```

   **Pass:** `SAME` — and the HTML's meta line reads
   `seed 20260101 · 8 problems · deterministic (mulberry32)`.

4. **CSV contract:**

   ```bash
   head -1 dist/bank/phase-01-problems.csv
   ```

   **Pass:** exactly
   `id,phase,type,difficulty,tags,illustrative,stem,choices,answer,solution`
   (verify G4 checks the same thing).

5. **The marking rule is structural.** In `content/phase-01.json`, change one
   `marking` value in a story parameter to `"verified live data"`, run
   `node build.mjs`. **Pass:** the build fails with a const-violation error
   from the topics schema. Revert it; `npm run verify` → `58/58`.

When all pass, continue to [Part 5 — Build, QA, Local Mastery, A11y & Static Hosting](part-5-build-qa-mastery-a11y-and-hosting.md).
