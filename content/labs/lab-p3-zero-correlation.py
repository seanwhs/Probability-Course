"""Probability Portal — Lab: zero correlation ≠ independence (Phase 3, trap lab)

Trap:      "Correlation coefficient 0 means X and Y are independent."
           Pearson's ρ measures LINEAR dependence only. A symmetric,
           non-linear dependence (here a U-shaped one) can have ρ = 0 exactly
           while Y is a deterministic function of X.
Scenario:  (a) X ~ N(0,1), Y = X².  Cov(X, Y) = E[X·X²] − E[X]E[X²] = E[X³] = 0
               by odd-moment symmetry → ρ = 0 exactly, yet Y is a function of X.
           (b) (X, Y) uniform on the unit disk: by symmetry ρ = 0, but
               P(X>0.5, Y>0.5) ≠ P(X>0.5)·P(Y>0.5) → not independent.
Seed:      numpy.random.default_rng(20260301), fixed.
Sample:    N = 200000 pairs.
Estimator: sample Pearson correlation; conditional means; joint-vs-product
           probabilities on the disk.
Observe:   ρ ≈ 0 (±0.007) in both cases, while E[Y | X>1] ≈ 2.52 ≠ E[Y] = 1:
           knowledge of X collapses uncertainty about Y. Zero correlation
           kills only the linear story.
"""
import math

import numpy as np

SEED = 20260301
N = 200_000


def run():
    rng = np.random.default_rng(SEED)
    x = rng.standard_normal(N)
    y = x**2
    rho = float(np.corrcoef(x, y)[0, 1])
    cond_y = float(y[x > 1].mean())
    mean_y = float(y.mean())
    # analytic E[X^2 | X>1] = (phi(1) + P(X>1)) / P(X>1)
    P1 = 1 - 0.5 * (1 + math.erf(1 / math.sqrt(2)))
    phi1 = math.exp(-0.5) / math.sqrt(2 * math.pi)
    cond_exact = (phi1 + P1) / P1
    print(f"(a) Y = X^2, X ~ N(0,1):")
    print(f"    sample ρ(X, Y) = {rho:+.6f}   (analytic 0 exactly)")
    print(f"    E[Y] = {mean_y:.4f}   E[Y | X>1] = {cond_y:.4f}  (analytic {cond_exact:.4f})")
    print(f"    Y is a deterministic function of X — maximally dependent, zero correlation.")

    # (b) uniform on unit disk
    r = np.sqrt(rng.random(N))
    th = rng.random(N) * 2 * math.pi
    xd, yd = r * np.cos(th), r * np.sin(th)
    rho_d = float(np.corrcoef(xd, yd)[0, 1])
    joint = float(((xd > 0.5) & (yd > 0.5)).mean())
    marg = float((xd > 0.5).mean())
    product = marg**2
    print(f"(b) uniform on the unit disk:")
    print(f"    sample ρ = {rho_d:+.6f}   (analytic 0 by symmetry)")
    print(f"    P(X>0.5, Y>0.5) = {joint:.5f}  vs  P(X>0.5)·P(Y>0.5) = {product:.5f}")
    print(f"    → dependent (ratio {joint / product:.2f}), still ρ = 0.")
    print("observe: in both cases |ρ| ≈ 0 to Monte-Carlo noise, and both pairs are clearly dependent.")
    return {
        "rho_square": round(rho, 6),
        "cond_y_est": round(cond_y, 4),
        "cond_y_exact": round(cond_exact, 4),
        "mean_y_est": round(mean_y, 4),
        "rho_disk": round(rho_d, 6),
        "disk_joint": round(joint, 5),
        "disk_product": round(product, 5),
    }


result = run()
