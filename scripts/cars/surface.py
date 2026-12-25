"""The tools the cars are shaped with: smooth curves, distances to outlines, and meshes cut along lines.

Lengths are cm. Axes while building: x across the car (0 on the centre line), y up from the road, z back from the front
bumper. Every shape is a field: negative inside, positive outside.
"""
import numpy as np
from matplotlib.path import Path
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates, spline_filter
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

F = np.float32


def smax(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.maximum(a, b) + h * h * k / 4


def smin(a, b, k):
    return -smax(-a, -b, k)


def step(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def curve(points, soft=3.0, lo=-60.0, hi=560.0):
    """A smooth line through (at, value) points."""
    p = np.array(sorted(points), float)
    at = np.arange(lo, hi, 0.25)
    v = PchipInterpolator(p[:, 0], p[:, 1])(np.clip(at, p[0, 0], p[-1, 0]))
    v = gaussian_filter1d(v, soft / 0.25, mode="nearest").astype(F)
    return lambda q: np.interp(q, at, v).astype(F)


def outline(points, soft=2.0, spacing=0.2, closed=True):
    """The points joined up, with corners rounded by `soft` cm. A third number on a point gives that corner its own softness."""
    pts = [(p[0], p[1], p[2] if len(p) > 2 else soft) for p in points]
    dense, s = [], []
    n = len(pts)
    for i in range(n if closed else n - 1):
        a, b = pts[i], pts[(i + 1) % n]
        m = max(2, int(np.hypot(b[0] - a[0], b[1] - a[1]) / spacing))
        t = np.linspace(0, 1, m, endpoint=False)
        dense.append(np.c_[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
        s.append(a[2] + (b[2] - a[2]) * t)
    if not closed:
        dense.append(np.array([pts[-1][:2]]))
        s.append(np.array([pts[-1][2]]))
    d, s = np.concatenate(dense), np.concatenate(s)
    mode = "wrap" if closed else "nearest"
    levels = np.array([0, 0.5, 1, 2, 4, 8, 16, 32])
    layers = np.stack([gaussian_filter1d(d, max(l / spacing, 1e-3), axis=0, mode=mode) for l in levels])
    at = np.interp(s, levels, np.arange(len(levels)))
    i = np.minimum(at.astype(int), len(levels) - 2)
    f = (at - i)[:, None]
    j = np.arange(len(d))
    return layers[i, j] * (1 - f) + layers[i + 1, j] * f


class Outline:
    """Distance to a closed outline, negative inside, looked up from a table."""

    def __init__(self, points, soft=2.0, cell=0.5, margin=40.0, raw=False):
        self.line = np.asarray(points, float) if raw else outline(points, soft)
        lo = self.line.min(0) - margin
        n = np.ceil((self.line.max(0) + margin - lo) / cell).astype(int)
        gx, gy = np.meshgrid(np.arange(n[0]) * cell + lo[0], np.arange(n[1]) * cell + lo[1], indexing="ij")
        q = np.c_[gx.ravel(), gy.ravel()]
        d, _ = cKDTree(self.line).query(q, workers=-1)
        d[Path(self.line).contains_points(q)] *= -1
        d = gaussian_filter(d.reshape(n), 0.8)
        # the plain table is quick, for finding the surface; the fitted one is smooth, for the way it faces
        self.table, self.fitted = d.astype(F), spline_filter(d, 3).astype(F)
        self.lo, self.cell, self.n, self.fine = lo, cell, n, True

    def __call__(self, a, b):
        a, b = np.broadcast_arrays(a, b)
        u, v = (a - self.lo[0]) / self.cell, (b - self.lo[1]) / self.cell
        cu, cv = np.clip(u, 0, self.n[0] - 1), np.clip(v, 0, self.n[1] - 1)
        at = [cu.ravel(), cv.ravel()]
        d = (map_coordinates(self.fitted, at, order=3, prefilter=False, mode="nearest") if self.fine else map_coordinates(self.table, at, order=1)).reshape(a.shape)
        return (d + np.hypot(u - cu, v - cv) * self.cell).astype(F)


class Line:
    """Distance to an open line, negative on its left."""

    def __init__(self, points, soft=1.0):
        self.line = outline(points, soft, closed=False)
        self.along = np.gradient(self.line, axis=0)
        self.tree = cKDTree(self.line)

    def __call__(self, a, b):
        a, b = np.broadcast_arrays(a, b)
        q = np.c_[a.ravel(), b.ravel()]
        d, i = self.tree.query(q, workers=-1)
        off, t = q - self.line[i], self.along[i]
        return np.where(off[:, 0] * t[:, 1] - off[:, 1] * t[:, 0] < 0, -d, d).reshape(a.shape).astype(F)


def gradient(field, p, e=0.3):
    g = np.empty_like(p)
    for k in range(3):
        d = np.zeros(3, F)
        d[k] = e
        a, b = p + d, p - d
        g[:, k] = (field(*a.T) - field(*b.T)) / (2 * e)
    return g


def settle(field, p, rounds=4):
    """Move points onto the surface of a field."""
    p = p.astype(F).copy()
    for _ in range(rounds):
        g = gradient(field, p)
        p -= (field(*p.T) / np.maximum((g * g).sum(1), 0.05))[:, None].clip(-1, 1) * g
    return p


def normals(field, p, e=0.3):
    g = gradient(field, p, e)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6)


def mesh(field, lo, hi, cell):
    axes = [np.arange(a, b + cell, cell, dtype=F) for a, b in zip(lo, hi)]
    vol = np.empty([len(a) for a in axes], F)
    y, z = np.meshgrid(axes[1], axes[2], indexing="ij")
    for i, x in enumerate(axes[0]):
        vol[i] = field(np.full_like(y, x), y, z)
    v, t, _, _ = marching_cubes(vol, 0.0, spacing=(cell,) * 3)
    return (v + np.array(lo)).astype(F), t.astype(np.int64)


def outwards(p, n, t):
    """Turn every triangle to face the way its surface does."""
    f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    flip = (f * n[t].sum(1)).sum(1) < 0
    t = t.copy()
    t[flip] = t[flip][:, ::-1]
    return t


def cut(p, t, d, tags, eps=0.02):
    """Split triangles where `d` (a number per point) crosses zero. `tags` holds a number per triangle, copied to its pieces."""
    d = np.where(np.abs(d) < eps, 0, d).astype(F)
    s = np.sign(d)[t]
    split = (s.min(1) < 0) & (s.max(1) > 0)
    if not split.any():
        return p, t, d, tags
    keep, todo, tag = t[~split], t[split], tags[~split]
    e = np.concatenate([todo[:, [0, 1]], todo[:, [1, 2]], todo[:, [2, 0]]])
    e.sort(1)
    crossing = d[e[:, 0]] * d[e[:, 1]] < 0
    edges, back = np.unique(e, axis=0, return_inverse=True)
    back = back.reshape(3, -1).T
    hit = d[edges[:, 0]] * d[edges[:, 1]] < 0
    k = np.full(len(edges), -1)
    k[hit] = len(p) + np.arange(hit.sum())
    a, b = edges[hit].T
    w = (d[a] / (d[a] - d[b]))[:, None]
    p2 = np.concatenate([p, p[a] + (p[b] - p[a]) * w]).astype(F)
    d2 = np.concatenate([d, np.zeros(hit.sum(), F)])
    out, tg = [keep], [tag]
    mids = k[back]
    count = (mids >= 0).sum(1)
    old = tags[split]
    for r in range(3):
        i, j, l = todo[:, r], todo[:, (r + 1) % 3], todo[:, (r + 2) % 3]
        mij, mjl, mli = mids[:, r], mids[:, (r + 1) % 3], mids[:, (r + 2) % 3]
        # one corner alone on its side
        q = (count == 2) & (mij >= 0) & (mli >= 0)
        out += [np.c_[i, mij, mli][q], np.c_[mij, j, l][q], np.c_[mij, l, mli][q]]
        tg += [old[q]] * 3
        # the line passes through a corner
        q = (count == 1) & (mjl >= 0)
        out += [np.c_[i, j, mjl][q], np.c_[i, mjl, l][q]]
        tg += [old[q]] * 2
    return p2, np.concatenate(out), d2, np.concatenate(tg)
