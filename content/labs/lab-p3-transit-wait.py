"""Probability Portal — Lab: transit headways and the inspection paradox (Phase 3)

Scenario:  A shuttle service runs with headways that are Uniform(4, 16)
           minutes (illustrative modeling parameter): mean headway 10 min,
           variance 12 min². You arrive at a random instant.
Question:  How long do you wait, and why is it not "mean headway / 2 = 5 min"?
Seed:      numpy.random.default_rng(20260303), fixed.
Sample:    N = 200000 random arrival instants.
Estimator: E[wait] by direct simulation of size-biased headways; the headway
           you land in has density f*(h) = h·f(h)/E[H] (length-biased).
Observe:   E[headway containing you] = E[H²]/E[H] = 11.2 min > 10 min (the
           inspection paradox: long headways are likelier to contain you), and
           E[wait] = E[H²]/(2·E[H]) = 5.6 min > 5 min. Exponential headways
           (Poisson arrivals) give E[wait] = E[H] instead — compare modes.
"""
import math

import numpy as np

SEED = 20260303
N = 200_000
A, B = 4.0, 16.0


def run():
    rng = np.random.default_rng(SEED)
    mean_h = (A + B) / 2
    var_h = (B - A) ** 2 / 12
    eh2 = var_h + mean_h**2

    # Size-biased sampling via inverse CDF: F*(h) = (h² − a²)/(b² − a²).
    u = rng.random(N)
    h_star = np.sqrt(A * A + (B * B - A * A) * u)
    wait = rng.random(N) * h_star

    print(f"headways ~ Uniform({A:g}, {B:g}) min (illustrative modeling parameter)")
    print(f"nominal mean headway            = {mean_h:.1f} min (variance {var_h:g} min²)")
    print(f"E[headway containing you]       = E[H²]/E[H] = {eh2 / mean_h:.2f} min  (inspection paradox: {eh2 / mean_h - mean_h:+.1f} min)")
    print(f"estimated E[headway containing you] = {float(h_star.mean()):.4f} min")
    print(f"E[wait] = E[H²]/(2·E[H])        = {eh2 / (2 * mean_h):.2f} min  — NOT 5.0 min")
    print(f"estimated E[wait]               = {float(wait.mean()):.4f} min")

    # Exponential comparison: Poisson arrivals → memoryless Exp(6/h) waits.
    lam = 6 / 60  # per minute
    w_exp = rng.exponential(1 / lam, N)
    print(f"if arrivals were Poisson (Exp headways, mean 10 min): E[wait] = {1 / lam:.2f} min,")
    print(f"  and P(wait > 15) = {math.exp(-lam * 15):.4f} while P(wait > 15 | wait > 10) = {math.exp(-lam * 5):.4f} (memoryless).")
    print("observe: random-uniform headways punish you twice — size bias in the headway")
    print("         you land in AND uniform position within it; Poisson headways are worse")
    print("         still on average but memoryless.")
    return {
        "mean_headway": mean_h,
        "observed_headway_exact": round(eh2 / mean_h, 4),
        "observed_headway_est": round(float(h_star.mean()), 4),
        "wait_exact": round(eh2 / (2 * mean_h), 4),
        "wait_est": round(float(wait.mean()), 4),
        "exp_wait_est": round(float(w_exp.mean()), 4),
        "exp_tail15": round(math.exp(-lam * 15), 4),
    }


result = run()
