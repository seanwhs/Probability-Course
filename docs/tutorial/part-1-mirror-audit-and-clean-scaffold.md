# Part 1 — Mirror Audit & Clean Scaffold

**Series:** building the Probability Portal from a reference mirror.
**Structure:** Objective → Architecture → Implementation → Common Pitfall → Reader Exercise.
**You will need:** Node ≥ 18, Python ≥ 3.10, the uploaded archive `Sample Web Site.zip`, and the repository in this directory.

---

## Objective

The input archive is an offline HTTrack mirror of *Better Computing* — a
learning site with multi-track navigation, editorial serif typography, study
modes, and browser-based Python labs. It is a **structural and aesthetic
reference only**: nothing from it ships. By the end of this part you will be
able to

1. **Inventory a mirror forensically** — distinguish real site artifacts from
   crawler metadata, saved error pages, and third-party injected scripts, and
   justify each verdict with evidence from the file itself.
2. **State the preservation/remediation contract** as a checkable table rather
   than a vibe: which *concepts* survive (multi-track navigation, typography
   hierarchy, study-mode switching, in-page Python labs) and which *artifacts*
   are banned (`hts-cache/`, `hts-log.txt`, `*.whtt`, `cdn-cgi/`, duplicate
   root wrappers, the `${base}pyodide.html` stub, stubbed `lib/pyodide/`,
   monolithic JS).
3. **Stand up a clean scaffold** — the single-canonical-root repository you
   are standing in — with zero build dependencies, and prove it is clean with
   an automated audit instead of a promise.

## Architecture

### What the mirror actually contains

Unzip the archive and count: **212 files, 9,073,197 bytes uncompressed**. The
layout is two nested wrappers around the real content:

```
Sample Web Site/                          ← HTTrack project wrapper
├── index.html                            ← wrapper page #1 (4,931 B)
├── backblue.gif / fade.gif               ← HTTrack's own progress-bar GIFs
├── Computing Training.whtt              ← 0-byte crawler project marker
└── Computing Training/                   ← wrapper page #2 + the crawl
    ├── index.html                        ← wrapper page #2 (5,010 B)
    ├── hts-cache/                        ← crawler database
    │   ├── doit.log · new.lst · new.txt
    │   ├── new.zip                       ← 1,371,520 B re-zip of the crawl
    │   ├── readme.txt · winprofile.ini
    ├── hts-log.txt                       ← 4,152 B crawler log
    └── computing.sg/bettercomputing/     ← the actual mirrored site
        ├── css/  (12 stylesheets, hashed names: style9a13.css, g09a13.css, …)
        ├── css/fonts/  (11 woff2 files, ≈258 KB)
        ├── g0/ g1/ …   (per-track game JS: story9a13.js, turn39a13.js, …)
        ├── lib/pyodide/index.html
        └── computing.sg/cdn-cgi/scripts/5c5dd728/cloudflare-static/
              email-decode.min.js
```

Three forensic findings matter for every decision that follows.

**Finding 1 — three files are the *same error page*.** `g0/${base}pyodide.html`,
`lib/pyodide/index.html`, and `g0/my-patch.html` are each 9,746 bytes and each
begin `<title>Page not found · GitHub Pages</title>`. The crawler requested
URLs that no longer existed, followed redirects to the GitHub Pages 404
template, and saved the 404 as if it were content. The "Pyodide runtime" the
mirror seems to contain **does not exist** — it is a gravestone. This is why
the remediation contract says *replace with a real, versioned Pyodide runner*,
not "un-stub the existing files": there is nothing to un-stub.

**Finding 2 — the `9a13` suffix is cache-busting noise, and the JS is
monolithic.** Every asset name ends in a short hash fragment (`story9a13.js`,
`style9a13.css`) — a capture-time fingerprint, not a naming convention. The
scripts behind one track are chunky single files: `g1/story9a13.js` is
174,519 bytes, `g1/topics9a13.js` 140,873, `g0/deep9a13.js` 84,805. Content,
rendering logic, and progression state are fused into per-track bundles, so
nothing can be reused across tracks without shipping all of it.

**Finding 3 — third-party and crawler machinery is embedded in the tree.**
`cdn-cgi/scripts/5c5dd728/cloudflare-static/email-decode.min.js` is Cloudflare's
email-obfuscation bootstrapping script, captured into the site. `hts-cache/`
(the crawler's link database and a 1.4 MB re-zip of the whole crawl),
`hts-log.txt`, the zero-byte `Computing Training.whtt` marker, and the
`backblue.gif`/`fade.gif` progress GIFs are pure crawl tooling. Shipping any of
these would publish a stranger's infrastructure into your repo — and
`hts-cache/new.zip` would quietly double the payload.

### The preservation/remediation contract

| Mirror pattern | Verdict | What survives in the portal |
|---|---|---|
| Multi-track navigation (`g0/`, `g1/`, … tracks with their own stories/missions) | **Preserve conceptually** | six phase tracks that share content nodes (one `content/phase-0N.json` per track) rather than per-track copies |
| Editorial typography (source-serif body, figtree UI, jetbrains mono) | **Preserve conceptually** | the three-voice hierarchy in `css/tokens.css` — serif for prose/derivations, sans for UI chrome, monospace for code and math — using system stacks, so no font binaries ship |
| Study-mode switching | **Preserve, upgraded** | `js/rigor.js`: the mirror's density toggle becomes a three-rank rigor filter (Applied / Calculus / Measure-Theoretic) |
| Browser Python labs | **Preserve, made real** | `js/labrunner.js` + `js/labworker.js`: a version-pinned Pyodide v0.29.5 runner with a bounded timeout and a static fallback (Part 3) |
| `${base}pyodide.html` + `lib/pyodide/` stubs | **Remove & replace** | real runner code, version recorded in `build.mjs` and `dist/manifest.json` |
| Monolithic per-track JS | **Remove & replace** | per-phase data modules (`content/phase-0N.json`) + a content-hash manifest (`build.mjs` → `manifest.json`) |
| `hts-cache/`, `hts-log.txt`, `*.whtt`, `cdn-cgi/`, duplicate wrappers, crawler GIFs | **Remove, never ship** | a single canonical root; the audit check A1 below enforces it forever |

The non-negotiable principle: **the mirror informs geometry, not bytes.** If a
file from the archive would be byte-recognizable in the deliverable, the audit
has failed.

### Scaffold geometry

The clean scaffold collapses the two wrappers into one root with fixed
responsibilities — build tooling, content, chrome, assets, and quality gates
never mix:

```
probability-portal/
├── build.mjs / verify.mjs / validator.mjs    ← Node, stdlib only, zero deps
├── package.json                              ← scripts: build / verify / assets / smoke / serve
├── schemas/   (6 explicit JSON Schemas)      ← contracts for every data type
├── content/   (phase JSON, banks, labs)      ← authored once, validated at build
├── js/        (10 classic-script modules)    ← window.PP namespace, no bundler
├── css/       (tokens.css → main.css → print.css)
├── site/      (index.html, learn.html, worksheets.html)
├── assets/    (hero, marks, cards, og, diagrams — all generated)
├── scripts/   (gen_assets.py, gen_manifest_doc.py, smoke_labs.py)
├── deploy/    (_headers, hosting.md)
└── docs/      (REPO-MANIFEST.md, tutorial/)
```

Two decisions are load-bearing. First, **zero dependencies**: `package.json`
has no `dependencies` block at all, so a fresh clone builds without
`npm install`, and the supply chain is the Node and Python stdlibs. Second,
**classic scripts over a bundler**: modules attach to a single `window.PP`
namespace and load in explicit order — for a site with no framework this
removes the entire toolchain risk surface and keeps every file individually
auditable.

## Implementation

### Step 1 — extract the audit, not the files

Do not copy the tree and delete as you go; that leaves residue. Instead,
extract facts to justify verdicts, then build fresh. The commands that
produced Finding 1–3:

```bash
unzip -l "Sample Web Site.zip" | tail -5          # 212 files, 9,073,197 bytes
unzip -l "Sample Web Site.zip" | grep -Ei 'whtt|hts-|cdn-cgi'
unzip -p "Sample Web Site.zip" \
  "Sample Web Site/Computing Training/computing.sg/bettercomputing/g0/\${base}pyodide.html" \
  | head -12                                      # <title>Page not found · GitHub Pages
```

Record the verdict table (above) in your README before writing any code — it
is the standard the final audit graders you against.

### Step 2 — write the scaffold with the audit built in

`package.json` declares only scripts and engines:

```json
{
  "type": "module",
  "scripts": {
    "build": "node build.mjs",
    "verify": "node verify.mjs",
    "assets": "python3 scripts/gen_assets.py",
    "smoke": "python3 scripts/smoke_labs.py",
    "serve": "python3 -m http.server 8765 --directory dist"
  },
  "engines": { "node": ">=18.0.0" }
}
```

`.gitignore` excludes `dist/` and Python caches. The three HTML pages in
`site/` share one contract: each loads `css/tokens.css` → `css/main.css`, sets
`data-page` for the bootstrap, and contains a `<!--PP_MANIFEST-->` injection
point that the build replaces with the hashed-file lookup (Part 5).

### Step 3 — the token sheet, before any component CSS

`css/tokens.css` is written first because every other file consumes it, and it
is the single source of truth for the typography hierarchy rescued from the
mirror: serif reading faces (`Iowan/Palatino/Georgia`) for prose and
derivations, `system-ui` for chrome, `ui-monospace` for code and math; light
and dark themes defined as the same custom-property names, switched by a
`data-theme` attribute on `<html>`; `prefers-color-scheme` respected until the
reader chooses. Component CSS (`css/main.css`) may reference variables only —
a hex literal outside `tokens.css` is a review failure, because it forks the
palette.

### Step 4 — make cleanliness a test, not a habit

The audit contract only survives if it is executable. `verify.mjs` section A
(scanned with `npm run verify`) forbids the artifact patterns by name —
`hts-cache`, `*.whtt`, `hts-log.txt`, `cdn-cgi`, `${base}`, HTTrack banner
text — in the *paths* and *contents* of every shipped file, plus
word-boundary placeholder markers (the classic task-list abbreviations and
unimplemented-work phrasing) in all
source. It also asserts **exactly one `index.html`** exists in the built
output, which is the automated form of "collapse duplicate root wrappers."
One deliberate exception is documented in `verify.mjs`: the Part 1 tutorial
you are reading names the audited artifacts in prose (it is the audit
narrative), so `docs/tutorial/*.md` is exempt from the artifact-name
*content* scan — but still path-scanned and placeholder-scanned, and nothing
under `site/ js/ css/ content/ assets/ schemas/ scripts/ deploy/` may contain
any artifact name at all.

## Common Pitfall

**Pitfall 1 — treating saved error pages as content.** The most expensive
mistake in mirror work: assuming `lib/pyodide/index.html` means "there is a
Pyodide library here." It is a 404 template. Always open suspicious files and
read the `<title>` before planning around them. The same trap in reverse:
`my-patch.html` sounds like a site feature and is also the 404 page.

**Pitfall 2 — cleaning by deletion instead of by construction.** Copy-then-
delete leaves the crawler's link database inside your git history forever
(`hts-cache/new.zip` alone is 1.4 MB). Build the scaffold fresh and copy
*decisions*, not files; the only things permitted to cross the boundary are
ideas, cited as patterns.

**Pitfall 3 — audit patterns that are too eager or too shy.** A pattern like
`/whtt/` (unanchored) false-positives on ordinary words; a pattern that only
checks file *names* misses an artifact string pasted into a comment. Anchor
path checks to the path shape (`\.whtt$`), and scan text content with word
boundaries — exactly the `forbiddenPatterns` list in `verify.mjs` §A.

**Pitfall 4 — preserving the mirror's *bugs* as "character".** The hashed
asset suffixes (`9a13`) and per-section CSS sprawl are artifacts of the
crawler and the origin build, not design decisions. Preserve the typographic
*system* (three voices, generous reading measure), not its capture-time
encoding.

## Reader Exercise

**Goal:** prove the scaffold you are standing in satisfies the contract of
this part, using only commands.

1. Build and verify:

   ```bash
   npm run build && npm run verify
   ```

   **Pass:** the summary line prints `58/58 checks passed — all green`, with
   at minimum `PASS` on `A1 no mirror artifacts or placeholder markers in
   source tree`, `A3 exactly one index.html in dist`, and `A5 no placeholders
   in core runners and build scripts`.

2. Independently confirm the shipped tree is artifact-free (belt and braces to
   the audit):

   ```bash
   grep -rniE 'hts-cache|cdn-cgi|\$\{base\}' js/ css/ content/ schemas/ assets/ scripts/ deploy/ site/ && echo DIRTY || echo CLEAN
   find . -name '*.whtt' -o -name 'hts-log.txt' | wc -l
   ```

   **Pass:** the grep prints `CLEAN` (no matches) and the find prints `0`.

3. Confirm the single canonical root in the *built* artifact:

   ```bash
   find dist -name 'index.html' | wc -l
   ```

   **Pass:** exactly `1`.

4. Written answer (one paragraph): pick any two files from the mirror's
   `g0/` directory and classify each as *preserve conceptually*, *remove*, or
   *replace*, citing one forensic observation per file (size, title, or
   provenance) as evidence — the way Finding 1 above cites the shared 404
   title.

When all four pass, you have reproduced this part's deliverable and are ready
for [Part 2 — Schemas, Rigor Modes & Math](part-2-schemas-rigor-modes-and-math.md).
