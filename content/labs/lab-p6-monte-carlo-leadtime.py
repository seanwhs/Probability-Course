"""Probability Portal — Lab: Monte Carlo port lead time (Phase 6)

Scenario:  Five independent stages (all illustrative modeling parameters):
             S1 documentation ~ Exp(2/day)          mean 0.50 d
             S2 processing    ~ Gamma(3, rate 2/d)  mean 1.50 d
             S3 sea freight   ~ Uniform(3, 6) d     mean 4.50 d
             S4 rail leg      ~ Gamma(2, rate 4/d)  mean 0.50 d
             S5 customs       ~ U{1, 2} whole days  mean 1.50 d
           No closed form for the 5-fold convolution → Monte Carlo is the
           right tool. Deadline: 10 days door-to-door.
Seed:      numpy.random.default_rng(20260604), fixed.
Sample:    N = 200000 simulated shipments.
Estimator: P(S > 10) with a normal-approximation 95% CI half-width
           1.96·√(p(1−p)/N).
Observe:   P(S > 10) ≈ 0.1505 ± 0.0016 (95% CI); E[S] ≈ 8.5 days; the 90th
           percentile ≈ 10.4 days. Relative error shrinks like 1/√N: at
           N = 200000 the CI half-width is ~0.0016 — state your precision.
"""
import math

import numpy as np

SEED = 20260604
N = 200_000


def run():
    rng = np.random.default_rng(SEED)
    s1 = rng.exponential(1 / 2, N)
    s2 = rng.gamma(3, 1 / 2, N)
    s3 = rng.uniform(3, 6, N)
    s4 = rng.gamma(2, 1 / 4, N)
    s5 = rng.integers(1, 3, N).astype(float)
    s = s1 + s2 + s3 + s4 + s5

    p = float((s > 10).mean())
    half = 1.96 * math.sqrt(p * (1 - p) / N)
    print(f"simulated {N} five-stage shipments (seed {SEED})")
    print(f"E[S]        = {float(s.mean()):.4f} days (sum of stage means = {0.5 + 1.5 + 4.5 + 0.5 + 1.5:.2f})")
    print(f"P(S > 10 d) = {p:.5f} ± {half:.5f} (95% CI half-width, normal approx)")
    print(f"P90(S)      = {float(np.percentile(s, 90)):.3f} days   P99(S) = {float(np.percentile(s, 99)):.3f} days")
    print(f"stage contributions to E[S]: docs 0.50, processing 1.50, sea 4.50, rail 0.50, customs 1.50")
    print("observe: doubling N halves the CI width (1/√N); the deadline risk lives in the")
    print("         right tail of the convolution, which no single-stage analysis shows.")
    return {
        "mean_S": round(float(s.mean()), 4),
        "p_gt10": round(p, 5),
        "ci_half": round(half, 5),
        "p90": round(float(np.percentile(s, 90)), 3),
        "p99": round(float(np.percentile(s, 99)), 3),
    }


result = run()
