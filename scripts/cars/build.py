"""Makes the household's cars for public/cars: shapes them from the lines in cars.py and works out what each part is.

Usage: python scripts/cars/build.py <folder> [car]   then   node scripts/cars/pack.mjs <folder> public/cars
Needs numpy, scipy, matplotlib and scikit-image. Half of each body is made and mirrored when it is drawn.
"""
import json
import sys

import numpy as np

from body import Body
from cars import CARS
from surface import F, Line, Outline, cut, mesh, normals, outline, outwards, settle, smax, smin

PARTS = ["paint", "glass", "gloss", "trim", "chrome", "alloy", "lens", "lamp", "light", "red", "rubber", "inside", "seat", "plateFront", "plateRear", "steel", "amber", "glassy", "bowl", "ember", "rearClear", "caliper"]


class Bag:
    """Meshes with a part for every triangle."""

    def __init__(self):
        self.p, self.n, self.t, self.part, self.count = [], [], [], [], 0

    def add(self, p, n, t, part):
        if len(t) == 0:
            return
        self.p.append(np.asarray(p, F)), self.n.append(np.asarray(n, F)), self.t.append(np.asarray(t) + self.count)
        self.part.append(np.full(len(t), PARTS.index(part)) if isinstance(part, str) else part)
        self.count += len(p)

    def join(self):
        return np.concatenate(self.p), np.concatenate(self.n), np.concatenate(self.t), np.concatenate(self.part)

    def solid(self, field, lo, hi, cell, part):
        p, t = mesh(field, lo, hi, cell)
        p = settle(field, p, 2)
        n = normals(field, p)
        self.add(p, n, outwards(p, n, t), part)

    def sweep(self, line, out, w, h, part, taper=False):
        """A bar along a line of points: w tall across it, h thick, facing `out`."""
        line, out = np.asarray(line, float), np.asarray(out, float)
        along = np.gradient(line, axis=0)
        along /= np.linalg.norm(along, axis=1, keepdims=True)
        side = np.cross(out, along)
        side /= np.linalg.norm(side, axis=1, keepdims=True)
        k = np.ones(len(line)) if not taper else np.minimum(1, np.minimum(np.arange(len(line)), np.arange(len(line))[::-1]) / 2 + 0.3)
        ring = [(-0.5, 0, -0.75, 0.2), (-0.5, 0.6, -0.8, 0.6), (-0.3, 1, -0.25, 1), (0.3, 1, 0.25, 1), (0.5, 0.6, 0.8, 0.6), (0.5, 0, 0.75, 0.2)]
        m = len(ring)
        p = np.stack([line + side * (a * w * k)[:, None] + out * (b * h * k)[:, None] for a, b, _, _ in ring], 1)
        n = np.stack([side * a + out * b for _, _, a, b in ring], 1)
        n /= np.linalg.norm(n, axis=2, keepdims=True)
        i = np.arange(len(line) - 1)[:, None] * m + np.arange(m - 1)[None]
        i = i.ravel()
        t = np.concatenate([np.c_[i, i + 1, i + m], np.c_[i + 1, i + m + 1, i + m]])
        p, n = p.reshape(-1, 3), n.reshape(-1, 3)
        self.add(p, n, outwards(p, n, t), part)

    def disc(self, centre, out, r, h, part, sides=28, squash=1.0):
        """A short round post facing `out`."""
        out = np.asarray(out, float) / np.linalg.norm(out)
        u = np.cross([0, 1, 0], out)
        u /= np.linalg.norm(u)
        v = np.cross(out, u) * squash
        a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
        ring = np.cos(a)[:, None] * u + np.sin(a)[:, None] * v
        c = np.asarray(centre, float)
        p = np.concatenate([c + ring * r, c + ring * r + out * h, c + ring * r + out * h, [c + out * h]])
        n = np.concatenate([ring, ring, np.tile(out, (sides + 1, 1))])
        i, j = np.arange(sides), (np.arange(sides) + 1) % sides
        t = np.concatenate([np.c_[i, j, i + sides], np.c_[j, j + sides, i + sides], np.c_[i + 2 * sides, j + 2 * sides, np.full(sides, 3 * sides)]])
        self.add(p, n, outwards(p, n, t), part)


def turned(bag, centre, out, profile, part, sides=28):
    """A round shape turned about `out`, from (radius, how far out) points: a lamp's dish or lens."""
    out = np.asarray(out, float) / np.linalg.norm(out)
    u = np.cross([0, 1, 0], out)
    u /= np.linalg.norm(u)
    v = np.cross(out, u)
    q = np.asarray(profile, float)
    g = np.gradient(q, axis=0)
    # the side seen from in front
    nr, no = -g[:, 1], g[:, 0]
    flip = np.where(no < 0, -1, 1)
    k = np.hypot(nr, no)
    nr, no = nr * flip / k, no * flip / k
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    ring = np.cos(a)[:, None] * u + np.sin(a)[:, None] * v
    p = np.concatenate([np.asarray(centre, float) + ring * r + out * h for r, h in q])
    n = np.concatenate([ring * x + out * y for x, y in zip(nr, no)])
    m = np.arange(len(q) - 1)[:, None] * sides
    i, j = np.arange(sides), (np.arange(sides) + 1) % sides
    t = np.concatenate([np.c_[(m + i).ravel(), (m + j).ravel(), (m + i).ravel() + sides], np.c_[(m + j).ravel(), (m + j).ravel() + sides, (m + i).ravel() + sides]])
    bag.add(p, n, outwards(p, n, t), part)


def lamp_unit(bag, centre, out, r, lens=True):
    """A deep bright dish with a lens (or a bulb) in the middle and a ring round it."""
    a = np.linspace(0.12, 1, 9)
    turned(bag, centre, out, [(r * k, r * (0.75 * k * k - 0.75)) for k in a], "bowl" if lens else "lamp")
    turned(bag, centre, out, [(r * 0.98, 0), (r * 1.02, 0.2), (r * 1.06, 0.2), (r * 1.1, -0.5)], "chrome")
    b = np.linspace(np.pi / 2, 0.05, 8)
    k = 0.66 if lens else 0.26
    turned(bag, np.asarray(centre) - np.asarray(out) * r * 0.45, out, [(r * k * np.sin(t), r * k * 0.8 * np.cos(t)) for t in b], "glassy" if lens else "light")


def rounded_box(lo, hi, r):
    c, half = (np.array(lo) + hi) / 2, (np.array(hi) - lo) / 2 - r

    def field(x, y, z):
        q = [np.abs(v - c[i]) - half[i] for i, v in enumerate((x, y, z))]
        return (np.sqrt(sum(np.square(np.maximum(v, 0)) for v in q)) + np.minimum(np.maximum.reduce(q), 0) - r).astype(F)

    return field


class Skin:
    """The body's surface, cut into its parts."""

    def __init__(self, c, cell):
        self.c, self.body = c, Body(c)
        b = self.body
        b.fine(False)
        L = c["length"]
        p, t = mesh(b.shell, (0, 12, -4), (100, 150, L + 4), cell)
        b.fine(True)
        middle = p[:, 0] < cell * 0.1
        p = settle(b.shell, p, 5)
        p[middle, 0] = 0
        self.moves = []
        # the wheel arches, cut clean
        self.p, self.t, _, _ = cut(p, t, b.wheels(*p.T), np.zeros(len(t)))
        self.t = self.t[b.wheels(*self.p[self.t].mean(1).T) > 0]
        self.part = np.zeros(len(self.t), int)

    def region(self, d, part, only=("paint",), sink=0, wall=0.5, rim=0, rimPart="chrome", wallPart="inside", to=None):
        """Everything inside `d` becomes `part`: with a rim round it, or pushed `sink` cm into the car."""
        allow = [PARTS.index(o) for o in only]
        levels = [0] + ([-rim] if rim else []) + ([-rim - wall] if sink else [])
        for lv in levels:
            self.p, self.t, _, self.part = cut(self.p, self.t, d(*self.p.T) - lv, self.part)
        mid = d(*self.p[self.t].mean(1).T)
        ok = np.isin(self.part, allow)
        self.part[ok & (mid < 0)] = PARTS.index(rimPart if rim else part)
        self.part[ok & (mid < -rim)] = PARTS.index(part)
        if sink:
            self.part[ok & (mid < -rim) & (mid > -rim - wall)] = PARTS.index(wallPart)
        if sink:
            deep = -rim - wall
            self.moves.append(lambda q, d=d, deep=deep, sink=sink, to=to: ((d(*q.T) <= deep + 0.03)[:, None] * np.asarray(to) * sink))

    def line(self, d, half, where, part="inside"):
        """A thin line of `part` along d = 0, where `where` is negative."""
        for lv in (-half, 0, half):
            self.p, self.t, _, self.part = cut(self.p, self.t, d(*self.p.T) - lv, self.part)
        m = self.p[self.t].mean(1).T
        self.part[(self.part == 0) & (np.abs(d(*m)) < half) & (where(*m) < 0)] = PARTS.index(part)

    def shift(self, q):
        return sum((m(q) for m in self.moves), np.zeros_like(q))

    def front(self, points, soft=1.0):
        o = Outline([(-p[0], *p[1:]) for p in points[::-1] if p[0] > 0] + list(points), soft) if points[0][0] == 0 else Outline(points, soft)
        return lambda x, y, z: np.maximum(o(x, y), np.maximum(z - 85, 0) * 0.5 - 20 * (z < 85))

    def back(self, points, soft=1.0, from_z=None):
        o = Outline([(-p[0], *p[1:]) for p in points[::-1] if p[0] > 0] + list(points), soft) if points[0][0] == 0 else Outline(points, soft)
        L = from_z or self.c["length"] - 75
        return lambda x, y, z: np.maximum(o(x, y), np.maximum(L - z, 0) * 0.5 - 20 * (z > L))

    def ahead(self, x, y, back=False):
        """Where the body is, looking straight at the front (or the back): points and which way they face."""
        x, y = np.broadcast_arrays(np.asarray(x, F), np.asarray(y, F))
        L = self.c["length"]
        s = -1 if back else 1
        z = np.full(x.shape, L + 6 if back else -6, F)
        for _ in range(170):
            z += s * np.clip(self.body.shell(x, y, z), -2, 2) * 0.6
        p = np.stack([x, y, z], 1)
        return p, normals(self.body.shell, p, 0.6)

    def beside(self, z, y):
        """The same, looking at the side."""
        z, y = np.broadcast_arrays(np.asarray(z, F), np.asarray(y, F))
        x = np.full(z.shape, 104, F)
        for _ in range(60):
            x -= np.clip(self.body.shell(x, y, z), -2, 2) * 0.7
        p = np.stack([x, y, z], 1)
        return p, normals(self.body.shell, p, 0.6)


def between(points, n=24):
    p = np.asarray([q[:2] for q in points], float)
    at = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    s = np.linspace(0, at[-1], n)
    return np.interp(s, at, p[:, 0]), np.interp(s, at, p[:, 1])


def star(bag, c, out, r, ring=True):
    out = np.asarray(out, float) / np.linalg.norm(out)
    u = np.cross([0, 1, 0], out)
    u /= np.linalg.norm(u)
    v = np.cross(out, u)
    c = np.asarray(c, float)
    a = np.linspace(0, 2 * np.pi, 41)
    if ring:
        circle = c + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * v) * r
        bag.sweep(circle, np.tile(out, (41, 1)), r * 0.13, r * 0.13, "chrome")
    # three arms, each a ridge narrowing to its point
    for k in range(3):
        th = np.pi / 2 + k * 2 * np.pi / 3
        tip = c + (np.cos(th) * u + np.sin(th) * v) * r * 0.97
        near = [c + (np.cos(th + s * np.pi / 3) * u + np.sin(th + s * np.pi / 3) * v) * r * 0.17 for s in (-1, 1)]
        top = c + out * r * 0.14
        for s, w in zip((-1, 1), near):
            f = np.array([top, tip, w])
            n = np.cross(f[1] - f[0], f[2] - f[0])
            n *= np.sign((n * out).sum()) / np.linalg.norm(n)
            bag.add(f, np.tile(n, (3, 1)), outwards(f, np.tile(n, (3, 1)), np.array([[0, 1, 2]])), "chrome")


def roundel(bag, c, out, r):
    out = np.asarray(out, float) / np.linalg.norm(out)
    u = np.cross([0, 1, 0], out)
    u /= np.linalg.norm(u)
    v = np.cross(out, u)
    c = np.asarray(c, float)
    bag.disc(c - out * 0.3, out, r, 0.5, "gloss", 36)
    a = np.linspace(0, 2 * np.pi, 41)
    bag.sweep(c + out * 0.1 + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * v) * r * 0.95, np.tile(out, (41, 1)), r * 0.13, r * 0.12, "chrome")
    # a V over a W
    for line in ([(-0.36, 0.82), (0, 0.1), (0.36, 0.82)], [(-0.8, 0.42), (-0.4, -0.76), (0, -0.02), (0.4, -0.76), (0.8, 0.42)]):
        for (x0, y0), (x1, y1) in zip(line, line[1:]):
            q = np.array([[x0, y0], [x1, y1]]) * r
            pts = c + out * 0.2 + q[:, :1] * u + q[:, 1:] * v
            bag.sweep(pts, np.tile(out, (2, 1)), r * 0.15, r * 0.08, "chrome")


def body(c, cell):
    s = Skin(c, cell)
    half, whole = Bag(), Bag()
    L = c["length"]
    deck = (0, 0, 1)

    # glass, with its black edge and pillars
    win = Outline(c["windows"], 2)
    side = lambda x, y, z: np.maximum.reduce([win(z, y), 40 - x, s.body.past_pillar(x, y, z) * 0.7 + c["sidePillar"]])
    s.region(lambda x, y, z: side(x, y, z) - 1.5, c["surround"])
    s.region(side, "gloss", only=("chrome", "gloss"))
    posts = [Line(l) for l in c["pillars"]]
    panes = lambda x, y, z: np.maximum.reduce([side(x, y, z) + 0.9, *[w - np.abs(l(z, y)) for l, w in zip(posts, c["pillarWidths"])]])
    s.region(panes, "glass", only=("gloss",))
    mid = c["cabinMid"]
    def screen(k, way):
        low, top, pillar = k
        return lambda x, y, z: np.maximum.reduce([pillar - s.body.past_pillar(x, y, z) * 0.7, low - y, way * (z - top - 0.0012 * way * x * x), np.clip(way * (z - mid) * 0.5, -20, 20)])

    front_screen = screen(c["screen"], 1)
    if isinstance(c["rearScreen"], tuple):
        rear_screen = screen(c["rearScreen"], -1)
    else:
        rear = Outline([(-p[0], *p[1:]) for p in c["rearScreen"][::-1] if p[0]] + c["rearScreen"], 2)
        rear_screen = lambda x, y, z: np.maximum(rear(x, y), np.clip((mid - z) * 0.5, -20, 20))
    for d, edge in ((front_screen, 2.2), (rear_screen, 2.0)):
        s.region(d, "gloss")
        s.region(lambda x, y, z, d=d, edge=edge: d(x, y, z) + edge, "glass", only=("gloss",))

    # the front: grille, air intakes, lamps
    s.region(s.front(c["grille"]), "trim", sink=c["grilleSink"], rim=c["grilleRim"], to=deck)
    for i in c["intakes"]:
        s.region(s.front(i), "trim", sink=3.5, to=deck)
    lamp, tail_face = s.front(c["headlamp"]), s.back(c["tailLamp"])
    tail = lambda x, y, z: smax(tail_face(x, y, z), (L - c["tailWrap"] - z) * 0.9, 5)
    s.region(lamp, "bowl", sink=5, wall=0.6, wallPart="gloss", to=(-0.25, 0, 1))
    # the back
    s.region(tail, "red")
    s.region(s.back(c["bumperTrim"]), "trim", sink=0.8, to=(0, 0, -1))
    s.region(lambda x, y, z: y - c["sill"], "trim")

    # the gaps round doors, bonnet and boot
    for d in c["doors"]:
        l = Line(d, 3)
        s.line(lambda x, y, z, l=l: l(z, y), 0.27, lambda x, y, z: 50 - x)
    l1 = Line(c["bonnet"], 3)
    s.line(lambda x, y, z: l1(x, z), 0.27, lambda x, y, z: np.maximum(60 - y, z - 135))
    for d in c["bootLines"]:
        l = Line(d, 2)
        s.line(lambda x, y, z, l=l: l(x, y), 0.27, lambda x, y, z: L - 62 - z)

    n = normals(s.body.shell, s.p, 0.4)
    n[s.p[:, 0] == 0, 0] = 0
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    t = outwards(s.p, n, s.t)
    moved = s.p + s.shift(s.p)
    # glass is see-through, so the shell needs an inside: the same surface, a little further in, facing the cabin
    half.add(moved, n, t, s.part)
    m = s.p[t].mean(1)
    cabin = (m[:, 1] > 62) & (m[:, 2] > 118) & (m[:, 2] < L - 70) & (s.part != PARTS.index("glass"))
    half.add(s.p - n * 1.6, -n, t[cabin][:, ::-1], np.full(cabin.sum(), PARTS.index("inside")))

    # clear covers over the headlamps
    cover = np.array([lamp(*q.T) for q in [m]])[0] < 0
    half.add(s.p + n * 0.05, n, t[cover], "lens")
    q, nn = s.ahead(*between(c["daylight"], 26))
    half.sweep(q + np.array([-0.3, 0, 1.4]), nn, 1.0, 0.5, "light", taper=True)
    for i, (x, y, r) in enumerate(c["projectors"]):
        q, nn = s.ahead([x], [y])
        f = nn[0] * 0.35 + np.array([0, 0, -1.0])
        f /= np.linalg.norm(f)
        lamp_unit(half, q[0] + np.array([-0.4, 0, 3.0]), f, r, lens=i == len(c["projectors"]) - 1)
    for x, y, r in c["fogs"]:
        q, nn = s.ahead([x], [y])
        f = nn[0] * 0.3 + np.array([0, 0, -1.0])
        lamp_unit(half, q[0] + np.array([0, 0, 1.6]), f / np.linalg.norm(f), r, lens=False)

    # tail lamps: glowing lines inside the red, and a clear piece for reversing
    o = np.array([p[:2] for p in c["tailLamp"]], float)
    mid_y = (o[:, 1].max() + o[:, 1].min()) / 2
    x0, x1 = o[:, 0].min() + 4, o[:, 0].max() - 4
    ends = lambda q, nn: (q[q[:, 2] > L - c["tailWrap"] + 4], nn[q[:, 2] > L - c["tailWrap"] + 4])
    for up, a, b in c["tailLines"]:
        q, nn = ends(*s.ahead(*between([(x0 + a, mid_y + up), ((x0 + x1) / 2, mid_y + up + 0.6), (x1 - b + 4, mid_y + up + 1)], 40), back=True))
        half.sweep(q - nn * 0.12, nn, 1.0, 0.25, "ember", taper=True)
    q, nn = ends(*s.ahead(*between([(x0 + 5, mid_y - 2.7), (x0 + 15, mid_y - 2.5)], 14), back=True))
    half.sweep(q - nn * 0.12, nn, 1.9, 0.25, "rearClear", taper=True)

    # grille bars, following the shape of the nose
    for y, w in c["louvres"]:
        x = np.linspace(0, w, 20)
        q, nn = s.ahead(x, np.full(20, y))
        nn[:, 0] *= 0.6
        nn /= np.linalg.norm(nn, axis=1, keepdims=True)
        half.sweep(q + np.array([0, 0, 1.6]), nn, 1.5 if c["badge"]["kind"] == "star" else 0.8, 1.0, "chrome")
    for a, b, y in c["intakeSlats"]:
        q, nn = s.ahead(np.linspace(a, b, 14), np.full(14, y))
        half.sweep(q + np.array([0, 0, 1.6]), nn, 0.9, 0.9, "gloss")

    def badge(k, back):
        q, nn = s.ahead([0], [k["y"]], back)
        o = nn[0] * np.array([0, 1, 1])
        at = q[0] + o * (0.8 if back else 0.4)
        if k["kind"] == "star":
            if not back:
                whole.disc(at - o * 1.6, o, k["r"] * 1.02, 0.9, "gloss", 32)
            star(whole, at, o, k["r"])
        else:
            roundel(whole, at, o, k["r"])

    badge(c["badge"], False), badge(c["rearBadge"], True)
    for (y, off), back in ((c["plateFront"], False), (c["plateRear"], True)):
        x = np.linspace(-26, 26, 9)
        rows = []
        q, nn = s.ahead(np.abs(x), np.full(9, y), back)
        zc = q[4, 2] + (-off if not back else off)
        bow = (q[:, 2] - q[4, 2]) * 0.35
        lean = nn[4, 1] / max(abs(nn[4, 2]), 0.3)
        g = np.array([0, lean * 0.8, 1.0 if back else -1.0])
        g /= np.linalg.norm(g)
        line = np.c_[x, np.full(9, y), zc + bow]
        whole.sweep(line, np.tile(g, (9, 1)), 11.1, 0.7, "plateRear" if back else "plateFront")
        whole.sweep(line - g * 0.3, np.tile(g, (9, 1)), 12.3, 0.6, "trim")
    if c["rearStrip"]:
        y, w = c["rearStrip"]
        q, nn = s.ahead(np.linspace(0, w, 16), np.full(16, y), True)
        half.sweep(q, nn, 1.5, 0.7, "chrome")
    for a, b, y in c["reflectors"]:
        q, nn = s.ahead(np.linspace(a, b, 10), np.full(10, y), True)
        half.sweep(q - nn * 0.1, nn, 1.8, 0.4, "red")
    if c["sillStrip"]:
        a, b, y = c["sillStrip"]
        q, nn = s.beside(np.linspace(a, b, 24), np.full(24, y))
        half.sweep(q, nn, 1.3, 0.5, "chrome", taper=True)
    for x, y, rx, ry in c["tailpipes"]:
        q, nn = s.ahead([x], [y], True)
        tip = q[0] + np.array([0, 0, 0.6])
        f = rounded_box((x - rx, y - ry, tip[2] - 7), (x + rx, y + ry, tip[2]), min(rx, ry) * 0.95)
        g = rounded_box((x - rx + 0.7, y - ry + 0.7, tip[2] - 5), (x + rx - 0.7, y + ry - 0.7, tip[2] + 6), min(rx, ry) * 0.9)
        half.solid(lambda X, Y, Z: np.maximum(f(X, Y, Z), -g(X, Y, Z)), (x - rx - 1, y - ry - 1, tip[2] - 8), (x + rx + 1, y + ry + 1, tip[2] + 1), 0.45, "chrome")

    # wipers, lying on the bottom of the windscreen
    for a, b, y in c["wipers"]:
        x = np.linspace(a, b, 18)
        q, nn = s.ahead(np.abs(x), y + 2.6 * np.sin(np.linspace(0, np.pi, 18)))
        q[:, 0], nn[:, 0] = x, nn[:, 0] * np.sign(x)
        whole.sweep(q + nn * 0.5, nn, 1.3, 0.9, "trim", taper=True)
    if c["name"] == "golf":
        x = np.linspace(-1, 34, 14)
        q, nn = s.ahead(np.abs(x), np.full(14, 107.0), True)
        q[:, 0] = x
        whole.sweep(q + nn * 0.4, nn, 1.4, 1.0, "trim", taper=True)
        whole.disc(q[0], nn[0], 2.6, 1.8, "trim", 18)
    # the aerial, like a fin on the roof
    z = c["fin"]
    y = np.full(1, 160.0, F)
    for _ in range(60):
        y -= np.clip(s.body.shell(np.zeros(1, F), y, np.full(1, z, F)), -2, 2) * 0.7
    top = float(y[0])
    tall = min(5.4, c["height"] + 1.4 - top)

    def fin(X, Y, Z):
        k = np.clip((Y - top + 1) / 6.6, 0, 1)
        return (np.sqrt(np.square(X / (2.3 - 1.7 * k)) + np.square((Z - z - 3.2 * k) / (8.5 - 5.0 * k))) - 1) * 1.6

    whole.solid(lambda X, Y, Z: smax(fin(X, Y, Z), Y - top - tall, 1), (-4, top - 2, z - 11), (4, top + 7, z + 11), 0.5, "paint")

    # door handles and mirrors
    for z, y in c["handles"]:
        zz = np.linspace(z - 10.5, z + 10.5, 12)
        q, nn = s.beside(zz, np.full(12, y))
        arch = np.sin(np.linspace(0, np.pi, 12))[:, None] ** 0.5
        half.sweep(q + nn * (0.1 + 1.0 * arch), nn, 2.4, 1.1, "paint", taper=True)
        half.sweep(q + nn * 0.02, nn, 3.4, 0.12, "inside", taper=True)
    z, y = c["mirror"]
    x1 = c["widthMirrors"] / 2
    x0 = x1 - 21.5
    shell = rounded_box((x0, y + 0.6, z - 9), (x1, y + 14.4, z + 12), 4.4)
    # rounder towards the front, flat where the glass is
    nose = lambda X, Y, Z: (np.sqrt(np.square((X - x0 - 9.5) / 13.6) + np.square((Y - y - 7) / 8.4) + np.square(np.minimum(Z - z - 4, 0) / 13)) - 1) * 8
    b = Bag()
    b.solid(lambda X, Y, Z: smax(smax(shell(X, Y, Z), nose(X, Y, Z), 3), Z - z - 4, 0.8), (x0 - 2, y - 2, z - 12), (x1 + 2, y + 17, z + 7), 0.6, "paint")
    p, n, t, part = b.join()
    face = p[t][:, :, 2].min(1) > z + 3.7
    part[face] = PARTS.index("gloss")
    part[(p[t][:, :, 1].mean(1) < y + 3) & ~face] = PARTS.index("trim")
    half.add(p, n, t, part)
    half.add(np.array([[x0 + 9.6 + 9 * np.cos(a), y + 7.2 + 5.2 * np.sin(a), z + 4.2] for a in np.linspace(0, 2 * np.pi, 24, endpoint=False)]), np.tile([0, 0, 1.0], (24, 1)), np.array([[0, i + 1, i] for i in range(1, 23)]), "chrome")
    q, _ = s.beside([z], [y - 1])
    foot = float(q[0, 0]) - 1.5
    arm = rounded_box((foot, y - 2.6, z - 3.6), (x0 + 8, y + 1.6, z + 2.4), 1.6)
    half.solid(arm, (foot - 1, y - 5, z - 6), (x0 + 9, y + 4, z + 4), 0.6, "trim")

    # the inside of the wheel arches
    for at in (c["front"], c["rear"]):
        a = np.linspace(-0.35, np.pi + 0.35, 40)
        ring = np.c_[c["axle"] + c["arch"] * np.sin(a), at + c["arch"] * np.cos(a)]
        out = s.beside(ring[:, 1], np.maximum(ring[:, 0], 20))[0][:, 0] - 0.15
        p = np.concatenate([np.c_[out, ring], np.c_[np.full(40, 56.0), ring], [[56, c["axle"], at]]])
        inward = np.c_[np.zeros(40), -np.sin(a), -np.cos(a)]
        i = np.arange(39)
        half.add(p[:80], np.r_[inward, inward], outwards(p[:80], np.r_[inward, inward], np.r_[np.c_[i, i + 1, i + 40], np.c_[i + 1, i + 41, i + 40]]), "inside")
        flat = np.tile([1.0, 0, 0], (81, 1))
        half.add(p, flat, outwards(p, flat, np.c_[i + 40, i + 41, np.full(39, 80)]), "inside")

    cabin_things(c, half, whole)
    return half, whole


def cabin_things(c, half, whole):
    """Seats, dashboard and a steering wheel on the right: enough to look real through the glass."""
    z0 = c["seats"]
    rear = z0 + 84
    floor = 30
    for z, w0, w1 in ((z0, 11, 62),):
        cushion = rounded_box((w0, floor, z), (w1, 60, z + 50), 7)
        tilt = lambda X, Y, Z, z=z: Z - (Y - 55) * 0.32
        back = rounded_box((w0 + 1, 50, z + 42), (w1 - 1, 111, z + 56), 6)
        head = rounded_box((w0 + 13, 112, z + 45), (w1 - 13, 128, z + 54), 4.5)
        half.solid(lambda X, Y, Z: smin(cushion(X, Y, Z), np.minimum(back(X, Y, tilt(X, Y, Z)), head(X, Y, tilt(X, Y, Z))), 3), (w0 - 2, 28, z - 2), (w1 + 2, 131, z + 86), 1.6, "seat")
    bench, back = rounded_box((-66, floor, rear), (66, 60, rear + 48), 7), rounded_box((-64, 50, rear + 42), (64, 106, rear + 56), 6)
    heads = [rounded_box((x - 12, 104, rear + 46), (x + 12, 118, rear + 54), 4) for x in (-36, 36)]
    tilt = lambda Y, Z: Z - (Y - 55) * 0.3
    whole.solid(lambda X, Y, Z: smin(bench(X, Y, Z), np.minimum.reduce([back(X, Y, tilt(Y, Z)), *[h(X, Y, tilt(Y, Z)) for h in heads]]), 3), (-68, 28, rear - 2), (68, 121, rear + 82), 2.0, "seat")
    d = z0 - 42
    whole.solid(rounded_box((-70, 62, d), (70, 95, d + 26), 8), (-72, 60, d - 2), (72, 97, d + 28), 2.0, "inside")
    whole.solid(rounded_box((-10, 34, d + 20), (10, 66, z0 + 52), 5), (-12, 32, d + 18), (12, 68, z0 + 54), 2.0, "inside")
    # facing the way the car goes, the driver's right is -x once it is turned to face the room (see pack.mjs)
    c0 = np.array([36.0, 86.0, d + 34.0])
    out = np.array([0, 0.42, 0.9])
    out /= np.linalg.norm(out)
    u, v = np.array([1.0, 0, 0]), np.cross(out, [1.0, 0, 0])
    a = np.linspace(0, 2 * np.pi, 33)
    whole.sweep(c0 + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * v) * 18, np.tile(out, (33, 1)), 3, 2.6, "inside")
    whole.disc(c0 - out * 1, out, 6.5, 2.5, "inside", 16)
    for th in (0, np.pi, 1.5 * np.pi):
        whole.sweep(np.array([c0, c0 + (np.cos(th) * u + np.sin(th) * v) * 17.5]), np.tile(out, (2, 1)), 4, 1.5, "inside")


def wheel(c):
    """One wheel, turning about x, its outer face at x = 0."""
    bag = Bag()
    R, r, w = c["tyre"], c["rim"], c["tyreWidth"]

    def lathe(profile, part, sides=64, keep=26):
        q = outline([(*p, 0.35) for p in profile], closed=False, spacing=0.1)
        q = q[np.unique(np.linspace(0, len(q) - 1, keep).astype(int))]
        g = np.gradient(q, axis=0)
        nn = np.c_[-g[:, 1], g[:, 0]]
        nn /= np.linalg.norm(nn, axis=1, keepdims=True)
        a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
        p = np.stack([np.repeat(q[:, :1], sides, 1), q[:, 1:] * np.sin(a), q[:, 1:] * np.cos(a)], 2).reshape(-1, 3)
        n = np.stack([np.repeat(nn[:, :1], sides, 1), nn[:, 1:] * np.sin(a), nn[:, 1:] * np.cos(a)], 2).reshape(-1, 3)
        i = (np.arange(len(q) - 1)[:, None] * sides + np.arange(sides)).ravel()
        j = (np.arange(len(q) - 1)[:, None] * sides + (np.arange(sides) + 1) % sides).ravel()
        bag.add(p, n, outwards(p, n, np.concatenate([np.c_[i, j, i + sides], np.c_[j, j + sides, i + sides]])), part)

    groove = lambda at: [(at - 0.5, R), (at - 0.45, R - 0.7), (at + 0.45, R - 0.7), (at + 0.5, R)]
    tread = [q for at in (-w * 0.72, -w * 0.5, -w * 0.28) for q in groove(at)]
    lathe([(-w, r), (-w - 0.4, (R + r) / 2), (-w + 1.5, R - 0.8), (-w + 4, R), *tread, (-3.4, R - 0.1), (-1.3, R - 1.3), (-0.2, R - 3.2), (0.5, (R + r) / 2 + 0.6), (0.2, r + 2.2), (-0.5, r + 0.5), (-1.6, r - 0.2)], "rubber", keep=64)
    # the rim: a rounded lip, then the barrel going back into the dark
    lathe([(-2.2, r + 0.3), (-0.9, r + 0.35), (-0.45, r - 0.1), (-0.8, r - 0.8), (-2.2, r - 1.5), (-4.5, r - 2.2), (-w + 1, r - 3)], "alloy", keep=30)
    n = 5
    twin = c["spokes"] == "twin"

    def face(X, Y, Z):
        rad = np.hypot(Y, Z)
        a = np.arctan2(Z, Y)
        a = (a + np.pi / n) % (2 * np.pi / n) - np.pi / n
        across = np.abs(rad * np.sin(a))
        k = np.clip(rad / r, 0, 1)
        # dished: the middle sits back from the lip
        front = -5.4 + 3.6 * k ** 2.2
        if twin:
            centre = 1.5 + 4.6 * k
            half = 1.5 - 0.25 * k
        else:
            centre = 0.6 + 5.4 * k ** 1.3
            half = 1.75 - 0.35 * k
        spoke = np.abs(across - centre) - half
        spoke = smin(spoke, 0.9 * (rad - 6.2), 3)
        spoke = np.maximum(spoke, rad - r + 1.2)
        # each spoke has a flat face with sloping flanks
        crown = X - front + 0.22 * np.maximum(spoke + 0.8, 0)
        # holes for the bolts
        b = np.hypot(rad * np.cos((np.arctan2(Z, Y)) % (2 * np.pi / n) - np.pi / n) - 5.6, rad * np.sin((np.arctan2(Z, Y)) % (2 * np.pi / n) - np.pi / n))
        solid = smax(smax(spoke, crown, 0.7), front - 5 - X, 0.6)
        return smax(solid, np.minimum(1.25 - b, X - front + 2.2), 0.3).astype(F)

    bag.solid(face, (-13, -r, -r), (1, r, r), 0.45, "alloy")
    turned(bag, (-5.5, 0, 0), (1, 1e-6, 0), [(3.4, -0.6), (3.3, 0.2), (3.0, 0.45), (2.6, 0.5)], "alloy", 24)
    turned(bag, (-5.5, 0, 0), (1, 1e-6, 0), [(2.6, 0.42), (1.4, 0.5), (0.05, 0.52)], "gloss", 24)
    (star if c["badge"]["kind"] == "star" else roundel)(bag, np.array([-5.05, 0, 0]), (1, 1e-6, 0), 2.3)
    for k in range(n):
        a = 2 * np.pi * (k + 0.5) / n
        bag.disc((-8.6, 5.6 * np.cos(a), 5.6 * np.sin(a)), (1, 1e-6, 0), 0.85, 1.4, "steel", 6)
    # the brake: a disc with its bell, and the caliper behind the spokes
    turned(bag, (-13, 0, 0), (1, 1e-6, 0), [(15.4, -1.2), (15.3, 0), (15, 0.05), (9, 0.05), (8.6, 0.3), (8.3, 2.6), (7.6, 3), (0.1, 3)], "steel", 40)

    def caliper(X, Y, Z):
        rad, a = np.hypot(Y, Z), np.arctan2(Y, Z)
        return smax(smax(np.abs(rad - 13.4) - 3.6, (np.abs(a) - 0.52) * 13, 1.5), np.abs(X + 13) - 3.4, 1.2).astype(F)

    bag.solid(caliper, (-18, -9, 7), (-8, 9, 19), 0.6, "caliper")
    bag.disc((-17, 0, 0), (1, 1e-6, 0), r - 2, 0.5, "inside", 32)
    return bag


def main(folder, only=None, cell=1.1):
    for c in CARS:
        if only and c["name"] != only:
            continue
        half, whole = body(c, cell)
        meta = {k: c[k] for k in ("name", "length", "width", "height", "front", "rear", "axle")}
        half_w = Body(c).half_width(np.array([c["axle"]] * 2, F), np.array([c["front"], c["rear"]], F))
        meta["wheelsAt"] = [float(min(c["trackFront"] / 2 + c["tyreWidth"] / 2, half_w[0] - 1.2)), float(min(c["trackRear"] / 2 + c["tyreWidth"] / 2, half_w[1] - 1.2))]
        meta["parts"] = PARTS
        for name, bag in (("half", half), ("whole", whole), ("wheel", wheel(c))):
            p, n, t, part = bag.join()
            np.savez(f"{folder}/{c['name']}-{name}.npz", p=p, n=n, t=t, part=part)
            for key, a in (("pos", p.astype("<f4")), ("nor", n.astype("<f4")), ("idx", t.astype("<u4")), ("part", part.astype("u1"))):
                a.tofile(f"{folder}/{c['name']}.{name}.{key}")
            print(c["name"], name, len(p), "points", len(t), "triangles")
        json.dump(meta, open(f"{folder}/{c['name']}.json", "w"))


if __name__ == "__main__":
    main(*sys.argv[1:3])
