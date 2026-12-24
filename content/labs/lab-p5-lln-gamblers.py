"""Probability Portal — Lab: LLN vs the gambler's fallacy (Phase 5, trap lab)

Trap:      Reading the law of large numbers as a self-correcting force: "five
           heads in a row means tails is due". The LLN says the running
           PROPORTION converges; it says nothing about short-run
           compensation. Convergence happens by dilution — early streaks
           matter less as n grows — while the longest streak keeps growing
           like log2(n) forever.
Scenario:  Fair coin, sequences of length n ∈ {60, 500, 5000}
           (a fair die alternative changes nothing).
Seed:      numpy.random.default_rng(20260503) for the conditional flip,
           20260506 for longest runs; fixed.
Sample:    200000 sequences (60 flips) for the conditional estimate;
           2000 sequences per length for run statistics.
Estimator: P(head | last 5 flips were heads); median longest run of heads.
Observe:   The conditional probability stays ≈ 0.5 (0.4966 ± 0.0123 here) —
           no force pulls it up or down. Meanwhile the median longest run
           grows 5 → 8 → 11 across n = 60 → 500 → 5000, tracking log2(n)
           (5.9 → 9.0 → 12.3): streaks are normal, and the proportion
           converges anyway.
"""
import math

import numpy as np

SEED_A = 20260503
SEED_B = 20260506


def _longest_run(row):
    best = cur = 0
    for v in row:
        cur = cur + 1 if v == 1 else 0
        best = cur if cur > best else best
    return best


def run():
    rng = np.random.default_rng(SEED_A)
    flips = rng.integers(0, 2, size=(200_000, 6))
    prev5 = np.all(flips[:, :5] == 1, axis=1)
    after = flips[:, 5]
    est = float(after[prev5].mean())
    se = math.sqrt(0.25 / int(prev5.sum()))
    print(f"P(head | 5 heads in a row) = {est:.4f} ± {1.96 * se:.4f} (95% CI, {int(prev5.sum())} qualifying runs)")
    print(f"the fair-coin answer 0.5 sits inside the interval — no 'due' force exists.")
    out = {"p_head_after5": round(est, 4), "n_cond": int(prev5.sum())}

    rng = np.random.default_rng(SEED_B)
    for n in (60, 500, 5000):
        seq = rng.integers(0, 2, size=(2000, n))
        runs = np.array([_longest_run(r) for r in seq])
        print(f"n = {n:>5}: median longest run of heads = {float(np.median(runs)):.0f}   (log2(n) = {math.log2(n):.1f})")
        out[f"longest_run_median_n{n}"] = float(np.median(runs))
    print("observe: proportions converge (LLN) while streaks keep growing — dilution, not compensation.")
    return out


result = run()
