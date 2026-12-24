#!/usr/bin/env node
/**
 * Probability Portal — deterministic build.
 *
 * Produces dist/ from site/, css/, js/, content/, assets/:
 *  1. Validates every content instance against schemas/*.schema.json (validator.mjs).
 *  2. Copies every asset under a content-hash name (sha256, first 10 hex chars),
 *     rewriting cross-file CSS references (main.css @imports tokens.css) to the
 *     hashed names so no import 404s in dist.
 *  3. Emits dist/bank/phase-0N-problems.csv and pre-rendered worksheets
 *     dist/worksheets/phase-0N-worksheet.html (deterministic seed 20260101).
 *  4. Rewrites references in HTML/CSS to the hashed names.
 *  5. Writes dist/manifest.json and injects window.PP_MANIFEST into every page.
 *
 * Determinism: no wall clock. The build timestamp is SOURCE_DATE_EPOCH (env)
 * or the fixed default 2026-01-01T00:00:00Z. Two runs on the same tree produce
 * byte-identical output — verify with:
 *   npm run build && cp -r dist /tmp/d1 && npm run build && diff -r /tmp/d1 dist
 *
 * Zero dependencies: Node stdlib only.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve as pathResolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validate, schemaKeywordsSupported } from "./validator.mjs";

const ROOT = pathResolve(dirname(fileURLToPath(import.meta.url)));
const DIST = join(ROOT, "dist");
const DEFAULT_EPOCH = "2026-01-01T00:00:00Z";

/**
 * Load js/mdmath.js (a UMD classic script shared with the browser) into this
 * ESM context: evaluate with a module shim + window stub, take module.exports.
 * Sharing the implementation guarantees the build-time worksheets parse stems
 * exactly like the browser does.
 */
function loadMdMath() {
  const src = readFileSync(join(ROOT, "js", "mdmath.js"), "utf8");
  const shimModule = { exports: {} };
  const shimWindow = {};
  new Function("module", "window", src)(shimModule, shimWindow);
  if (!shimModule.exports || typeof shimModule.exports.mdToHtml !== "function") {
    fail("js/mdmath.js did not export mdToHtml through the module shim");
  }
  return shimModule.exports;
}
const mdmath = loadMdMath();

const PYODIDE = {
  version: "0.29.5",
  cdnBase: "https://cdn.jsdelivr.net/pyodide/v0.29.5/full/",
  pyodideJsSri: "sha384-VR47TfKeAmT7vMej7bwOVg0tHTQLLGMSIpsXtFMCZG5OpKZSIXoSLtGY//qHcxc6",
  loadTimeoutMs: 15000,
  packagesPerLab: "declared per lab in content JSON (all labs: numpy only)"
};

const BUDGETS = {
  coreJsMaxBytes: 180000,      // all js/*.js combined
  perPhaseContentMaxBytes: 120000, // each content/phase-0N.json
  assetsTotalMaxBytes: 4 * 1024 * 1024
};

function fail(msg) {
  console.error("BUILD FAILED:", msg);
  process.exit(1);
}

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function walk(dir, base = dir) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p, base));
    else out.push(relative(base, p).split("\\").join("/"));
  }
  return out;
}

/** Canonical JSON string: 2-space, sorted keys — keeps builds byte-stable. */
function canonical(value) {
  return JSON.stringify(sortKeys(value), null, 2);
}
function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]));
  }
  return v;
}

/* ---------------------------------------------------------------- validate */
function validateContent() {
  const schemas = {};
  for (const name of ["story", "topics", "exams", "masteryState", "worksheetExport", "mathRenderConfig"]) {
    const p = join(ROOT, "schemas", `${name}.schema.json`);
    schemas[name] = JSON.parse(readFileSync(p, "utf8"));
    const bad = schemaKeywordsSupported(schemas[name]);
    if (bad.length) fail(`schema ${name} uses unsupported keywords: ${[...new Set(bad)].join(", ")}`);
  }

  const mathCfg = JSON.parse(readFileSync(join(ROOT, "content", "math-config.json"), "utf8"));
  const [okMath, errMath] = validate(mathCfg, schemas.mathRenderConfig);
  if (!okMath) fail(`math-config.json invalid: ${errMath.join("; ")}`);

  const phases = [];
  for (let n = 1; n <= 6; n++) {
    const p = join(ROOT, "content", `phase-0${n}.json`);
    const data = JSON.parse(readFileSync(p, "utf8"));
    const [ok, errs] = validate(data, schemas.topics);
    if (!ok) fail(`content/phase-0${n}.json invalid:\n  ${errs.slice(0, 12).join("\n  ")}`);
    // cross-references: labs/traps/stories referenced by blocks must exist
    const labs = new Set(data.labs.map((l) => l.id));
    const stories = new Set(data.stories.map((s) => s.id));
    const traps = new Set(data.traps.map((t) => t.id));
    for (const t of data.topics) {
      for (const b of t.blocks) {
        if (b.kind === "lab" && !labs.has(b.labId)) fail(`phase-0${n}: block references missing lab ${b.labId}`);
        if (b.kind === "trap" && !traps.has(b.trapId)) fail(`phase-0${n}: block references missing trap ${b.trapId}`);
        if (b.kind === "story" && !stories.has(b.storyId)) fail(`phase-0${n}: block references missing story ${b.storyId}`);
        if (b.kind === "image" && !existsSync(join(ROOT, b.src))) fail(`phase-0${n}: image missing ${b.src}`);
      }
    }
    for (const tr of data.traps) if (!labs.has(tr.labId)) fail(`phase-0${n}: trap ${tr.id} references missing lab ${tr.labId}`);
    // labs must point at existing code files
    for (const l of data.labs) {
      const codePath = join(ROOT, "content", l.codePath);
      if (!existsSync(codePath)) fail(`phase-0${n}: lab ${l.id} code missing: ${l.codePath}`);
    }
    // at least one trap per phase, with all five anatomy parts
    if (data.traps.length < 1) fail(`phase-0${n}: no reasoning trap`);
    phases.push(data);
  }

  const banks = [];
  for (let n = 1; n <= 6; n++) {
    const p = join(ROOT, "content", "bank", `phase-0${n}.problems.json`);
    const data = JSON.parse(readFileSync(p, "utf8"));
    const [ok, errs] = validate(data, schemas.exams);
    if (!ok) fail(`bank/phase-0${n}.problems.json invalid:\n  ${errs.slice(0, 12).join("\n  ")}`);
    banks.push(data);
  }
  console.log(`validated: 6 phases, 6 banks, math-config (schemas: ${Object.keys(schemas).join(", ")})`);
  return { phases, banks, mathCfg };
}

/* ---------------------------------------------------------------- worksheet rendering */
function escapeAttr(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function bankToCsv(bank) {
  const esc = (v) => '"' + String(v === undefined || v === null ? "" : v).replace(/"/g, '""') + '"';
  const cols = ["id", "phase", "type", "difficulty", "tags", "illustrative", "stem", "choices", "answer", "solution"];
  const lines = [cols.join(",")];
  for (const p of bank.problems) {
    lines.push([
      p.id, bank.phase, p.type, p.difficulty,
      (p.tags || []).join("|"),
      p.illustrative ? "true" : "false",
      p.stem,
      (p.choices || []).join("|"),
      typeof p.answer === "number" ? p.answer : p.answer,
      p.solution
    ].map(esc).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}

const TEXWRAP = (tex, display) =>
  `<code class="math-source">${escapeAttr((display ? "$$ " : "$ ") + tex + (display ? " $$" : " $"))}</code>`;

function renderWorksheetPage(phase, bank, seed, count, timestamp) {
  const rand = mulberry32(seed);
  const chosen = bank.problems.slice();
  for (let i = chosen.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [chosen[i], chosen[j]] = [chosen[j], chosen[i]];
  }
  const sel = chosen.slice(0, Math.min(count, chosen.length));
  const exportObj = {
    schema: "pp.worksheet.v1",
    phase,
    seed,
    requestedCount: count,
    problemIds: sel.map((p) => p.id),
    problems: sel.map((p) => ({ id: p.id, type: p.type, stem: p.stem, choices: p.choices || undefined })),
    answerKey: sel.map((p) => ({ id: p.id, answer: p.answer, solution: p.solution })),
    generatedAt: timestamp
  };
  const body = [];
  body.push('<div class="worksheet-sheet">');
  body.push('<div class="worksheet-header"><h1>Probability Portal — Worksheet (Phase ' + phase + ')</h1>' +
    '<div class="meta">seed ' + seed + ' · ' + sel.length + ' problems · deterministic (mulberry32)</div></div>');
  body.push("<p class='name-date'>Name: <span class='blank'></span> Date: <span class='blank'></span></p>");
  sel.forEach((p, idx) => {
    body.push("<div class='ws-problem" + (p.type === "numeric" ? " ws-problem--short" : "") + "'>");
    body.push("<p class='prose'><span class='ws-problem__num'>" + (idx + 1) + ".</span></p>");
    body.push(mdmath.mdToHtml(p.stem, TEXWRAP));
    if (p.choices && p.choices.length) {
      body.push("<ul>" + p.choices.map((c) => "<li>" + escapeAttr(c) + "</li>").join("") + "</ul>");
    }
    body.push("<div class='ws-problem__work' aria-hidden='true'></div></div>");
  });
  body.push("<section class='answer-key'><h2>Answer key (separate printed page)</h2>");
  sel.forEach((p, idx) => {
    body.push("<div class='answer-key__item'><p><span class='ws-problem__num'>" + (idx + 1) + ".</span> <span class='ans'>Problem " + p.id + "</span></p>");
    body.push("<p><span class='ans'>Answer:</span> " + mdmath.mdToHtml(String(p.answer), TEXWRAP) + "</p>");
    body.push("<p class='sol'><span class='ans'>Solution:</span> " + mdmath.mdToHtml(p.solution, TEXWRAP) + "</p></div>");
  });
  body.push("</section></div>");
  return { exportObj, html: body.join("\n") };
}

/* ---------------------------------------------------------------- build */
function main() {
  const timestamp = process.env.SOURCE_DATE_EPOCH
    ? new Date(Number(process.env.SOURCE_DATE_EPOCH) * 1000).toISOString()
    : DEFAULT_EPOCH;

  const { phases, banks, mathCfg } = validateContent();

  rmSync(DIST, { recursive: true, force: true });
  mkdirSync(DIST, { recursive: true });

  // 1. hash-copy every asset: css/, js/, content/, assets/ (directory prefix preserved)
  const files = {};
  const copyDirs = ["css", "js", "content", "assets"];
  // pass 1: read every source buffer
  const buffers = {};
  for (const dir of copyDirs) {
    for (const rel of walk(join(ROOT, dir))) {
      buffers[`${dir}/${rel}`] = readFileSync(join(ROOT, dir, rel));
    }
  }
  // pass 2: hashed names from content; then rewrite cross-file references
  // inside CSS (@import url("tokens.css") in main.css) to the hashed names —
  // HTML rewriting (step 4) cannot reach inside a hashed css copy, and an
  // unrewritten import would 404 in dist. Names are recomputed afterwards so
  // a rewritten file's hashed name matches its rewritten content.
  function hashedName(orig, buf) {
    const h = sha256(buf).slice(0, 10);
    const ext = orig.slice(orig.lastIndexOf("."));
    const base = orig.slice(0, orig.lastIndexOf("."));
    return `${base}.${h}${ext}`;
  }
  const names = {};
  for (const [orig, buf] of Object.entries(buffers)) names[orig] = hashedName(orig, buf);
  for (const orig of Object.keys(buffers)) {
    if (!orig.startsWith("css/") || !orig.endsWith(".css")) continue;
    let text = buffers[orig].toString("utf8");
    const before = text;
    const pairs = Object.entries(names)
      .filter(([k]) => k.startsWith("css/") && k !== orig)
      .sort((a, b) => b[0].length - a[0].length);
    for (const [o, hashed] of pairs) {
      const base = o.slice("css/".length);
      const hashedBase = hashed.slice("css/".length);
      text = text.split(`"${base}"`).join(`"${hashedBase}"`)
        .split(`'${base}'`).join(`'${hashedBase}'`)
        .split(`url(${base})`).join(`url(${hashedBase})`);
    }
    if (text !== before) buffers[orig] = Buffer.from(text, "utf8");
  }
  for (const [orig, buf] of Object.entries(buffers)) names[orig] = hashedName(orig, buf);
  // pass 3: write under final hashed names
  for (const [orig, buf] of Object.entries(buffers)) {
    const outPath = join(DIST, names[orig]);
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, buf);
    files[orig] = { hashed: names[orig], sha256: sha256(buf), bytes: buf.length };
  }

  // 2. bank CSVs
  mkdirSync(join(DIST, "bank"), { recursive: true });
  for (const bank of banks) {
    const csv = bankToCsv(bank);
    const name = `bank/phase-0${bank.phase}-problems.csv`;
    const buf = Buffer.from(csv, "utf8");
    writeFileSync(join(DIST, name), buf);
    files[name] = { hashed: name, sha256: sha256(buf), bytes: buf.length };
  }

  // 3. manifest object (before hashing HTML, which needs it injected)
  const manifest = {
    build: {
      buildId: null, // filled below from content hashes
      generator: "build.mjs (Node stdlib, zero dependencies)",
      timestamp,
      determinism: "SOURCE_DATE_EPOCH env or fixed default 2026-01-01T00:00:00Z; byte-identical for identical trees"
    },
    phases: phases.map((ph) => ({
      number: ph.number,
      id: ph.id,
      title: ph.title,
      prereqs: ph.prereqs,
      topics: ph.topics.length,
      labs: ph.labs.length,
      traps: ph.traps.length,
      bankSize: banks[ph.number - 1].problems.length
    })),
    pyodide: PYODIDE,
    math: mathCfg,
    budgets: BUDGETS,
    files
  };
  const contentHash = sha256(canonical(Object.fromEntries(
    Object.entries(files).filter(([k]) => k.startsWith("content/")).map(([k, v]) => [k, v.sha256])
  ))).slice(0, 12);
  manifest.build.buildId = contentHash;

  // 4. rewrite site HTML → dist (hashed refs + injected manifest)
  const siteFiles = ["index.html", "learn.html", "worksheets.html"];
  const manifestScript = "<script>window.PP_MANIFEST = " + canonical(manifest) + ";</script>";
  for (const name of siteFiles) {
    let html = readFileSync(join(ROOT, "site", name), "utf8");
    if (!html.includes("<!--PP_MANIFEST-->")) fail(`${name}: missing <!--PP_MANIFEST--> injection point`);
    // longest-first replacement to avoid prefix collisions
    const pairs = Object.entries(files).map(([orig, v]) => [orig, v.hashed]).sort((a, b) => b[0].length - a[0].length);
    for (const [orig, hashed] of pairs) {
      html = html.split(`"${orig}"`).join(`"${hashed}"`).split(`'${orig}'`).join(`'${hashed}'`);
    }
    html = html.replace("<!--PP_MANIFEST-->", () => manifestScript);
    writeFileSync(join(DIST, name), html);
    const buf = readFileSync(join(DIST, name));
    files[`site/${name}`] = { hashed: name, sha256: sha256(buf), bytes: buf.length };
  }

  // 5. pre-rendered worksheets (seed 20260101, 8 problems — same defaults as the runtime page)
  mkdirSync(join(DIST, "worksheets"), { recursive: true });
  for (const bank of banks) {
    const { exportObj, html } = renderWorksheetPage(bank.phase, bank, 20260101, 8, timestamp);
    let page = `<!DOCTYPE html>\n<html lang="en-SG">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Worksheet — Phase ${bank.phase} — Probability Portal</title>\n<meta name="color-scheme" content="light dark">\n<link rel="stylesheet" href="../${files["css/main.css"].hashed}">\n<link rel="stylesheet" href="../${files["css/print.css"].hashed}">\n<script>window.PP_MANIFEST = ${canonical(manifest)};</script>\n</head>\n<body data-page="worksheet-static">\n<main id="main" class="section">\n${html}\n<p class="print-only" style="margin-top:2rem">Generated deterministically from bank phase-${bank.phase} (seed 20260101, count 8) at build time — build ${contentHash}. Pre-rendered worksheets show math as TeX source by design; the runtime generator at worksheets.html renders with KaTeX.</p>\n</main>\n</body>\n</html>\n`;
    const pairs = Object.entries(files).map(([orig, v]) => [orig, v.hashed]).sort((a, b) => b[0].length - a[0].length);
    for (const [orig, hashed] of pairs) {
      if (orig.startsWith("css/")) page = page.split(`"${orig}"`).join(`"${hashed}"`);
    }
    const name = `worksheets/phase-${bank.phase}-worksheet.html`;
    writeFileSync(join(DIST, name), page);
    const buf = readFileSync(join(DIST, name));
    files[name] = { hashed: name, sha256: sha256(buf), bytes: buf.length };
    // companion JSON export
    const jname = `worksheets/phase-${bank.phase}-worksheet.json`;
    const jbuf = Buffer.from(canonical(exportObj) + "\n", "utf8");
    writeFileSync(join(DIST, jname), jbuf);
    files[jname] = { hashed: jname, sha256: sha256(jbuf), bytes: jbuf.length };
    // worksheetExport schema check on our own output
    // (validated in verify.mjs against schemas/worksheetExport.schema.json)
  }

  // 6. manifest.json itself (after all files known; NOT hashed — it is the lookup table)
  writeFileSync(join(DIST, "manifest.json"), canonical(manifest) + "\n");

  // 7. budget report
  const coreJs = Object.entries(files).filter(([k]) => k.startsWith("js/")).reduce((a, [, v]) => a + v.bytes, 0);
  const assetsTotal = Object.entries(files).filter(([k]) => k.startsWith("assets/")).reduce((a, [, v]) => a + v.bytes, 0);
  const perPhase = phases.map((ph) => files[`content/phase-0${ph.number}.json`].bytes);
  console.log("\nbuild summary");
  console.log(`  buildId:           ${contentHash}`);
  console.log(`  files:             ${Object.keys(files).length}`);
  console.log(`  core JS total:     ${coreJs} bytes (ceiling ${BUDGETS.coreJsMaxBytes}) ${coreJs <= BUDGETS.coreJsMaxBytes ? "OK" : "OVER BUDGET"}`);
  phases.forEach((ph, i) => console.log(`  phase ${ph.number} content:  ${perPhase[i]} bytes (ceiling ${BUDGETS.perPhaseContentMaxBytes}) ${perPhase[i] <= BUDGETS.perPhaseContentMaxBytes ? "OK" : "OVER BUDGET"}`));
  console.log(`  assets total:      ${(assetsTotal / 1048576).toFixed(2)} MB (ceiling ${(BUDGETS.assetsTotalMaxBytes / 1048576).toFixed(1)} MB) ${assetsTotal <= BUDGETS.assetsTotalMaxBytes ? "OK" : "OVER BUDGET"}`);
  if (coreJs > BUDGETS.coreJsMaxBytes) fail("core JS over budget");
  if (perPhase.some((b) => b > BUDGETS.perPhaseContentMaxBytes)) fail("phase content over budget");
  if (assetsTotal > BUDGETS.assetsTotalMaxBytes) fail("assets over budget");
  console.log("\ndone: dist/ ready (serve with `npm run serve`, or deploy dist/ as a static site).");
}

main();
