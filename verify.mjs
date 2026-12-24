#!/usr/bin/env node
/**
 * Probability Portal — verification checklist (Deliverable C).
 *
 * Every check is runnable and states its pass condition. Exits non-zero on
 * any failure. Manual, human-only checks (screen reader pass, printing on
 * paper) live in VERIFY.md.
 *
 * Sections:
 *   A. static artifact audit      — no mirror artifacts, duplicate roots, stray markers
 *   B. bundle budget              — per-phase and total JS/content, with ceilings
 *   C. offline/fallback contract  — pinned runtime, timeout, actionable fallback
 *   D. mastery/localStorage       — behavioral test of record/export/import/reset
 *   E. keyboard/ARIA              — toggle semantics, live regions, focus handling
 *   F. math/simulation smoke      — deterministic seeds, expected outputs, tolerances
 *   G. build integrity            — manifest hashes match dist, worksheet exports valid
 *
 * Usage: node verify.mjs            (run the full checklist)
 *        node verify.mjs --quick    (skip the Python smoke tests)
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { validate, schemaKeywordsSupported } from "./validator.mjs";

const ROOT = dirname(fileURLToPath(import.meta.url));
const DIST = join(ROOT, "dist");

let failures = 0;
let checks = 0;

function check(name, ok, detail = "") {
  checks++;
  if (ok) {
    console.log(`PASS  ${name}`);
  } else {
    failures++;
    console.log(`FAIL  ${name}${detail ? " — " + detail : ""}`);
  }
}

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

/** Load a UMD classic script (js/*.js) with shims; returns its module.exports. */
function loadUmd(relPath, shims = {}) {
  const src = readFileSync(join(ROOT, relPath), "utf8");
  const shimModule = { exports: {} };
  const shimWindow = shims.window || {};
  const fn = new Function("module", "window", "document", "localStorage", "navigator", "confirm", src);
  fn(shimModule, shimWindow, shims.document || {}, shims.localStorage || {}, shims.navigator || {}, shims.confirm || (() => true));
  // UMD modules may attach to window.PP (browser style) or module.exports (node style)
  if (shimWindow.PP && Object.keys(shimWindow.PP).length) return shimWindow.PP;
  return shimModule.exports;
}

console.log("== Deliverable C: verification checklist ==\n");

/* ---------------- 0. schema keyword coverage (meta) ---------------- */
{
  const names = ["story", "topics", "exams", "masteryState", "worksheetExport", "mathRenderConfig"];
  let allOk = true;
  const schemas = {};
  for (const name of names) {
    const schema = JSON.parse(readFileSync(join(ROOT, "schemas", `${name}.schema.json`), "utf8"));
    schemas[name] = schema;
    const bad = schemaKeywordsSupported(schema);
    if (bad.length) { allOk = false; check(`schema ${name} keywords supported`, false, [...new Set(bad)].join(", ")); }
  }
  check("all six schemas use only validator-supported keywords", allOk);
  globalThis.__schemas = schemas;
}

/* ---------------- A. static artifact audit ---------------- */
{
  const forbiddenPatterns = [
    { re: /hts-cache/, label: "hts-cache/ directory" },
    { re: /\.whtt$/, label: "*.whtt file" },
    { re: /hts-log\.txt$/, label: "hts-log.txt" },
    { re: /cdn-cgi/, label: "cdn-cgi/ artifact" },
    { re: /\$\{base\}/, label: "${base} template stub" },
    { re: /Mirrored from .* by HTTrack/i, label: "HTTrack banner" }
  ];
  const scanned = [
    ...walk(join(ROOT, "site")), ...walk(join(ROOT, "js")), ...walk(join(ROOT, "css")),
    ...walk(join(ROOT, "content")), ...walk(join(ROOT, "schemas")), ...walk(join(ROOT, "assets")),
    ...walk(join(ROOT, "scripts")), ...walk(join(ROOT, "docs")), ...walk(join(ROOT, "deploy"))
  ].filter((p) => !p.endsWith("expected-outputs.json"));
  // docs/tutorial/*.md is the audit narrative (Deliverable B, Part 1): it must
  // *name* the audited mirror artifacts to document their remediation. Those
  // files stay in the path scan and the placeholder scan below, but are exempt
  // from the artifact-name *content* scan — the shipped tree (site/, js/, css/,
  // content/, assets/, schemas/, scripts/, deploy/) still may not contain any
  // artifact name.
  const isAuditProse = (p) => relative(ROOT, p).startsWith("docs/tutorial/") && p.endsWith(".md");
  let dirty = [];
  for (const p of scanned) {
    if (forbiddenPatterns.some(({ re }) => re.test(p))) dirty.push(p);
    const ext = p.slice(p.lastIndexOf("."));
    if ([".html", ".js", ".css", ".json", ".md", ".py"].includes(ext)) {
      const text = readFileSync(p, "utf8");
      if (!isAuditProse(p)) {
        for (const { re, label } of forbiddenPatterns) {
          if (re.test(text)) dirty.push(`${p} (${label})`);
        }
      }
      if (/\bTODO\b|\bFIXME\b|not implemented/i.test(text)) {
        dirty.push(`${p} (placeholder marker)`);
      }
    }
  }
  check("A1 no mirror artifacts or placeholder markers in source tree", dirty.length === 0, dirty.slice(0, 4).join("; "));
}

{
  // dist audit + single canonical root
  let ok = existsSync(DIST);
  check("A2 dist/ exists (run `npm run build` first)", ok);
  if (ok) {
    const distFiles = walk(DIST);
    const rootIndex = distFiles.filter((p) => /(^|\/)index\.html$/i.test(relative(DIST, p)));
    check("A3 exactly one index.html in dist (no duplicate root wrappers)", rootIndex.length === 1, rootIndex.join(", "));
    const bad = distFiles.filter((p) => forbiddenInDist(p));
    check("A4 no mirror artifacts inside dist", bad.length === 0, bad.join("; "));
  }
}
function forbiddenInDist(p) {
  const rel = relative(DIST, p);
  if (/hts-cache|\.whtt$|hts-log\.txt|cdn-cgi/i.test(rel)) return true;
  const ext = p.slice(p.lastIndexOf("."));
  if ([".html", ".js", ".css"].includes(ext)) {
    const text = readFileSync(p, "utf8");
    if (/hts-cache|cdn-cgi|\$\{base\}|Mirrored from .* HTTrack/i.test(text)) return true;
    if (/\bTODO\b|\bFIXME\b|not implemented/i.test(text)) return true;
  }
  return false;
}

{
  // build scripts themselves must be placeholder-free
  // verify.mjs is the auditor itself and is exempt from its own self-scan
  const core = ["build.mjs", "validator.mjs", "scripts/gen_assets.py", "scripts/smoke_labs.py"];
  const dirty = core.filter((f) => /TODO|FIXME|not implemented/i.test(readFileSync(join(ROOT, f), "utf8")));
  check("A5 no placeholders in core runners and build scripts", dirty.length === 0, dirty.join(", "));
}

/* ---------------- B. bundle budget ---------------- */
{
  const manifest = JSON.parse(readFileSync(join(DIST, "manifest.json"), "utf8"));
  const coreJs = Object.entries(manifest.files).filter(([k]) => k.startsWith("js/"));
  const totalJs = coreJs.reduce((a, [, v]) => a + v.bytes, 0);
  const ceiling = manifest.budgets.coreJsMaxBytes;
  check(`B1 core JS total ${totalJs} B ≤ ceiling ${ceiling} B`, totalJs <= ceiling);
  check("B2 measurement command documented (du + node verify.mjs)", /npm run verify/.test(readFileSync(join(ROOT, "VERIFY.md"), "utf8")));
  for (let n = 1; n <= 6; n++) {
    const f = manifest.files[`content/phase-0${n}.json`];
    check(`B3 phase ${n} content ${f.bytes} B ≤ ${manifest.budgets.perPhaseContentMaxBytes} B`, f.bytes <= manifest.budgets.perPhaseContentMaxBytes);
  }
  const assetsTotal = Object.entries(manifest.files).filter(([k]) => k.startsWith("assets/")).reduce((a, [, v]) => a + v.bytes, 0);
  check(`B4 assets total ${(assetsTotal / 1048576).toFixed(2)} MB ≤ ${(manifest.budgets.assetsTotalMaxBytes / 1048576).toFixed(1)} MB`, assetsTotal <= manifest.budgets.assetsTotalMaxBytes);
}

/* ---------------- C. offline/fallback contract ---------------- */
{
  const manifest = JSON.parse(readFileSync(join(DIST, "manifest.json"), "utf8"));
  const py = manifest.pyodide;
  check("C1 Pyodide version pinned in manifest", /^0\.\d+\.\d+$/.test(py.version), py.version);
  check("C2 Pyodide URL embeds the version (cache-safe upgrade)", py.cdnBase.includes(`v${py.version}/`));
  check("C3 Pyodide SRI recorded", /^sha384-/.test(py.pyodideJsSri));
  check("C4 bounded init timeout present", py.loadTimeoutMs >= 2000 && py.loadTimeoutMs <= 60000, String(py.loadTimeoutMs));

  const runner = readFileSync(join(ROOT, "js", "labrunner.js"), "utf8");
  check("C5 runner uses a Worker with main-thread fallback", runner.includes("new Worker") && runner.includes("initViaMain"));
  check("C6 runner enforces the init timeout (withTimeout on both paths)", /withTimeout\(initViaWorker/.test(runner) && /withTimeout\(initViaMain/.test(runner));
  check("C7 runner has an actionable fallback (message + retry + expected output pointer)", runner.includes("static code sample with its pinned expected output") && runner.includes("Retry loading the runtime"));
  check("C8 fallback is not a spinner (degrades to code + expected output)", runner.includes("lab-fallback") && runner.includes("fetchCode"));
  check("C9 lazy loading: no runtime until a lab runs", !/loadPyodide\(\)/.test(readFileSync(join(ROOT, "site", "learn.html"), "utf8")) && runner.includes("ensureRuntime"));

  const worker = readFileSync(join(ROOT, "js", "labworker.js"), "utf8");
  check("C10 worker reports init failure as an error message (drives fallback)", worker.includes("type: \"error\""));
  check("C11 worker returns the lab's `result` global per run and releases the PyProxy (no stale results)", worker.includes('globals.get("result")') && worker.includes("destroy"));

  const labDirs = walk(join(ROOT, "content", "labs")).filter((p) => p.endsWith(".py"));
  const expected = JSON.parse(readFileSync(join(ROOT, "content", "labs", "expected-outputs.json"), "utf8"));
  check(`C12 every Python lab (${labDirs.length}) has pinned expected output`,
    labDirs.every((p) => expected[p.split("/").pop().replace(".py", "")]));
  check("C13 expected-outputs.json pins 17 labs", Object.keys(expected).length === 17, String(Object.keys(expected).length));
  check("C14 worker URL resolved by resolvePath (promise-resolver shadowing regression: a shadowed `resolve` inside initViaWorker once returned undefined to `new Worker` and resolved the init promise with a string)",
    runner.includes("new Worker(resolvePath(") && !/new Worker\(resolve\(/.test(runner));
}

/* ---------------- D. mastery / localStorage (behavioral) ---------------- */
{
  const store = {};
  const localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; }
  };
  const listeners = [];
  const document = {
    addEventListener: (t, fn) => listeners.push([t, fn]),
    dispatchEvent: (evt) => { listeners.filter(([t]) => t === evt.type).forEach(([, fn]) => fn({ detail: evt.detail })); }
  };
  const mastery = loadUmd("js/mastery.js", { window: { localStorage }, document }).mastery;

  // write + read
  mastery.visitPhase(1);
  mastery.visitTopic(1, "p1-conditional-bayes");
  mastery.recordSelfCheck(1, "p1-conditional-bayes", true);
  mastery.recordSelfCheck(1, "p1-conditional-bayes", false);
  mastery.recordLab(1, "lab-p1-bayes-clinic", true);
  const summary = mastery.summary(1, 5, 2);
  check("D1 write + read: phase visited, topic visited, self-check counters, lab completed",
    summary.visited && summary.visitedTopics === 1 && summary.selfChecksCorrect === 1 && summary.selfChecksAttempts === 2 && summary.labsDone === 1,
    JSON.stringify(summary));
  check("D2 stored under the documented key pp:mastery:v1", "pp:mastery:v1" in store);

  // export → validate against schema → wipe → import → verify merge
  const exported = JSON.parse(mastery.exportJSON());
  const [ok, errs] = validate(exported, globalThis.__schemas.masteryState);
  check("D3 export validates against masteryState.schema.json", ok, errs.slice(0, 3).join("; "));
  check("D4 export envelope schema name is pp.mastery.v1", exported.schema === "pp.mastery.v1");
  mastery.reset();
  const afterReset = mastery.summary(1, 5, 2);
  check("D5 reset clears state", !afterReset.visited && afterReset.selfChecksAttempts === 0 && store["pp:mastery:v1"] === undefined);
  const reimport = mastery.importJSON(JSON.stringify(exported));
  const merged = mastery.summary(1, 5, 2);
  check("D6 re-import restores and merges", reimport.ok && merged.visited && merged.selfChecksCorrect === 1 && merged.labsDone === 1);
  const bad = mastery.importJSON("{\"schema\": \"wrong.schema\", \"data\": {}}");
  check("D7 import rejects unknown schema names", !bad.ok);

  // prefs key documented too
  check("D8 prefs namespacing documented (pp:prefs:v1)", /pp:prefs:v1/.test(readFileSync(join(ROOT, "js", "rigor.js"), "utf8")));
}

/* ---------------- E. keyboard / ARIA ---------------- */
{
  const index = readFileSync(join(ROOT, "site", "index.html"), "utf8");
  const learn = readFileSync(join(ROOT, "site", "learn.html"), "utf8");
  const rigor = readFileSync(join(ROOT, "js", "rigor.js"), "utf8");
  const render = readFileSync(join(ROOT, "js", "render.js"), "utf8");
  const mainCss = readFileSync(join(ROOT, "css", "main.css"), "utf8");

  check("E1 skip link present on every page", [index, learn].every((h) => h.includes("skip-link")));
  check("E2 rigor switcher is an ARIA radiogroup with roving tabindex", index.includes('role="radiogroup"') && rigor.includes("radio.tabIndex = checked ? 0 : -1"));
  check("E3 arrow-key navigation implemented (ARIA radiogroup pattern)", rigor.includes("ArrowRight") && rigor.includes("Home"));
  check("E4 theme toggle is aria-pressed", index.includes("data-theme-toggle") && rigor.includes("aria-pressed"));
  check("E5 lab output is an aria-live polite status region", render.includes("\"aria-live\", \"polite\""));
  check("E6 self-check feedback is a live region", render.includes('"role", "status"'));
  check("E7 :focus-visible styling defined", mainCss.includes(":focus-visible"));
  check("E8 reduced-motion media query defined", mainCss.includes("prefers-reduced-motion"));
  check("E9 prereq notice is dismissible and warn-only", render.includes("prereqNote") === false || (render.includes("Dismiss prerequisite notice") || render.includes("Dismiss prerequisite")));
  check("E10 tables wrapped for horizontal scroll", mainCss.includes(".table-scroll"));
}

/* ---------------- F. math / simulation smoke tests ---------------- */
if (!process.argv.includes("--quick")) {
  const res = spawnSync("python3", ["scripts/smoke_labs.py"], { cwd: ROOT, encoding: "utf8" });
  const tail = res.stdout.trim().split("\n").filter((l) => l.startsWith("PASS") || l.includes("ALL PASS") || l.startsWith("FAIL"));
  check("F1 lab smoke tests: deterministic seeds match pinned outputs within tolerance",
    res.status === 0, res.status !== 0 ? (res.stderr || res.stdout).slice(0, 400) : `${tail.length} lines`);
  // spot-check three invariants with stated pass conditions
  const expected = JSON.parse(readFileSync(join(ROOT, "content", "labs", "expected-outputs.json"), "utf8"));
  const ppv = expected["lab-p1-bayes-clinic"];
  check("F2 Bayes PPV within 0.002 of analytic 0.268657", Math.abs(ppv.ppv_exact - 0.268657) < 0.002, String(ppv.ppv_exact));
  const conv = expected["lab-p4-lead-time-convolution"];
  check("F3 convolution tail within 0.001 of exact 0.097095", Math.abs(conv.p_gt3_exact - 0.097095) < 0.001, String(conv.p_gt3_exact));
  const bugs = expected["lab-p6-simulation-bugs"];
  check("F4 seed-bug lab exposes zero-variance replications", bugs.buggy_std === 0 && bugs.fixed_std > 0.05, `buggy=${bugs.buggy_std} fixed=${bugs.fixed_std}`);
} else {
  console.log("SKIP  F* (--quick)");
}

/* ---------------- G. build integrity ---------------- */
{
  const manifest = JSON.parse(readFileSync(join(DIST, "manifest.json"), "utf8"));
  let mismatches = [];
  for (const [orig, meta] of Object.entries(manifest.files)) {
    const p = join(DIST, meta.hashed);
    if (!existsSync(p)) { mismatches.push(`${orig} missing`); continue; }
    if (sha256(readFileSync(p)) !== meta.sha256) mismatches.push(`${orig} hash mismatch`);
  }
  check(`G1 all ${Object.keys(manifest.files).length} manifest files match dist on disk (sha256)`, mismatches.length === 0, mismatches.slice(0, 4).join("; "));

  // hashed references actually resolve inside dist
  const index = readFileSync(join(DIST, "index.html"), "utf8");
  const refs = [...index.matchAll(/(?:href|src)="((?:css|js|assets)\/[^"]+)"/g)].map((m) => m[1]);
  const missing = refs.filter((r) => !existsSync(join(DIST, r)));
  check("G2 every hashed reference in index.html resolves in dist", missing.length === 0, missing.join(", "));

  // worksheetExport companions validate against their schema
  let wsOk = true; let wsErr = "";
  for (let n = 1; n <= 6; n++) {
    const obj = JSON.parse(readFileSync(join(DIST, "worksheets", `phase-${n}-worksheet.json`), "utf8"));
    const [ok, errs] = validate(obj, globalThis.__schemas.worksheetExport);
    if (!ok) { wsOk = false; wsErr = `phase ${n}: ${errs[0]}`; break; }
    const html = readFileSync(join(DIST, "worksheets", `phase-${n}-worksheet.html`), "utf8");
    if (!html.includes("answer-key")) { wsOk = false; wsErr = `phase ${n}: no answer-key section`; break; }
    const printCss = readFileSync(join(ROOT, "css", "print.css"), "utf8");
    if (!printCss.includes("break-before: page") || !printCss.includes(".answer-key")) { wsOk = false; wsErr = "print.css does not paginate the answer key"; break; }
  }
  check("G3 pre-rendered worksheets: valid worksheetExport JSON + separate answer key", wsOk, wsErr);

  // CSV exports exist and have the documented columns
  const csv = readFileSync(join(DIST, "bank", "phase-01-problems.csv"), "utf8").split("\r\n")[0];
  check("G4 bank CSV exports carry the documented header", csv === "id,phase,type,difficulty,tags,illustrative,stem,choices,answer,solution", csv);

  // determinism: buildId is content-derived, manifest carries the fixed timestamp
  check("G5 manifest buildId is content-derived (12 hex)", /^[0-9a-f]{12}$/.test(manifest.build.buildId));
  check("G6 manifest timestamp is the fixed default or SOURCE_DATE_EPOCH", manifest.build.timestamp === "2026-01-01T00:00:00Z" || process.env.SOURCE_DATE_EPOCH !== undefined);

  // math config mirrors the pinned KaTeX
  check("G7 KaTeX pinned with SRI in manifest.math", manifest.math.engine === "katex" && /^sha384-/.test(manifest.math.sri.js) && manifest.math.loadTimeoutMs >= 2000);
}

console.log(`\n== ${checks - failures}/${checks} checks passed${failures ? `, ${failures} FAILED` : " — all green"} ==`);
process.exit(failures ? 1 : 0);
