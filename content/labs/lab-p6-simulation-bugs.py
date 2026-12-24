"""Probability Portal — Lab: simulation bugs — shared RNG state & non-reproducible seeds (Phase 6, trap lab)

Traps:    (1) SHARED RNG STATE: two estimators fed from ONE numpy stream are
              silently coupled — refactor the call order and every number
              changes even with the same seed. Fix: one independent stream per
              independent quantity (default_rng(seed_a), default_rng(seed_b)).
          (2) NON-REPRODUCIBLE REPPLICATIONS: calling default_rng(same_seed)
              inside the replication loop makes every replication identical —
              the Monte-Carlo variance estimate collapses to 0 and the
              standard error is a lie. Fix: spawn child streams with
              SeedSequence(seed).spawn(n) so replications are independent AND
              the whole experiment is reproducible from one master seed.
Seed:     master seed 20260604 via SeedSequence().spawn — fixed.
Sample:   N = 20000 replications.
Estimator: mean/std of Exp(1) draws, estimated two ways (shared vs split
          streams) plus the buggy same-seed loop.
Observe:  shared vs split streams give DIFFERENT means for the same master
          seed; the same-seed loop gives std ≈ 0 — a dead giveaway.
"""
import numpy as np

SEED = 20260604
N = 20_000
DRAWS = 50


def run():
    # (1) shared stream: two estimators from one RNG
    shared = np.random.default_rng(SEED)
    a1 = shared.exponential(1.0, (N, DRAWS)).mean(axis=1)
    b1 = shared.exponential(1.0, (N, DRAWS)).mean(axis=1)
    # (1-fix) independent streams per estimator
    sa, sb = np.random.SeedSequence(SEED).spawn(2)
    a2 = np.random.default_rng(sa).exponential(1.0, (N, DRAWS)).mean(axis=1)
    b2 = np.random.default_rng(sb).exponential(1.0, (N, DRAWS)).mean(axis=1)
    print(f"(1) shared stream: mean_A = {float(a1.mean()):.6f}, mean_B = {float(b1.mean()):.6f}")
    print(f"    split streams: mean_A = {float(a2.mean()):.6f}, mean_B = {float(b2.mean()):.6f}")
    print(f"    → the pairs differ (same master seed, different samples): call order is part of the state.")

    # (2) the same-seed-inside-the-loop bug
    buggy = np.array([np.random.default_rng(SEED).exponential(1.0, DRAWS).mean() for _ in range(200)])
    print(f"(2) same seed inside the loop: mean = {float(buggy.mean()):.6f}, std = {float(buggy.std()):.6f}")
    print(f"    → std ≈ 0: every 'replication' is identical; the SE is a lie.")
    # fix: spawn independent child seeds
    children = np.random.SeedSequence(SEED).spawn(200)
    fixed = np.array([np.random.default_rng(c).exponential(1.0, DRAWS).mean() for c in children])
    print(f"    fixed with SeedSequence().spawn: mean = {float(fixed.mean()):.6f}, std = {float(fixed.std()):.6f}")
    print(f"    → independent replications AND reproducible from the master seed {SEED}.")
    print("observe: three symptoms — refactor-sensitive results, schedule-sensitive results,")
    print("         zero-variance replications — all share one cause: seed discipline.")
    return {
        "shared_mean_a": round(float(a1.mean()), 6),
        "shared_mean_b": round(float(b1.mean()), 6),
        "split_mean_a": round(float(a2.mean()), 6),
        "split_mean_b": round(float(b2.mean()), 6),
        "buggy_std": round(float(buggy.std()), 8),
        "fixed_std": round(float(fixed.std()), 6),
        "fixed_mean": round(float(fixed.mean()), 6),
    }


result = run()
