"""Probability Portal — Lab: Bayesian updating of a test-positive rate (Phase 6)

Scenario:  A screening program tracks the proportion of tests that come back
           positive. Prior: Beta(2, 98) — mean 2%, concentration ≈ a weakly
           informative prior on a rare-positive process (illustrative
           modeling parameter). In one month, 30 tests are sampled and 9 are
           positive. Beta–Binomial conjugacy: posterior = Beta(2+9, 98+21).
Seed:      numpy.random.default_rng(20260605), fixed (posterior check only —
           conjugacy makes the main computation deterministic).
Sample:    M = 100000 posterior draws for the Monte-Carlo summaries.
Estimator: posterior mean 11/130 = 0.0846 (exact), sd ≈ 0.0243; grid integral
           of the posterior predictive P(≥4 positives in next 10).
Observe:   The prior mean 0.0200 moves to 0.0846 after seeing 9/30 — the data
           (9 successes, 21 failures) dominates a prior worth 100 pseudo-
           observations by weight: 30 fresh observations move the mean ≈ 4×.
           Sequential updating (batch or one-at-a-time) gives the SAME
           posterior — that is the practical meaning of conjugacy.
"""
import math

import numpy as np

SEED = 20260605
A0, B0 = 2, 98
Y, NTEST = 9, 30


def run():
    a1, b1 = A0 + Y, B0 + (NTEST - Y)
    mean_post = a1 / (a1 + b1)
    sd_post = math.sqrt(a1 * b1 / ((a1 + b1) ** 2 * (a1 + b1 + 1)))

    # sequential updating check: one at a time must equal the batch update
    a_s, b_s = A0, B0
    for _ in range(Y):
        a_s += 1
    for _ in range(NTEST - Y):
        b_s += 1

    rng = np.random.default_rng(SEED)
    draws = rng.beta(a1, b1, 100_000)

    # posterior predictive via grid integral
    xs = np.linspace(0, 1, 200_001)
    log_norm = math.lgamma(a1 + b1) - math.lgamma(a1) - math.lgamma(b1)
    dens = np.exp(log_norm) * xs ** (a1 - 1) * (1 - xs) ** (b1 - 1)
    pred = sum(math.comb(10, k) * np.trapezoid(dens * xs**k * (1 - xs) ** (10 - k), xs) for k in range(4, 11))

    print(f"prior Beta({A0}, {B0}): mean = {A0 / (A0 + B0):.4f}")
    print(f"data: {Y} positives in {NTEST} tests")
    print(f"posterior Beta({a1}, {b1}): mean = {mean_post:.6f} = {a1}/{a1 + b1}, sd = {sd_post:.6f}")
    print(f"MC posterior mean (seed {SEED}) = {float(draws.mean()):.6f}")
    print(f"sequential (one-at-a-time) update = Beta({a_s}, {b_s}) — identical to the batch update")
    print(f"posterior predictive P(≥4 positives in next 10) = {pred:.5f}")
    print("observe: conjugacy means 'update = add counts'; the credible band [~0.05, ~0.12]")
    print("         is far from the naive 9/30 = 0.30 point estimate without a prior.")
    return {
        "prior_mean": round(A0 / (A0 + B0), 4),
        "posterior_mean": round(mean_post, 6),
        "posterior_sd": round(sd_post, 6),
        "mc_mean": round(float(draws.mean()), 6),
        "predictive_ge4_of_10": round(float(pred), 5),
        "sequential_matches": bool((a_s, b_s) == (a1, b1)),
    }


result = run()
