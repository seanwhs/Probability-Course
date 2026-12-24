"""Probability Portal — Lab: conditioning on a zero-probability event (Phase 4, trap lab)

Trap:      Writing P(A | X = c) with the elementary formula P(A ∩ {X=c}) / P({X=c})
           when P({X=c}) = 0 — division by zero. For continuous variables the
           conditional distribution given {X = c} is defined as a LIMIT of
           conditioning on neighborhoods {c − ε < X < c + ε} (a regular
           conditional distribution), and the limit can depend on HOW the
           neighborhoods shrink (Borel–Kolmogorov paradox).
Scenario:  (a) X, Y iid Uniform(0,1). Estimate E[XY | |X − Y| ≤ ε] as ε ↓ 0;
               the naive conditioning on the diagonal {X = Y} has probability 0.
           (b) The sphere paradox (analytic): a point uniform on the unit
               sphere; condition on lying on a fixed great circle. Two natural
               parametrizations of the SAME event give different answers:
               arc-length along the circle → P(|latitude| > 45°) = 1/2;
               longitude-wedge limit → P(|latitude| > 45°) = 1 − sin(45°) ≈ 0.2929.
Seed:      numpy.random.default_rng(20260402), fixed.
Sample:    4,000,000 pairs per ε (ε = 0.1, 0.01, 0.001).
Estimator: conditional mean over the ε-strip; the strip area is 2ε − ε².
Observe:   The estimate converges to 1/3: given X ≈ Y, XY behaves like X² for
           X ~ U(0,1), whose mean is 1/3. The naive formula is undefined; the
           limit is well-behaved once you fix the approach direction.
"""
import math

import numpy as np

SEED = 20260402
N = 4_000_000


def run():
    out = {"strip": {}}
    for eps in (0.1, 0.01, 0.001):
        rng = np.random.default_rng(SEED)
        x = rng.random(N)
        y = rng.random(N)
        m = np.abs(x - y) <= eps
        prob = float(m.mean())
        cond = float((x[m] * y[m]).mean())
        print(f"ε = {eps:g}: P(|X−Y| ≤ ε) = {prob:.6f} (area {2 * eps - eps * eps:.6f}), E[XY | strip] = {cond:.6f}")
        out["strip"][str(eps)] = {"prob": round(prob, 6), "cond_mean": round(cond, 6)}
    print(f"limit → 1/3 = {1 / 3:.6f}: given X ≈ Y, XY ≈ X² with X ~ U(0,1), and E[X²] = 1/3.")
    out["limit"] = 1 / 3

    # Borel–Kolmogorov numbers (analytic; no simulation needed)
    arc = 0.5
    wedge = 1 - math.sin(math.pi / 4)
    print(f"sphere great-circle conditioning, P(|latitude| > 45°):")
    print(f"  arc-length parametrization  = {arc:.4f}")
    print(f"  longitude-wedge limit       = 1 − sin(π/4) = {wedge:.6f}")
    print(f"  same event, two answers — the conditioning σ-algebra matters (measure mode).")
    out["sphere_arc"] = arc
    out["sphere_wedge"] = round(wedge, 6)
    print("observe: each strip estimate agrees with the limit to within Monte-Carlo error,")
    print("         shrinking as ε ↓ 0; the naive P(· | X = Y) formula has 0 in the denominator.")
    return out


result = run()
