"""Probability Portal — Lab: shared birthdays in a 40-person cohort (Phase 1)

Scenario:  A SkillsFuture-style study cohort of n=40 working adults; what is
           the chance at least two share a birthday (ignore leap days)?
Seed:      numpy.random.default_rng(20260102), fixed.
Sample:    M = 20000 simulated cohorts of 40 people.
Estimator: P(at least one shared birthday) = fraction of cohorts with a repeat.
Observe:   The simulation converges to the analytic value 1 - prod_{i=0}^{39}
           (365-i)/365 ≈ 0.8912 — far higher than the naive 40/365 ≈ 11% guess.
           Counting outcommes: 365^40 equally likely assignments; inclusion-
           exclusion or the complement product gives the exact answer.
"""
import numpy as np

SEED = 20260102
M = 20_000
NPEOPLE = 40


def run():
    rng = np.random.default_rng(SEED)
    days = rng.integers(0, 365, size=(M, NPEOPLE))
    # Sort each row and detect adjacent duplicates (repeat birthday).
    sorted_days = np.sort(days, axis=1)
    repeats = (sorted_days[:, 1:] == sorted_days[:, :-1]).any(axis=1)
    est = float(repeats.mean())
    exact = 1.0 - float(np.prod([(365 - i) / 365 for i in range(NPEOPLE)]))
    print(f"simulated {M} cohorts of {NPEOPLE} (seed {SEED})")
    print(f"estimated P(>=1 shared birthday) = {est:.5f}")
    print(f"analytic value                   = {exact:.5f}")
    print(f"naive guess n/365                = {NPEOPLE / 365:.4f} — off by a factor of ~{exact / (NPEOPLE / 365):.0f}")
    return {"m": M, "n": NPEOPLE, "est": round(est, 5), "exact": round(exact, 5)}


result = run()
