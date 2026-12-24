# Part 3 — Pyodide Labs & Trap Widgets

**Series:** building the Probability Portal.
**Structure:** Objective → Architecture → Implementation → Common Pitfall → Reader Exercise.
**Requires:** [Part 2](part-2-schemas-rigor-modes-and-math.md) — schemas, rigor modes, math pipeline.

---

## Objective

Every phase must let a reader *run* the mathematics — and every run must be
reproducible, bounded, and survivable offline. The mirror's equivalent was a
gravestone (a saved 404 page masquerading as `lib/pyodide/`); Part 1 promised
a real, versioned runner. By the end of this part you can

1. **Write the lab contract**: a plain Python file with `run()` → dict of
   results, a fixed seed, and metadata (seed policy, sample size, estimator,
   what to observe as *n* grows) enforced by the topics schema from Part 2.
2. **Build the runner**: Pyodide loaded lazily, version-pinned by URL, with
   subresource integrity; a web worker first, the main thread second; every
   stage under a bounded timeout; every failure degraded to an actionable
   static fallback — code, pinned expected output, retry.
3. **Demonstrate simulation bugs in JS** when Python is the wrong tool: the
   Phase 6 trap (await-in-a-loop serialization, shared RNG streams,
   non-reproducible seeds) runs as an in-page widget with zero network.

## Architecture

### The lab contract: Python files are the single source of truth

Each lab is one file under `content/labs/` (`lab-p1-bayes-clinic.py` … — 17
Python labs plus one JS widget, `lab-p6-await-widget.js`). The header
docstring is the simulation spec the build brief demands:

```python
"""Probability Portal — Lab: clinic screening base-rate trap (Phase 1, trap lab)

Trap:      Base-rate neglect / conditioning fallacy ...
Scenario:  A clinic screens a large working-adult cohort ...
Seed:      numpy.random.default_rng(20260101), fixed for reproducibility.
Sample:    N = 100000 simulated adults.
Estimator: PPV = P(disease | positive) estimated by the fraction ...
Observe:   The estimate converges to ~0.269, not 0.90 ...
"""
```

The executable contract is one function plus one global:

```python
def run():
    rng = np.random.default_rng(SEED)          # PCG64 — stream-stable
    ...
    return {"n": N, "ppv_est": ..., "ppv_exact": ...}

result = run()      # ← the runner reads this global
```

Rules that make this work in three contexts at once (browser worker, local
smoke test, offline fallback):

- **Deterministic seeds only.** `default_rng(fixed_int)` uses PCG64, whose
  streams are stable across numpy releases, so browser runs, `npm run smoke`,
  and the pinned expected outputs agree to float formatting.
- **`result` is a JSON-safe dict** (numbers, strings, booleans, lists) — the
  worker converts it with `toJs({dict_converter: Object.fromEntries})` and
  posts it as a message; nothing else crosses the boundary.
- **The same file is the fallback.** `expected-outputs.json` pins each lab's
  result dict (17 entries, checked by `verify.mjs` C12–C13), and
  `scripts/smoke_labs.py` recomputes them locally with tolerances (relative
  2e-3, absolute 1e-4). When the CDN is blocked, the reader sees the code and
  the pinned output — the *verified* output, not a guess.

### The runner: lazy, pinned, worker-first, timed, degradable

`js/labrunner.js` implements the page-side state machine; `js/labworker.js`
is the worker side. The pins live in one place — `build.mjs` copies the
`PYODIDE` object into `dist/manifest.json`, and the runner reads
`window.PP_MANIFEST.pyodide` (with an inline mirror as a belt-and-braces
default): version **0.29.5**, `cdnBase` **embedding the version**
(`…/pyodide/v0.29.5/full/` — the cache-busting mechanism: bump the pin, the
URL changes, every reader gets a fresh cache entry), `pyodideJsSri`
`sha384-…`, `loadTimeoutMs` 15,000.

```
Run click ──► ensureRuntime()                    (one shared promise per page)
              │
              ├─ withTimeout(initViaWorker, 15s)          worker: importScripts
              │      │                                    + loadPyodide → "ready"
              │      └─ fail ▼
              ├─ withTimeout(initViaMain, 15s)            <script src=SRI> → loadPyodide
              │      └─ fail ▼
              └─ throw "Pyodide v0.29.5 could not be initialized …"
                     └─► showFallback(title, cause, Retry) + code + pinned output
```

Key decisions, each traceable to a failure the design prevents:

- **Lazy per phase.** Nothing loads until the first *Run lab* click on a page
  that rendered that phase's labs — `learn.html` contains no eager
  `loadPyodide` call (verify check C9), so Phase 1 readers never pay for
  Phase 6's runtime. The one shared `runtimePromise` means the *second* lab
  on the same page reuses the loaded interpreter.
- **Worker first.** `new Worker(resolve("js/labworker.js"))` isolates the
  ~10 MB runtime from the page (no jank, no global leaks). `initViaWorker`
  races it against the 15 s budget via `withTimeout`. Chromium on `file://`
  throws on `new Worker` — caught, and the promise chain falls to…
- **…main-thread fallback with the same contract.** `initViaMain` injects
  `<script src=pyodide.js integrity=… crossorigin=anonymous>` and calls
  `loadPyodide({indexURL})` — identical timeout, identical UI. Verify check
  C6 asserts both paths are wrapped in `withTimeout`.
- **Runs are bounded too** (`RUN_TIMEOUT_MS` = 120 s) and streamed: the
  worker posts `{type:"log"}` lines from `setStdout({batched})`, so the
  reader sees progress in a `role="status" aria-live="polite"` region.
- **The fallback is a contract, not a courtesy.** `showFallback` renders:
  a bold **"Runtime unavailable."** plus the concrete cause (which path
  failed, from which CDN), a paragraph telling the reader the lab has
  degraded to a static code sample *with its pinned expected output below*,
  a **Retry loading the runtime** button (which clears `runtimePromise` and
  re-arms the run), and the `<details>` block already contains the full lab
  code and `expectedOutput`. No spinner, no silence — verify C7–C8 assert
  the strings and structure exist.
- **Honest bookkeeping.** Success and failure both call
  `PP.mastery.recordLab(phase, labId, completed)` — a degraded run is not a
  completed run.

### Trap widgets: when the bug *is* JavaScript

Phase 6's trap is about JS simulation hygiene (await-in-a-loop, shared RNG
streams, seed discipline). Running it in Python would be a translation of a
JS bug — so it isn't. `lab-p6-await-widget.js` is declared with
`"widget": "await-demo"` in the phase JSON, and `js/trapwidgets.js` mounts a
three-button demo: a deterministic LCG (Numerical Recipes constants —
platform-stable), a fake async step, and three modes:

1. **await inside a loop** — serialized; the timeline shows worker 1 blocked
   for worker 0's whole step;
2. **Promise.all with one shared RNG** — concurrent, but both draws come
   from one stream consumed in completion order: reorder steps and the
   sample set changes *with the same seed*;
3. **independent per-worker streams (the fix)** — each worker seeds its own
   LCG, so draws are reproducible regardless of scheduling.

The schema's `widget` enum currently has one legal value (`"await-demo"`) —
adding a widget means extending the enum, mounting it in `render.js`, and
keeping the no-Python property.

## Implementation

### Step 1 — author a lab that survives all three contexts

Write the docstring spec, then `run()` with the seed at module top, printing
narrative and returning the dict (see `lab-p1-bayes-clinic.py` end-to-end —
55 lines including the printout that teaches: *PPV is ~0.3× the sensitivity;
the base rate dominates*). Then pin it:

```bash
python3 scripts/smoke_labs.py            # compare against expected-outputs.json
python3 scripts/smoke_labs.py --update   # re-pin after an intentional change
npm run smoke                            # the same thing via npm
```

If a lab needs a new package, extend the `packages` enum in
`topics.schema.json` *and* declare it in the lab JSON — the schema makes the
"exact package set per lab" rule impossible to skip.

### Step 2 — mount, don't manage

`js/render.js` builds each lab panel from the JSON definition (`buildLabPanel`):
metadata `<dl>` (Seed policy / Sample size / Estimator / Observe as n grows),
the Run button, live output, fallback container, and the details block with
code + pinned output. Wiring is one line: `PP.labrunner.mount(panel, labDef,
phaseNumber, code)` — the runner owns the state machine; the renderer never
touches Pyodide. Widget labs are detected by `labDef.widget` and routed to
`PP.trapwidgets.mount` instead.

### Step 3 — read the timeout ladder as a checklist

Every asynchronous stage has a named budget: worker init 15 s → main-thread
init 15 s → Pyodide init 15 s (all three share `loadTimeoutMs` from the
manifest) → lab run 120 s. `withTimeout(promise, ms, label)` produces the
error strings the fallback shows ("Worker runtime init timed out after
15000 ms"), which is why the offline drill in `VERIFY.md` §C can promise the
reader a *diagnosis*, not just an apology.

## Common Pitfall

**Pitfall 1 — the spinner trap.** The intuitive failure UI is "Loading…"
forever, because the author assumed the network works. The contract here is
the opposite: every path ends in content (results, or code + pinned output +
retry). If you add a state to the runner, add its exit to the contract and a
C-section check.

**Pitfall 2 — unversioned or SRI-less CDN loading.** Loading "latest Pyodide"
from a bare `cdn.jsdelivr.net/pyodide` URL silently changes the runtime under
your readers and defeats caching (same URL, new bytes). The pin must live in
the URL (`v0.29.5`) and the bytes in the SRI hash; both are asserted by
verify C1–C3.

**Pitfall 3 — awaiting inside a loop by reflex.** The widget's lesson applies
to the runner's own code: sequential `await` is only correct when step *n+1*
needs step *n*. In simulation code it usually doesn't — batch the draws
(`rng.random(N)` is one call) instead of looping per-draw, which is also why
the Python labs always draw arrays, not scalars.

**Pitfall 4 — one shared RNG stream across refactors.** With a single global
stream, extracting a helper function that consumes draws changes every
downstream number even with the same seed. Per-run/per-worker seeding (the
widget's mode 3) makes each unit's output independent of scheduling *and* of
refactoring. Note the same discipline in the labs: `SEED` is module-level,
`run()` reseeds locally, so re-runs are byte-identical.

**Pitfall 5 — leaking PyProxy objects.** `pyodide.globals.get("result")`
returns a proxy; forgetting `toJs(...)` + `destroy()` leaks memory across
runs. The worker converts and destroys immediately (verify C11), and the
main-thread path mirrors that. If a lab's result shows as `"[object Object]"`,
the conversion was skipped — fix the runner, not the lab.

**Pitfall 6 — testing the happy path only.** A runner that works when
jsDelivr is reachable proves nothing about the contract. The offline drill is
part of the deliverable (manual gate M5): block the CDN, wait for the
fallback, restore, retry. Automate what you can (C-section string/structure
checks); drill what you can't.

## Reader Exercise

**Goal:** verify the runner contract empirically — happy path, fallback path,
and the JS trap widget.

1. **Local math, before any browser:**

   ```bash
   npm run smoke
   ```

   **Pass:** the harness prints `ALL PASS: 17/17 labs within tolerance` — the
   pinned outputs in `expected-outputs.json` match recomputation exactly
   (fixed seeds make this deterministic).

2. **Lazy-loading proof.** Serve the built site (`npm run serve`), open
   `http://localhost:8765/learn.html?phase=1` with DevTools → Network open,
   filter for `pyodide`. **Pass:** before clicking anything, there are **zero**
   pyodide requests; after clicking **Run lab**, `pyodide.js` and its wheel
   assets appear. Reload and repeat on `?phase=6` — same laziness.

3. **Offline fallback drill.** Still on `learn.html?phase=1`, set Network
   throttling to **Offline**, click **Run lab**, and wait. **Pass:** within
   15 s the fallback panel appears — "Runtime unavailable." with the cause, a
   **Retry loading the runtime** button, the lab code under "View lab code",
   and the pinned expected output (the printed PPV ≈ 0.268657 lines). Restore
   the network, click **Retry**: **Pass:** the lab runs and streams the
   seeded results into the live region.

4. **Reproducibility proof.** Run `lab-p1-bayes-clinic` twice (second run
   after the first completes). **Pass:** the `[result]` blocks are identical,
   byte for byte — `ppv_est: 0.268681`, `ppv_exact: 0.268657` (values from the
   pinned output; your printed narrative agrees).

5. **The trap widget.** Open `learn.html?phase=6`, run all three modes of the
   await-demo. **Pass:** modes 1 and 2 report *different* draw assignments
   from the same seed 42 (serialized loop order vs completion order), mode 3
   shows both workers' first draws equal to the same stream's first draw —
   the fix demonstrated, not described.

6. Keep the suite green: `npm run verify` → `58/58 checks passed`.

When all pass, continue to [Part 4 — Singapore Case Studies, Worksheets & Graphics](part-4-singapore-case-studies-worksheets-and-graphics.md).
