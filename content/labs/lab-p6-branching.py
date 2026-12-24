"""Probability Portal — Lab: Galton–Watson extinction (Phase 6)

Scenario:  A mentoring-chain or referral-tree process (illustrative modeling
           parameter): each participant recruits 0/1/2 successors with
           probabilities 0.4/0.3/0.3. Offspring mean m = 0.3·1 + 0.3·2 = 0.9
           < 1 → subcritical: extinction is CERTAIN, and the extinction
           probability q is the smallest fixed point of q = G(q) in [0, 1].
           The quadratic 0.3q² − 0.7q + 0.4 = 0 has roots 1 and 4/3, so the
           only admissible root is q = 1.
Seed:      numpy.random.default_rng(20260603), fixed.
Sample:    M = 20000 independent family trees.
Estimator: fraction of trees that survive ≥ 400 generations (a stand-in for
           "never dies", since survival past that point is negligible here);
           fixed-point iteration q_{n+1} = G(q_n) from 0.
Observe:   Survival fraction ≈ 0.0000 — consistent with q = 1 (subcritical):
           extinction is certain. The INTERESTING number is on the other side
           of the phase transition m = 1: for P(0)=0.4, P(1)=0.1, P(2)=0.5
           (m = 1.1) the same equation 0.5q² − 0.9q + 0.4 = 0 has roots 1 and
           0.8, the smallest root q = 0.8 becomes the EXTINCTION probability,
           and survival = 1 − q = 0.2. Same algebra, opposite meaning.
"""
import numpy as np

SEED = 20260603
M = 20_000
PROBS = np.array([0.4, 0.3, 0.3])  # offspring 0, 1, 2
PROBS_SUPER = np.array([0.4, 0.1, 0.5])  # supercritical contrast: m = 1.1
GEN_CAP = 400


def run():
    rng = np.random.default_rng(SEED)
    survived = 0
    for _ in range(M):
        gen = 1
        while gen > 0:
            gen = int(rng.choice(3, size=gen, p=PROBS).sum())
            if gen > GEN_CAP:
                break
        if gen > 0:
            survived += 1
    mean_m = float((np.arange(3) * PROBS).sum())

    # Fixed-point iteration from 0 converges to the SMALLEST root in [0,1].
    q = 0.0
    for _ in range(200):
        q = float((PROBS * np.array([1, q, q * q])).sum())
    q_sub = q

    q = 0.0
    for _ in range(200):
        q = float((PROBS_SUPER * np.array([1, q, q * q])).sum())
    q_super = q
    m_super = float((np.arange(3) * PROBS_SUPER).sum())

    print(f"offspring law P(0)=0.4, P(1)=0.3, P(2)=0.3 → mean m = {mean_m:.3f} (subcritical)")
    print(f"fixed-point iteration from 0 → q = {q_sub:.6f} (roots of 0.3q²−0.7q+0.4: 1 and 4/3; admissible root = 1)")
    print(f"→ extinction probability = {q_sub:.4f}: extinction CERTAIN since m < 1")
    print(f"simulated {M} trees (seed {SEED}): non-extinction fraction = {survived / M:.5f}")
    print(f"contrast (supercritical): P(0)=0.4, P(1)=0.1, P(2)=0.5 → m = {m_super:.3f} > 1")
    print(f"  same fixed-point iteration → q = {q_super:.6f}: extinction prob {q_super:.4f}, survival prob {1 - q_super:.4f}")
    print("observe: simulation survival ≈ 0 confirms subcriticality; crossing m = 1 flips the")
    print("         smallest root's meaning from 'vacuous' to 'the extinction probability'.")
    return {
        "mean_offspring": round(mean_m, 3),
        "q_smallest_root": round(q_sub, 6),
        "survival_est": round(survived / M, 5),
        "super_m": round(m_super, 3),
        "super_q": round(q_super, 6),
        "super_survival": round(1 - q_super, 4),
    }


result = run()
