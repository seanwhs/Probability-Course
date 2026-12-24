#!/usr/bin/env python3
"""Probability Portal — regenerates docs/REPO-MANIFEST.md from the source tree.

The manifest documents the shipped source tree (never dist/, which is a
generated artifact): every file, its size in bytes, and its role. Sizes are
measured at generation time; roles come from a curated map. Re-run after
structural changes:

    python3 scripts/gen_manifest_doc.py

Deterministic: paths are walked in sorted order; no timestamps are emitted.
"""
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "docs", "REPO-MANIFEST.md")
EXCLUDE = {".git", "dist", "node_modules", "__pycache__"}

# Curated role map for the files whose role is not obvious from their name.
ROLES = {
    "build.mjs": "deterministic build: validate → hash-copy → manifest → HTML rewrite → pre-rendered worksheets → budget report",
    "validator.mjs": "minimal JSON Schema validator (explicit keyword subset), shared by build.mjs and verify.mjs",
    "verify.mjs": "Deliverable C — runnable verification checklist, sections A–G, exits non-zero on any failure",
    "VERIFY.md": "the checklist with stated pass conditions, plus manual-only gates (M1–M5)",
    "README.md": "portal overview: directory tree, commands, content model, runner and mastery contracts",
    "package.json": "npm scripts only — zero dependencies",
    ".gitignore": "ignores dist/ and Python caches",
    "deploy/_headers": "cache-control rules (Cloudflare Pages / Netlify syntax): immutable hashed assets, short-TTL manifest, hardened HTML",
    "deploy/hosting.md": "static-hosting guide (Cloudflare Pages / Netlify / GitHub Pages / nginx / file://) + cache-invalidation strategy",
    "css/tokens.css": "single source of truth: color, spacing, type scale, radii — light and dark themes",
    "css/main.css": "layout + components; imports tokens.css",
    "css/print.css": "print stylesheet: strips chrome, paginates, answer key on its own page",
    "js/app.js": "bootstrap: theme, global controls, per-page entry points (index / learn / worksheets)",
    "js/rigor.js": "Applied / Calculus / Measure-Theoretic switcher — author once, filter at render",
    "js/mastery.js": "localStorage mastery tracker: record, summary, export, import-merge, reset",
    "js/mathrender.js": "KaTeX loader (pinned + SRI + bounded timeout) with TeX-source fallback",
    "js/mdmath.js": "shared markdown + math-splitting pipeline (browser and Node build use the same file)",
    "js/render.js": "phase renderer: blocks, stories, labs, traps, self-checks; wires the lab runner",
    "js/labrunner.js": "Pyodide runner (page side): lazy, pinned, worker-first with main-thread fallback, bounded timeouts, actionable offline fallback",
    "js/labworker.js": "Pyodide runner (worker side): init/run message protocol, fresh package set per lab",
    "js/trapwidgets.js": "Phase 6 JS widget: await-inside-a-loop and shared-RNG-stream demo (no Python needed)",
    "js/worksheet.js": "runtime worksheet generator (mulberry32-seeded) + JSON/CSV bank exports",
    "site/index.html": "portal home: hero, phase cards, progress, preferences, course synopsis",
    "site/learn.html": "learning page: renders one phase from content JSON (?phase=N)",
    "site/worksheets.html": "worksheet generator + bank export UI",
    "content/math-config.json": "mathRenderConfig instance: KaTeX pin, SRI, timeout, fallback mode",
    "content/labs/expected-outputs.json": "pinned lab outputs used by scripts/smoke_labs.py and verify.mjs (F2–F4)",
    "scripts/gen_assets.py": "deterministic generator for every SVG/PNG asset (byte-identical re-runs)",
    "scripts/gen_manifest_doc.py": "regenerates docs/REPO-MANIFEST.md from the tree (this file)",
    "scripts/smoke_labs.py": "runs every Python lab locally, compares results to expected-outputs.json within tolerance",
}

SCHEMA_ROLES = {
    "story.schema.json": "case-study/scenario container (themes, parameters, understated tone)",
    "topics.schema.json": "phase content: topics, blocks, rigor levels, stories, labs, traps",
    "exams.schema.json": "problem banks: types, difficulty, tags, answers, solutions",
    "masteryState.schema.json": "localStorage mastery state + export envelope (pp.mastery.v1)",
    "worksheetExport.schema.json": "worksheet export envelope (pp.worksheet.v1)",
    "mathRenderConfig.schema.json": "math engine configuration (engine, pin, SRI, timeout, fallback)",
}

TUTORIAL_ROLES = {
    "OUTLINE.md": "Deliverable B outline: five parts with the fixed five-section structure",
    "part-1-mirror-audit-and-clean-scaffold.md": "Part 1 — Mirror audit & clean scaffold",
    "part-2-schemas-rigor-modes-and-math.md": "Part 2 — Schemas, rigor modes & math",
    "part-3-pyodide-labs-and-trap-widgets.md": "Part 3 — Pyodide labs & trap widgets",
    "part-4-singapore-case-studies-worksheets-and-graphics.md": "Part 4 — Singapore case studies, worksheets & graphics",
    "part-5-build-qa-mastery-a11y-and-hosting.md": "Part 5 — Build, QA, local mastery, a11y & static hosting",
}


def role_for(rel):
    if rel in ROLES:
        return ROLES[rel]
    if rel.startswith("schemas/"):
        return "JSON Schema: " + SCHEMA_ROLES.get(rel[len("schemas/"):], rel)
    if rel.startswith("docs/tutorial/"):
        return "Deliverable B — " + TUTORIAL_ROLES.get(os.path.basename(rel), "tutorial")
    if rel == "docs/REPO-MANIFEST.md":
        return "this file: file inventory with sizes and roles"
    if rel.startswith("content/phase-"):
        return "topics-schema instance: complete phase content"
    if rel.startswith("content/bank/"):
        return "exams-schema instance: problem bank for phase " + rel.split("phase-")[1][:2]
    if rel.startswith("content/labs/lab-") and rel.endswith(".py"):
        return "Pyodide lab (fixed seed, run() → result dict)"
    if rel.startswith("content/labs/lab-") and rel.endswith(".js"):
        return "JS widget lab code (Phase 6 await-demo)"
    if rel.startswith("assets/"):
        return "asset — generated by scripts/gen_assets.py"
    return "part of " + rel.split("/")[0] + "/"


def walk(rel_dir=""):
    entries = []
    base = os.path.join(ROOT, rel_dir) if rel_dir else ROOT
    for name in sorted(os.listdir(base)):
        if name in EXCLUDE:
            continue
        rel = os.path.join(rel_dir, name).replace(os.sep, "/") if rel_dir else name
        full = os.path.join(base, name)
        if os.path.isdir(full):
            entries.append((rel, True, 0))
            entries.extend(walk(rel))
        else:
            entries.append((rel, False, os.path.getsize(full)))
    return entries


def main():
    entries = walk()
    # group by top-level directory (or top-level file)
    groups = {}
    for rel, is_dir, size in entries:
        top = rel.split("/")[0] if "/" in rel else "(root)"
        groups.setdefault(top, []).append((rel, is_dir, size))

    lines = []
    lines.append("# REPO-MANIFEST — file inventory")
    lines.append("")
    lines.append("Generated by `scripts/gen_manifest_doc.py` from the source tree —")
    lines.append("run `python3 scripts/gen_manifest_doc.py` to refresh it after structural")
    lines.append("changes. Sizes are measured at generation time (bytes on disk). `dist/` is")
    lines.append("a generated artifact and is intentionally absent; rebuild it with")
    lines.append("`npm run build`.")
    lines.append("")
    lines.append("## Totals by area")
    lines.append("")
    lines.append("| Area | Files | Bytes | Role |")
    lines.append("|---|---:|---:|---|")
    area_roles = {
        "(root)": "build, verification, README",
        "assets": "SVG/PNG graphics (hero, cards, marks, OG, diagrams)",
        "content": "phase JSON, problem banks, labs, math config",
        "css": "tokens + layout + print styles",
        "deploy": "headers + hosting guide",
        "docs": "manifest + tutorial series",
        "js": "portal modules (no framework, no dependencies)",
        "schemas": "the six explicit JSON Schemas",
        "scripts": "asset/manifest generators + lab smoke tests",
        "site": "the three HTML pages",
    }
    for top in sorted(groups):
        files = [e for e in groups[top] if not e[1]]
        total = sum(e[2] for e in files)
        lines.append(f"| `{top}/` | {len(files)} | {total:,} | {area_roles.get(top, '')} |")
    lines.append("")

    for top in sorted(groups):
        title = "Repository root" if top == "(root)" else f"`{top}/`"
        lines.append(f"## {title}")
        lines.append("")
        lines.append("| File | Bytes | Role |")
        lines.append("|---|---:|---|")
        for rel, is_dir, size in groups[top]:
            if is_dir:
                continue
            lines.append(f"| `{rel}` | {size:,} | {role_for(rel)} |")
        lines.append("")

    lines.append("## Content inventory (curriculum at a glance)")
    lines.append("")
    lines.append("| Phase | Topics | Labs | Trap labs | Case studies | Bank |")
    lines.append("|---|---:|---:|---:|---:|---:|")
    import json
    for n in range(1, 7):
        with open(os.path.join(ROOT, "content", f"phase-0{n}.json"), encoding="utf-8") as fh:
            ph = json.load(fh)
        trap_labs = sum(1 for l in ph["labs"] if l.get("trap"))
        bank = json.load(open(os.path.join(ROOT, "content", "bank", f"phase-0{n}.problems.json"), encoding="utf-8"))
        lines.append(f"| {n}. {ph['title']} | {len(ph['topics'])} | {len(ph['labs'])} | {trap_labs} | {len(ph['stories'])} | {len(bank['problems'])} problems |")
    lines.append("")

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines))
    print("wrote", os.path.relpath(OUT, ROOT), len("\n".join(lines)), "bytes")


if __name__ == "__main__":
    main()
