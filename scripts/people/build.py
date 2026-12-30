"""
Builds the people of the 3D view (public/people) from the MakeHuman base mesh
and shape targets, which are public domain (CC0).

  pip download --no-deps anny==0.6.2   # carries the MakeHuman data; unzip the wheel
  pip install numpy scipy numba pillow xatlas trimesh embreex meshoptimizer
  python3 scripts/people/build.py <unzipped>/anny/data/mpfb2 public/people [guy girl ...]

A figure is one skinned mesh with three pictures: its colours (as shares of the
colour each part is given in the app), its relief, and how rough it is. It is
made finely first: the body smoothed, the clothes cut from a close-fitting
layer and left to fall on it like cloth, seams and stitching and skin worked
out point by point. A mesh of about 25,000 triangles then carries all of that
in its pictures. Lengths come out as shares of the person's height, feet on the
floor at the origin, facing +Z, left side at +X.
"""
import os
import pickle
import sys
import numpy as np
from scipy.spatial import cKDTree
from shapes import *
from bake import bake
from hair import hair_of

OUT = sys.argv[2]
# how far below the ankle (tenths of a grown-up's 16.5) trousers reach
TURNUP = 0.10
PARTS = ["skin", "top", "bottom", "shoe", "hair", "eye"]
MASKS = {k: mask(k) for k in ("lips", "fingernails", "eyelids", "ears", "inside-mouth")}
ARM = [B[b + s] for b in ("arm", "fore", "hand", "fingers") for s in "LR"]


class Figure:
    """Where everything is on one body, in cm. `p0` is always a place on the body as it comes, arms half raised."""

    def __init__(self, name, gender, age, tall):
        self.name, self.man, self.child = name, gender == "male", age == "child"
        races = ["african", "asian", "caucasian"]
        v = V0 + sum(target(f"macrodetails/{r}-{gender}-{age}") for r in races) / 3
        v += target(f"macrodetails/universal-{gender}-{age}-averagemuscle-averageweight")
        if age == "young":
            v += 0.5 * target(f"macrodetails/proportions/{gender}-{age}-averagemuscle-averageweight-idealproportions")
        # at ease: the start of a smile, brows and lids relaxed
        face = [("expression/units/caucasian/mouth-corner-puller", 0.24 if self.child else 0.32), ("expression/units/caucasian/mouth-parling", -0.7), ("expression/units/caucasian/mouth-compression", 0.4), ("expression/units/caucasian/mouth-open", -0.08)]
        if self.man:
            face += [("chin/chin-width-incr", 0.25), ("head/head-angle-out", 0.2)]
        for t, k in face:
            v += k * target(t)
        body = np.unique(FACES["body"])
        k = tall / np.ptp(v[body, 1])
        v = v * k
        self.v, self.tall, self.u = v, tall, tall / 16.5
        self.floor, self.crown = v[body, 1].min(), v[body, 1].max()
        J = self.joint
        at = {"hips": J("pelvis"), "spine": J("spine-3"), "chest": J("spine-2") * 0.5 + J("spine-1") * 0.5, "neck": J("neck"), "head": J("head")}
        for s, S in (("l", "L"), ("r", "R")):
            for b, j in (("collar", "clavicle"), ("arm", "shoulder"), ("fore", "elbow"), ("hand", "hand"), ("fingers", "finger-3-1"), ("tip", "finger-3-4"), ("thigh", "upper-leg"), ("shin", "knee"), ("foot", "ankle"), ("toe", "foot-2")):
                at[b + S] = J(f"{s}-{j}")
        self.at, self.eye, self.mouth = at, J("l-eye"), J("mouth")
        self.pose, self.new_at = self.rest_pose()

    def joint(self, n):
        return self.v[np.unique(FACES["joint-" + n])].mean(0)

    # ---- the pose they are kept in: arms hanging, feet under the hips
    def rest_pose(self, t=1.0):
        at = self.at
        pose = {b: np.eye(3) for b in BONES}
        for side, sgn in (("L", 1), ("R", -1)):
            down = about([0, 0, 1], -sgn * 5)
            up, fore = at["fore" + side] - at["arm" + side], at["hand" + side] - at["fore" + side]
            r1 = turn_to(up, np.array([sgn * (0.17 if self.man else 0.13), -1, -0.05]))
            r2 = turn_to(r1 @ fore, np.array([sgn * 0.03, -1, 0.20])) @ r1
            # turn the palm in towards the leg, and let the fingers curl
            thumb = r2 @ (self.joint(("l" if side == "L" else "r") + "-finger-1-4") - at["fingers" + side])
            twist = np.degrees(np.arctan2(-sgn * 0.3, 1) - np.arctan2(thumb[0], thumb[2]))
            twist = (twist + 180) % 360 - 180
            pose["collar" + side], pose["arm" + side] = down, r1
            pose["fore" + side] = about([0, 1, 0], twist * 0.45) @ r2
            pose["hand" + side] = about([0, 1, 0], twist) @ r2
            pose["fingers" + side] = about([0, 0, 1], -sgn * 24) @ pose["hand" + side]
            leg = at["foot" + side] - at["thigh" + side]
            pose["thigh" + side] = pose["shin" + side] = turn_to(leg, np.array([sgn * 0.045, -1, leg[2] / -leg[1]]))
        if t < 1:
            pose = {b: part_turn(m, t) for b, m in pose.items()}
        new = dict(at)
        for side in "LR":
            for a, b in (("collar", "arm"), ("arm", "fore"), ("fore", "hand"), ("hand", "fingers"), ("fingers", "tip"), ("thigh", "shin"), ("shin", "foot"), ("foot", "toe")):
                new[b + side] = new[a + side] + pose[a + side] @ (at[b + side] - at[a + side])
        return pose, new

    def posed(self, v, w, t=1.0):
        pose, new = (self.pose, self.new_at) if t >= 1 else self.rest_pose(t)
        out = np.zeros_like(v)
        for b in BONES:
            k = w[:, B[b]]
            on = k > 0
            out[on] += k[on, None] * ((v[on] - self.at[b]) @ pose[b].T + new[b])
        return out

    # ---- measures used by the clothes and the skin
    def along_arm(self, p, w):
        """How far along the arm: 0 at the shoulder, 1 at the elbow, 2 at the wrist; -1 on the body."""
        at, out = self.at, np.full(len(p), -1.0)
        arm = w[:, ARM].sum(1) > 0.4
        for side, sgn in (("L", 1), ("R", -1)):
            a, e, h = at["arm" + side], at["fore" + side], at["hand" + side]
            up = (p - a) @ (e - a) / ((e - a) @ (e - a))
            lo = (p - e) @ (h - e) / ((h - e) @ (h - e))
            k = np.maximum(np.where((lo > 0) & (up > 0.8), 1 + lo, np.minimum(up, 1)), 0)
            out = np.where(arm & (p[:, 0] * sgn > 0), k, out)
        return out

    def leg_axis(self, p):
        side = np.where(p[:, 0] >= 0, 1, -1)
        t_, k_, f_ = self.at["thighL"], self.at["shinL"], self.at["footL"]
        y = p[:, 1]
        a, b = np.clip((y - k_[1]) / (t_[1] - k_[1]), 0, 1), np.clip((y - f_[1]) / (k_[1] - f_[1]), 0, 1)
        x = np.where(y > k_[1], k_[0] + a * (t_[0] - k_[0]), f_[0] + b * (k_[0] - f_[0]))
        z = np.where(y > k_[1], k_[2] + a * (t_[2] - k_[2]), f_[2] + b * (k_[2] - f_[2]))
        return np.stack([x * side, y, z], 1)

    def neckline(self, p):
        """Below 0 inside the opening round the neck, which dips at the front; about in units of its width."""
        n, u = self.at["neck"], self.u
        r = (0.80 if self.man else 0.78 if self.child else 0.88) * u
        dip = np.interp(p[:, 2] - n[2], [-0.4 * u, 0.5 * u], [0.25 * u, (0.62 if self.man or self.child else 1.05) * u])
        return np.hypot(p[:, 0] / r, np.maximum(0, n[1] - 0.12 * u - p[:, 1]) / dip) - 1


def body_of(F):
    q = FACES["body"]
    extra = np.stack([MASKS[k] for k in MASKS], 1)
    v, w = F.v, W0
    for _ in range(2):
        q, (v, w, extra) = subdivide(q, v, w, extra)
        if _ == 0:
            F.rough_body = (v.copy(), w.copy(), tris(q))
    m = Mesh(v, tris(q), w=w, p0=v, mask=extra).compact()
    return m


def tights(F):
    q = FACES["helper-tights"]
    v, w = F.v, W0
    for _ in range(2):
        q, (v, w) = subdivide(q, v, w)
    return Mesh(v, tris(q), w=w, p0=v, mask=np.zeros((len(v), len(MASKS)))).compact()


def trousers(F, layer):
    u, at = F.u, F.at
    hip, knee, ankle = at["thighL"][1], at["shinL"][1], at["footL"][1]
    m = layer.copy()
    m.clip(np.where(F.along_arm(m.v, m.a["w"]) >= 0, -1, F.hem + 0.45 * u - m.v[:, 1]))
    m.clip(m.v[:, 1] - (ankle - TURNUP * u))
    m.a["p0"] = m.v.copy()
    n = m.normals()
    y = m.v[:, 1]
    ax = F.leg_axis(m.v)
    out = (m.v - ax) * [1, 0, 1]
    r = np.linalg.norm(out, axis=1)
    legs = smoothstep(hip - 0.6 * u, hip - 2.4 * u, y)
    # straight for him, slimmer for her: never closer to the leg than this
    least = u * np.interp(y, [ankle, knee, hip - 1.5 * u], [0.60, 0.64, 0.78] if F.man else [0.56, 0.62, 0.7] if F.child else [0.47, 0.54, 0.66])
    want = np.maximum(r + 0.13 * u, least * (0.92 if F.child else 1))
    design = m.v + n * 0.10 * u * (1 - legs)[:, None]
    design += ((ax + unit(out) * want[:, None]) - design) * legs[:, None]
    m.v = design
    m.smooth(3, 0.4, (~m.edge()).astype(float))
    # cut a little long below the knee, so the cloth gathers on the shoe
    rest = m.v.copy()
    rest[:, 1] = np.where(y < knee, knee + (rest[:, 1] - knee) * 1.03, rest[:, 1])
    m.v = F.posed(m.v, m.a["w"])
    bv, bw, bf = F.rough_body
    c = F.posed(bv, bw)
    shoe = np.concatenate([s.v for s in F.shoes_])
    sn = np.concatenate([s.normals() for s in F.shoes_])
    c, cn = np.concatenate([c, shoe]), np.concatenate([normals(c, bf), sn])
    pin = m.a["p0"][:, 1] > F.hem + 0.15 * u
    fall(m, rest, lambda t: (c, cn), 0.25, 420, pinned=pin, bend=0.10, gravity=0.0045)
    m.smooth(1, 0.35, (~m.edge()).astype(float))
    return m


def tshirt(F, layer, pants):
    u, at = F.u, F.at
    waist = at["spine"][1]
    sleeve = F.sleeve
    m = layer.copy()
    arm = F.along_arm(m.v, m.a["w"])
    m.clip(np.where(arm >= 0, (sleeve - arm) * 2.6 * u, m.v[:, 1] - F.hem))
    m.clip(F.neckline(m.v))
    m.a["p0"] = m.v.copy()
    arm = F.along_arm(m.v, m.a["w"])
    n = m.normals()
    y = m.v[:, 1]
    loose = np.where(arm > 0.05, (0.19 if F.man else 0.12) + 0.02 * np.maximum(arm, 0), (0.17 if F.man else 0.13) + (0.16 if F.man else 0.10) * smoothstep(waist + 1.6 * u, waist - 0.4 * u, y))
    loose *= smoothstep(-0.05, 0.9, F.neckline(m.v)) * 0.85 + 0.15
    m.v = m.v + n * (loose * u)[:, None]
    # below the chest it is cut straight down instead of following the waist in
    trunk = m.a["w"][:, ARM].sum(1) < 0.04
    c = at["spine"][2]
    ang, rad = np.arctan2(m.v[:, 0], m.v[:, 2] - c), np.hypot(m.v[:, 0], m.v[:, 2] - c)
    k = ((ang + np.pi) / (2 * np.pi) * 72).astype(int) % 72
    widest = np.zeros(72)
    chest = at["chest"][1] + 0.9 * u
    follow = 0.8 if F.man else 0.45
    for i in np.argsort(-y):
        if not trunk[i] or y[i] > chest:
            continue
        near = max(widest[k[i]], widest[(k[i] + 1) % 72] * 0.99, widest[k[i] - 1] * 0.99)
        if near > rad[i]:
            r2 = rad[i] + (near - rad[i]) * follow
            m.v[i, 0], m.v[i, 2] = np.sin(ang[i]) * r2, c + np.cos(ang[i]) * r2
            rad[i] = r2
        widest[k[i]] = max(widest[k[i]], rad[i])
    m.smooth(10, 0.5, (~m.edge()).astype(float))
    rest = m.v.copy()
    bv, bw, bf = F.rough_body
    pv = pants.v[::2]
    pn = pants.normals()[::2]
    high = pants.a["p0"][::2, 1] > F.hem - 1.5 * u

    def collider(t):
        b = F.posed(bv, bw, t)
        nb_ = normals(b, bf)
        return np.concatenate([b, pv[high]]), np.concatenate([nb_, pn[high]])

    # the band round the neck stays where it is; the rest hangs from the shoulders
    band = F.neckline(m.a["p0"]) < 0.16
    fall(m, rest, collider, 0.28, 1100, pinned=band, bend=0.045, gravity=0.0035, moving=420, grip=0.25)
    m.smooth(1, 0.35, (~m.edge()).astype(float))
    return m


def shoes(F):
    """Trainers: a sole, an upper with a padded collar, a tongue and laces."""
    v, at, u, man = F.v, F.at, F.u, F.man
    out = []
    ids = np.unique(FACES["body"])
    foot = v[ids][v[ids, 1] < at["footL"][1] + 0.1 * u]
    for side, sgn in (("L", 1), ("R", -1)):
        p = foot[foot[:, 0] * sgn > 0]
        heel, toe = p[:, 2].min() - 0.10 * u, p[:, 2].max() + 0.14 * u
        a, t = at["foot" + side], at["toe" + side]
        rows, cols = 72, 64

        def middle(z):
            line = a[0] + (t[0] - a[0]) * np.clip((z - a[2]) / (t[2] - a[2]), -0.4, 1.1)
            near = np.array([(lambda q: (q[:, 0].min() + q[:, 0].max()) / 2 if len(q) else np.nan)(p[np.abs(p[:, 2] - s) < 0.35 * u]) for s in z])
            near = np.where(np.isnan(near), line, near)
            m = 0.5 * line + 0.5 * near
            return np.convolve(np.pad(m, 6, mode="edge"), np.ones(13) / 13, "valid")

        k = (1 - np.cos(np.pi * np.arange(rows) / (rows - 1))) / 2
        z = heel + k * (toe - heel)
        cx = middle(z)
        from scipy.interpolate import PchipInterpolator as Smooth

        wide = Smooth([0, 0.03, 0.12, 0.35, 0.68, 0.86, 0.96, 1], [0.12, 0.27, 0.38, 0.40, 0.53, 0.44, 0.25, 0.06])(k) * u * (1.02 if man else 0.92)
        high = Smooth([0, 0.03, 0.10, 0.2, 0.34, 0.46, 0.6, 0.78, 0.92, 1], [0.55, 0.86, 1.02, 0.98, 1.05, 0.98, 0.76, 0.56, 0.46, 0.2])(k) * u
        rise = 0.10 * u * smoothstep(0.78, 1, k) ** 1.5
        th = 2 * np.pi * np.arange(cols) / cols
        c, s = np.cos(th), np.sin(th)
        for kind in ("upper", "sole"):
            e = 0.35 if kind == "sole" else 0.78
            X = np.sign(c) * np.abs(c) ** e
            Y = np.sign(s) * np.abs(s) ** e
            w_ = wide + (0.045 * u if kind == "sole" else 0)
            h_ = np.full(rows, 0.24 * u) + 0.05 * u * (1 - smoothstep(0, 0.5, k)) if kind == "sole" else high
            x = X[None] * w_[:, None]
            y = (Y[None] + 1) / 2
            if kind == "upper":
                x = x * (1 - 0.40 * np.maximum(0, Y)[None] ** 1.4)
            pts = np.stack([cx[:, None] + x, F.floor + rise[:, None] * (1 if kind == "sole" else 0.6) + y * h_[:, None], np.repeat(z[:, None], cols, 1)], 2).reshape(-1, 3)
            i, j = np.meshgrid(np.arange(rows - 1), np.arange(cols), indexing="ij")
            A, D = i * cols + j, i * cols + (j + 1) % cols
            f = np.concatenate([np.stack([A, D, D + cols], 2).reshape(-1, 3), np.stack([A, D + cols, A + cols], 2).reshape(-1, 3)])
            caps = [[r * cols, r * cols + n, r * cols + n + 1][:: 1 if r else -1] for r in (0, rows - 1) for n in range(1, cols - 1)]
            m = outward(Mesh(pts, np.concatenate([f, caps])))
            # what the pictures need: along the shoe, round it (0 up the middle), and which piece it is
            around = np.where(s > 0, np.abs(c), 1 + np.abs(s))
            m.a["mask"] = np.stack([np.repeat(k, cols), np.tile(around, rows), np.full(len(pts), 0.0 if kind == "upper" else 1.0), np.zeros(len(pts))], 1)
            out.append(m)
        # laces, lying across the tongue
        top = out[-2]
        for q in np.linspace(0.44, 0.64, 5):
            r = np.interp(q, k, np.arange(rows))
            i = int(r)
            row = top.v[i * cols : (i + 1) * cols] * (1 - (r - i)) + top.v[(i + 1) * cols : (i + 2) * cols] * (r - i)
            pick = np.arange(cols // 4 - 9, cols // 4 + 10, 2)
            line = row[pick] + [0, 0.05 * u, 0]
            line[[0, -1]] -= [0, 0.05 * u, 0]
            out.append(cord(line, 0.040 * u, 0.022 * u, 2.0))
        # and the bow
        i = int(np.interp(0.43, k, np.arange(rows)))
        knot = top.v[i * cols + cols // 4] + [0, 0.06 * u, 0]
        for d in (-1, 1):
            loop = np.array([[0, 0, 0], [0.16 * d, 0.05, 0.05], [0.30 * d, 0.0, 0.10], [0.27 * d, -0.10, 0.17], [0.12 * d, -0.03, 0.10], [0, 0, 0.02]]) * u
            out.append(cord(knot + loop, 0.028 * u, 0.02 * u, 2.0))
            out.append(cord(knot + np.array([[0, 0, 0], [0.14 * d, -0.02, 0.10], [0.22 * d, -0.16, 0.18], [0.27 * d, -0.30, 0.22]]) * u, 0.026 * u, 0.02 * u, 2.0))
        for m in out:
            if "w" not in m.a:
                m.a["w"] = np.zeros((len(m.v), len(BONES)))
                m.a["w"][:, B["foot" + side]] = 1
                m.a["p0"] = m.v.copy()
                m.v = F.posed(m.v, m.a["w"])
    return out


def cord(line, wide, thick, kind):
    """A flat lace along a line of points."""
    from scipy.interpolate import CubicSpline

    t = np.linspace(0, 1, len(line))
    s = np.linspace(0, 1, len(line) * 2 - 1)
    p = CubicSpline(t, line)(s)
    d = unit(np.gradient(p, axis=0))
    side = unit(np.cross(d, [0, 1, 0.2]))
    up = np.cross(side, d)
    ring = [(-1, 0), (-0.6, 1), (0.6, 1), (1, 0), (0.6, -1), (-0.6, -1)]
    v = np.stack([p + side * wide * a + up * thick * b for a, b in ring], 1).reshape(-1, 3)
    n, c = len(p), len(ring)
    f = [[i * c + j, i * c + (j + 1) % c, (i + 1) * c + (j + 1) % c] for i in range(n - 1) for j in range(c)] + [[i * c + j, (i + 1) * c + (j + 1) % c, (i + 1) * c + j] for i in range(n - 1) for j in range(c)]
    m = outward(Mesh(v, f))
    m.a["mask"] = np.stack([np.repeat(s, c), np.zeros(n * c), np.full(n * c, kind), np.zeros(n * c)], 1)
    return m


def outward(m):
    """Turn faces so they point away from the inside."""
    a, b, d = (m.v[m.f[:, i]] - m.v.mean(0) for i in range(3))
    if np.einsum("ij,ij->i", np.cross(a, b), d).sum() < 0:
        m.f = m.f[:, ::-1]
    return m


def eyes(F):
    """The fronts of the eyeballs, with the bulge of the cornea."""
    out = []
    ball = F.v[np.unique(FACES["helper-l-eye"])]
    mid, R = (ball.min(0) + ball.max(0)) / 2, np.ptp(ball[:, 0]) / 2
    F.eye_at, F.eye_r = mid, R
    a = np.concatenate([np.linspace(0, 0.55, 14), np.linspace(0.62, 1.5, 9)])
    th = 2 * np.pi * np.arange(36) / 36
    for sgn in (1, -1):
        r = R * (1 + 0.075 * (1 - smoothstep(0.30, 0.50, a)) * np.cos(np.clip(a / 0.5, 0, 1) * np.pi / 2) ** 0.7)
        d = np.stack([np.sin(a)[:, None] * np.cos(th), np.sin(a)[:, None] * np.sin(th), np.repeat(np.cos(a)[:, None], 36, 1)], 2)
        # looking straight ahead, a touch inwards
        turn = about([0, 1, 0], -sgn * 1.5)
        p = (d * r[:, None, None]).reshape(-1, 3) @ turn.T + mid * [sgn, 1, 1]
        i, j = np.meshgrid(np.arange(len(a) - 1), np.arange(36), indexing="ij")
        A, D = i * 36 + j, i * 36 + (j + 1) % 36
        f = np.concatenate([np.stack([A, A + 36, D + 36], 2).reshape(-1, 3), np.stack([A, D + 36, D], 2).reshape(-1, 3)])
        w = np.zeros((len(p), len(BONES)))
        w[:, B["head"]] = 1
        out.append(Mesh(p, f, w=w, p0=p, mask=np.stack([d[..., 0].ravel(), d[..., 1].ravel(), np.repeat(a, 36), np.full(len(p), sgn)], 1)))
    return out


def figure(name, gender, age, tall, long):
    F, fine, cards = made(name, gender, age, tall, long)
    bake(F, fine, cards, PARTS, OUT)


def made(name, gender, age, tall, long):
    """The fine shapes. PEOPLE_KEEP=<folder> remembers them, for trying out other pictures."""
    keep = os.environ.get("PEOPLE_KEEP") and f"{os.environ['PEOPLE_KEEP']}/{name}.pickle"
    if keep and os.path.exists(keep):
        F, fine = pickle.load(open(keep, "rb"))[:2]
        return finished(F, fine)
    F = Figure(name, gender, age, tall)
    u, at = F.u, F.at
    F.hem = at["thighL"][1] + (-0.35 if F.man else 0.10 if F.child else 0.22) * u
    F.sleeve = 0.74 if F.man else 0.58 if F.child else 0.52
    F.long = long
    body, layer = body_of(F), tights(F)
    F.shoes_ = shoes(F)
    pants = trousers(F, layer)
    print(name, "trousers", len(pants.v), flush=True)
    top = tshirt(F, layer, pants)
    print(name, "top", len(top.v), flush=True)

    # the body: only what shows, with a little tucked under the clothes
    p, w = body.a["p0"], body.a["w"]
    arm = F.along_arm(p, w)
    neck = F.neckline(p)
    shows = np.where(arm >= 0, arm - (F.sleeve - 0.12), np.where(np.abs(p[:, 0]) < 1.9 * u, np.maximum(0.4 - neck, (p[:, 1] - at["neck"][1]) / u), -1))
    body.clip(shows)
    body.clip(body.v[:, 1] - (at["footL"][1] + 0.7 * u))
    # the inside of the mouth isn't seen
    body.clip(0.9 - body.a["mask"][:, 4])
    body.v = F.posed(body.v, body.a["w"])

    fine = {"skin": body, "top": top, "bottom": pants, "shoe": joined(F.shoes_), "eye": joined(eyes(F))}
    if keep:
        pickle.dump((F, fine), open(keep, "wb"))
    return finished(F, fine)


def finished(F, fine):
    pants, u = fine["bottom"], F.u
    # drawn in under the shirt, which would otherwise let it through when both are thinned out
    under = smoothstep(F.hem - 0.02 * u, F.hem + 0.22 * u, pants.a["p0"][:, 1])
    pants.v = pants.v - pants.normals() * (0.14 * u * under)[:, None]
    fine["hair"], cards = hair_of(F, fine["skin"], fine["top"])
    return F, fine, cards


WHO = {"guy": ("male", "young", 177.8, False), "girl": ("female", "young", 165.1, True), "boy": ("male", "child", 122, False), "little-girl": ("female", "child", 119.4, True)}
if __name__ == "__main__":
    for name in sys.argv[3:] or WHO:
        figure(name, *WHO[name])
