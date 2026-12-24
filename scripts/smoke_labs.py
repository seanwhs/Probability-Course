#!/usr/bin/env python3
"""Probability Portal — lab smoke tests (Deliverable C, math/simulation checks).

Runs every content/labs/lab-p*.py, captures its `result` dict, and compares it
against content/labs/expected-outputs.json within stated tolerances.

Modes:
  python3 scripts/smoke_labs.py            # verify against pinned outputs
  python3 scripts/smoke_labs.py --update   # re-pin outputs after an intentional change

Pass condition: every lab's result matches the pinned output within tolerance
(numeric: relative 2e-3 or absolute 1e-4 for near-zero values; booleans exact;
strings exact). Deterministic seeds make the match exact in practice — the
tolerance guards only against minor float-formatting differences.
"""
import importlib.util
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LABS_DIR = ROOT / "content" / "labs"
EXPECTED = LABS_DIR / "expected-outputs.json"

TOL_REL = 2e-3
TOL_ABS = 1e-4


def load_lab(path):
    spec = importlib.util.spec_from_file_location(path.stem, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.result


def compare(pinned, got, path=""):
    """Recursive comparison with tolerances. Returns list of (path, pinned, got)."""
    diffs = []
    if isinstance(pinned, dict) and isinstance(got, dict):
        for key in pinned:
            if key not in got:
                diffs.append((f"{path}.{key}", pinned[key], "<missing>"))
            else:
                diffs += compare(pinned[key], got[key], f"{path}.{key}")
        for key in got:
            if key not in pinned:
                diffs.append((f"{path}.{key}", "<not pinned>", got[key]))
    elif isinstance(pinned, list) and isinstance(got, list):
        if len(pinned) != len(got):
            diffs.append((path, f"len {len(pinned)}", f"len {len(got)}"))
        else:
            for i, (p, g) in enumerate(zip(pinned, got)):
                diffs += compare(p, g, f"{path}[{i}]")
    elif isinstance(pinned, bool) or isinstance(got, bool):
        if pinned != got:
            diffs.append((path, pinned, got))
    elif isinstance(pinned, (int, float)) and isinstance(got, (int, float)):
        if abs(pinned) <= TOL_ABS and abs(got) <= TOL_ABS:
            ok = abs(pinned - got) <= TOL_ABS
        else:
            ok = abs(pinned - got) <= TOL_REL * max(abs(pinned), abs(got))
        if not ok:
            diffs.append((path, pinned, got))
    else:
        if pinned != got:
            diffs.append((path, pinned, got))
    return diffs


def main():
    update = "--update" in sys.argv
    lab_files = sorted(LABS_DIR.glob("lab-p*.py"))
    pinned = {}
    if EXPECTED.exists() and not update:
        pinned = json.loads(EXPECTED.read_text())

    failures = 0
    results = {}
    for lab in lab_files:
        name = lab.stem
        try:
            res = load_lab(lab)
        except Exception as err:  # noqa: BLE001
            print(f"FAIL {name}: raised {type(err).__name__}: {err}")
            failures += 1
            continue
        results[name] = res
        if update:
            print(f"PINNED {name} ({len(res)} keys)")
            continue
        if name not in pinned:
            print(f"FAIL {name}: no pinned output — run with --update after reviewing")
            failures += 1
            continue
        diffs = compare(pinned[name], res)
        if diffs:
            failures += 1
            print(f"FAIL {name}: {len(diffs)} difference(s)")
            for dpath, p, g in diffs[:8]:
                print(f"    {dpath}: pinned={p} got={g}")
        else:
            print(f"PASS {name} ({len(res)} keys within tolerance)")

    if update:
        EXPECTED.write_text(json.dumps(results, indent=2, sort_keys=True) + "\n")
        print(f"\nWrote pinned outputs for {len(results)} labs → {EXPECTED}")
        return 0
    total = len(lab_files)
    print(f"\n{'ALL PASS' if failures == 0 else 'FAILURES PRESENT'}: {total - failures}/{total} labs within tolerance")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
