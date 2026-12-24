"""Probability Portal — Lab: geometric memorylessness misuse (Phase 2, trap lab)

Trap:      Two opposite misuses of memorylessness:
           (a) "I have failed k times, so success is DUE now" — false: the
               conditional probability of success on the next attempt is p,
               independent of k.
           (b) "I have succeeded already, so the past tells me nothing" —
               true for the geometric waiting time itself, but FALSE for any
               real process whose per-attempt probability changes (learning,
               fatigue). Memorylessness is a modeling assumption, not a law.
Scenario:  A learner retakes a certification module; pass probability p=0.55
           per attempt (illustrative modeling parameter), attempts independent.
Seed:      numpy.random.default_rng(20260202), fixed.
Sample:    R = 200000 simulated learners.
Estimator: P(X > 5 | X > 2) estimated directly and compared with P(X > 3).
Observe:   P(X>5|X>2) = P(X>3) = q^3 = 0.0911 (q = 0.45) exactly (memorylessness),
           while P(next pass | k failures) stays 0.55 for every k — the hazard never
           rises. If your data shows a rising hazard, the geometric model is
           wrong, not your luck.
"""
import numpy as np

SEED = 20260202
R = 200_000
P = 0.55
Q = 1 - P


def run():
    rng = np.random.default_rng(SEED)
    x = rng.geometric(P, R)  # support {1, 2, 3, ...}: attempt of first success
    past = x[x > 2]
    cond_est = float((past > 5).mean())
    analytic = Q**3
    # hazard: P(success on attempt k+1 | failed k times) = P(X = k+1 | X > k)
    hazards = []
    for k in range(0, 4):
        at_risk = (x > k)
        hit = (x == k + 1)
        hazards.append(float((hit & at_risk).sum() / at_risk.sum()))
    print(f"simulated {R} learners (seed {SEED}), p = {P}")
    print(f"P(X > 2) = {Q**2:.6f}   P(X > 5) = {Q**5:.6f}")
    print(f"P(X > 5 | X > 2) est = {cond_est:.5f}   analytic q^3 = {analytic:.5f}  (memorylessness)")
    print(f"per-attempt hazard P(pass on attempt k | failed k-1): " + ", ".join(f"{h:.4f}" for h in hazards))
    print(f"E[attempts] = 1/p = {1 / P:.4f}   P(within 3 attempts) = {1 - Q**3:.4f}")
    print("observe: the hazard line is flat at p — 'due for a win' is a fallacy here,")
    print("         and P(X>5|X>2) equals P(X>3) exactly.")
    return {
        "cond_est": round(cond_est, 5),
        "analytic": round(analytic, 5),
        "hazards": [round(h, 4) for h in hazards],
        "mean_attempts_est": round(float(x.mean()), 4),
        "mean_attempts_exact": round(1 / P, 4),
    }


result = run()
