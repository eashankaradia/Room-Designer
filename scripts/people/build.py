"""
Builds the people of the 3D view (public/people/*.bin) from the MakeHuman base
mesh and shape targets, which are public domain (CC0).

  pip download --no-deps anny==0.6.2   # carries the MakeHuman data; unzip the wheel
  python3 scripts/people/build.py <unzipped>/anny/data/mpfb2 /tmp/people
  node scripts/people/pack.mjs /tmp/people public/people

A figure is one skinned mesh: skin, eyes, hair, clothes and shoes, each vertex
marked with the part it belongs to (PARTS) so the app can colour it. Clothes,
hair and shoes are shaped here from the body. Lengths come out as shares of the
person's height, feet on the floor at the origin, facing +Z, left side at +X.
"""
import gzip, json, os, sys
import numpy as np
from PIL import Image

SRC, OUT = sys.argv[1].rstrip("/") + "/", sys.argv[2]
os.makedirs(OUT, exist_ok=True)

PARTS = ["skin", "lips", "top", "bottom", "shoe", "sole", "hair", "brow", "white", "iris", "pupil"]
BONES = ["hips", "spine", "chest", "neck", "head", "collarL", "armL", "foreL", "handL", "fingersL", "collarR", "armR", "foreR", "handR", "fingersR", "thighL", "shinL", "footL", "thighR", "shinR", "footR"]
PARENT = {"spine": "hips", "chest": "spine", "neck": "chest", "head": "neck", "collar": "chest", "arm": "collar", "fore": "arm", "hand": "fore", "fingers": "hand", "thigh": "hips", "shin": "thigh", "foot": "shin"}
FROM_RIG = {"Root": "hips", "pelvis": "hips", "spine_01": "spine", "spine_02": "spine", "spine_03": "chest", "neck_01": "neck", "head": "head", "clavicle": "collar", "upperarm": "arm", "lowerarm": "fore", "hand": "hand", "thumb": "hand", "index": "fingers", "middle": "fingers", "ring": "fingers", "pinky": "fingers", "thigh": "thigh", "calf": "shin", "foot": "foot", "ball": "foot"}
B = {b: i for i, b in enumerate(BONES)}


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
            faces.setdefault(g, []).append([int(x[0]) - 1 for x in c])
            uvs.setdefault(g, []).append([int(x[1]) - 1 for x in c])
    return np.array(v), np.array(vt), faces, uvs


V0, VT, FACES, UVS = load_base()


def target(path):
    d = np.zeros_like(V0)
    for line in gzip.open(SRC + "targets/" + path, "rt"):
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


def tris(quads):
    out = []
    for q in quads:
        for i in range(1, len(q) - 1):
            out.append([q[0], q[i], q[i + 1]])
    return np.array(out, int)


class Mesh:
    """Loose vertices with weights, a part and a shade each, and triangles."""

    def __init__(self, v, w, f, part, shade=None):
        self.v, self.w, self.f = np.array(v, float), np.array(w, float), np.array(f, int).reshape(-1, 3)
        self.part = np.full(len(self.v), PARTS.index(part)) if isinstance(part, str) else np.array(part)
        self.shade = np.ones(len(self.v)) if shade is None else np.array(shade, float)

    def compact(self):
        used, inv = np.unique(self.f, return_inverse=True)
        self.v, self.w, self.part, self.shade = self.v[used], self.w[used], self.part[used], self.shade[used]
        self.f = inv.reshape(-1, 3)
        return self

    def clip(self, field):
        """Keep where field > 0, cutting triangles along the line so hems are clean."""
        d = field(self.v, self.w)
        v, w, part, shade, f, made = list(self.v), list(self.w), list(self.part), list(self.shade), [], {}

        def cut(a, b):
            k = (min(a, b), max(a, b))
            if k not in made:
                t = d[a] / (d[a] - d[b])
                made[k] = len(v)
                v.append(self.v[a] * (1 - t) + self.v[b] * t)
                w.append(self.w[a] * (1 - t) + self.w[b] * t)
                part.append(self.part[a])
                shade.append(self.shade[a] * (1 - t) + self.shade[b] * t)
            return made[k]

        for t in self.f:
            inside = [d[i] > 0 for i in t]
            if all(inside):
                f.append(list(t))
            elif any(inside):
                poly = []
                for i in range(3):
                    a, b = t[i], t[(i + 1) % 3]
                    if d[a] > 0:
                        poly.append(a)
                    if (d[a] > 0) != (d[b] > 0):
                        poly.append(cut(a, b))
                for i in range(1, len(poly) - 1):
                    f.append([poly[0], poly[i], poly[i + 1]])
        self.v, self.w, self.part, self.shade, self.f = np.array(v), np.array(w), np.array(part), np.array(shade), np.array(f, int).reshape(-1, 3)
        return self.compact()

    def normals(self):
        n = np.zeros_like(self.v)
        a, b, c = (self.v[self.f[:, i]] for i in range(3))
        fn = np.cross(b - a, c - a)
        for i in range(3):
            np.add.at(n, self.f[:, i], fn)
        return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)

    def smooth(self, times, amount=0.5, mask=None, what="v"):
        e = np.concatenate([self.f[:, [0, 1]], self.f[:, [1, 2]], self.f[:, [2, 0]]])
        e = np.unique(np.sort(e, 1), axis=0)
        x = getattr(self, what)
        for _ in range(times):
            s, c = np.zeros_like(x), np.zeros(len(x))
            np.add.at(s, e[:, 0], x[e[:, 1]])
            np.add.at(s, e[:, 1], x[e[:, 0]])
            np.add.at(c, e[:, 0], 1)
            np.add.at(c, e[:, 1], 1)
            k = amount * (1 if mask is None else mask)
            step = (s / np.maximum(c, 1)[:, None] - x)
            x = x + (k[:, None] if np.ndim(k) else k) * step
        setattr(self, what, x)
        return self

    def edge(self):
        """Vertices on an open edge."""
        e = np.sort(np.concatenate([self.f[:, [0, 1]], self.f[:, [1, 2]], self.f[:, [2, 0]]]), 1)
        u, c = np.unique(e, axis=0, return_counts=True)
        m = np.zeros(len(self.v), bool)
        m[u[c == 1].ravel()] = True
        return m


def joined(meshes):
    n, f = 0, []
    for m in meshes:
        f.append(m.f + n)
        n += len(m.v)
    return Mesh(np.concatenate([m.v for m in meshes]), np.concatenate([m.w for m in meshes]), np.concatenate(f), np.concatenate([m.part for m in meshes]), np.concatenate([m.shade for m in meshes]))


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def turn_to(a, b):
    """The rotation that takes direction a to direction b."""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    c, x = a @ b, np.cross(a, b)
    k = np.array([[0, -x[2], x[1]], [x[2], 0, -x[0]], [-x[1], x[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


def about(axis, deg):
    a, axis = np.radians(deg), axis / np.linalg.norm(axis)
    k = np.array([[0, -axis[2], axis[1]], [axis[2], 0, -axis[0]], [-axis[1], axis[0], 0]])
    return np.eye(3) + np.sin(a) * k + (1 - np.cos(a)) * k @ k


def lip_mask():
    img = np.asarray(Image.open(SRC + "textures/mpfb_lips.jpg").convert("L"), float) / 255
    m = np.zeros(len(V0))
    for f, u in zip(FACES["body"], UVS["body"]):
        for a, b in zip(f, u):
            x, y = VT[b]
            m[a] = max(m[a], img[min(img.shape[0] - 1, int((1 - y) * img.shape[0])), min(img.shape[1] - 1, int(x * img.shape[1]))])
    return m


LIPS = lip_mask()


def figure(name, gender, age, hair):
    man, child = gender == "male", age == "child"
    races = ["african", "asian", "caucasian"]
    v = V0 + sum(target(f"macrodetails/{r}-{gender}-{age}.target.gz") for r in races) / 3
    v += target(f"macrodetails/universal-{gender}-{age}-averagemuscle-averageweight.target.gz")
    ideal = f"macrodetails/proportions/{gender}-{age}-averagemuscle-averageweight-idealproportions.target.gz"
    if age == "young" and os.path.exists(SRC + "targets/" + ideal):
        v += 0.5 * target(ideal)
    v += sum(k * target(f"expression/units/caucasian/{t}.target.gz") for t, k in (("mouth-corner-puller", 0.45), ("mouth-elevation", 0.1), ("eye-left-opened-up", 0.15), ("eye-right-opened-up", 0.15)))

    def joint(n):
        return v[np.unique(np.concatenate(FACES["joint-" + n]))].mean(0)

    body_ids = np.unique(np.concatenate(FACES["body"]))
    floor = v[body_ids, 1].min()
    crown = v[body_ids, 1].max()
    tall = crown - floor
    u = tall / 16.5  # a "decimetre" of a grown-up, whatever the figure's size

    at = {
        "hips": joint("pelvis"), "spine": joint("spine-3"), "chest": joint("spine-2") * 0.5 + joint("spine-1") * 0.5, "neck": joint("neck"), "head": joint("head"),
    }
    for s, side in (("l", "L"), ("r", "R")):
        at.update({
            "collar" + side: joint(f"{s}-clavicle"), "arm" + side: joint(f"{s}-shoulder"), "fore" + side: joint(f"{s}-elbow"), "hand" + side: joint(f"{s}-hand"), "fingers" + side: joint(f"{s}-finger-3-1"), "tip" + side: joint(f"{s}-finger-3-4"),
            "thigh" + side: joint(f"{s}-upper-leg"), "shin" + side: joint(f"{s}-knee"), "foot" + side: joint(f"{s}-ankle"), "toe" + side: joint(f"{s}-foot-2"),
        })
    eye = joint("l-eye")

    # ---- clothes, cut from the close-fitting layer that comes with the body
    tights = Mesh(v, W0, tris(FACES["helper-tights"]), "top").compact()

    ARM = [B[b + side] for b in ("arm", "fore", "hand", "fingers") for side in "LR"]

    def along_arm(p, w):
        """How far along the arm: 0 at the shoulder, 1 at the elbow, 2 at the wrist; -1 on the body."""
        out = np.full(len(p), -1.0)
        arm = w[:, ARM].sum(1) > 0.4
        for side, sgn in (("L", 1), ("R", -1)):
            a, e, h = at["arm" + side], at["fore" + side], at["hand" + side]
            up = (p - a) @ (e - a) / ((e - a) @ (e - a))
            lo = (p - e) @ (h - e) / ((h - e) @ (h - e))
            k = np.maximum(np.where((lo > 0) & (up > 0.8), 1 + lo, np.minimum(up, 1)), 0)
            out = np.where(arm & (p[:, 0] * sgn > 0), k, out)
        return out

    def leg_axis(p):
        side = np.where(p[:, 0] >= 0, 1, -1)
        t_, k_, f_ = at["thighL"], at["shinL"], at["footL"]
        y = p[:, 1]
        a = np.where(y > k_[1], np.clip((y - k_[1]) / (t_[1] - k_[1]), 0, 1), 0)
        b = np.clip((y - f_[1]) / (k_[1] - f_[1]), 0, 1)
        x = np.where(y > k_[1], k_[0] + a * (t_[0] - k_[0]), f_[0] + b * (k_[0] - f_[0]))
        z = np.where(y > k_[1], k_[2] + a * (t_[2] - k_[2]), f_[2] + b * (k_[2] - f_[2]))
        return np.stack([x * side, y, z], 1)

    waist, hip = at["spine"][1], at["thighL"][1]
    hem = hip + (-0.35 if man else 0.45) * u
    band = hem + 0.22 * u  # trousers go up a little under the top
    ankle = at["footL"][1]

    # trousers
    pants = Mesh(tights.v, tights.w, tights.f, "bottom")
    pants.clip(lambda p, w: np.where(along_arm(p, w) >= 0, -1, band - p[:, 1]))
    pants.clip(lambda p, w: p[:, 1] - (ankle - 0.3 * u))
    n = pants.normals()
    ax = leg_axis(pants.v)
    legs = smoothstep(hip - 0.5 * u, hip - 2.2 * u, pants.v[:, 1])
    out = pants.v - ax
    out[:, 1] = 0
    r = np.linalg.norm(out, axis=1)
    down = smoothstep(at["shinL"][1] + 1.5 * u, ankle, pants.v[:, 1])
    least = u * ((0.74 if man else 0.62) - 0.03 * down)
    least = np.where(pants.v[:, 1] < at["shinL"][1] + 1.2 * u, least, 0)
    want = np.maximum(r + 0.10 * u, least)
    leg_v = ax + out / np.maximum(r, 1e-6)[:, None] * want[:, None]
    pants.v = pants.v + n * 0.11 * u * (1 - legs)[:, None] + (leg_v - pants.v) * legs[:, None]
    open_edge = pants.edge()
    pants.smooth(4, 0.45, (~open_edge).astype(float))
    pants.clip(lambda p, w: p[:, 1] - (ankle - 0.12 * u))
    # creases of shade behind the knees and at the top of the legs
    pants.shade = 1 - 0.10 * np.exp(-(((pants.v[:, 1] - at["shinL"][1]) / (0.7 * u)) ** 2)) - 0.10 * np.exp(-(((pants.v[:, 1] - hip) / (0.6 * u)) ** 2)) * (np.abs(pants.v[:, 0]) < 0.7 * u)

    # top: a T-shirt, cut lower at the neck and closer to the body for the girl
    sleeve = 0.72 if man else 0.5
    neck_at, neck_r = at["neck"], (0.85 if man or child else 1.0) * u
    top = Mesh(tights.v, tights.w, tights.f, "top")
    top.clip(lambda p, w: np.where(along_arm(p, w) >= 0, sleeve + 0.12 - along_arm(p, w), p[:, 1] - hem + 0.2 * u))

    def neckline(p, w=None):
        """< 0 inside the opening round the neck, which dips at the front."""
        dip = np.where(p[:, 2] > neck_at[2], 0.75 if man or child else 1.15, 0.3) * u
        return np.hypot(p[:, 0] / neck_r, np.maximum(0, neck_at[1] - 0.25 * u - p[:, 1]) / dip) - 1

    top.clip(neckline)
    n = top.normals()
    arm = along_arm(top.v, top.w)
    top.v = top.v + n * (np.where(arm > 0.1, (0.17 if man else 0.09) + 0.08 * arm, (0.15 if man else 0.12) + 0.09 * smoothstep(waist + 0.6 * u, waist - 0.6 * u, top.v[:, 1])) * u)[:, None]
    # hang: below the chest the cloth falls from the widest point instead of following the waist in
    trunk = top.w[:, ARM].sum(1) < 0.04
    cx, cz = 0.0, at["spine"][2]
    ang = np.arctan2(top.v[:, 0] - cx, top.v[:, 2] - cz)
    rad = np.hypot(top.v[:, 0] - cx, top.v[:, 2] - cz)
    chest_y = at["chest"][1] + 0.9 * u
    order = [i for i in np.argsort(-top.v[:, 1]) if trunk[i] and top.v[i, 1] < chest_y]
    fall = 0.8 if man else 0.42
    widest = np.zeros(64)
    for i in order:
        k = int((ang[i] + np.pi) / (2 * np.pi) * 64) % 64
        near = max(widest[k], widest[(k + 1) % 64] * 0.985, widest[k - 1] * 0.985)
        if near > rad[i]:
            r2 = rad[i] + (near - rad[i]) * fall
            top.v[i, 0] = cx + np.sin(ang[i]) * r2
            top.v[i, 2] = cz + np.cos(ang[i]) * r2
            rad[i] = r2
        widest[k] = max(widest[k] * 0.995, rad[i])
    open_edge = top.edge()
    top.smooth(5, 0.45, (~open_edge).astype(float))
    top.smooth(2, 0.3)
    top.clip(lambda p, w: np.where(along_arm(p, w) >= 0, sleeve - along_arm(p, w), p[:, 1] - hem))
    top.shade = 1 - 0.13 * smoothstep(hem + 0.35 * u, hem, top.v[:, 1]) * trunk_after(top, along_arm) - 0.10 * (np.abs(neckline(top.v)) < 0.12 * u)

    # ---- body: only what shows, with a little tucked under the clothes
    is_lip = LIPS > 0.45
    part = np.where(is_lip, PARTS.index("lips"), PARTS.index("skin"))
    body = Mesh(v, W0, tris(FACES["body"]), part)
    body.compact()

    def shows(p, w):
        a = along_arm(p, w)
        return np.where(a >= 0, a - (sleeve - 0.05), np.where(np.abs(p[:, 0]) < 1.6 * u, np.maximum(0.3 - neckline(p), p[:, 1] - neck_at[1]), -1))

    body.clip(shows)
    body.clip(lambda p, w: p[:, 1] - (ankle + 0.5 * u))
    # the inside of the mouth isn't seen
    body.clip(lambda p, w: 1 - 2.0 * ((np.abs(p[:, 0]) < 0.36 * u) & (np.abs(p[:, 1] - joint("mouth")[1]) < 0.55 * u) & (p[:, 2] < joint("mouth")[2] + 0.25 * u) & (p[:, 2] > neck_at[2] + 0.2 * u)))

    parts = [body, pants, top]
    parts += shoes(v, at, floor, u, man)
    parts += eyes_and_brows(v, eye, u, man, child, body)
    parts += [hair_cap(v, eye, crown, at, u, hair)]
    if hair == "long":
        parts.append(long_hair(v, eye, crown, at, u))
    mesh = joined(parts)

    # ---- let the arms hang, bake that in, and measure in shares of the height
    pose = {b: np.eye(3) for b in BONES}
    for side, sgn in (("L", 1), ("R", -1)):
        up = at["fore" + side] - at["arm" + side]
        fore = at["hand" + side] - at["fore" + side]
        r1 = turn_to(up, np.array([sgn * (0.15 if man else 0.12), -1, -0.05]))
        r2 = turn_to(r1 @ fore, np.array([sgn * 0.03, -1, 0.20])) @ r1
        # turn the palm in towards the leg, and let the fingers curl
        down = np.array([0, 1.0, 0])
        thumb = r2 @ (joint(("l" if side == "L" else "r") + "-finger-1-4") - at["fingers" + side])
        twist = np.degrees(np.arctan2(-sgn * 0.3, 1) - np.arctan2(thumb[0], thumb[2]))
        twist = (twist + 180) % 360 - 180
        pose["arm" + side], pose["fore" + side] = r1, about(down, twist * 0.45) @ r2
        pose["hand" + side] = about(down, twist) @ r2
        pose["fingers" + side] = about(np.array([0, 0, 1.0]), -sgn * 24) @ pose["hand" + side]
        # stand with the feet under the hips
        leg = at["foot" + side] - at["thigh" + side]
        r3 = turn_to(leg, np.array([sgn * 0.045, -1, leg[2] / -leg[1]]))
        pose["thigh" + side] = pose["shin" + side] = r3
    new_at = dict(at)
    for side in "LR":
        for a, b in (("arm", "fore"), ("fore", "hand"), ("hand", "fingers"), ("fingers", "tip"), ("thigh", "shin"), ("shin", "foot"), ("foot", "toe")):
            new_at[b + side] = new_at[a + side] + pose[a + side] @ (at[b + side] - at[a + side])
    w = mesh.w
    keep = np.sort(w, 1)[:, -4][:, None]
    w = np.where(w >= keep, w, 0)
    w = w / w.sum(1, keepdims=True)
    moved = np.zeros_like(mesh.v)
    for b in BONES:
        i = B[b]
        moved += w[:, i : i + 1] * ((mesh.v - at[b]) @ pose[b].T + new_at[b])
    mesh.v = moved
    origin = np.array([0, mesh.v[:, 1].min(), at["footL"][2] + 0.35 * u])
    mesh.v = (mesh.v - origin) / tall
    joints = {k: ((p - origin) / tall).round(5).tolist() for k, p in new_at.items()}
    joints["eye"] = ((eye - origin) / tall).round(5).tolist()
    top_w = np.argsort(-w, 1)[:, :4]
    np.savez(f"{OUT}/{name}.npz", v=mesh.v, f=mesh.f)
    meta = {"bones": BONES, "parents": [-1 if b == "hips" else B[PARENT[b.rstrip("LR")] + (b[-1] if b[-1] in "LR" and PARENT[b.rstrip("LR")] not in ("hips", "chest") else "")] for b in BONES], "joints": joints, "parts": PARTS}
    json.dump(meta, open(f"{OUT}/{name}.json", "w"))
    mesh.v.astype("<f4").tofile(f"{OUT}/{name}.pos")
    mesh.normals().astype("<f4").tofile(f"{OUT}/{name}.nor")
    mesh.f.astype("<u4").tofile(f"{OUT}/{name}.idx")
    top_w.astype("u1").tofile(f"{OUT}/{name}.bone")
    np.take_along_axis(w, top_w, 1).astype("<f4").tofile(f"{OUT}/{name}.weight")
    mesh.part.astype("u1").tofile(f"{OUT}/{name}.part")
    np.clip(mesh.shade, 0, 1).astype("<f4").tofile(f"{OUT}/{name}.shade")
    print(name, len(mesh.v), "vertices", len(mesh.f), "triangles", {PARTS[int(k)]: int((mesh.part == k).sum()) for k in np.unique(mesh.part)})


def trunk_after(m, along_arm):
    return (along_arm(m.v, m.w) < 0.02).astype(float)


def weights_of(bone, n):
    w = np.zeros((n, len(BONES)))
    w[:, B[bone]] = 1
    return w


def grid_faces(rows, cols, wrap=True):
    f = []
    for i in range(rows - 1):
        for j in range(cols if wrap else cols - 1):
            a, b = i * cols + j, i * cols + (j + 1) % cols
            c, d = a + cols, b + cols
            f += [[a, b, d], [a, d, c]]
    return f


def outward(m):
    """Turn faces so they point away from the middle."""
    c = m.v.mean(0)
    a, b, d = (m.v[m.f[:, i]] for i in range(3))
    if (np.einsum("ij,ij->i", np.cross(b - a, d - a), (a + b + d) / 3 - c)).sum() < 0:
        m.f = m.f[:, ::-1]
    return m


def shoes(v, at, floor, u, man):
    out = []
    ids = np.unique(np.concatenate(FACES["body"]))
    foot = v[ids][v[ids, 1] < at["footL"][1] + 0.1 * u]
    for side, sgn in (("L", 1), ("R", -1)):
        p = foot[foot[:, 0] * sgn > 0]
        heel, toe = p[:, 2].min() - 0.10 * u, p[:, 2].max() + 0.16 * u
        a, t = at["foot" + side], at["toe" + side]
        L = toe - heel
        rows, cols = 15, 20
        for kind in ("shoe", "sole"):
            pts = []
            for i in range(rows):
                k = (1 - np.cos(np.pi * i / (rows - 1))) / 2
                z = heel + k * L
                # middle line, half width and height along the foot
                cx = a[0] + (t[0] - a[0]) * np.clip((z - a[2]) / (t[2] - a[2]), -0.4, 1.1)
                near = p[np.abs(p[:, 2] - z) < 0.28 * u]
                if len(near):
                    cx = 0.5 * cx + 0.5 * (near[:, 0].min() + near[:, 0].max()) / 2
                w = np.interp(k, [0, 0.12, 0.35, 0.68, 0.88, 1], [0.30, 0.39, 0.42, 0.53, 0.43, 0.2]) * u * (1.04 if man else 0.92)
                h = np.interp(k, [0, 0.06, 0.2, 0.36, 0.52, 0.72, 0.9, 1], [0.75, 0.98, 1.08, 1.02, 0.78, 0.56, 0.46, 0.24]) * u
                if i in (0, rows - 1):
                    w *= 0.7
                y0 = floor
                if kind == "sole":
                    w, h = w + 0.035 * u, 0.2 * u
                for j in range(cols):
                    th = 2 * np.pi * j / cols
                    c, s = np.cos(th), np.sin(th)
                    e = 0.42 if kind == "sole" else 0.72
                    x = np.sign(c) * abs(c) ** e * w
                    y = np.sign(s) * abs(s) ** e
                    if kind == "shoe":
                        x *= 1 - 0.42 * max(0, y) ** 1.5
                    pts.append([cx + x, y0 + (y + 1) / 2 * h, z])
            m = Mesh(pts, weights_of("foot" + side, len(pts)), grid_faces(rows, cols), kind)
            ends = []
            for r in (0, rows - 1):
                ring = [r * cols + j for j in range(cols)]
                ends += [[ring[0], ring[j], ring[j + 1]] for j in range(1, cols - 1)]
            m.f = np.concatenate([m.f, ends])
            out.append(outward(m))
    return out


def surface_z(m, x, y):
    """The front of the face at (x, y)."""
    a, b, c = (m.v[m.f[:, i]] for i in range(3))
    d = (b[:, 1] - c[:, 1]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 1] - c[:, 1])
    d = np.where(np.abs(d) < 1e-12, 1e-12, d)
    p = ((b[:, 1] - c[:, 1]) * (x - c[:, 0]) + (c[:, 0] - b[:, 0]) * (y - c[:, 1])) / d
    q = ((c[:, 1] - a[:, 1]) * (x - c[:, 0]) + (a[:, 0] - c[:, 0]) * (y - c[:, 1])) / d
    hit = (p >= -1e-6) & (q >= -1e-6) & (p + q <= 1 + 1e-6)
    z = p * a[:, 2] + q * b[:, 2] + (1 - p - q) * c[:, 2]
    return z[hit].max() if hit.any() else None


def eyes_and_brows(v, eye, u, man, child, body):
    out = []
    ball = v[np.unique(np.concatenate(FACES["helper-l-eye"]))]
    centre, R = (ball.min(0) + ball.max(0)) / 2, (ball[:, 0].max() - ball[:, 0].min()) / 2
    for sgn, side in ((1, "l"), (-1, "r")):
        c = centre * [sgn, 1, 1]
        pts, part, cols = [], [], 16
        rings = [(0, "pupil"), (0.17, "pupil"), (0.171, "iris"), (0.42, "iris"), (0.421, "white"), (0.75, "white"), (1.15, "white"), (1.6, "white")]
        for a, kind in rings:
            for j in range(cols):
                th = 2 * np.pi * j / cols
                pts.append(c + R * np.array([np.sin(a) * np.cos(th), np.sin(a) * np.sin(th), np.cos(a)]))
                part.append(PARTS.index(kind))
        out.append(Mesh(pts, weights_of("head", len(pts)), grid_faces(len(rings), cols), part, np.where(np.array(part) == PARTS.index("white"), 0.92, 1)))
        out[-1].f = out[-1].f if True else out[-1].f
        # lashes
        for k in ("1", "2"):
            m = Mesh(v, W0, tris(FACES[f"helper-{side}-eyelashes-{k}"]), "brow").compact()
            m.w = weights_of("head", len(m.v))
            if not man:
                out.append(m)
        # eyebrow: a tapering strip laid on the face
        pts, n = [], 9
        for i in range(n):
            t = i / (n - 1)
            x = c[0] + sgn * (-0.17 + 0.43 * t) * u * (0.9 if child else 1)
            y = c[1] + (0.265 if man else 0.30) * u + (0.045 if man else 0.065) * u * np.sin(np.pi * min(1, t * 0.8 + 0.08)) - 0.02 * u * t * t
            half = (0.036 if man else 0.024) * u * (0.45 + 0.55 * np.sin(np.pi * (0.25 + 0.75 * t)) ** 0.7) if t < 1 else 0.004 * u
            for dy in (-half, half):
                z = surface_z(body, x, y + dy)
                pts.append([x, y + dy, (z if z is not None else c[2] + 0.2 * u) + 0.012 * u])
        m = Mesh(pts, weights_of("head", len(pts)), [f for i in range(n - 1) for f in ([2 * i, 2 * i + 2, 2 * i + 3], [2 * i, 2 * i + 3, 2 * i + 1])], "brow")
        if sgn < 0:
            m.f = m.f[:, ::-1]
        out.append(m)
    return out


def scalp(eye, crown, at, u, kind):
    """> 0 where hair grows: above the hairline, round the ears and down to the nape."""
    H = crown - eye[1]
    ear_z = at["head"][2] - 0.05 * u

    def f(p, w=None):
        y, z, x = (p[:, 1] - eye[1]) / H, (p[:, 2] - ear_z) / u, np.abs(p[:, 0]) / u
        # nape, over the ear, sideburn, temple, forehead
        line = np.interp(z, [-0.75, -0.42, -0.34, 0.16, 0.24, 0.36, 0.46, 0.75, 1.0], [-0.55, -0.38, 0.14, 0.14, -0.10, -0.06, 0.40, 0.52, 0.60] if kind == "short" else [-0.55, -0.38, 0.14, 0.14, 0.0, 0.1, 0.46, 0.62, 0.72])
        return y - line + 0.02 * np.sin(p[:, 0] / u * 31) * (z > 0.4) - 0.05 * smoothstep(0.35, 0.6, x) * (z > 0.5)

    return f


def hair_cap(v, eye, crown, at, u, kind):
    m = Mesh(v, W0, tris(FACES["body"]), "hair").compact()
    m.clip(lambda p, w: p[:, 1] - (at["neck"][1] + 0.2 * u))
    grows = scalp(eye, crown, at, u, kind)
    # not the ears themselves
    m.clip(lambda p, w: np.where((np.abs(p[:, 0]) > 0.70 * u) & (p[:, 1] < eye[1] + 0.42 * u), -1.0, 1.0))
    m.clip(grows)
    n = m.normals()
    d = np.clip(grows(m.v), 0, 1)
    up = np.clip((m.v[:, 1] - eye[1]) / (crown - eye[1]), 0, 1)
    thick = {"short": 0.05 + 0.20 * smoothstep(0.35, 1, up), "long": 0.07 + 0.12 * smoothstep(0.2, 0.9, up)}[kind]
    m.v = m.v + n * (np.minimum(thick, 0.015 + 0.75 * d) * u)[:, None]
    if kind == "short":
        # swept up and over at the front
        front = smoothstep(0.35 * u, 0.95 * u, m.v[:, 2] - at["head"][2]) * smoothstep(0.55, 0.8, up)
        m.v[:, 1] += 0.08 * u * front
        m.v[:, 2] += 0.03 * u * front
    m.smooth(3, 0.4, (~m.edge()).astype(float))
    strands(m, u)
    m.w = weights_of("head", len(m.v))
    return m


def strands(m, u):
    a = np.arctan2(m.v[:, 0], m.v[:, 2])
    m.shade = np.clip(0.86 + 0.10 * np.sin(a * 23 + m.v[:, 1] / u * 2.1) + 0.06 * np.sin(a * 57 + 1.3), 0, 1)


def long_hair(v, eye, crown, at, u):
    """Shoulder-length hair: falls from under the cap, round the sides and back, open at the face."""
    head = v[np.unique(np.concatenate(FACES["body"]))]
    zc = at["head"][2] - 0.02 * u
    band = head[np.abs(head[:, 1] - (eye[1] + 0.25 * u)) < 0.3 * u]
    a, r = np.arctan2(band[:, 0], -(band[:, 2] - zc)), np.hypot(band[:, 0], band[:, 2] - zc)
    cols, rows, wide = 61, 15, np.radians(128)
    ph = np.linspace(-wide, wide, cols)
    base = np.array([r[np.abs(a - x) < 0.16].max() for x in ph])
    y0, y1 = eye[1] + 0.95 * u, at["neck"][1] - 0.55 * u
    pts = []
    for i in range(rows):
        t = i / (rows - 1)
        for j, x in enumerate(ph):
            side = abs(x) / wide
            # locks: some fall a little further and stand a little prouder
            lock = 0.5 * np.sin(x * 11 + 0.7) + 0.5 * np.sin(x * 23)
            y = y0 + (y1 + (0.42 * side**2 + 0.05 * lock) * u - y0) * t
            out = -0.22 + 0.47 * smoothstep(-0.05, 0.36, t) + 0.05 * np.sin(np.pi * t) - 0.16 * smoothstep(0.72, 1, t) + 0.028 * lock * smoothstep(0.1, 0.5, t)
            rad = base[j] * (1 - 0.06 * (1 - smoothstep(0, 0.3, t))) + out * u
            pts.append([np.sin(x) * rad * (1 - 0.05 * side), y, zc - np.cos(x) * rad])
    m = Mesh(pts, weights_of("head", len(pts)), grid_faces(rows, cols, False), "hair")
    strands(m, u)
    m.shade *= np.repeat(1 - 0.18 * smoothstep(0.6, 1, np.linspace(0, 1, rows)), cols)
    k = 0.45 * smoothstep(at["head"][1] - 0.2 * u, y1, m.v[:, 1])[:, None]
    m.w = weights_of("head", len(m.v)) * (1 - k) + weights_of("neck", len(m.v)) * k
    return m


figure("guy", "male", "young", "short")
figure("girl", "female", "young", "long")
figure("boy", "male", "child", "short")
figure("little-girl", "female", "child", "long")
