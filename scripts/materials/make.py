"""Makes the surface pictures in public/materials: a colour map and a height map for each finish.

    python3 scripts/materials/make.py [finish ...]

Every picture repeats without a seam and covers a known size, so grain, weave and
veins come out at their real scale. Colours are evened out to a common average, so
the colour someone picks is the colour the finish has overall; `gain` in
src/lib/materials/textures.json says how much to multiply by to get it back.
`reliefCm` is how deep the height map really is.
"""
import json
import pathlib
import sys

import numpy as np
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "materials"
F = np.float32


class Tile:
    """A square that repeats: `cm` across, `n` pixels."""

    def __init__(self, cm, n, seed):
        self.cm, self.n = cm, n
        self.rng = np.random.default_rng(seed)
        f = np.fft.fftfreq(n, 1 / n) / cm  # cycles per cm
        self.fx = np.fft.rfftfreq(n, 1 / n)[None, :] / cm
        self.fy = f[:, None]
        a = (np.arange(n, dtype=F) + 0.5) / n
        self.u, self.v = np.meshgrid(a, a)

    def noise(self, sx, sy=None, fall=None):
        """Even noise with features sx by sy cm. `fall`: how much finer detail rides on top (cloudy when given)."""
        sy = sy or sx
        white = np.fft.rfft2(self.rng.standard_normal((self.n, self.n)).astype(F))
        q = (self.fx * sx) ** 2 + (self.fy * sy) ** 2
        k = np.exp(-q * 2.2) if fall is None else (1 + q * 6) ** (-fall / 2)
        k[0, 0] = 0
        out = np.fft.irfft2(white * k, s=(self.n, self.n)).astype(F)
        return out / out.std()

    def blur(self, a, sx, sy=None):
        sy = sy or sx
        k = np.exp(-2 * (np.pi**2) * ((self.fx * sx) ** 2 + (self.fy * sy) ** 2))
        return np.fft.irfft2(np.fft.rfft2(a) * k, s=a.shape).astype(F)

    def warp(self, a, dx, dy):
        """Reads `a` moved by dx, dy (cm), smoothly."""
        n = self.n
        x = self.u * n - 0.5 + dx / self.cm * n
        y = self.v * n - 0.5 + dy / self.cm * n
        x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
        fx, fy = (x - x0).astype(F), (y - y0).astype(F)
        g = lambda i, j: a[j % n, i % n]
        return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy

    def cells(self, count, stretch=1.0, warp=None):
        """Nearest and second nearest of scattered points, in units of their spacing, and which one it was."""
        m = max(2, int(round(count)))
        my = max(2, int(round(count * stretch)))
        jx, jy = self.rng.random((2, my, m)).astype(F)
        x, y = self.u * m, self.v * my
        if warp is not None:
            x, y = x + warp[0], y + warp[1]
        ix, iy = np.floor(x).astype(int), np.floor(y).astype(int)
        d1 = np.full(x.shape, 9, F)
        d2 = np.full(x.shape, 9, F)
        who = np.zeros(x.shape, int)
        for oy in (-1, 0, 1):
            for ox in (-1, 0, 1):
                cx, cy = (ix + ox) % m, (iy + oy) % my
                d = np.hypot(ix + ox + jx[cy, cx] - x, iy + oy + jy[cy, cx] - y).astype(F)
                near = d < d1
                d2 = np.where(near, d1, np.minimum(d2, d))
                who = np.where(near, cy * m + cx, who)
                d1 = np.where(near, d, d1)
        return d1, d2, who, m * my


def smooth(a, lo, hi):
    t = np.clip((a - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def linear(hex_):
    c = np.array([int(hex_[i : i + 2], 16) for i in (1, 3, 5)], F) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(F)


def ramp(t, stops):
    """Colours along t: [(position, "#hex"), ...], mixed as light."""
    at = [s[0] for s in stops]
    cols = np.stack([linear(s[1]) for s in stops])
    return np.stack([np.interp(t, at, cols[:, c]) for c in range(3)], -1).astype(F)


def norm(a, lo=0.5, hi=99.5):
    p, q = np.percentile(a[::4, ::4], [lo, hi])
    return np.clip((a - p) / (q - p), 0, 1).astype(F)


# ---------------------------------- wood ----------------------------------


def wood(t, light, mid, dark, rings, wander, porous, contrast=1.0, pores=1.0, streaks=0.35, rays=0.0, knots=0):
    """A flat-sawn board, grain along x. `rings`: growth rings across the tile; `wander`: how far they
    swing, in rings (more makes the arches of a flat-sawn board); `porous`: pores gather in the early wood."""
    y = t.v * rings
    swing = t.noise(130, 24) * wander + t.noise(45, 7) * wander * 0.16 + t.noise(14, 2) * 0.10 + t.noise(4, 0.6) * 0.04
    if knots:
        for _ in range(knots):
            kx, ky = t.rng.random(2)
            dx = ((t.u - kx + 0.5) % 1 - 0.5) * t.cm
            dy = ((t.v - ky + 0.5) % 1 - 0.5) * t.cm
            swing += 5 * np.sign(dy) * np.exp(-((dx / 7) ** 2 + (np.abs(dy) / 2.4) ** 1.2))
    # rings are not all the same width
    ring = y + swing
    ring = ring + 0.28 * np.sin(2 * np.pi * ring * 0.37 + swing) * 0.6
    phase = ring - np.floor(ring)
    late = smooth(phase, 0.15, 0.86) * (1 - smooth(phase, 0.86, 1.0))
    early = 1 - smooth(phase, 0.02, 0.3)
    fibre = t.noise(5, 0.05) * 0.5 + t.noise(14, 0.14) * 0.6 + t.noise(2.2, 0.03) * 0.3
    broad = t.noise(60, 4) * 0.6 + t.noise(120, 14) * 0.7
    tone = 0.42 + contrast * (0.2 * late * np.clip(0.8 + 0.35 * t.noise(30, 1.5), 0.1, 1.6) - 0.05 * early + 0.095 * fibre + 0.085 * broad)
    # streaks of heartwood
    tone += streaks * 0.16 * np.maximum(0, t.noise(110, 3.0) - 0.7)
    # pores: short dark slits along the grain
    slit = t.noise(0.75, 0.034) + 0.35 * t.noise(0.4, 0.028)
    where = (0.35 + 1.0 * early) if porous else (0.75 + 0.25 * t.noise(9, 0.8))
    pore = smooth(slit, 1.35, 2.3) * np.clip(where, 0, 1.4) * pores
    tone += 0.24 * contrast**0.5 * pore
    if rays:
        fleck = smooth(t.noise(1.1, 0.22), 1.9, 2.6) * rays
        tone -= 0.1 * fleck
    col = ramp(np.clip(tone, 0, 1), [(0, light), (0.45, mid), (1, dark)])
    h = 0.72 + 0.05 * fibre + 0.05 * late - 0.62 * pore
    return col, np.clip(h, 0, 1)


# --------------------------------- fabric ---------------------------------


def threads(t, warp_n, weft_n, uneven=0.18, slub=0.35, fuzz=0.25, twill=None):
    """Woven cloth, thread by thread: how high each place is, how lit its thread is, and which way it runs."""
    n = t.n
    rng = t.rng
    wob = t.noise(1.6, 0.5) * 0.10, t.noise(0.5, 1.6) * 0.10
    x = t.u * warp_n + wob[0]
    y = t.v * weft_n + wob[1]
    ix, iy = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - ix - 0.5, y - iy - 0.5
    wide = 1 + rng.normal(0, uneven, warp_n).clip(-0.4, 0.5), 1 + rng.normal(0, uneven, weft_n).clip(-0.4, 0.5)
    # slubs: places where a thread is spun thick
    thick_x = 1 + slub * np.maximum(0, t.blur(rng.standard_normal((n, n)).astype(F), 0.03, 1.1) * 14 - 0.55)
    thick_y = 1 + slub * np.maximum(0, t.blur(rng.standard_normal((n, n)).astype(F), 1.1, 0.03) * 14 - 0.55)
    wx = wide[0][ix % warp_n] * thick_x * 0.5
    wy = wide[1][iy % weft_n] * thick_y * 0.5
    round_x = np.sqrt(np.clip(1 - (fx / np.clip(wx, 0.2, 0.62)) ** 2, 0, 1))
    round_y = np.sqrt(np.clip(1 - (fy / np.clip(wy, 0.2, 0.62)) ** 2, 0, 1))
    if twill is None:
        over = np.where((ix + iy) % 2 == 0, 1.0, -1.0)
        up_x = over * np.cos(np.pi * fy)
        up_y = -over * np.cos(np.pi * fx)
    else:
        over = twill(ix, iy)
        up_x, up_y = over * 0.8, -over * 0.8
    hx = round_x * (0.62 + 0.38 * up_x) - (round_x <= 0) * 0.4
    hy = round_y * (0.62 + 0.38 * up_y) - (round_y <= 0) * 0.4
    is_x = hx > hy
    h = np.maximum(hx, hy)
    # the twist of the yarn
    twist = np.where(is_x, np.sin(2 * np.pi * (fx * 1.1 + y * 1.7)), np.sin(2 * np.pi * (fy * 1.1 + x * 1.7)))
    h = h + 0.05 * twist + fuzz * 0.10 * t.noise(0.05)
    shade_x = rng.normal(0, 1, warp_n)[ix % warp_n]
    shade_y = rng.normal(0, 1, weft_n)[iy % weft_n]
    shade = np.where(is_x, shade_x + 0.7 * t.noise(0.07, 1.6), shade_y + 0.7 * t.noise(1.6, 0.07))
    return np.clip(h, 0, 1).astype(F), shade.astype(F), is_x


def cloth(h, shade, depth=0.42, vary=0.055, warm=0.0):
    """Cloth's colour: deeper between the threads, each thread its own shade."""
    v = (1 - depth) + depth * smooth(h, 0.0, 0.75) + vary * shade
    v = np.clip(v, 0.05, 1.4)
    return np.stack([v * (1 + warm * shade * 0.5), v, v * (1 - warm * shade)], -1).astype(F)


def linen(t):
    h, s, _ = threads(t, 312, 300, uneven=0.2, slub=0.55)
    return cloth(h, s, 0.46, 0.065, 0.008), h


def cotton(t):
    """Plain, tightly woven cotton: fine even threads."""
    h, s, _ = threads(t, 240, 236, uneven=0.07, slub=0.12, fuzz=0.5)
    return cloth(h, s, 0.34, 0.035, 0.004), h


def jute(t):
    """Thick, hairy natural yarn in a chunky plain weave."""
    h, s, _ = threads(t, 54, 50, uneven=0.2, slub=0.5, fuzz=1.6)
    hair = t.noise(0.4, 0.03) * 0.5 + t.noise(0.03, 0.4) * 0.5
    h = np.clip(h + 0.05 * hair, 0, 1)
    return cloth(h, s + 0.7 * hair, 0.58, 0.075, 0.05), h


def wool(t):
    h, s, _ = threads(t, 190, 186, uneven=0.12, slub=0.2, fuzz=1.6, twill=lambda i, j: np.where((i + j) % 4 < 2, 1.0, -1.0))
    fluff = t.noise(0.06) * 0.5 + t.noise(0.22, 0.03) * 0.4 + t.noise(0.03, 0.22) * 0.4
    h = np.clip(t.blur(h, 0.012) * 0.8 + 0.12 + 0.07 * fluff, 0, 1)
    return cloth(h, s * 0.8 + fluff * 0.8, 0.42, 0.05, 0.015), h


def herringbone(t):
    rib = 24
    h, s, x = threads(t, 288, 288, uneven=0.08, slub=0.15, fuzz=0.8, twill=lambda i, j: np.where((np.where((i // rib) % 2 == 0, i, -i) + j) % 4 < 2, 1.0, -1.0))
    c = cloth(h, s, 0.35, 0.04)
    return c * np.where(x, 0.62, 1.15)[..., None], h


def tweed(t):
    h, s, _ = threads(t, 160, 160, uneven=0.16, slub=0.4, fuzz=1.4, twill=lambda i, j: np.where((i + j) % 4 < 2, 1.0, -1.0))
    c = cloth(h, s, 0.4, 0.14, 0.05)
    neps = t.noise(0.16)
    for lo, tint in ((2.3, (1.5, 1.25, 0.95)), (-9, (0.35, 0.33, 0.36))):
        m = smooth(neps, lo, lo + 0.5) if lo > 0 else smooth(-neps, 2.2, 2.7)
        c = c * (1 - m[..., None]) + np.array(tint, F) * m[..., None]
    return c, h


def bands(t, which):
    h, s, x = threads(t, 300, 300, uneven=0.12, slub=0.25)
    c = cloth(h, s, 0.42, 0.05)
    if which == "stripe":
        k = np.zeros_like(h)
        for a, b in ((0.08, 0.42), (0.52, 0.56), (0.94, 0.98)):
            k = np.maximum(k, ((t.u * 3 % 1) > a) & ((t.u * 3 % 1) < b))
        return c * (1 - 0.6 * k)[..., None], h
    dark_x = (t.u * 3 % 1) < 0.5
    dark_y = (t.v * 3 % 1) < 0.5
    return c * np.where(np.where(x, dark_x, dark_y), 0.34, 1.0)[..., None], h


def boucle(t):
    """Looped yarn: thousands of little curls lying over each other."""
    n = t.n
    h = np.clip(0.42 + 0.10 * t.noise(0.12), 0, 1)
    tone = np.zeros((n, n), F)
    px = n / t.cm
    rng = t.rng
    for k in range(int(t.cm**2 * 46)):
        r = rng.uniform(0.10, 0.23) * px
        w = rng.uniform(0.045, 0.07) * px
        cx, cy = rng.random(2) * n
        m = int(r + w + 2)
        yy, xx = np.mgrid[-m : m + 1, -m : m + 1].astype(F)
        a = rng.random() * 6.283
        e = rng.uniform(0.6, 1)
        X, Y = xx * np.cos(a) + yy * np.sin(a), (-xx * np.sin(a) + yy * np.cos(a)) / e
        d = np.abs(np.hypot(X, Y) - r) / w
        tilt = 0.12 * X / r
        ring = np.sqrt(np.clip(1 - d * d, 0, 1)) * 0.34 + tilt + 0.3 * min(1, k / (t.cm**2 * 34)) + 0.25
        i = (np.arange(-m, m + 1) + int(cx)) % n
        j = (np.arange(-m, m + 1) + int(cy)) % n
        ix = np.ix_(j, i)
        put = (d < 1) & (ring > h[ix])
        h[ix] = np.where(put, ring, h[ix])
        tone[ix] = np.where(put, rng.normal(), tone[ix])
    h = norm(t.blur(h, 0.008) + 0.012 * t.noise(0.04))
    return cloth(h, tone, 0.62, 0.05, 0.012), h


def chenille(t):
    """Soft ropes of cut pile side by side."""
    ropes = 60
    y = t.v * ropes + 0.10 * t.noise(3, 0.6)
    i = np.floor(y).astype(int)
    f = y - i - 0.5
    row = np.sqrt(np.clip(1 - (f / 0.52) ** 2, 0, 1))
    tuft = t.noise(0.10, 0.05) * 0.5 + t.noise(0.05, 0.10) * 0.5
    knock = 0.5 + 0.5 * np.sin(2 * np.pi * (t.u * 40 + 0.5 * (i % 2)) + t.noise(1.2) * 0.8)
    h = np.clip(row * (0.62 + 0.2 * knock) + 0.1 * tuft, 0, 1)
    return cloth(h, t.rng.normal(0, 1, ropes)[i % ropes] * 0.6 + tuft * 1.2, 0.5, 0.055, 0.01), h


def velvet(t):
    lie = t.noise(7, 4) * 0.6 + t.noise(2.2) * 0.4
    pile = t.noise(0.045) * 0.7 + t.noise(0.02, 0.09) * 0.5
    v = 1 + 0.05 * lie + 0.05 * pile
    return np.repeat(v[..., None], 3, -1), np.clip(0.5 + 0.05 * lie + 0.09 * pile, 0, 1)


def suede(t):
    nap = t.noise(1.8, 1.1) * 0.5 + t.noise(5) * 0.5
    fine = t.noise(0.04) * 0.6 + t.noise(0.15, 0.05) * 0.5
    v = 1 + 0.075 * nap + 0.06 * fine
    return np.repeat(v[..., None], 3, -1), np.clip(0.5 + 0.1 * fine + 0.05 * nap, 0, 1)


def corduroy(t):
    ribs = 40
    f = (t.u * ribs + 0.05 * t.noise(0.6, 4)) % 1 - 0.5
    row = np.sqrt(np.clip(1 - (f / 0.46) ** 2, 0, 1))
    pile = t.noise(0.05) * 0.5 + t.noise(0.03, 0.12) * 0.5
    h = np.clip(row * 0.85 + 0.07 * pile, 0, 1)
    return cloth(h, pile, 0.6, 0.05), h


def leather(t):
    w = t.noise(0.5) * 0.25, t.noise(0.5) * 0.25
    d1, d2, who, k = t.cells(t.cm / 0.17, 1, w)
    crease = smooth(d2 - d1, 0.0, 0.30)
    dome = 1 - 0.35 * d1
    big1, big2, _, _ = t.cells(t.cm / 1.7, 1, (t.noise(1.1) * 0.5, t.noise(1.1) * 0.5))
    wrinkle = smooth(big2 - big1, 0, 0.09) * 0.5 + 0.5
    h = np.clip(crease * dome * (0.75 + 0.25 * wrinkle) + 0.02 * t.noise(0.03), 0, 1)
    v = 0.9 + 0.1 * h + 0.045 * t.noise(4) + 0.03 * t.rng.normal(0, 1, k)[who]
    col = np.stack([v, v * (0.99 + 0.012 * h), v * (0.97 + 0.03 * h)], -1)
    return col.astype(F), h


def pile_rug(t):
    """Cut pile from above: tufts leaning this way and that."""
    d1, d2, who, k = t.cells(t.cm / 0.24, 1, (t.noise(0.8) * 0.5, t.noise(0.8) * 0.5))
    strands = t.noise(0.045) * 0.6 + t.noise(0.03, 0.10) * 0.5 + t.noise(0.10, 0.03) * 0.5
    lie = t.noise(5) * 0.6 + t.noise(1.4) * 0.5
    h = np.clip(1 - 0.75 * d1 + 0.10 * strands + 0.05 * lie, 0, 1)
    return cloth(h, t.rng.normal(0, 1, k)[who] * 0.7 + lie * 0.7 + strands * 0.6, 0.5, 0.05, 0.02), h


# ---------------------------------- stone ----------------------------------


def vein_lines(t, scale, wander, width, seed_noise):
    """Thin wandering lines: where a cloudy field crosses its middle."""
    f = seed_noise + wander * t.noise(scale * 0.28) * 0.13 + 0.022 * t.noise(scale * 0.07)
    gy, gx = np.gradient(f, t.cm / t.n)
    return np.clip(1 - np.abs(f) / (np.hypot(gx, gy) * width + 1e-4), 0, 1)


def marble(t, ground, cloud, vein, gold=None, much=1.0):
    drift = t.noise(38, 13) * 0.6
    base = 0.5 + 0.24 * t.noise(16, 9, 2.4) + 0.05 * t.noise(3, 3, 2.2)
    col = ramp(np.clip(base, 0, 1), [(0, cloud), (0.55, ground), (1, ground)])
    lines = np.zeros_like(base)
    h = np.ones_like(base) * 0.9
    for scale, w, a in ((62, 0.6, 0.6), (40, 0.22, 0.6), (26, 0.10, 0.4), (17, 0.05, 0.22)):
        skew = t.noise(scale, scale * 0.42) + drift * 0.3
        part = smooth(t.noise(scale * 0.7), -0.4, 1.0)
        l = vein_lines(t, scale, 1, w * (0.4 + 1.2 * part), skew) * part * a
        lines = np.maximum(lines, l)
    lines = np.clip(lines + 0.5 * t.blur(lines, 0.5) + 0.7 * t.blur(lines, 1.8), 0, 1) * much
    vc = linear(vein) * np.ones_like(col)
    if gold:
        g = smooth(t.noise(20), 0.2, 1.4)[..., None]
        vc = vc * (1 - g) + linear(gold) * g
    col = col * (1 - lines[..., None]) + vc * lines[..., None]
    return col, h - 0.04 * lines


def travertine(t):
    bend = t.noise(45, 12) * 1.1 + t.noise(9, 4) * 0.22
    y = t.v * t.cm + bend
    layers = np.zeros_like(y)
    for freq, a in ((1, 0.35), (3, 0.3), (7, 0.25), (16, 0.2), (37, 0.12)):
        ph = t.rng.random() * 6.28
        layers += a * np.sin(2 * np.pi * freq * 2 * y / t.cm + ph + t.noise(30, 8) * 0.9)
    tone = 0.5 + 0.30 * layers + 0.07 * t.noise(1.2, 0.5, 2.2) + 0.05 * t.noise(0.25)
    col = ramp(np.clip(tone, 0, 1), [(0, "#a98e6d"), (0.35, "#cbb393"), (0.65, "#dccbb0"), (1, "#ece1cd")])
    # holes left in the stone, in rows along the layers
    row = smooth(np.sin(2 * np.pi * 10 * y / t.cm + t.noise(30, 9)), -0.1, 0.9)
    hole = smooth(t.noise(0.62, 0.2) + 0.5 * t.noise(0.2, 0.1), 2.0, 2.45) * row
    small = smooth(t.noise(0.14, 0.08), 2.4, 2.9) * 0.6
    pit = np.maximum(hole, small)
    col *= (1 - 0.55 * pit)[..., None]
    return col, np.clip(0.93 - 0.85 * pit + 0.02 * t.noise(0.1), 0, 1)


def limestone(t):
    tone = 0.5 + 0.07 * t.noise(18, 10, 2.4) + 0.08 * t.noise(0.35) + 0.08 * t.noise(0.1)
    shell = smooth(t.noise(0.5, 0.2), 1.9, 2.5) - smooth(t.noise(0.24, 0.3), 2.0, 2.6)
    tone += 0.17 * shell
    col = ramp(np.clip(tone, 0, 1), [(0, "#b3a68f"), (0.5, "#d3c8b4"), (1, "#e9e2d4")])
    pit = smooth(t.noise(0.12), 2.5, 3.1)
    return col * (1 - 0.35 * pit)[..., None], np.clip(0.85 - 0.6 * pit + 0.05 * t.noise(0.08), 0, 1)


def granite(t):
    col = np.zeros((t.n, t.n, 3), F)
    w = t.noise(0.25) * 0.5, t.noise(0.25) * 0.5
    d1, d2, who, k = t.cells(t.cm / 0.42, 1, w)
    kinds = t.rng.choice(5, k, p=[0.34, 0.27, 0.2, 0.13, 0.06])
    tones = np.stack([linear(c) for c in ("#c9c4bd", "#a7a19a", "#8c8580", "#35332f", "#b09a85")])
    col = tones[kinds[who]] * (1 + 0.09 * t.rng.normal(0, 1, k)[who])[..., None]
    fine1, fine2, w2, k2 = t.cells(t.cm / 0.13, 1, (w[0] * 2, w[1] * 2))
    spot = t.rng.random(k2)[w2]
    col = np.where((spot < 0.13)[..., None], linear("#2b2927"), col)
    col = np.where((spot > 0.88)[..., None], linear("#ded9d2"), col)
    col = np.stack([t.blur(col[..., c], 0.012) for c in range(3)], -1)
    return col * (1 + 0.05 * t.noise(9, 9, 2.4))[..., None], np.full((t.n, t.n), 0.9, F) + 0.01 * t.noise(0.4)


def concrete(t):
    cloudy = 0.5 + 0.12 * t.noise(26, 18, 2.6) + 0.05 * t.noise(3, 3, 2.2) + 0.05 * t.noise(0.12)
    trowel = t.noise(14, 1.3) * 0.045
    col = ramp(np.clip(cloudy + trowel, 0, 1), [(0, "#8d8983"), (0.5, "#aca8a1"), (1, "#c6c3bd")])
    pit = smooth(t.noise(0.18), 2.7, 3.1) + 0.6 * smooth(t.noise(0.08), 2.8, 3.3)
    pit = np.clip(pit, 0, 1)
    return col * (1 - 0.4 * pit)[..., None], np.clip(0.8 - 0.75 * pit + 0.05 * t.noise(2.5) + 0.02 * t.noise(0.1), 0, 1)


def slate(t):
    layer = t.noise(14, 9, 2.5)
    steps = np.floor(layer * 3 + 0.25 * t.noise(2.5)) / 3
    h = norm(0.75 * steps + 0.25 * layer + 0.06 * t.noise(0.7, 0.3) + 0.03 * t.noise(0.12))
    tone = 0.35 + 0.3 * h + 0.06 * t.noise(5) + 0.06 * t.noise(0.2)
    return ramp(np.clip(tone, 0, 1), [(0, "#3b4043"), (0.5, "#5a6063"), (1, "#7d8384")]), h


def terrazzo(t):
    col = np.ones((t.n, t.n, 3), F) * linear("#ece6db") * (1 + 0.035 * t.noise(0.08) + 0.02 * t.noise(4))[..., None]
    chips = [linear(c) for c in ("#b98a6a", "#6f7f78", "#c9b07a", "#4c4a48", "#d8c6b6", "#94756a", "#a9a49b")]
    for size, share in ((3.0, 0.42), (1.5, 0.4), (0.7, 0.35)):
        d1, d2, who, k = t.cells(t.cm / size, 1, (t.noise(size * 0.6) * 0.10, t.noise(size * 0.6) * 0.10))
        there = (t.rng.random(k) < share)[who] & (d2 - d1 > 0.22 + 0.5 * t.rng.random(k)[who] * 0.4)
        tint = np.stack(chips)[t.rng.integers(0, len(chips), k)][who] * (1 + 0.07 * t.noise(0.5))[..., None]
        col = np.where(there[..., None], tint, col)
    return col, np.full((t.n, t.n), 0.9, F)


# --------------------------------- others ---------------------------------


def brushed(t):
    line = t.noise(9, 0.03) * 0.6 + t.noise(3, 0.02) * 0.5 + t.noise(25, 0.09) * 0.4
    v = 1 + 0.035 * line
    return np.repeat(v[..., None], 3, -1).astype(F), np.clip(0.5 + 0.16 * line, 0, 1)


def aged(t):
    """Old brass: darkened in clouds, rubbed bright here and there, finely scratched."""
    clouds = t.noise(5, 5, 2.4) * 0.6 + t.noise(1.1, 1.1, 2.2) * 0.4
    spots = smooth(t.noise(0.35), 1.9, 2.7)
    scratch = smooth(np.abs(t.noise(6, 0.02)), 2.2, 3.0) + smooth(np.abs(t.noise(0.02, 5)), 2.4, 3.2)
    v = 0.86 + 0.09 * clouds - 0.22 * spots + 0.06 * scratch
    col = np.stack([v, v * (0.97 + 0.015 * clouds), v * (0.9 + 0.03 * clouds)], -1)
    return np.clip(col, 0.05, 1.4).astype(F), np.clip(0.55 + 0.12 * clouds - 0.25 * spots - 0.12 * scratch, 0, 1)


def paint(t):
    """Emulsion rolled on to plaster: the fine stipple a roller leaves, on a wall that is not quite flat."""
    stipple = t.noise(0.20) * 0.6 + t.noise(0.11, 0.16) * 0.5
    h = np.clip(0.5 + 0.10 * stipple + 0.10 * t.noise(8) + 0.12 * t.noise(24), 0, 1)
    v = 1 + 0.006 * t.noise(18) + 0.004 * stipple
    return np.repeat(v[..., None], 3, -1).astype(F), h


def plaster(t):
    """Lime plaster worked with a trowel."""
    sweep = t.warp(t.noise(12, 2.4), t.noise(16) * 5, t.noise(16) * 5)
    clouds = t.noise(20, 14, 2.5)
    edge = smooth(t.warp(t.noise(9, 3), t.noise(14) * 4, t.noise(14) * 4), 0.9, 1.1)
    v = 1 + 0.045 * clouds + 0.012 * sweep - 0.008 * edge
    col = np.stack([v, v * 0.995, v * (0.985 - 0.006 * clouds)], -1)
    return col.astype(F), np.clip(0.5 + 0.10 * sweep + 0.07 * clouds + 0.05 * edge + 0.015 * t.noise(0.12), 0, 1)


def brushmarks(t):
    """Painted wood: brush marks along the grain."""
    line = t.noise(16, 0.12) * 0.6 + t.noise(8, 0.05) * 0.4
    v = 1 + 0.008 * line
    return np.repeat(v[..., None], 3, -1).astype(F), np.clip(0.5 + 0.15 * line + 0.05 * t.noise(3), 0, 1)


W = wood
# finish: (cm, seed, maker, relief in cm, roughness in the hollows and on top[, keep the picture's own darkness])
FINISHES = {
    "oak": (90, 7, lambda t: W(t, "#d9bb8f", "#c39c6b", "#8a6137", 74, 6.5, True, pores=1.35, rays=1), 0.018, (0.72, 0.5)),
    "ash": (90, 8, lambda t: W(t, "#eadbc0", "#dac3a0", "#a98a62", 62, 6, True, 1.05, pores=0.8, streaks=0.1), 0.018, (0.72, 0.52)),
    "walnut": (90, 9, lambda t: W(t, "#8d6a4b", "#694a32", "#38241a", 56, 6.5, False, 1.15, pores=0.8, streaks=1.2), 0.014, (0.66, 0.42)),
    "darkOak": (90, 10, lambda t: W(t, "#6e5440", "#4f3a2a", "#2a1d15", 74, 6.5, True, 1.0, rays=0.8), 0.018, (0.7, 0.46)),
    "pine": (90, 31, lambda t: W(t, "#ecd0a0", "#deb982", "#b07b43", 44, 5, False, 1.0, pores=0.12, streaks=0, knots=5), 0.008, (0.62, 0.52)),
    "teak": (90, 33, lambda t: W(t, "#c08c58", "#a36e3e", "#6b4120", 62, 6, True, 1.0, pores=0.8, streaks=0.8), 0.014, (0.66, 0.48)),
    "cherry": (90, 34, lambda t: W(t, "#b0704c", "#964f31", "#6d331f", 58, 6, False, 0.75, pores=0.35, streaks=0.4), 0.008, (0.5, 0.38)),
    "whitewashed": (90, 35, lambda t: W(t, "#f0ebe1", "#e3dccf", "#b5a68f", 74, 6.5, True, 0.9, pores=1.2, streaks=0), 0.02, (0.85, 0.7)),
    "linen": (22, 1, linen, 0.035, (1, 0.9)),
    "cotton": (12, 61, cotton, 0.018, (1, 0.88)),
    "jute": (24, 62, jute, 0.22, (1, 0.95)),
    "wool": (22, 2, wool, 0.05, (1, 0.95)),
    "boucle": (12, 4, boucle, 0.16, (1, 0.95)),
    "chenille": (16, 5, chenille, 0.10, (1, 0.9)),
    "velvet": (24, 6, velvet, 0.03, (1, 0.85)),
    "suede": (24, 27, suede, 0.02, (1, 0.9)),
    "corduroy": (16, 24, corduroy, 0.12, (1, 0.9)),
    "herringbone": (24, 23, herringbone, 0.04, (1, 0.95)),
    "tweed": (22, 25, tweed, 0.06, (1, 0.95)),
    "stripe": (27, 21, lambda t: bands(t, "stripe"), 0.035, (1, 0.9)),
    "check": (30, 22, lambda t: bands(t, "check"), 0.035, (1, 0.9)),
    "leather": (18, 12, leather, 0.022, (0.7, 0.42)),
    "pile": (24, 14, pile_rug, 0.5, (1, 1)),
    "marble": (140, 15, lambda t: marble(t, "#f3f1ed", "#dcdad7", "#8a8886", "#a8997e"), 0.0, (0.2, 0.12)),
    "blackMarble": (140, 42, lambda t: marble(t, "#0d0c0c", "#1c1a19", "#d9d2c6", "#c4a679", 0.85), 0.0, (0.2, 0.12), "#a8a4a0"),
    "greenMarble": (130, 43, lambda t: marble(t, "#1f3a2e", "#3c5f4d", "#b9cbbd", None, 0.7), 0.0, (0.2, 0.12), "#7fa58f"),
    "travertine": (110, 13, travertine, 0.10, (0.85, 0.42)),
    "limestone": (100, 16, limestone, 0.03, (0.9, 0.62)),
    "granite": (60, 17, granite, 0.0, (0.3, 0.16)),
    "concrete": (120, 46, concrete, 0.05, (0.95, 0.72)),
    "slate": (70, 48, slate, 0.12, (0.85, 0.6)),
    "terrazzo": (70, 45, terrazzo, 0.0, (0.3, 0.2)),
    "brass": (24, 11, brushed, 0.0012, (0.42, 0.24)),
    "steel": (24, 40, brushed, 0.0014, (0.46, 0.26)),
    "nickel": (24, 63, brushed, 0.0012, (0.4, 0.24)),
    "agedBrass": (30, 64, aged, 0.004, (0.62, 0.34)),
    "paint": (60, 18, paint, 0.012, (1, 0.9)),
    "plaster": (110, 19, plaster, 0.06, (0.95, 0.75)),
    "brushmarks": (50, 20, brushmarks, 0.006, (0.55, 0.42)),
}
FLAT_COLOUR = {"paint", "brushmarks", "velvet", "brass", "steel", "nickel"}
BIG = {"marble", "blackMarble", "greenMarble", "travertine", "oak", "ash", "walnut", "darkOak", "pine", "teak", "cherry", "whitewashed", "linen", "herringbone", "stripe", "check"}
MEAN = 0.46


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


def save(a, path, quality, n):
    img = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    if img.size[0] != n:
        img = img.resize((n, n), Image.LANCZOS)
    img.save(path, "WEBP", quality=quality, method=5)


def main(names):
    OUT.mkdir(parents=True, exist_ok=True)
    listing = ROOT / "src" / "lib" / "materials" / "textures.json"
    table = json.loads(listing.read_text()) if listing.exists() else {}
    for name in names or FINISHES:
        cm, seed, make, relief, rough, *own = FINISHES[name]
        n = 2048 if name in BIG else 1024
        t = Tile(cm, n, seed)
        col, h = make(t)
        entry = {"tileCm": cm, "px": n, "reliefCm": relief, "rough": rough}
        if name not in FLAT_COLOUR:
            mean = col.reshape(-1, 3).mean(0)
            if own:
                gain = linear(own[0])
                out = col / gain
            else:
                top = np.percentile((col / mean)[::4, ::4], 99.7)
                k = min(MEAN, 0.98 / top)
                out = col / mean * k
                entry["gain"] = round(1 / float(np.clip(out, 0, 1).mean()), 3)
            save(srgb(out), OUT / f"{name}.webp", 84, n)
            save(srgb(out), OUT / f"{name}-small.webp", 80, 512)
            entry["colour"] = True
        if relief or rough[0] != rough[1]:
            save(h, OUT / f"{name}-height.webp", 55 if n > 1024 else 72, n)
            # for a phone's editing view
            save(h, OUT / f"{name}-height-small.webp", 70, 512)
            entry["height"] = True
        table[name] = entry
        print(name, n, *(f"{p.name}:{p.stat().st_size // 1024}K" for p in sorted(OUT.glob(f"{name}*.webp")) if p.stem.split('-')[0] == name), flush=True)
    listing.write_text(json.dumps({k: table[k] for k in FINISHES if k in table}, indent=1) + "\n")


if __name__ == "__main__":
    main(sys.argv[1:])
