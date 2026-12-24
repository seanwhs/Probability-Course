"""Probability Portal — Lab: Chebyshev vs CLT vs exact (headway means, Phase 5)

Scenario:  Waiting-time study: daily average of n=100 headway draws from
           Uniform(4,16) minutes (illustrative modeling parameter); μ = 10,
           Var = 12. How close is the average to 10?
Seed:      numpy.random.default_rng(20260504), fixed.
Sample:    N = 200000 replications of a 100-draw mean.
Estimator: P(|X̄ − 10| > 0.5): empirical, Chebyshev bound σ²/(n t²) = 0.48,
           and the CLT two-sided normal approximation.
Observe:   Empirical ≈ 0.1491, CLT ≈ 0.1489 (excellent — symmetric light-tailed
           population), Chebyshev ≈ 0.48 (valid but loose by design: it uses
           NO shape information). Inequalities are guarantees, not estimates.
Also:      Markov/Chebyshev worked bounds for Poisson(10):
           P(X ≥ 20):  Markov ≤ 0.5,    exact 0.003454
           P(|X−10|≥6): Chebyshev ≤ 0.2778, exact 0.077993.
"""
import math

import numpy as np

SEED = 20260504
N = 200_000


def run():
    mu, var, n, t = 10.0, 12.0, 100, 0.5
    rng = np.random.default_rng(SEED)
    means = rng.uniform(4, 16, size=(N, n)).mean(axis=1)
    emp = float((np.abs(means - mu) > t).mean())
    cheb = var / (n * t * t)
    z = t / math.sqrt(var / n)
    clt = 2 * (1 - 0.5 * (1 + math.erf(z / math.sqrt(2))))
    print(f"X̄ of {n} draws from Uniform(4,16): μ = {mu}, Var = {var}")
    print(f"P(|X̄ − 10| > 0.5):")
    print(f"  empirical      = {emp:.6f}")
    print(f"  CLT approx     = {clt:.6f}")
    print(f"  Chebyshev bound = {cheb:.4f}  (σ²/(n·t²) — a guarantee, not an estimate)")
    out = {"empirical": round(emp, 6), "clt": round(clt, 6), "chebyshev": round(cheb, 4)}

    lam = 10.0
    markov_exact = 1 - sum(math.exp(-lam) * lam**k / math.factorial(k) for k in range(20))
    tail_low = sum(math.exp(-lam) * lam**k / math.factorial(k) for k in range(5))
    tail_high = 1 - sum(math.exp(-lam) * lam**k / math.factorial(k) for k in range(16))
    print(f"Poisson(10): P(X ≥ 20) Markov ≤ 0.5, exact = {markov_exact:.6f}")
    print(f"Poisson(10): P(|X−10| ≥ 6) Chebyshev ≤ {10 / 36:.4f}, exact = {tail_low + tail_high:.6f}")
    out["poisson_ge20_exact"] = round(markov_exact, 6)
    out["poisson_twosided_exact"] = round(tail_low + tail_high, 6)
    print("observe: bounds are order-of-magnitude tools; for shape-sensitive work use CLT or exact.")
    return out


result = run()
