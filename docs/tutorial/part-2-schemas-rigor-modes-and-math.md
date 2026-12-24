# Part 2 — Schemas, Rigor Modes & Math

**Series:** building the Probability Portal.
**Structure:** Objective → Architecture → Implementation → Common Pitfall → Reader Exercise.
**Requires:** [Part 1](part-1-mirror-audit-and-clean-scaffold.md) — the clean scaffold.

---

## Objective

The portal's most fragile risk is not code, it is *content drift*: six phases
of mathematics, three rigor depths, and a promise that switching depth never
duplicates or hides a proof inconsistently. By the end of this part you can

1. **Design six explicit JSON Schemas** — `story`, `topics`, `exams`,
   `masteryState`, `worksheetExport`, `mathRenderConfig` — that make every
   content decision machine-checked at build time, with no empty fields and
   no validator hand-waving.
2. **Implement "author once, filter at render"**: each content block carries
   exactly one rigor rank; the renderer — not a second copy of the text —
   decides visibility in the Applied / Calculus / Measure-Theoretic modes.
3. **Render math honestly under failure**: pinned KaTeX with subresource
   integrity and a bounded timeout, degrading to readable TeX source when the
   CDN is blocked — never silently mangled.

## Architecture

### The validator is the contract's teeth

`schemas/` holds six JSON Schema (draft 2020-12 dialect) documents, but there
is no `ajv` dependency. `validator.mjs` implements exactly the keyword subset
the schemas use — `type` (including type arrays), `enum`, `const`,
`required`, `properties`, `additionalProperties: false`, `items`,
`minItems`/`maxItems`, `minimum`/`maximum`, `minLength`/`maxLength`,
`pattern`, `patternProperties`, `allOf`, `if`/`then`, and local `#/definitions/…`
`$ref`. Two deliberate design decisions:

- **Unknown keywords are fatal.** If a schema starts using `dependencies` or
  `oneOf`, `schemaKeywordsSupported()` flags it and the build refuses to run,
  rather than silently ignoring a rule. A validator that shrugs is worse than
  none.
- **Only local refs resolve.** Any `http://…` `$ref` throws, so a schema can
  never quietly depend on the network at build time.

The subset is enough to express conditional requirements — the workhorse of
the content model — and small enough to review in one sitting (178 lines).

### The content model: one block, one rigor rank

`topics.schema.json` governs `content/phase-0N.json`. A phase requires
`id, number, title, subtitle, prereqs, prereqNote, estMinutes, summary,
topics, stories, traps, labs, bankRef` — `additionalProperties: false`, so a
typo'd field is a build failure, not dead data. Inside:

- **`prereqs`** is an enum array (`algebra.hs`, `series.basic`, `calc.single`,
  `calc.multi`, `mgf`, `linear.algebra`) — machine-readable badges the UI
  renders as chips and uses to *warn, never block*.
- **`topics[]`** each need ≥ 3 topics with ≥ 2 blocks; a **block** requires
  `kind` + `rigor`. Eleven kinds (`prose`, `definition`, `derivation`,
  `measure-note`, `example`, `story`, `selfcheck`, `lab`, `trap`, `formula`,
  `image`) with `if/then` rules: a `selfcheck` must have `question` +
  `answer`; a `lab` must have `labId`; an `image` needs `src` (pattern
  `^assets/`) and `alt`.
- **`rigor`** is `applied` (rank 1) | `calculus` (rank 2) | `measure` (rank
  3). Visibility rule, one comparison: mode *m* shows a block of rank *r*
  iff `r ≤ m`. Applied hides calculus *and* measure blocks; Calculus adds
  the derivations; Measure-Theoretic hides nothing and adds σ-algebras,
  Radon–Nikodym and convergence-mode notes. There is no per-mode text — that
  is the whole trick.
- **`traps[]`** enforce the Reasoning Trap Lab anatomy by schema: `name`,
  `scenario` (≥ 60 chars, explicit parameters), `parameters[]` (each with
  `marking` fixed by `const` to `"illustrative modeling parameter"`),
  `labId`, `derivation` (≥ 60 chars), and a `selfcheck` with revealed answer.
  Build-time cross-checks in `build.mjs` additionally require every phase to
  declare ≥ 1 trap and every referenced `labId`/`trapId`/`storyId` to exist.
- **`labs[]`** pin the simulation contract: `packages` (enum `["numpy"]` —
  the exact package set), `seedPolicy`, `sampleSize`, `estimator`,
  `observe` (≥ 30 chars), `codePath`, `expectedOutput` (≥ 30 chars). The
  schema *is* the requirements memo from the build brief, section by section.
- **`stories[]`** enforce the Singapore tone: `theme` enum (`transit.headway`,
  `port.logistics`, `clinic.screening`, `service.counter`,
  `skillsfuture.upskilling`), `parameters[]` with the same `marking` const,
  and `tone` fixed by `const` to `"understated"`. The marking rule is
  therefore unforgeable: a story whose numbers claim to be real will not
  validate.

### Rigor switching lives in the renderer

`js/rigor.js` holds `RANKS = { applied: 1, calculus: 2, measure: 3 }` and one
predicate `isVisible(blockRigor) → rank ≤ mode`. `js/render.js` stamps
`data-rigor="calculus"` (etc.) on every block wrapper while building the DOM;
`PP.rigor.applyTo()` then sets `hidden` + `aria-hidden` on everything not
visible. Switching modes never re-fetches or re-renders content — it toggles
attributes on an existing DOM. The switcher is a WAI-ARIA **radiogroup** with
roving tabindex (`radio.tabIndex = checked ? 0 : -1`), arrow/Home/End
keyboard movement, and click/space activation. Mode, theme, and dismissed
notices persist under `localStorage["pp:prefs:v1"]` as
`{theme, rigor, dismissed[]}` (dismissals capped at 20).

### Math: pinned engine, queued rendering, honest fallback

`content/math-config.json` (validated against `mathRenderConfig.schema.json`)
pins the engine: KaTeX **0.19.1** from jsDelivr, with `sha384` SRI hashes for
both `katex.min.js` and `katex.min.css`, a `loadTimeoutMs` of 12,000, and
`fallbackMode: "tex-source"`. The config object is mirrored verbatim into
`dist/manifest.json`, so the page reads one injected object and makes zero
extra requests to learn its own configuration.

Rendering is a queue, not an auto-render sweep:

1. `js/mdmath.js` — a UMD module shared by browser and Node — **splits** `$…$`
   and `$$…$$` out of markdown *before* markdown escaping, so TeX is never
   mangled by the HTML escaper.
2. `js/render.js` queues each fragment on `PP.math.queue(el, tex, display)`,
   attaching the TeX string to `data-tex` / `data-tex-display` attributes.
3. `js/mathrender.js` injects the KaTeX `<script>` + `<link>` once (with
   `integrity` + `crossorigin`), races the load against a 12 s timeout, and
   drains the queue — rendering with `katex.render(throwOnError: false)` and
   falling back per-element to styled TeX source (`.math-source`) on any
   failure. `maxRenderChars: 6000` short-circuits pathological expressions to
   source view instead of freezing the tab.

Because the queue drains on load *and* on failure, a blocked CDN yields
readable `$ P(A \mid B) $` source everywhere within 12 seconds — the content
is degraded, never broken or silent.

## Implementation

### Step 1 — write the schema before the content

Authoring order matters: write `schemas/topics.schema.json` first, then
author `content/phase-01.json` against it, and let the build validator
(http-free, dependency-free) grade you on every save:

```bash
node build.mjs        # fails with file:line context on the first bad block
```

Useful schema idioms for content contracts, straight from the shipped files:

```json
{ "kind": { "enum": ["prose", "definition", "derivation", "measure-note",
                     "example", "story", "selfcheck", "lab", "trap",
                     "formula", "image"] } }
{ "if": { "properties": { "kind": { "const": "selfcheck" } } },
  "then": { "required": ["question", "answer"] } }
{ "marking": { "const": "illustrative modeling parameter" } }
```

`if/then` gives per-kind required fields; `const` makes policy (marking,
tone) impossible to omit or reword.

### Step 2 — keep the math pipeline split at exactly one seam

`mdmath.js` exposes `splitMath(md)` and `mdToHtml(md, texWrap)`. The browser
passes a KaTeX placeholder wrapper; the build passes a `<code
class="math-source">` wrapper. Sharing the file (loaded in Node via a module
shim — see `loadMdMath()` in `build.mjs`) guarantees the pre-rendered
worksheets parse stems *identically* to the live page. If you ever need a
richer markdown feature, extend `mdmath.js`, not the callers — one seam, two
consumers.

### Step 3 — wire the switcher once, globally

`js/app.js` calls `PP.rigor.bindControls()` on every page; any element with
`data-rigor-switch` becomes a radiogroup and any `[data-rigor]` element is
filtered — including content rendered later, because `render.js` calls
`PP.rigor.applyTo(container)` after mounting a phase. The mode also fires a
`pp:rigor-changed` event so future widgets can react without coupling to the
switcher's internals.

## Common Pitfall

**Pitfall 1 — authoring per-mode duplicates.** The instinct under deadline is
to write `if (mode === 'applied') show(intuition) else show(proof)`. That is
how the mirror's tracks drifted. The rule here is structural: a block has one
`rigor` rank and one body of text; if Applied readers need gentler wording,
that is a separate `applied`-rank block *in addition to* the `calculus`
derivation — both authored once, both filtered. If you ever write two blocks
with identical `md`, the schema won't catch it, so review will have to; don't
get there.

**Pitfall 2 — hidden ≠ removed for assistive tech.** Setting `display:none`
via a class but leaving `aria-hidden` untouched (or vice versa) can leave
content reachable by screen readers. `applyTo()` sets both `hidden` and
`aria-hidden` together, and removes `aria-hidden` when un-hiding — copy that
pair, not just one.

**Pitfall 3 — trusting auto-render with raw HTML.** KaTeX's auto-render
extension scans the whole document and interacts badly with markdown-escaped
text (a stray `$` in prose becomes a math delimiter). The queue design
exists precisely to avoid that: math is extracted *before* markdown runs, and
only elements that explicitly carry TeX are rendered. If a dollar sign
disappears in a story, it was consumed by `splitMath` — escape it or reword.

**Pitfall 4 — schema keywords the validator doesn't know.** `format: "uri"`
*is* supported (ignored by design), but `oneOf`, `dependencies`, or remote
`$ref` will stop the build. That is intentional: a build-time validator that
silently ignores half a schema is worse than a small one. When you genuinely
need a new keyword, extend `validator.mjs` deliberately — the keyword set is
one constant, `SUPPORTED`, and the meta-check in `npm run verify` will tell
you if a schema reached for something unimplemented.

**Pitfall 5 — config drift between source and manifest.** `math-config.json`
is mirrored into `manifest.json` at build time. Editing the pin in one place
and not rebuilding leaves the page running the old pin. The rule: the source
file is truth, `npm run verify` G7 checks the manifest agrees, and a rebuild
is part of the edit.

## Reader Exercise

**Goal:** experience the validator as the content gate, then confirm the
rigor filter is attribute-only.

1. **Break the contract on purpose.** Append this block to the first topic in
   `content/phase-01.json` (inside its `blocks` array):

   ```json
   , { "kind": "prose", "rigor": "applied" }
   ```

   Run `node build.mjs`. **Pass:** the build fails with
   `content/phase-01.json invalid:` naming the missing required property
   `md` — then remove the block and confirm `node build.mjs` is green again.

2. **Prove mode switching re-filters without re-fetching.** Serve the built
   site (`npm run serve`), open `http://localhost:8765/learn.html?phase=1`,
   then in the console run:

   ```js
   document.querySelectorAll('[data-rigor]').length
   PP.rigor.setMode('measure')
   document.querySelectorAll('[data-rigor]:not([hidden])').length
   PP.rigor.setMode('applied')
   ```

   **Pass:** the measure-mode count is strictly larger than the applied-mode
   count; reload the page and the Applied choice persists (check
   `localStorage['pp:prefs:v1']`).

3. **Prove the math fallback is bounded and visible.** In DevTools → Network
   set throttling to **Offline**, reload `learn.html?phase=1`, and wait ~12 s.
   **Pass:** every display equation renders as styled TeX source
   (`$$ P(A \mid B) = \dots $$`) in `.math-source` blocks — readable, not
   blank, not a spinner. Restore the network and reload to get KaTeX back.

4. **Keep the suite green:**

   ```bash
   npm run verify
   ```

   **Pass:** `58/58 checks passed — all green`, including the schema
   meta-check (`all six schemas use only validator-supported keywords`).

When all four pass, continue to [Part 3 — Pyodide Labs & Trap Widgets](part-3-pyodide-labs-and-trap-widgets.md).
