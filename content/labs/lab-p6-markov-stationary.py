"""Probability Portal — Lab: Markov chain stationary distribution (Phase 6)

Scenario:  A service-window status model with states {Normal, Busy, Backlogged}
           (illustrative modeling parameter).
           P1 (doubly stochastic): rows AND columns sum to 1 → uniform π = (1/3,1/3,1/3).
           P2 (asymmetric):        π = (0.5672, 0.2537, 0.1791), computed numerically.
Seed:      numpy.random.default_rng(20260601) for the trajectory check; the
           stationary computation itself is deterministic linear algebra.
Sample:    500000-step simulated trajectory on P2.
Estimator: power iteration on the row vector π; eigen-decomposition of Pᵀ;
           empirical long-run state fractions.
Observe:   All three methods agree on P2 to ~3 decimal places; the doubly
           stochastic matrix gives exactly (1/3,1/3,1/3) — a useful sanity
           check: if every column also sums to 1, the uniform distribution
           is stationary.
"""
import numpy as np

SEED = 20260601

P1 = np.array([[0.7, 0.2, 0.1],
               [0.2, 0.6, 0.2],
               [0.1, 0.2, 0.7]])

P2 = np.array([[0.85, 0.10, 0.05],
               [0.30, 0.60, 0.10],
               [0.05, 0.25, 0.70]])


def stationary(P, iters=200):
    pi = np.ones(P.shape[0]) / P.shape[0]
    for _ in range(iters):
        pi = pi @ P
    return pi


def run():
    uni = stationary(P1)
    print(f"P1 (rows and columns each sum to 1 — doubly stochastic):")
    print(f"  power iteration π = {np.round(uni, 6)}  (exact uniform (1/3, 1/3, 1/3))")
    print(f"  check π P1 = {np.round(np.array([1 / 3, 1 / 3, 1 / 3]) @ P1, 6)}")

    pi = stationary(P2)
    eigvals, eigvecs = np.linalg.eig(P2.T)
    idx = int(np.argmin(np.abs(eigvals - 1)))
    stat = np.real(eigvecs[:, idx])
    stat = stat / stat.sum()

    rng = np.random.default_rng(SEED)
    cdf = np.cumsum(P2, axis=1)
    state = 0
    visits = np.zeros(3)
    for u in rng.random(500_000):
        visits[state] += 1
        state = int(np.searchsorted(cdf[state], u, side="right"))
    emp = visits / visits.sum()

    print(f"P2 (asymmetric):")
    print(f"  power iteration π = {np.round(pi, 6)}")
    print(f"  eigen method   π = {np.round(stat, 6)}")
    print(f"  simulated (500000 steps, seed {SEED}) = {np.round(emp, 6)}")
    print(f"  residual ||π P2 − π|| = {np.max(np.abs(pi @ P2 - pi)):.2e}")
    print("observe: three independent routes to the same π; irreducible + aperiodic ⇒ unique π.")
    return {
        "p1_stationary": [round(float(v), 6) for v in uni],
        "p2_power": [round(float(v), 6) for v in pi],
        "p2_eigen": [round(float(v), 6) for v in stat],
        "p2_empirical": [round(float(v), 6) for v in emp],
        "residual": float(np.max(np.abs(pi @ P2 - pi))),
    }


result = run()
