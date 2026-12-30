"""What build.py is made of: the MakeHuman base mesh, meshes with weights, cutting, smoothing and cloth that falls."""
import gzip, json, os, sys
import numba as nb
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

SRC = sys.argv[1].rstrip("/") + "/"
BONES = ["hips", "spine", "chest", "neck", "head", "collarL", "armL", "foreL", "handL", "fingersL", "collarR", "armR", "foreR", "handR", "fingersR", "thighL", "shinL", "footL", "thighR", "shinR", "footR"]
PARENT = {"spine": "hips", "chest": "spine", "neck": "chest", "head": "neck", "collar": "chest", "arm": "collar", "fore": "arm", "hand": "fore", "fingers": "hand", "thigh": "hips", "shin": "thigh", "foot": "shin"}
FROM_RIG = {"Root": "hips", "pelvis": "hips", "spine_01": "spine", "spine_02": "spine", "spine_03": "chest", "neck_01": "neck", "head": "head", "clavicle": "collar", "upperarm": "arm", "lowerarm": "fore", "hand": "hand", "thumb": "hand", "index": "fingers", "middle": "fingers", "ring": "fingers", "pinky": "fingers", "thigh": "thigh", "calf": "shin", "foot": "foot", "ball": "foot"}
B = {b: i for i, b in enumerate(BONES)}


def parent_of(b):
    """The bone a bone hangs from: "foreL" from "armL", "armL" from "collarL", "thighL" from "hips"."""
    side = b[-1] if b[-1] in "LR" else ""
    up = PARENT[b.rstrip("LR")]
    return up if up in ("hips", "spine", "chest", "neck") else up + side


def load_base():
    v, vt, faces, uvs, g = [], [], {}, {}, None
    for line in open(SRC + "3dobjs/base.obj"):
        s = line.split()
        if not s:
            continue
        if s[0] == "v":
            v.append([float(x) for x in s[1:4]])
        elif s[0] == "vt":
            vt.append([float(x) for x in s[1:3]])
        elif s[0] == "g":
            g = s[1]
        elif s[0] == "f":
            c = [x.split("/") for x in s[1:]]
            c = c if len(c) == 4 else c + [c[-1]]
            faces.setdefault(g, []).append([int(x[0]) - 1 for x in c])
            uvs.setdefault(g, []).append([int(x[1]) - 1 for x in c])
    return np.array(v), np.array(vt), {k: np.array(f) for k, f in faces.items()}, {k: np.array(f) for k, f in uvs.items()}


V0, VT, FACES, UVS = load_base()


def target(path):
    d = np.zeros_like(V0)
    for line in gzip.open(SRC + "targets/" + path + ".target.gz", "rt"):
        s = line.split()
        if len(s) == 4 and s[0][0] != "#":
            d[int(s[0])] = [float(x) for x in s[1:]]
    return d


def rig_weights():
    w = np.zeros((len(V0), len(BONES)))
    for name, pairs in json.load(open(SRC + "rigs/standard/weights.game_engine.json"))["weights"].items():
        side = name[-1].upper() if name[-2:] in ("_l", "_r") else ""
        base = name[:-2] if side else name
        bone = FROM_RIG.get(base) or FROM_RIG[base.split("_")[0]]
        for i, x in pairs:
            if i < len(w):
                w[i, B[bone + side]] += x
    n = w.sum(1, keepdims=True)
    return w / np.where(n > 0, n, 1)


W0 = rig_weights()


def mask(name):
    """One of the painted masks (lips, nails, eyelids ...), at every vertex of the body."""
    img = np.asarray(Image.open(SRC + f"textures/mpfb_{name}.jpg").convert("L"), float) / 255
    n = img.shape[0]
    s, c = np.zeros(len(V0)), np.zeros(len(V0))
    # finer than the mesh: also between the corners of each face
    f, u = FACES["body"], VT[UVS["body"]]
    val = img[np.clip(((1 - u[..., 1]) * n).astype(int), 0, n - 1), np.clip((u[..., 0] * n).astype(int), 0, n - 1)]
    np.add.at(s, f, val)
    np.add.at(c, f, 1)
    return s / np.maximum(c, 1)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bump(x, mid, wide):
    """1 at `mid`, falling away over `wide`."""
    return np.exp(-(((x - mid) / wide) ** 2))


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def turn_to(a, b):
    """The rotation that takes direction a to direction b."""
    a, b = unit(a), unit(b)
    c, x = a @ b, np.cross(a, b)
    k = np.array([[0, -x[2], x[1]], [x[2], 0, -x[0]], [-x[1], x[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


def about(axis, deg):
    a, axis = np.radians(deg), unit(np.asarray(axis, float))
    k = np.array([[0, -axis[2], axis[1]], [axis[2], 0, -axis[0]], [-axis[1], axis[0], 0]])
    return np.eye(3) + np.sin(a) * k + (1 - np.cos(a)) * k @ k


def part_turn(m, t):
    """A share `t` of a rotation."""
    from scipy.spatial.transform import Rotation as R

    return R.from_rotvec(R.from_matrix(m).as_rotvec() * t).as_matrix()


def normals(v, f):
    n = np.zeros_like(v)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for i in range(3):
        for k in range(3):
            n[:, k] += np.bincount(f[:, i], fn[:, k], len(v))
    return unit(n)


def subdivide(q, *attrs):
    """One round of Catmull-Clark on quads; every array in `attrs` (one row per vertex) is smoothed the same way."""
    n = max(len(a) for a in attrs)
    e = np.sort(np.stack([q, np.roll(q, -1, 1)], 2).reshape(-1, 2), 1)
    key = e[:, 0] * n + e[:, 1]
    uk, inv, count = np.unique(key, return_inverse=True, return_counts=True)
    ue = np.stack([uk // n, uk % n], 1)
    face_of = np.repeat(np.arange(len(q)), 4)
    border = count == 1
    m = len(ue)
    out = []
    val_f = np.bincount(q.ravel(), minlength=n)
    onb = np.zeros(n, bool)
    onb[ue[border].ravel()] = True
    for a in attrs:
        a = np.asarray(a, float)
        flat = a.reshape(len(a), -1)
        fc = flat[q].mean(1)
        mid = flat[ue].mean(1)
        s = np.zeros((m, flat.shape[1]))
        for k in range(flat.shape[1]):
            s[:, k] = np.bincount(inv, fc[face_of, k], m)
        ep = np.where(border[:, None], mid, (mid * 2 + s) / 4)
        F, R, Bd = (np.zeros((n, flat.shape[1])) for _ in range(3))
        for k in range(flat.shape[1]):
            F[:, k] = np.bincount(q.ravel(), np.repeat(fc[:, k], 4), n)
            R[:, k] = np.bincount(ue.ravel(), np.repeat(mid[:, k], 2), n)
            Bd[:, k] = np.bincount(ue[border].ravel(), np.repeat(mid[border, k], 2), n)
        ve = np.bincount(ue.ravel(), minlength=n)
        val = np.maximum(val_f, 1)[:, None]
        inner = (F / val + 2 * R / np.maximum(ve, 1)[:, None] + (val - 3) * flat) / val
        vp = np.where(onb[:, None], flat * 0.5 + Bd * 0.25, inner)
        vp = np.where((val_f == 0)[:, None], flat, vp)
        out.append(np.concatenate([vp, ep, fc]).reshape((-1,) + a.shape[1:]))
    ei = inv.reshape(-1, 4) + n
    ci = np.arange(len(q)) + n + m
    nq = np.stack([np.stack([q[:, i], ei[:, i], ci, ei[:, i - 1]], 1) for i in range(4)], 1).reshape(-1, 4)
    return nq, out


def tris(q):
    return np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])


class Mesh:
    """Vertices (v), triangles (f) and any number of arrays that go with the vertices (a): weights, where they were cut from ..."""

    def __init__(self, v, f, **a):
        self.v, self.f = np.asarray(v, float), np.asarray(f, int).reshape(-1, 3)
        self.a = {k: np.asarray(x, float) for k, x in a.items()}

    def copy(self):
        return Mesh(self.v.copy(), self.f.copy(), **{k: x.copy() for k, x in self.a.items()})

    def compact(self):
        # drop what has no area, and what nothing uses
        self.f = self.f[(self.f[:, 0] != self.f[:, 1]) & (self.f[:, 1] != self.f[:, 2]) & (self.f[:, 0] != self.f[:, 2])]
        used, inv = np.unique(self.f, return_inverse=True)
        self.v = self.v[used]
        self.a = {k: x[used] for k, x in self.a.items()}
        self.f = inv.reshape(-1, 3)
        return self

    def clip(self, d):
        """Keep where d (a value per vertex) > 0, cutting triangles along the line so hems are clean."""
        d = np.where(np.abs(d) < 1e-9, 1e-9, d)
        s = d[self.f] > 0
        whole = self.f[s.all(1)]
        part = self.f[s.any(1) & ~s.all(1)]
        made, new, faces = {}, [], []

        def cut(a, b):
            k = (min(a, b), max(a, b))
            if k not in made:
                made[k] = len(self.v) + len(new)
                new.append((a, b, d[a] / (d[a] - d[b])))
            return made[k]

        for t in part:
            poly = []
            for i in range(3):
                a, b = t[i], t[(i + 1) % 3]
                if d[a] > 0:
                    poly.append(a)
                if (d[a] > 0) != (d[b] > 0):
                    poly.append(cut(a, b))
            for i in range(1, len(poly) - 1):
                faces.append([poly[0], poly[i], poly[i + 1]])
        if new:
            a, b, t = (np.array(x) for x in zip(*new))
            mix = lambda x: np.concatenate([x, x[a] * (1 - t).reshape((-1,) + (1,) * (x.ndim - 1)) + x[b] * t.reshape((-1,) + (1,) * (x.ndim - 1))])
            self.v = mix(self.v)
            self.a = {k: mix(x) for k, x in self.a.items()}
        self.f = np.concatenate([whole, np.array(faces, int).reshape(-1, 3)])
        return self.compact()

    def normals(self):
        return normals(self.v, self.f)

    def edges(self):
        e = np.sort(np.concatenate([self.f[:, [0, 1]], self.f[:, [1, 2]], self.f[:, [2, 0]]]), 1)
        return np.unique(e, axis=0, return_counts=True)

    def edge(self):
        """Vertices on an open edge."""
        u, c = self.edges()
        m = np.zeros(len(self.v), bool)
        m[u[c == 1].ravel()] = True
        return m

    def smooth(self, times, amount=0.5, where=None):
        e, _ = self.edges()
        c = np.maximum(np.bincount(e.ravel(), minlength=len(self.v)), 1)[:, None]
        k = amount * (np.ones(len(self.v)) if where is None else where)[:, None]
        for _ in range(times):
            s = np.stack([np.bincount(e[:, 0], self.v[e[:, 1], i], len(self.v)) + np.bincount(e[:, 1], self.v[e[:, 0], i], len(self.v)) for i in range(3)], 1)
            self.v = self.v + k * (s / c - self.v)
        return self

    def hem(self, deep, thick):
        """Gives every open edge a thickness: the cloth turns in and goes back a little on the inside."""
        n = self.normals()
        e = np.concatenate([self.f[:, [0, 1]], self.f[:, [1, 2]], self.f[:, [2, 0]]])
        key = np.sort(e, 1)
        _, first, count = np.unique(key, axis=0, return_index=True, return_counts=True)
        rim = e[first[count == 1]]
        ids = np.unique(rim)
        # which way the cloth goes from the edge: towards the middle of the triangles it belongs to
        third = {}
        for t in self.f[np.isin(self.f, ids).any(1)]:
            c = self.v[t].mean(0)
            for i in t:
                third.setdefault(i, []).append(c)
        back = unit(np.array([np.mean(third[i], 0) - self.v[i] for i in ids]))
        back = unit(back - n[ids] * (back * n[ids]).sum(1, keepdims=True))
        at = {i: k for k, i in enumerate(ids)}
        base = len(self.v)
        m = len(ids)
        ring1 = self.v[ids] - n[ids] * thick
        ring2 = ring1 + back * deep
        self.v = np.concatenate([self.v, ring1, ring2])
        self.a = {k: np.concatenate([x, x[ids], x[ids]]) for k, x in self.a.items()}
        extra = []
        for a, b in rim:
            i, j = at[a], at[b]
            extra += [[b, a, base + i], [b, base + i, base + j], [base + j, base + i, base + m + i], [base + j, base + m + i, base + m + j]]
        self.f = np.concatenate([self.f, np.array(extra, int)])
        return self


def joined(ms):
    n, f = 0, []
    for m in ms:
        f.append(m.f + n)
        n += len(m.v)
    return Mesh(np.concatenate([m.v for m in ms]), np.concatenate(f), **{k: np.concatenate([m.a[k] for m in ms]) for k in ms[0].a})


# ------------------------------------------------------------------ noise


@nb.njit(parallel=True, fastmath=True)
def _noise(p, seed):
    out = np.empty(len(p))

    def h(x, y, z):
        n = (x * 73856093) ^ (y * 19349663) ^ (z * 83492791) ^ (seed * 2654435)
        n = (n ^ (n >> 13)) * 1274126177
        return ((n ^ (n >> 16)) & 0xFFFFFF) / 0xFFFFFF

    for i in nb.prange(len(p)):
        fx, fy, fz = np.floor(p[i, 0]), np.floor(p[i, 1]), np.floor(p[i, 2])
        x, y, z = p[i, 0] - fx, p[i, 1] - fy, p[i, 2] - fz
        x, y, z = x * x * (3 - 2 * x), y * y * (3 - 2 * y), z * z * (3 - 2 * z)
        a, b, c = int(fx), int(fy), int(fz)
        s = 0.0
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    s += h(a + dx, b + dy, c + dz) * (x if dx else 1 - x) * (y if dy else 1 - y) * (z if dz else 1 - z)
        out[i] = s * 2 - 1
    return out


def noise(p, size, seed=0, octaves=1):
    """Smooth random values between -1 and 1, changing over about `size`."""
    s, k = 0, 1.0
    for o in range(octaves):
        s = s + k * _noise(np.ascontiguousarray(np.asarray(p, float) / size * 2**o + 17.3 * o), seed + o)
        k *= 0.5
    return s


# ------------------------------------------------------------------ cloth


@nb.njit(fastmath=True)
def _pull(x, inv, e, rest, stiff, over):
    for i in range(len(e)):
        a, b = e[i, 0], e[i, 1]
        w = inv[a] + inv[b]
        if w == 0:
            continue
        dx, dy, dz = x[a, 0] - x[b, 0], x[a, 1] - x[b, 1], x[a, 2] - x[b, 2]
        d = np.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9
        c = (d - rest[i]) / d * stiff / w
        if c < 0:
            c *= over  # cloth gives way to being pushed together: it folds
        for k, q in ((0, dx), (1, dy), (2, dz)):
            x[a, k] -= inv[a] * c * q
            x[b, k] += inv[b] * c * q


@nb.njit(fastmath=True, parallel=True)
def _keep_out(x, was, near, c, n, off, grip):
    for i in nb.prange(len(x)):
        j = near[i]
        d = 0.0
        for k in range(3):
            d += (x[i, k] - c[j, k]) * n[j, k]
        if d < off[i]:
            for k in range(3):
                x[i, k] += (off[i] - d) * n[j, k]
            # what touches the body is held back by it
            t = 0.0
            for k in range(3):
                t += (x[i, k] - was[i, k]) * n[j, k]
            for k in range(3):
                m = (x[i, k] - was[i, k]) - t * n[j, k]
                x[i, k] -= grip * m


def fall(m, rest, collider, off, steps, pinned=None, bend=0.08, gravity=0.004, moving=0, grip=0.35, look=6, seed=1):
    """
    Lets cloth hang on a body (lengths in cm). `rest`: the cut of the garment, whose lengths it keeps.
    `collider(t)`: the body's vertices and normals, t going from 0 to 1 over the first `moving` steps.
    """
    x = np.ascontiguousarray(m.v.copy())
    rng = np.random.default_rng(seed)
    e, _ = m.edges()
    # across each edge, for the stiffness against folding
    f = m.f
    key = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1)
    opp = np.concatenate([f[:, 2], f[:, 0], f[:, 1]])
    o = np.lexsort((key[:, 1], key[:, 0]))
    same = (key[o][1:] == key[o][:-1]).all(1)
    wing = np.stack([opp[o][:-1][same], opp[o][1:][same]], 1)
    e, wing = rng.permutation(e), rng.permutation(wing)
    L = lambda q: np.linalg.norm(rest[q[:, 0]] - rest[q[:, 1]], axis=1)
    re, rw = L(e), L(wing)
    inv = np.ones(len(x))
    if pinned is not None:
        inv[pinned] = 0
    vel = np.zeros_like(x)
    off = np.broadcast_to(off, len(x)).astype(float)
    hold = None
    for s in range(steps):
        t = min(1.0, s / moving) if moving else 1.0
        if s % look == 0:
            if s == 0 or t < 1 or s <= moving + look:
                c, n = collider(t)
                tree = cKDTree(c)
            near = tree.query(x, workers=-1)[1]
            if pinned is not None:
                if hold is None:
                    # pinned cloth goes where the body under it goes
                    hold = near[pinned], ((x[pinned] - c[near[pinned]]) * n[near[pinned]]).sum(1)[:, None], x[pinned] - c[near[pinned]]
                x[pinned] = c[hold[0]] + hold[2]
        was = x.copy()
        vel *= 0.985
        vel[:, 1] -= gravity
        x += vel * inv[:, None]
        for _ in range(5):
            _pull(x, inv, e, re, 1.0, 0.75)
            _pull(x, inv, wing, rw, bend, 0.6)
        _keep_out(x, was, near, c, n, off, grip)
        vel = np.clip(x - was, -0.4, 0.4)
    m.v = x
    return m
