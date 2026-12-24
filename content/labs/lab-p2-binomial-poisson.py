"""Probability Portal — Lab: Binomial→Poisson misapplied approximation (Phase 2, trap lab)

Trap:      Using the Poisson approximation to the Binomial when λ = np is not
           small. The rule of thumb: n large, p small, λ = np moderate
           (roughly λ ≤ 10 AND p ≤ 0.05 keeps relative error small in the
           body; far tails need extra care).
Scenario:  (a) BAD: n=20 services, p=0.5 delay probability (λ=10).
           (b) GOOD: n=200 containers, p=0.01 flag rate (λ=2).
           Parameters are illustrative modeling parameters.
Seed:      numpy.random.default_rng(20260201) for the empirical check.
Sample:    S = 100000 Binomial(20, 0.5) draws.
Estimator: exact binomial tail P(X ≤ 5) vs Poisson(λ) tail; relative error.
Observe:   BAD case: Poisson(10) overestimates the lower tail by ~224%
           (0.0671 vs 0.0207). GOOD case: relative error ≈ 0.3%.
           Skew matters: Binomial(20,0.5) is symmetric, Poisson(10) is not.
"""
import math

import numpy as np

SEED = 20260201
S = 100_000


def run():
    out = {}
    # (a) bad approximation
    n, p = 20, 0.5
    exact_le5 = sum(math.comb(n, k) * p**k * (1 - p) ** (n - k) for k in range(6))
    lam = n * p
    pois_le5 = sum(math.exp(-lam) * lam**k / math.factorial(k) for k in range(6))
    rel_bad = (pois_le5 - exact_le5) / exact_le5
    print(f"(a) Binomial(n=20, p=0.5), λ={lam}:")
    print(f"    exact   P(X≤5) = {exact_le5:.6f}")
    print(f"    Poisson P(X≤5) = {pois_le5:.6f}")
    print(f"    relative error = {rel_bad * 100:+.1f}%  (Poisson is {pois_le5 / exact_le5:.2f}× the exact value)")
    out["bad_exact_le5"] = round(exact_le5, 6)
    out["bad_poisson_le5"] = round(pois_le5, 6)
    out["bad_rel_err"] = round(rel_bad, 4)

    # (b) good approximation
    n, p = 200, 0.01
    exact = (1 - p) ** n + n * p * (1 - p) ** (n - 1)
    pois = math.exp(-2) * (1 + 2)
    rel_good = (pois - exact) / exact
    print(f"(b) Binomial(n=200, p=0.01), λ=2:")
    print(f"    exact   P(X≤1) = {exact:.6f}")
    print(f"    Poisson P(X≤1) = {pois:.6f}")
    print(f"    relative error = {rel_good * 100:+.2f}%")
    out["good_exact"] = round(exact, 6)
    out["good_poisson"] = round(pois, 6)
    out["good_rel_err"] = round(rel_good, 4)

    # empirical check of (a)
    rng = np.random.default_rng(SEED)
    draws = rng.binomial(20, 0.5, S)
    est = float((draws <= 5).mean())
    print(f"    simulation (seed {SEED}, {S} draws): P(X≤5) = {est:.6f}")
    out["bad_sim_le5"] = round(est, 6)
    print("observe: the approximation is about the TAIL SHAPE, not just the mean —")
    print("         a symmetric binomial has thin lower tail; Poisson(10) does not.")
    return out


result = run()
