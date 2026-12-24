"""Probability Portal — Lab: CLT tail misuse (Phase 5, trap lab)

Trap:      Using the CLT to price TAIL probabilities. The CLT is a statement
           about the CENTER of the sample-mean distribution: convergence of
           P(X̄ ≤ μ + c·σ/√n) happens first in the middle and last in the
           tails, and heavy-tailed populations (lognormal, skewness 6.18)
           converge very slowly — Berry–Esseen bounds scale with the third
           moment, so skew is the enemy.
Scenario:  X ~ Lognormal(0, 1): mean 1.6487, sd 2.1612, skewness 6.1849
           (finite variance, heavy right tail). Sample means at n = 1, 30,
           1000; threshold c = μ + 1·σ/√n (the "1-sigma point").
Seed:      numpy.random.default_rng(20260501), fixed.
Sample:    N = 200000 replications per n.
Estimator: MC P(X̄ > c) vs the CLT normal approximation 1 − Φ(1) = 0.1587.
Observe:   Relative error: 74% (n=1) → 10% (n=30) → 1.0% (n=1000). The same
           computation for Exponential(1) at n=30 lands within 0.1%.
           Never trust a 1–2% CLT tail estimate at moderate n for skewed data.
"""
import math

import numpy as np

SEED = 20260501
N = 200_000


def run():
    mux = math.exp(0.5)
    varx = (math.exp(1) - 1) * math.exp(1)
    sdx = math.sqrt(varx)
    print(f"X ~ Lognormal(0,1): mean {mux:.4f}, sd {sdx:.4f}, skewness {(math.exp(1) + 2) * math.sqrt(math.exp(1) - 1):.4f}")
    out = {}
    for n in (1, 30, 1000):
        rng = np.random.default_rng(SEED + (0 if n == 1 else (1 if n == 30 else 2)))
        means = rng.lognormal(0, 1, size=(N, n)).mean(axis=1)
        c = mux + sdx / math.sqrt(n)
        mc = float((means > c).mean())
        clt = 0.5 * (1 - math.erf(1 / math.sqrt(2)))  # 1 - Φ(1)
        rel = abs(clt - mc) / mc
        print(f"n = {n:>5}: P(X̄ > μ + σ/√n)  MC = {mc:.6f}   CLT = {clt:.6f}   relative error = {rel * 100:.1f}%")
        out[f"n{n}_mc"] = round(mc, 6)
        out[f"n{n}_rel_err"] = round(rel, 4)
    rng = np.random.default_rng(SEED + 3)
    means = rng.exponential(1.0, size=(N, 30)).mean(axis=1)
    c = 1 + math.sqrt(1 / 30)
    mc = float((means > c).mean())
    rel = abs(0.5 * (1 - math.erf(1 / math.sqrt(2))) - mc) / mc
    print(f"contrast — X ~ Exp(1) at n=30: MC = {mc:.6f}, relative error = {rel * 100:.2f}% (light tail, fast convergence)")
    out["exp30_mc"] = round(mc, 6)
    out["exp30_rel_err"] = round(rel, 4)
    print("observe: the error decays like 1/√n times a skewness constant, not magically at n=30.")
    return out


result = run()
