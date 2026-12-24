"""Probability Portal — Lab: Poisson thinning & superposition (Phase 6)

Scenario:  A service counter receives two independent arrival streams:
           walk-ins ~ Poisson(3/hour), referrals ~ Poisson(5/hour)
           (illustrative modeling parameters). Combined stream is
           Poisson(8/hour); each combined arrival belongs to walk-ins with
           probability 3/8 (thinning) independently.
Seed:      numpy.random.default_rng(20260602), fixed.
Sample:    N = 200000 hours.
Estimator: mean/variance of the thinned stream vs λ1 = 3; correlation
           between the two thinned counts (must be 0).
Observe:   Stream 1 has mean ≈ 3 AND variance ≈ 3 (Poisson signature), and
           corr(N1, N2) ≈ 0 despite both being derived from the SAME count —
           thinning manufactures independence. Superposition is the mirror:
           sum of independent Poissons is Poisson(λ1 + λ2).
"""
import math

import numpy as np

SEED = 20260602
N = 200_000
L1, L2 = 3.0, 5.0


def run():
    rng = np.random.default_rng(SEED)
    total = rng.poisson(L1 + L2, N)
    marks = rng.random(total.sum()) < L1 / (L1 + L2)
    ends = np.cumsum(total)
    starts = np.r_[0, ends[:-1]]
    n1 = np.array([marks[s:e].sum() for s, e in zip(starts, ends)])
    n2 = total - n1

    lam30 = (L1 + L2) / 2  # 30-minute window
    p_busy = 1 - sum(math.exp(-lam30) * lam30**k / math.factorial(k) for k in range(6))
    print(f"combined stream Poisson({L1 + L2:g}/h) thinned with p = {L1 / (L1 + L2):g}")
    print(f"stream 1 (walk-ins):  mean = {float(n1.mean()):.4f} (theory {L1:g}), variance = {float(n1.var()):.4f} (theory {L1:g})")
    print(f"stream 2 (referrals): mean = {float(n2.mean()):.4f} (theory {L2:g}), variance = {float(n2.var()):.4f} (theory {L2:g})")
    print(f"corr(N1, N2) = {float(np.corrcoef(n1, n2)[0, 1]):+.4f}  (theory 0 — the streams are independent)")
    print(f"P(>5 arrivals in 30 min) for the combined stream ~ Poisson({lam30:g}): {p_busy:.4f}")
    print("observe: variance ≈ mean for both thinned streams — the Poisson signature — and zero correlation.")
    return {
        "mean1": round(float(n1.mean()), 4),
        "var1": round(float(n1.var()), 4),
        "mean2": round(float(n2.mean()), 4),
        "var2": round(float(n2.var()), 4),
        "corr": round(float(np.corrcoef(n1, n2)[0, 1]), 4),
        "p_busy_30min": round(p_busy, 4),
    }


result = run()

