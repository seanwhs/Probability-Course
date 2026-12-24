# Tutorial outline — building the Probability Portal

*Deliverable B: a five-part series that takes a competent adult developer from
an offline HTTrack mirror of *Better Computing* to the finished portal in this
repository. Every part follows the same fixed structure: **Objective →
Architecture → Implementation → Common Pitfall → Reader Exercise**, and every
part ends with a verifiable exercise — a command to run and the exact output
that counts as a pass.*

The parts cross-reference the repository: file paths are relative to
`probability-portal/`, and every claim about behavior is checked by
`npm run verify` (Deliverable C) unless marked as a manual-only gate.

| Part | Title | Repo focus | The verifiable skill you leave with |
|---|---|---|---|
| 1 | [Mirror audit & clean scaffold](part-1-mirror-audit-and-clean-scaffold.md) | repository layout, `package.json`, `css/tokens.css` | separate what to preserve from an offline mirror (navigation, typography, study modes, in-page labs) from what to remediate (crawler metadata, stub runtimes, monolithic JS), and prove the source tree is clean with `npm run verify` section A |
| 2 | [Schemas, rigor modes & math](part-2-schemas-rigor-modes-and-math.md) | `validator.mjs`, `schemas/`, `js/rigor.js`, `js/mathrender.js`, `js/mdmath.js` | author every content block exactly once with a rigor rank, validate it against an explicit schema at build time, and render math that degrades to readable TeX when the CDN is blocked |
| 3 | [Pyodide labs & trap widgets](part-3-pyodide-labs-and-trap-widgets.md) | `content/labs/`, `js/labrunner.js`, `js/labworker.js`, `js/trapwidgets.js`, `js/render.js` | write a deterministic lab contract (`run()` → `result`), lazily load a pinned Pyodide runtime through a worker with bounded timeouts, and degrade every failure path to an actionable fallback |
| 4 | [Singapore case studies, worksheets & graphics](part-4-singapore-case-studies-worksheets-and-graphics.md) | `content/phase-0N.json` stories, `content/bank/`, `js/worksheet.js`, `scripts/gen_assets.py` | author understated case studies with machine-readable *illustrative modeling parameter* markings, generate deterministic print worksheets from a seeded problem bank, and produce byte-stable SVG/PNG assets from code |
| 5 | [Build, QA, local mastery, a11y & static hosting](part-5-build-qa-mastery-a11y-and-hosting.md) | `build.mjs`, `verify.mjs`, `js/mastery.js`, `deploy/` | assemble the deterministic content-hashed build, enforce budgets, run the 58-check verification suite, wire the local-only mastery tracker with export/import, and ship `dist/` to a static host with a real cache-invalidation story |

## Reading order and dependencies

- **Parts 1 → 2 → 3 are sequential**: the scaffold (1) defines the directories
  the schemas (2) validate and the labs (3) are fetched from.
- **Part 4 is parallel-safe**: it touches content and assets, which the schemas
  from Part 2 already govern.
- **Part 5 integrates everything** and is the acceptance gate: it should be
  read last but its `npm run verify` habit can be adopted from Part 1 onward.

## What the series deliberately does not cover

- No backend, no authentication, no server-side rendering (Section 9
  non-goals of the build brief).
- No live data feeds: every Singapore-context number is an *illustrative
  modeling parameter*, authored in a `parameters` array and rendered with a
  visible chip (Part 4 explains the machinery).
- No math derivations as tutorial material — the mathematics lives in the
  portal content (`content/phase-0N.json`); the tutorials cover the
  engineering that delivers it.

## Verification habit used throughout

Every part closes with an exercise whose pass condition is a command output,
not a feeling. The suite that grades most of them:

```bash
npm run build     # deterministic build into dist/
npm run smoke     # 17 Python labs vs pinned outputs
npm run verify    # 57 checks, sections A–G, exits non-zero on failure
```

`npm run verify` currently prints `58/58 checks passed — all green`; the
exercises ask you to keep it that way while making changes.
