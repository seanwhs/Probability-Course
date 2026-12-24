"""Probability Portal — Lab: clinic screening base-rate trap (Phase 1, trap lab)

Trap:      Base-rate neglect / conditioning fallacy ("the test is 90% accurate,
           so a positive result means 90% chance of disease").
Scenario:  A clinic screens a large working-adult cohort for a condition with
           prevalence 2%. Test sensitivity 90%, specificity 95%.
           All three parameters are illustrative modeling parameters.
Seed:      numpy.random.default_rng(20260101), fixed for reproducibility.
Sample:    N = 100000 simulated adults.
Estimator: PPV = P(disease | positive) estimated by the fraction of diseased
           among test-positives; compared with the exact Bayes value.
Observe:   The estimate converges to ~0.269, not 0.90. As N grows the
           estimate tightens around the exact posterior; the false-positive
           pool (98% of cohort, 5% positive rate) dwarfs the true-positive
           pool (2% of cohort, 90% positive rate).
"""
import numpy as np

SEED = 20260101
N = 100_000
PREV, SENS, SPEC = 0.02, 0.90, 0.95


def run():
    rng = np.random.default_rng(SEED)
    disease = rng.random(N) < PREV
    positive = np.where(disease, rng.random(N) < SENS, rng.random(N) < 1 - SPEC)
    n_pos = int(positive.sum())
    ppv_est = float(disease[positive].mean()) if n_pos else 0.0
    ppv_exact = SENS * PREV / (SENS * PREV + (1 - SPEC) * (1 - PREV))
    npv_exact = SPEC * (1 - PREV) / ((1 - SENS) * PREV + SPEC * (1 - PREV))

    print(f"simulated {N} adults (seed {SEED})")
    print(f"test-positives: {n_pos} ({n_pos / N:.1%} of cohort)")
    print(f"true positives among them: {int((disease & positive).sum())}  |  false positives: {int((~disease & positive).sum())}")
    print(f"estimated PPV P(D|+): {ppv_est:.6f}")
    print(f"exact     PPV P(D|+): {ppv_exact:.6f}  ({ppv_exact * 100:.2f}%)")
    print(f"exact     NPV P(no D|-): {npv_exact:.6f}  ({npv_exact * 100:.2f}%)")
    print(f"observed: PPV is ~{ppv_exact / SENS:.1f}x smaller than the sensitivity — the base rate dominates.")
    return {
        "n": N,
        "n_positive": n_pos,
        "ppv_est": round(ppv_est, 6),
        "ppv_exact": round(ppv_exact, 6),
        "npv_exact": round(npv_exact, 6),
    }


def report(res):
    pass  # narrative already printed by run()


result = run()
if __name__ == "__main__":
    pass
