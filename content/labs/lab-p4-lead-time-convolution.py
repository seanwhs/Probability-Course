"""Probability Portal — Lab: port lead-time convolution (Phase 4)

Scenario:  A shipment's door-to-door lead time is the SUM of independent
           stages (all durations illustrative modeling parameters):
             S1 documentation    ~ Exp(rate 2/day)    mean 0.50 d
             S2 processing       ~ Gamma(3, rate 2/d) mean 1.50 d
           Two-stage exact case: S = S1 + S2, both exponential — the density
           is the convolution f_S(s) = λ1λ2 (e^{−λ2 s} − e^{−λ1 s})/(λ1 − λ2).
Seed:      numpy.random.default_rng(20260401), fixed.
Sample:    N = 200000 simulated shipments.
Estimator: P(S > 3) by Monte Carlo vs the closed-form convolution tail
           P(S > 3) = (λ2 e^{−3λ1} − λ1 e^{−3λ2})/(λ2 − λ1).
Observe:   The sum of two exponentials with different rates is NOT exponential
           (it is hypoexponential): its density starts at 0, peaks, and has a
           heavier-than-exponential shoulder. E[S] = 1/λ1 + 1/λ2 = 1.5 d, and
           tail probabilities are what lead-time SLAs care about.
"""
import math

import numpy as np

SEED = 20260401
N = 200_000
L1, L2 = 2.0, 1.0


def run():
    rng = np.random.default_rng(SEED)
    s1 = rng.exponential(1 / L1, N)
    s2 = rng.exponential(1 / L2, N)
    s = s1 + s2
    est = float((s > 3).mean())
    exact = (L2 * math.exp(-L1 * 3) - L1 * math.exp(-L2 * 3)) / (L2 - L1)
    print(f"two independent legs: docs Exp({L1:g}/d) + shipping Exp({L2:g}/d)")
    print(f"E[S] = {L1 and 1 / L1 + 1 / L2:.4f} days  (additivity of expectation, no independence needed)")
    print(f"P(S > 3) exact (convolution) = {exact:.6f}")
    print(f"P(S > 3) simulated           = {est:.5f}")
    print(f"density of S at s=0+ is 0 (f_S(0+) = 0) even though both legs start at their max rate —")
    print(f"that is the convolution smoothing two exponentials into a hypoexponential.")
    print(f"practical read: a 3-day deadline fails ~{exact * 100:.1f}% of shipments even though each leg alone is fast.")
    return {
        "mean_S_est": round(float(s.mean()), 4),
        "mean_S_exact": round(1 / L1 + 1 / L2, 4),
        "p_gt3_est": round(est, 5),
        "p_gt3_exact": round(exact, 6),
    }


result = run()
