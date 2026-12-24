#!/usr/bin/env python3
"""Probability Portal — deterministic asset generator.

Generates every SVG and PNG asset in assets/ from pure code (no randomness
beyond one fixed-seed numpy draw for the CLT animation frames). Re-running
produces byte-identical SVGs (floats formatted with fixed precision).

Assets:
  assets/hero/hero-{light,dark}.{svg,png}   16:9 hero (1920×1080)
  assets/marks/site.svg, phase-0N.svg       square marks (SVG only)
  assets/cards/phase-0N.{svg,png}           4:3 phase cards (1200×900)
  assets/og/og-site.png, og-phase-0N.png    OG share cards (1200×630)
  assets/diagrams/bayes-tree.svg            theme-aware Bayes tree
  assets/diagrams/pmf-cluster.svg           six discrete families
  assets/diagrams/pdf-cluster.svg           five continuous families
  assets/diagrams/mgf-cluster.svg           five MGF curves
  assets/diagrams/markov-graph.svg          Phase 6 transition graph
  assets/diagrams/clt-convergence.svg       animated CLT frames (SMIL)
"""
import math
import os

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(ROOT, "assets")

# palette (mirrors css/tokens.css)
LIGHT = {"bg": "#faf8f5", "ink": "#21242a", "soft": "#4c5361", "accent": "#0b6b63",
         "accent2": "#b45309", "line": "#ddd6cc", "panel": "#ffffff"}
DARK = {"bg": "#14171c", "ink": "#e9e7e2", "soft": "#b8bdc7", "accent": "#43b8ac",
        "accent2": "#f0b352", "line": "#2c333d", "panel": "#1b2027"}

SERIF = "Georgia, 'Times New Roman', serif"
SANS = "system-ui, 'Segoe UI', Arial, sans-serif"
MONO = "'JetBrains Mono', 'Cascadia Mono', Menlo, Consolas, monospace"


def f(v, nd=2):
    return f"{v:.{nd}f}".rstrip("0").rstrip(".") if isinstance(v, float) else str(v)


def svg(w, h, body, extra=""):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" '
            f'role="img" {extra}>\n{body}\n</svg>\n')


def write(path, content):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as fh:
        fh.write(content)
    print("wrote", os.path.relpath(path, ROOT), len(content), "bytes")


def png(svg_path, out_path, size):
    import cairosvg
    cairosvg.svg2png(url=svg_path, write_to=out_path, output_width=size[0], output_height=size[1])
    print("wrote", os.path.relpath(out_path, ROOT))


def theme_svg_style():
    """Inline <style> making a diagram theme-aware when loaded via <img>."""
    return (
        "<style>\n"
        ":root { --ink:#21242a; --soft:#4c5361; --accent:#0b6b63; --accent2:#b45309; --line:#ddd6cc; --panel:#ffffff; }\n"
        "@media (prefers-color-scheme: dark) { :root { --ink:#e9e7e2; --soft:#b8bdc7; --accent:#43b8ac; "
        "--accent2:#f0b352; --line:#2c333d; --panel:#1b2027; } }\n"
        "</style>\n"
    )


# ---------------------------------------------------------------- density helpers
def normal_pdf(x, mu=0.0, s=1.0):
    return math.exp(-((x - mu) ** 2) / (2 * s * s)) / (s * math.sqrt(2 * math.pi))


def exp_pdf(x, lam=1.0):
    return lam * math.exp(-lam * x) if x >= 0 else 0.0


def gamma_pdf(x, k, lam):
    if x < 0:
        return 0.0
    g = math.gamma(k)
    return lam ** k * x ** (k - 1) * math.exp(-lam * x) / g


def beta_pdf(x, a, b):
    if x <= 0 or x >= 1:
        return 0.0
    B = math.gamma(a) * math.gamma(b) / math.gamma(a + b)
    return x ** (a - 1) * (1 - x) ** (b - 1) / B


def curve_path(fn, x0, x1, px0, py0, px1, py1, ymax, nd=2, n=160):
    pts = []
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        y = fn(x)
        px = px0 + (px1 - px0) * (x - x0) / (x1 - x0)
        py = py1 - (py1 - py0) * (min(y, ymax) / ymax)
        pts.append(f"{px:.{nd}f},{py:.{nd}f}")
    return "M " + " L ".join(pts)


def bars(values, probs, px0, py1, width, ymax, color, nd=2):
    out = []
    n = len(values)
    bw = width / (n * 1.35)
    for i, p in enumerate(probs):
        h = (py1 - 30) * min(p, ymax) / ymax
        x = px0 + width * (i + 0.2) / (n + 0.4)
        out.append(f'<rect x="{x:.1f}" y="{py1 - h:.1f}" width="{bw:.1f}" height="{h:.1f}" fill="{color}" opacity="0.85"/>')
    return "\n".join(out)


# ---------------------------------------------------------------- hero
def hero(c, title_rgb=None):
    W, H = 960, 540
    p = []
    p.append(f'<rect width="{W}" height="{H}" fill="{c["bg"]}"/>')
    # layered editorial motif: pmf bars + two density curves
    rng = np.random.default_rng(20261224)
    samples = rng.normal(0, 1, 6000)
    bins = np.linspace(-3.2, 3.2, 17)
    hist, _ = np.histogram(samples, bins=bins, density=True)
    base_y = 400
    for i, hv in enumerate(hist):
        bw = (W - 160) / 16 * 0.62
        x = 80 + (W - 160) * i / 16 + ((W - 160) / 16 - bw) / 2
        h = hv / 0.46 * 180
        p.append(f'<rect x="{x:.1f}" y="{base_y - h:.1f}" width="{bw:.1f}" height="{h:.1f}" fill="{c["accent"]}" opacity="0.20"/>')
    d1 = curve_path(lambda x: normal_pdf(x), -3.2, 3.2, 80, 200, W - 80, base_y, 0.46)
    p.append(f'<path d="{d1}" fill="none" stroke="{c["accent"]}" stroke-width="3.5"/>')
    d2 = curve_path(lambda x: 0.62 * exp_pdf(x + 1.2, 0.9) + 0.02, -3.2, 3.2, 80, 200, W - 80, base_y, 0.46)
    p.append(f'<path d="{d2}" fill="none" stroke="{c["accent2"]}" stroke-width="2.5" stroke-dasharray="7 6" opacity="0.9"/>')
    p.append(f'<line x1="80" y1="{base_y}" x2="{W-80}" y2="{base_y}" stroke="{c["line"]}" stroke-width="2"/>')
    p.append(f'<text x="80" y="118" font-family="{SERIF}" font-size="44" fill="{c["ink"]}" font-weight="bold">Probability, measured.</text>')
    p.append(f'<text x="80" y="158" font-family="{SERIF}" font-size="21" fill="{c["soft"]}">Six phases · three rigor modes · runnable labs</text>')
    p.append(f'<text x="80" y="470" font-family="{MONO}" font-size="15" fill="{c["accent"]}">P(X &gt; x) = 1 − F(x)   ·   E[X̄] → μ   ·   σ/√n</text>')
    return svg(W, H, "\n".join(p))


# ---------------------------------------------------------------- phase marks
PHASE_GLYPHS = {
    1: ["tree"], 2: ["bars"], 3: ["curve"], 4: ["grid"], 5: ["bell"], 6: ["graph"],
}
PHASE_LABELS = {
    1: "01", 2: "02", 3: "03", 4: "04", 5: "05", 6: "06",
}


def mark(c, number=None):
    S = 96
    p = [f'<rect width="{S}" height="{S}" rx="14" fill="{c["panel"]}"/>',
         f'<rect x="1.5" y="1.5" width="{S-3}" height="{S-3}" rx="12.5" fill="none" stroke="{c["accent"]}" stroke-width="2.5"/>']
    cy, cx = 52, 48
    glyph = PHASE_GLYPHS[number] if number else ["curve"]
    g = glyph[0]
    if g == "curve":
        p.append(f'<path d="M 16 68 C 30 68, 34 30, 48 30 C 62 30, 66 68, 80 68" fill="none" stroke="{c["accent"]}" stroke-width="4" stroke-linecap="round"/>')
    elif g == "tree":
        p.append(f'<circle cx="{cx}" cy="26" r="7" fill="{c["accent"]}"/>')
        p.append(f'<circle cx="30" cy="60" r="7" fill="{c["accent2"]}"/>')
        p.append(f'<circle cx="66" cy="60" r="7" fill="{c["accent2"]}"/>')
        p.append(f'<line x1="{cx}" y1="33" x2="30" y2="53" stroke="{c["ink"]}" stroke-width="2.5"/>')
        p.append(f'<line x1="{cx}" y1="33" x2="66" y2="53" stroke="{c["ink"]}" stroke-width="2.5"/>')
    elif g == "bars":
        for i, h in enumerate([14, 30, 44, 24]):
            x = 22 + i * 15
            p.append(f'<rect x="{x}" y="{72-h}" width="9" height="{h}" fill="{c["accent"] if i % 2 == 0 else c["accent2"]}" rx="2"/>')
    elif g == "grid":
        for i in range(3):
            for j in range(3):
                if (i * 3 + j) % 2 == 0:
                    p.append(f'<rect x="{24+j*17}" y="{26+i*17}" width="11" height="11" rx="2.5" fill="{c["accent"]}" opacity="{0.95 - 0.18*j}"/>')
    elif g == "bell":
        p.append(f'<path d="M 18 70 C 34 70, 38 26, 48 26 C 58 26, 62 70, 78 70" fill="none" stroke="{c["accent"]}" stroke-width="4" stroke-linecap="round"/>')
        p.append(f'<line x1="18" y1="70" x2="78" y2="70" stroke="{c["line"]}" stroke-width="2.5"/>')
        p.append(f'<line x1="48" y1="26" x2="48" y2="70" stroke="{c["accent2"]}" stroke-width="2" stroke-dasharray="4 4"/>')
    elif g == "graph":
        pts = [(26, 30), (66, 26), (58, 66), (24, 64)]
        for x, y in pts:
            p.append(f'<circle cx="{x}" cy="{y}" r="6.5" fill="{c["accent"]}"/>')
        p.append(f'<path d="M 32 30 L 59 27 M 68 33 L 60 59 M 52 66 L 31 64 M 27 37 L 23 57" stroke="{c["ink"]}" stroke-width="2.2"/>')
    label = PHASE_LABELS.get(number, "P")
    p.append(f'<text x="14" y="20" font-family="{MONO}" font-size="13" font-weight="bold" fill="{c["soft"]}">{label}</text>')
    return svg(S, S, "\n".join(p))


# ---------------------------------------------------------------- phase cards (4:3)
PHASE_META = {
    1: ("Foundations &amp; Combinatorics", "axioms · Bayes · counting", "algebra.hs"),
    2: ("Discrete Random Variables", "six families · PMF · expectation", "series.basic"),
    3: ("Continuous Random Variables", "densities · MGF · five families", "calc.single"),
    4: ("Multivariate Distributions", "joints · covariance · convolutions", "calc.multi"),
    5: ("Limit Theorems", "LLN · CLT · delta method", "mgf"),
    6: ("Applied Extensions", "chains · processes · Monte Carlo", "linear.algebra"),
}


def phase_card(c, number):
    W, H = 600, 450
    title, sub, prereq = PHASE_META[number]
    p = [f'<rect width="{W}" height="{H}" fill="{c["bg"]}"/>']
    p.append(f'<rect x="0" y="0" width="{W}" height="10" fill="{c["accent"]}"/>')
    p.append(f'<text x="44" y="92" font-family="{MONO}" font-size="20" font-weight="bold" fill="{c["accent"]}" letter-spacing="3">PHASE {number:02d}</text>')
    # motif per phase
    motif = PHASE_GLYPHS[number][0]
    bx, by = 44, 150
    if motif == "tree":
        p.append(f'<circle cx="300" cy="160" r="10" fill="{c["accent"]}"/>')
        p.append(f'<circle cx="220" cy="250" r="10" fill="{c["accent2"]}"/><circle cx="380" cy="250" r="10" fill="{c["accent2"]}"/>')
        p.append(f'<line x1="300" y1="170" x2="220" y2="240" stroke="{c["ink"]}" stroke-width="3"/><line x1="300" y1="170" x2="380" y2="240" stroke="{c["ink"]}" stroke-width="3"/>')
        p.append(f'<text x="140" y="300" font-family="{MONO}" font-size="15" fill="{c["soft"]}">26.9% — the screening posterior</text>')
    elif motif == "bars":
        probs = [0.0282, 0.1211, 0.2335, 0.2668, 0.2001, 0.1057, 0.0362, 0.0082]
        for i, pr in enumerate(probs):
            h = pr * 480
            p.append(f'<rect x="{150 + i*40}" y="{330 - h:.0f}" width="26" height="{h:.0f}" fill="{c["accent"]}" rx="3" opacity="0.9"/>')
        p.append(f'<text x="150" y="360" font-family="{MONO}" font-size="15" fill="{c["soft"]}">Poisson(4) · Binomial(10, 0.3)</text>')
    elif motif == "curve":
        d = curve_path(lambda x: exp_pdf(x, 1.0), 0, 6, 120, 140, 480, 330, 1.05)
        p.append(f'<path d="{d}" fill="none" stroke="{c["accent"]}" stroke-width="4"/>')
        d2 = curve_path(lambda x: normal_pdf(x, 3.2, 1.0) * 1.9, 0, 6, 120, 140, 480, 330, 1.05)
        p.append(f'<path d="{d2}" fill="none" stroke="{c["accent2"]}" stroke-width="3" stroke-dasharray="7 6"/>')
        p.append(f'<text x="120" y="360" font-family="{MONO}" font-size="15" fill="{c["soft"]}">Exp(1) vs N(3.2, 1²)</text>')
    elif motif == "grid":
        rng = np.random.default_rng(20260000 + number)
        for i in range(60):
            x, y = rng.uniform(80, 520), rng.uniform(120, 300)
            p.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="4.5" fill="{c["accent"]}" opacity="0.55"/>')
        p.append(f'<ellipse cx="300" cy="210" rx="110" ry="70" fill="none" stroke="{c["accent2"]}" stroke-width="2.5" transform="rotate(-24 300 210)"/>')
        p.append(f'<text x="150" y="340" font-family="{MONO}" font-size="15" fill="{c["soft"]}">joint law · ρ = 0.6 contours</text>')
    elif motif == "bell":
        d = curve_path(lambda x: normal_pdf(x), -3, 3, 120, 140, 480, 330, 0.5)
        p.append(f'<path d="{d}" fill="none" stroke="{c["accent"]}" stroke-width="4"/>')
        p.append(f'<path d="M 120 330 L 480 330" stroke="{c["line"]}" stroke-width="2"/>')
        d2 = curve_path(lambda x: normal_pdf(x, 0, 2.2) * 0.4545, -3, 3, 120, 140, 480, 330, 0.5)
        p.append(f'<path d="{d2}" fill="none" stroke="{c["accent2"]}" stroke-width="3" stroke-dasharray="7 6"/>')
        p.append(f'<text x="150" y="360" font-family="{MONO}" font-size="15" fill="{c["soft"]}">n → ∞ : N(0,1) emerging</text>')
    elif motif == "graph":
        pts = [(200, 180), (400, 160), (380, 290), (180, 280)]
        for (x, y), lbl in zip(pts, ["N", "B", "L", "S"]):
            p.append(f'<circle cx="{x}" cy="{y}" r="17" fill="{c["accent"]}"/>')
            p.append(f'<text x="{x-6}" y="{y+6}" font-family="{SANS}" font-size="17" font-weight="bold" fill="{c["panel"]}">{lbl}</text>')
        p.append(f'<path d="M 217 176 L 382 163 M 409 177 L 391 272 M 363 296 L 197 283 M 186 263 L 193 197" stroke="{c["ink"]}" stroke-width="2.5"/>')
        p.append(f'<text x="170" y="345" font-family="{MONO}" font-size="15" fill="{c["soft"]}">π = (0.567, 0.254, 0.179)</text>')
    p.append(f'<text x="44" y="404" font-family="{SERIF}" font-size="27" font-weight="bold" fill="{c["ink"]}">{title}</text>')
    p.append(f'<text x="44" y="430" font-family="{SANS}" font-size="15" fill="{c["soft"]}">{sub} · prereq: {prereq}</text>')
    return svg(W, H, "\n".join(p))


# ---------------------------------------------------------------- OG cards (1200×630)
def og_card(c, number=None):
    W, H = 1200, 630
    p = [f'<rect width="{W}" height="{H}" fill="{c["bg"]}"/>']
    p.append(f'<rect x="0" y="0" width="{W}" height="14" fill="{c["accent"]}"/>')
    if number is None:
        p.append(f'<text x="80" y="150" font-family="{MONO}" font-size="24" fill="{c["accent"]}" letter-spacing="4">PROBABILITY PORTAL</text>')
        p.append(f'<text x="80" y="260" font-family="{SERIF}" font-size="64" font-weight="bold" fill="{c["ink"]}">Probability Theory</text>')
        p.append(f'<text x="80" y="340" font-family="{SERIF}" font-size="64" font-weight="bold" fill="{c["ink"]}">&amp; Applications</text>')
        p.append(f'<text x="80" y="410" font-family="{SANS}" font-size="26" fill="{c["soft"]}">Six phases · three rigor modes · Singapore case studies · browser Python labs</text>')
        d = curve_path(lambda x: normal_pdf(x), -3.4, 3.4, 80, 460, 1120, 600, 0.5)
        p.append(f'<path d="{d}" fill="none" stroke="{c["accent"]}" stroke-width="4"/>')
        p.append(f'<text x="80" y="580" font-family="{MONO}" font-size="19" fill="{c["accent2"]}">static · no backend · no tracking · illustrative parameters only</text>')
    else:
        title, sub, prereq = PHASE_META[number]
        p.append(f'<text x="80" y="140" font-family="{MONO}" font-size="24" fill="{c["accent"]}" letter-spacing="4">PHASE {number:02d} / 06</text>')
        p.append(f'<text x="80" y="250" font-family="{SERIF}" font-size="56" font-weight="bold" fill="{c["ink"]}">{title}</text>')
        p.append(f'<text x="80" y="315" font-family="{SANS}" font-size="27" fill="{c["soft"]}">{sub}</text>')
        p.append(f'<text x="80" y="375" font-family="{MONO}" font-size="22" fill="{c["accent2"]}">prereq: {prereq} · rigor: applied → calculus → measure</text>')
        d = curve_path(lambda x: normal_pdf(x, 0, 1), -3.4, 3.4, 80, 440, 1120, 580, 0.5)
        p.append(f'<path d="{d}" fill="none" stroke="{c["accent"]}" stroke-width="4"/>')
        p.append(f'<text x="80" y="580" font-family="{MONO}" font-size="19" fill="{c["soft"]}">probability-portal · learn.html?phase={number}</text>')
    return svg(W, H, "\n".join(p))


# ---------------------------------------------------------------- diagrams
def bayes_tree():
    W, H = 900, 560
    p = [theme_svg_style(), f'<rect width="{W}" height="{H}" fill="var(--panel)" stroke="var(--line)" rx="10"/>']
    p.append(f'<text x="30" y="44" font-family="{SERIF}" font-size="24" font-weight="bold" fill="var(--ink)">Screening test as a probability tree</text>')
    p.append(f'<text x="30" y="72" font-family="{SANS}" font-size="15" fill="var(--soft)">prevalence 2% · sensitivity 90% · specificity 95% (illustrative modeling parameters)</text>')
    # root
    p.append(f'<rect x="40" y="240" width="150" height="52" rx="8" fill="var(--accent)"/>')
    p.append(f'<text x="115" y="272" text-anchor="middle" font-family="{SANS}" font-size="17" font-weight="bold" fill="#ffffff">100,000 adults</text>')
    # level 1
    p.append(f'<path d="M 190 266 L 330 140" stroke="var(--ink)" stroke-width="2.5"/><path d="M 190 266 L 330 392" stroke="var(--ink)" stroke-width="2.5"/>')
    p.append(f'<text x="240" y="188" font-family="{MONO}" font-size="15" fill="var(--accent2)">2% × 100,000</text>')
    p.append(f'<text x="240" y="345" font-family="{MONO}" font-size="15" fill="var(--soft)">98% × 100,000</text>')
    p.append(f'<rect x="330" y="112" width="190" height="52" rx="8" fill="var(--panel)" stroke="var(--accent)" stroke-width="2.5"/>')
    p.append(f'<text x="425" y="144" text-anchor="middle" font-family="{SANS}" font-size="16" font-weight="bold" fill="var(--ink)">Diseased — 2,000</text>')
    p.append(f'<rect x="330" y="364" width="190" height="52" rx="8" fill="var(--panel)" stroke="var(--line)" stroke-width="2.5"/>')
    p.append(f'<text x="425" y="396" text-anchor="middle" font-family="{SANS}" font-size="16" font-weight="bold" fill="var(--ink)">Healthy — 98,000</text>')
    # level 2
    p.append(f'<path d="M 520 138 L 660 96" stroke="var(--ink)" stroke-width="2"/><path d="M 520 138 L 660 180" stroke="var(--ink)" stroke-width="2"/>')
    p.append(f'<path d="M 520 390 L 660 348" stroke="var(--ink)" stroke-width="2"/><path d="M 520 390 L 660 432" stroke="var(--ink)" stroke-width="2"/>')
    p.append(f'<text x="560" y="104" font-family="{MONO}" font-size="13" fill="var(--soft)">sens 90%</text>')
    p.append(f'<text x="560" y="330" font-family="{MONO}" font-size="13" fill="var(--soft)">spec 95%</text>')
    boxes = [(660, 78, "1,800 true +", "var(--accent)", "#ffffff"),
             (660, 162, "200 missed −", "var(--panel)", "var(--ink)"),
             (660, 330, "4,900 false +", "var(--trap,#8f1d1d)", "#ffffff"),
             (660, 414, "93,100 true −", "var(--panel)", "var(--ink)")]
    for x, y, label, fill, txtcol in boxes:
        p.append(f'<rect x="{x}" y="{y}" width="180" height="44" rx="7" fill="{fill}" stroke="var(--line)"/>')
        p.append(f'<text x="{x+90}" y="{y+28}" text-anchor="middle" font-family="{SANS}" font-size="15" font-weight="bold" fill="{txtcol}">{label}</text>')
    # posterior banner
    p.append(f'<rect x="40" y="486" width="800" height="52" rx="8" fill="var(--accent)"/>')
    p.append(f'<text x="440" y="519" text-anchor="middle" font-family="{SERIF}" font-size="20" fill="#ffffff">Positive pool = 6,700 → P(diseased | positive) = 1,800 / 6,700 = 26.9% — not 90%</text>')
    return svg(W, H, "\n".join(p), extra='class="themed"')


def pmf_cluster():
    W, H = 960, 420
    p = [theme_svg_style(), f'<rect width="{W}" height="{H}" fill="var(--panel)" stroke="var(--line)" rx="10"/>']
    p.append(f'<text x="30" y="40" font-family="{SERIF}" font-size="22" font-weight="bold" fill="var(--ink)">The six discrete families (PMFs)</text>')
    specs = [
        ("Bernoulli(0.35)", [(0, 0.65), (1, 0.35)], 1),
        ("Binomial(10, 0.3)", [(k, math.comb(10, k) * 0.3 ** k * 0.7 ** (10 - k)) for k in range(11)], 0.28),
        ("Geometric(0.25)", [(k, 0.25 * 0.75 ** (k - 1)) for k in range(1, 13)], 0.3),
        ("Neg. Binomial(3, 0.3)", [(k, math.comb(k - 1, 2) * 0.3 ** 3 * 0.7 ** (k - 3)) for k in range(3, 15)], 0.22),
        ("Poisson(4)", [(k, math.exp(-4) * 4 ** k / math.factorial(k)) for k in range(13)], 0.25),
        ("Hypergeom(60,9,12)", [(k, math.comb(9, k) * math.comb(51, 12 - k) / math.comb(60, 12)) for k in range(5)], 0.36),
    ]
    cw, ch = 300, 150
    for idx, (label, dist, ymax) in enumerate(specs):
        cx = 30 + (idx % 3) * (cw + 15)
        cy = 60 + (idx // 3) * (ch + 55)
        p.append(f'<rect x="{cx}" y="{cy}" width="{cw}" height="{ch}" fill="none" stroke="var(--line)" rx="8"/>')
        vals = [v for v, _ in dist]; probs = [q for _, q in dist]
        p.append(bars(vals, probs, cx + 20, cy + ch - 28, cw - 40, ymax, "var(--accent)"))
        p.append(f'<line x1="{cx+15}" y1="{cy+ch-28}" x2="{cx+cw-15}" y2="{cy+ch-28}" stroke="var(--line)"/>')
        p.append(f'<text x="{cx+20}" y="{cy+22}" font-family="{MONO}" font-size="14" fill="var(--ink)">{label}</text>')
        p.append(f'<text x="{cx+20}" y="{cy+ch-10}" font-family="{MONO}" font-size="12" fill="var(--soft)">E = {sum(v*q for v, q in dist):.2f}</text>')
    return svg(W, H, "\n".join(p), extra='class="themed"')


def pdf_cluster():
    W, H = 960, 420
    p = [theme_svg_style(), f'<rect width="{W}" height="{H}" fill="var(--panel)" stroke="var(--line)" rx="10"/>']
    p.append(f'<text x="30" y="40" font-family="{SERIF}" font-size="22" font-weight="bold" fill="var(--ink)">Five continuous families (PDFs)</text>')
    specs = [
        ("Uniform(0,1)", lambda x: 1.0 if 0 < x < 1 else 0.0, (0, 1), 1.25),
        ("Exponential(1)", lambda x: exp_pdf(x, 1.0), (0, 6), 1.05),
        ("Normal(0,1)", lambda x: normal_pdf(x), (-4, 4), 0.5),
        ("Gamma(3,1)", lambda x: gamma_pdf(x, 3, 1), (0, 10), 0.3),
        ("Beta(3,3)", lambda x: beta_pdf(x, 3, 3), (0, 1), 2.4),
    ]
    cw, ch = 170, 130
    for idx, (label, fn, (x0, x1), ymax) in enumerate(specs):
        cx = 30 + idx * (cw + 12)
        cy = 70
        p.append(f'<rect x="{cx}" y="{cy}" width="{cw}" height="{ch}" fill="none" stroke="var(--line)" rx="8"/>')
        d = curve_path(fn, x0, x1, cx + 15, cy + 22, cx + cw - 15, cy + ch - 30, ymax, nd=1)
        p.append(f'<path d="{d}" fill="none" stroke="var(--accent)" stroke-width="3"/>')
        p.append(f'<line x1="{cx+10}" y1="{cy+ch-30}" x2="{cx+cw-10}" y2="{cy+ch-30}" stroke="var(--line)"/>')
        p.append(f'<text x="{cx+15}" y="{cy+18}" font-family="{MONO}" font-size="12.5" fill="var(--ink)">{label}</text>')
    # annotations strip
    notes = [
        "flat: maximum uncertainty on a bounded range",
        "constant hazard: memoryless waiting",
        "the CLT's destination (Phase 5)",
        "k-th event waiting time (Erlang k=3)",
        "order statistics: median of 5 uniforms",
    ]
    for idx, note in enumerate(notes):
        cx = 30 + idx * (cw + 12)
        p.append(f'<text x="{cx+15}" y="{240}" font-family="{SANS}" font-size="11.5" fill="var(--soft)">{note[:26]}</text>')
        p.append(f'<text x="{cx+15}" y="{255}" font-family="{SANS}" font-size="11.5" fill="var(--soft)">{note[26:]}</text>')
    # variance ladder
    p.append(f'<text x="30" y="310" font-family="{SERIF}" font-size="18" fill="var(--ink)">Means and variances (memorize these five)</text>')
    rows = [("Uniform(a,b)", "(a+b)/2", "(b−a)²/12"), ("Exp(λ)", "1/λ", "1/λ²"), ("N(μ,σ²)", "μ", "σ²"),
            ("Gamma(k,λ)", "k/λ", "k/λ²"), ("Beta(α,β)", "α/(α+β)", "αβ/((α+β)²(α+β+1))")]
    for i, (nm, m, v) in enumerate(rows):
        y = 335 + i * 15
        p.append(f'<text x="60" y="{y}" font-family="{MONO}" font-size="13" fill="var(--ink)">{nm}</text>')
        p.append(f'<text x="280" y="{y}" font-family="{MONO}" font-size="13" fill="var(--accent)">E = {m}</text>')
        p.append(f'<text x="480" y="{y}" font-family="{MONO}" font-size="13" fill="var(--accent2)">Var = {v}</text>')
    return svg(W, H, "\n".join(p), extra='class="themed"')


def mgf_cluster():
    W, H = 960, 430
    p = [theme_svg_style(), f'<rect width="{W}" height="{H}" fill="var(--panel)" stroke="var(--line)" rx="10"/>']
    p.append(f'<text x="30" y="40" font-family="{SERIF}" font-size="22" font-weight="bold" fill="var(--ink)">Moment generating functions M(t) = E[e&#94;{{tX}}]</text>')
    specs = [
        ("Exp(1): λ/(λ−t)", lambda t: 1 / (1 - t) if t < 0.85 else None, (-0.5, 0.85), 6),
        ("N(0,1): e^{t²/2}", lambda t: math.exp(t * t / 2), (-1.2, 1.2), 6),
        ("Poisson(4): e^{4(e^t−1)}", lambda t: math.exp(4 * (math.exp(min(t, 1.1)) - 1)), (-1.2, 1.1), 60),
        ("Gamma(3,1): (λ/(λ−t))³", lambda t: (1 / (1 - t)) ** 3 if t < 0.7 else None, (-0.5, 0.7), 60),
        ("Bernoulli(0.3): 0.7+0.3e^t", lambda t: 0.7 + 0.3 * math.exp(t), (-1.5, 1.2), 6),
    ]
    cw, ch = 170, 140
    for idx, (label, fn, (t0, t1), ymax) in enumerate(specs):
        cx = 30 + idx * (cw + 12)
        cy = 66
        p.append(f'<rect x="{cx}" y="{cy}" width="{cw}" height="{ch}" fill="none" stroke="var(--line)" rx="8"/>')
        pts = []
        n = 140
        for i in range(n + 1):
            t = t0 + (t1 - t0) * i / n
            yv = fn(t)
            if yv is None or yv > ymax * 1.02:
                continue
            px = cx + 15 + (cw - 30) * (t - t0) / (t1 - t0)
            py = cy + ch - 26 - (ch - 46) * yv / ymax
            pts.append(f"{px:.1f},{py:.1f}")
        if pts:
            p.append(f'<path d="M {" L ".join(pts)}" fill="none" stroke="var(--accent)" stroke-width="3"/>')
        p.append(f'<line x1="{cx+10}" y1="{cy+ch-26}" x2="{cx+cw-10}" y2="{cy+ch-26}" stroke="var(--line)"/>')
        p.append(f'<text x="{cx+12}" y="{cy+16}" font-family="{MONO}" font-size="11.5" fill="var(--ink)">{label}</text>')
        p.append(f'<circle cx="{cx+15+(cw-30)*(-t0)/(t1-t0)}" cy="{cy+ch-26-(ch-46)*1.0/ymax}" r="4" fill="var(--accent2)"/>')
    p.append(f'<text x="30" y="250" font-family="{SERIF}" font-size="17" fill="var(--ink)">The orange dot marks M(0) = 1 — every MGF passes through it.</text>')
    p.append(f'<text x="30" y="280" font-family="{SANS}" font-size="14" fill="var(--soft)">Derivatives at 0 give moments: M&#8242;(0) = E[X], M&#8243;(0) = E[X&#178;]. Independence factorizes: M_{{X+Y}} = M_X &#183; M_Y —</text>')
    p.append(f'<text x="30" y="300" font-family="{SANS}" font-size="14" fill="var(--soft)">one line proves sums of normals are normal and sums of exponentials are Gamma (Phase 3, Topic 3).</text>')
    p.append(f'<text x="30" y="336" font-family="{SERIF}" font-size="17" fill="var(--ink)">The uniqueness caveat</text>')
    p.append(f'<text x="30" y="362" font-family="{SANS}" font-size="14" fill="var(--soft)">An MGF identifies the distribution only when it is finite in an open interval around 0.</text>')
    p.append(f'<text x="30" y="382" font-family="{SANS}" font-size="14" fill="var(--soft)">The lognormal has NO MGF for any t &gt; 0 (its tail beats every exponential) yet has all moments —</text>')
    p.append(f'<text x="30" y="402" font-family="{SANS}" font-size="14" fill="var(--soft)">which is exactly why the CLT-tail trap lab (Phase 5) uses it as the parent population.</text>')
    return svg(W, H, "\n".join(p), extra='class="themed"')


def markov_graph():
    W, H = 860, 480
    p = [theme_svg_style(), f'<rect width="{W}" height="{H}" fill="var(--panel)" stroke="var(--line)" rx="10"/>']
    p.append(f'<text x="30" y="44" font-family="{SERIF}" font-size="23" font-weight="bold" fill="var(--ink)">Service-window chain and its equilibrium</text>')
    p.append(f'<text x="30" y="70" font-family="{SANS}" font-size="14.5" fill="var(--soft)">states (Normal, Busy, Backlogged) · transition probabilities are illustrative modeling parameters</text>')
    nodes = [(200, 190, "Normal", "π = 0.567"), (620, 150, "Busy", "π = 0.254"), (560, 350, "Backlogged", "π = 0.179")]
    for x, y, label, _ in nodes:
        p.append(f'<circle cx="{x}" cy="{y}" r="46" fill="var(--accent)" opacity="0.92"/>')
        p.append(f'<text x="{x}" y="{y-2}" text-anchor="middle" font-family="{SANS}" font-size="16" font-weight="bold" fill="#ffffff">{label}</text>')
        p.append(f'<text x="{x}" y="{y+18}" text-anchor="middle" font-family="{MONO}" font-size="13.5" fill="#ffffff">{nodes[[n[0] for n in nodes].index(x)][3]}</text>')
    # self loops
    p.append(f'<circle cx="200" cy="128" r="18" fill="none" stroke="var(--ink)" stroke-width="2"/>')
    p.append(f'<text x="200" y="96" text-anchor="middle" font-family="{MONO}" font-size="12.5" fill="var(--soft)">0.85</text>')
    p.append(f'<circle cx="672" cy="150" r="18" fill="none" stroke="var(--ink)" stroke-width="2"/>')
    p.append(f'<text x="700" y="122" text-anchor="middle" font-family="{MONO}" font-size="12.5" fill="var(--soft)">0.60</text>')
    p.append(f'<circle cx="620" cy="404" r="18" fill="none" stroke="var(--ink)" stroke-width="2"/>')
    p.append(f'<text x="652" y="428" text-anchor="middle" font-family="{MONO}" font-size="12.5" fill="var(--soft)">0.70</text>')
    edges = [
        (243, 172, 574, 151, "0.10", "Normal→Busy"),
        (228, 226, 522, 322, "0.05", "Normal→Backlogged"),
        (583, 193, 240, 178, "0.30", "Busy→Normal"),
        (598, 305, 640, 195, "0.10", "Backlogged→Busy"),
        (514, 350, 245, 208, "0.25", "Backlogged→Normal"),
    ]
    for x1, y1, x2, y2, lbl, _ in edges:
        mx, my = (x1 + x2) / 2, (y1 + y2) / 2
        p.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="var(--ink)" stroke-width="2"/>')
        p.append(f'<circle cx="{mx}" cy="{my}" r="3.5" fill="var(--ink)"/>')
        p.append(f'<text x="{mx+6}" y="{my-7}" font-family="{MONO}" font-size="12.5" fill="var(--accent2)">{lbl}</text>')
    p.append(f'<text x="30" y="440" font-family="{SANS}" font-size="14.5" fill="var(--soft)">π = (0.567, 0.254, 0.179): nearly one shift in five is spent Backlogged — the ergodic theorem at work.</text>')
    return svg(W, H, "\n".join(p), extra='class="themed"')


def clt_convergence():
    # Deterministic frames: standardized sample means of a skewed population.
    rng = np.random.default_rng(20260501)
    ns = [1, 4, 30, 1000]
    W, H = 900, 470
    frames = []
    for k, n in enumerate(ns):
        draws = rng.lognormal(0, 1, size=(60000, n)).mean(axis=1)
        z = (draws - math.exp(0.5)) / (math.sqrt((math.e ** 2 - math.e) / n))
        hist, edges = np.histogram(z, bins=28, range=(-4, 4), density=True)
        frames.append((hist, edges))
    fr = []
    dur = 9.0
    for k, (hist, edges) in enumerate(frames):
        bars_svg = []
        bw = 760 / 28 * 0.9
        for i, hv in enumerate(hist):
            h = min(hv / 0.62, 1.0) * 260
            x = 70 + 760 * i / 28 + (760 / 28 - bw) / 2
            bars_svg.append(f'<rect x="{x:.1f}" y="{360-h:.1f}" width="{bw:.1f}" height="{h:.1f}" fill="var(--accent)" opacity="0.55"/>')
        # opacity animation: frame k visible in its slice of the cycle
        vals = ["0"] * len(frames)
        vals[k] = "1"
        # hold each frame ~1/4 of cycle with crossfade
        seq = ["0"] * (2 * len(frames))
        seq[2 * k] = "1"
        seq[2 * k + 1] = "1"
        anim = (f'<animate attributeName="opacity" values="{";".join(seq)};{seq[0]}" '
                f'keyTimes="{";".join(f"{i/len(seq):.3f}" for i in range(len(seq)+1))}" dur="{dur}s" repeatCount="indefinite"/>')
        fr.append(f'<g opacity="{1 if k == 0 else 0}">{"".join(bars_svg)}{anim}'
                  f'<text x="70" y="76" font-family="{MONO}" font-size="22" fill="var(--ink)">n = {ns[k]}</text></g>')
    p = [theme_svg_style(), f'<rect width="{W}" height="{H}" fill="var(--panel)" stroke="var(--line)" rx="10"/>']
    p.append(f'<text x="30" y="40" font-family="{SERIF}" font-size="22" font-weight="bold" fill="var(--ink)">The CLT in frames — standardized sample means of a skewed population</text>')
    p.append(f'<text x="30" y="64" font-family="{SANS}" font-size="14" fill="var(--soft)">parent: Lognormal(0,1), skewness 6.18 · histograms of (X̄ − μ)/(σ/√n) · the center locks on first, tails comply last</text>')
    for g in fr:
        p.append(g)
    d = curve_path(lambda x: normal_pdf(x), -4, 4, 70, 100, 830, 360, 0.62)
    p.append(f'<path d="{d}" fill="none" stroke="var(--accent2)" stroke-width="3" stroke-dasharray="8 6"/>')
    p.append(f'<line x1="70" y1="360" x2="830" y2="360" stroke="var(--line)" stroke-width="2"/>')
    p.append(f'<text x="70" y="400" font-family="{SANS}" font-size="14.5" fill="var(--soft)">dashed: N(0,1) — convergence in distribution is a statement about the middle;</text>')
    p.append(f'<text x="70" y="420" font-family="{SANS}" font-size="14.5" fill="var(--soft)">for tail pricing at moderate n, see the CLT-tail trap lab (relative error 10.4% at n = 30).</text>')
    p.append(f'<text x="70" y="446" font-family="{MONO}" font-size="12.5" fill="var(--soft)">animation cycles through n = 1 → 4 → 30 → 1000 (SMIL, no JavaScript)</text>')
    return svg(W, H, "\n".join(p), extra='class="themed"')


# ---------------------------------------------------------------- main
def main():
    hero_l = os.path.join(A, "hero", "hero-light.svg")
    hero_d = os.path.join(A, "hero", "hero-dark.svg")
    write(hero_l, hero(LIGHT))
    write(hero_d, hero(DARK))
    png(hero_l, os.path.join(A, "hero", "hero-light.png"), (1920, 1080))
    png(hero_d, os.path.join(A, "hero", "hero-dark.png"), (1920, 1080))

    write(os.path.join(A, "marks", "site.svg"), mark(LIGHT))
    for n in range(1, 7):
        write(os.path.join(A, "marks", f"phase-0{n}.svg"), mark(LIGHT, n))

    for n in range(1, 7):
        card = os.path.join(A, "cards", f"phase-0{n}.svg")
        write(card, phase_card(LIGHT, n))
        png(card, os.path.join(A, "cards", f"phase-0{n}.png"), (1200, 900))

    og_site = os.path.join(A, "og", "og-site.svg")
    write(og_site, og_card(LIGHT))
    png(og_site, os.path.join(A, "og", "og-site.png"), (1200, 630))
    for n in range(1, 7):
        og = os.path.join(A, "og", f"og-phase-0{n}.svg")
        write(og, og_card(LIGHT, n))
        png(og, os.path.join(A, "og", f"og-phase-0{n}.png"), (1200, 630))

    write(os.path.join(A, "diagrams", "bayes-tree.svg"), bayes_tree())
    write(os.path.join(A, "diagrams", "pmf-cluster.svg"), pmf_cluster())
    write(os.path.join(A, "diagrams", "pdf-cluster.svg"), pdf_cluster())
    write(os.path.join(A, "diagrams", "mgf-cluster.svg"), mgf_cluster())
    write(os.path.join(A, "diagrams", "markov-graph.svg"), markov_graph())
    write(os.path.join(A, "diagrams", "clt-convergence.svg"), clt_convergence())
    print("done.")


if __name__ == "__main__":
    main()
