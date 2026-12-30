"""Hair: a cap close to the scalp, and over it locks of hair, each a narrow ribbon whose picture is strands with gaps between them."""
import numpy as np
from scipy.spatial import cKDTree
from shapes import *

BANDS = 6  # different locks in the picture


def scalp(F):
    """> 0 where hair grows, in cm from the hairline: over the forehead, round the ears and down to the nape."""
    eye, u, at = F.eye, F.u, F.at
    H = F.crown - eye[1]
    ear = at["head"][2] - 0.05 * u

    def f(p):
        y, z, x = (p[:, 1] - eye[1]) / H, (p[:, 2] - ear) / u, np.abs(p[:, 0]) / u
        # nape, over the ear, sideburn, temple, forehead
        line = np.interp(z, [-0.75, -0.42, -0.34, 0.16, 0.24, 0.36, 0.46, 0.75, 1.0], [-0.62, -0.42, 0.10, 0.14, 0.02, 0.10, 0.42, 0.55, 0.62] if F.long else [-0.50, -0.34, 0.14, 0.16, -0.06, 0.02, 0.42, 0.54, 0.61])
        if F.child:
            line = line - 0.13 * bump(z, -0.05, 0.35)
        return (y - line - 0.05 * smoothstep(0.35, 0.6, x) * (z > 0.5)) * H

    return f


def cap_of(F):
    q = FACES["body"]
    v, w = F.v, W0
    for _ in range(2):
        q, (v, w) = subdivide(q, v, w)
    m = Mesh(v, tris(q), w=w, p0=v).compact()
    u, eye = F.u, F.eye
    m.clip(m.v[:, 1] - (F.at["neck"][1] + 0.2 * u))
    # not the ears themselves
    m.clip(np.where((np.abs(m.v[:, 0]) > 0.72 * u) & (m.v[:, 1] < eye[1] + 0.40 * u) & (np.abs(m.v[:, 2] - F.at["head"][2]) < 0.6 * u), -1.0, 1.0))
    grows = scalp(F)
    m.clip(grows(m.v) + 0.25)
    n, d = m.normals(), grows(m.v)
    up = np.clip((m.v[:, 1] - eye[1]) / (F.crown - eye[1]), 0, 1)
    thick = (0.35 + 0.9 * smoothstep(0.2, 0.95, up)) if F.long else (0.25 + 1.25 * smoothstep(0.3, 1, up))
    m.v = m.v + n * np.minimum(thick * u / 10.6, 0.03 + 0.55 * np.maximum(d, 0))[:, None]
    m.smooth(4, 0.4, (~m.edge()).astype(float))
    m.a["w"] = np.zeros((len(m.v), len(BONES)))
    m.a["w"][:, B["head"]] = 1
    m.a["mask"] = np.stack([grows(m.a["p0"]), up, np.zeros(len(up)), np.zeros(len(up))], 1)
    return m


def spread(p, want, rng, near):
    """Points picked from p, no two closer than `near`."""
    taken = []
    for i in rng.permutation(len(p)):
        if all(((p[i] - p[j]) ** 2).sum() > near**2 for j in taken[-900:]):
            taken.append(i)
            if len(taken) >= want:
                break
    return np.array(taken)


def ribbons(lines, normal, wide, bands, F, rng):
    """One ribbon along each line (n, k, 3). Slightly hollow across, narrowing to the tip."""
    n, k, _ = lines.shape
    d = unit(np.gradient(lines, axis=1))
    side = unit(np.cross(d, normal))
    out = unit(np.cross(side, d))
    t = np.linspace(0, 1, k)
    v = np.stack([lines + side * wide[..., None] * a - out * (np.abs(a) * 0.22 * wide)[..., None] for a in (-1, 0, 1)], 2)
    uv = np.zeros((n, k, 3, 2))
    uv[..., 0] = t[None, :, None]
    uv[..., 1] = (bands[:, None, None] + np.array([0.04, 0.5, 0.96])) / BANDS
    i = np.arange(n * (k) * 3).reshape(n, k, 3)
    a, b, c, e = i[:, :-1, :-1], i[:, 1:, :-1], i[:, 1:, 1:], i[:, :-1, 1:]
    f = np.stack([np.stack([a, b, c], -1), np.stack([a, c, e], -1)]).reshape(-1, 3)
    nn = np.repeat(normal[:, :, None], 3, 2) + side[:, :, None] * np.array([-0.45, 0, 0.45])[None, None, :, None]
    return v.reshape(-1, 3), unit(nn).reshape(-1, 3), uv.reshape(-1, 2), f


def hair_of(F, body, top):
    cap = cap_of(F)
    rng = np.random.default_rng(4)
    u = F.u
    n0 = cap.normals()
    grow = cap.a["mask"][:, 0]
    lines, normal, wide = (long_locks if F.long else short_locks)(F, cap, n0, grow, body, top, rng)
    bands = rng.integers(0, BANDS, len(lines))
    v, n, uv, f = ribbons(lines, normal, wide, bands, F, rng)
    w = np.zeros((len(v), len(BONES)))
    # long hair follows the head at the roots and the neck and shoulders lower down
    y0, y1 = F.new_at["head"][1] - 0.1 * u, F.new_at["neck"][1] - 0.9 * u
    k = 0.75 * smoothstep(y0, y1, v[:, 1])
    w[:, B["head"]], w[:, B["neck"]], w[:, B["chest"]] = 1 - k, k * 0.6, k * 0.4
    tone = np.repeat(rng.uniform(0.86, 1.12, len(lines)), lines.shape[1] * 3)
    cards = [{"v": v, "n": n, "uv": uv, "f": f, "w": w, "tone": tone}] + lashes(F)
    o = np.cumsum([0] + [len(c["v"]) for c in cards])
    return cap, {k: np.concatenate([c[k] + o[i] if k == "f" else c[k] for i, c in enumerate(cards)]) for k in cards[0]}


def lashes(F):
    """The lashes that come with the body, as a fringe: a lock of hair seen across, roots on the lid."""
    out = []
    for side, sgn in (("l", 1), ("r", -1)):
        for k in ("1", "2"):
            q = FACES[f"helper-{side}-eyelashes-{k}"]
            ids, inv = np.unique(q, return_inverse=True)
            v = F.v[ids]
            # the lower ones are too fine to see
            if v[:, 1].mean() < F.eye_at[1]:
                continue
            away = np.linalg.norm(v - F.eye_at * [sgn, 1, 1], axis=1)
            tip = (away - away.min()) / np.ptp(away)
            across = (v[:, 0] - v[:, 0].min()) / np.ptp(v[:, 0])
            uv = np.stack([0.62 + 0.38 * tip, (int(k) + 0.08 + 0.84 * across) / BANDS], 1)
            w = np.zeros((len(v), len(BONES)))
            w[:, B["head"]] = 1
            out.append({"v": v, "n": np.tile([0.0, 0.3, 0.95], (len(v), 1)), "uv": uv, "f": tris(inv.reshape(-1, 4)), "w": w, "tone": np.full(len(v), 0.45 if not F.man else 0.6)})
    return out


def short_locks(F, cap, n, grow, body, top, rng):
    """Cut short at the sides, longer on top and brushed forward and up from the crown."""
    u, k = F.u, 4
    p = cap.v
    ok = np.nonzero(grow > 0.05)[0]
    pick = ok[spread(p[ok], 1000, rng, 0.052 * u)]
    root, nn, g = p[pick], n[pick], grow[pick]
    up = cap.a["mask"][pick, 1]
    whorl = np.array([0.1 * u, F.crown, F.at["head"][2] - 0.45 * u])
    d = root - whorl
    d = d - nn * (d * nn).sum(1, keepdims=True)
    d = unit(d) + rng.normal(0, 0.15, d.shape)
    front = smoothstep(0.35 * u, 0.95 * u, root[:, 2] - F.at["head"][2]) * smoothstep(0.55, 0.85, up)
    d[:, 0] += 0.55 * front
    d[:, 1] += 0.5 * front
    long = u * (0.13 + 0.26 * smoothstep(0.45, 0.95, up)) * rng.uniform(0.7, 1.3, len(root))
    long *= 0.55 + 0.45 * smoothstep(0.1 * u, 0.5 * u, np.linalg.norm(root - whorl, axis=1))
    lift = 0.03 + 0.05 * smoothstep(0.5, 1, up) + 0.30 * front
    t = np.linspace(0, 1, k)[None, :, None]
    lines = root[:, None] + unit(d)[:, None] * long[:, None, None] * t + nn[:, None] * (long * lift)[:, None, None] * np.sin(t * np.pi * 0.62) - nn[:, None] * (0.03 * u + (long[:, None, None] * t) ** 2 / (1.7 * u))
    c = np.linspace(0, 1, k)[None]
    wide = 0.047 * u * (0.75 + 0.25 * np.minimum(1, c * 3)) * (1 - 0.45 * c**2) * rng.uniform(0.8, 1.25, len(root))[:, None]
    return lines, np.repeat(nn[:, None], k, 1), wide


def long_locks(F, cap, n, grow, body, top, rng):
    """Falls from a side parting, tucked back from the face and over the shoulders. Each lock is let go and lands where it will."""
    u, k = F.u, 13
    p = cap.v
    high = cap.a["mask"][:, 1]
    front = p[:, 2] > F.at["head"][2] + 0.35 * u
    ok = np.nonzero((grow > np.where(front, 0.10 * u, 0)) & ((high > 0.12) | (p[:, 2] < F.at["head"][2] - 0.25 * u)))[0]
    pick = ok[spread(p[ok], 430, rng, 0.088 * u)]
    root, nn = p[pick], n[pick]
    m = len(root)
    head = F.at["head"]
    part = 0.22 * u  # to one side
    side = np.sign(root[:, 0] - part * smoothstep(-0.8 * u, 0.5 * u, root[:, 2] - head[2]))
    length = u * (3.05 if not F.child else 2.7) * rng.uniform(0.93, 1.06, m) + np.maximum(0, (root[:, 1] - F.eye[1])) * 0.9
    # shorter steps over the crown, where it bends most
    share = np.linspace(0.45, 1.3, k - 1)
    seg = length[:, None] * share / share.sum()
    # they start off across the head and back
    ahead = smoothstep(-0.2 * u, 0.9 * u, root[:, 2] - head[2])
    # down the middle of the back it falls straight
    side = side * np.maximum(ahead, np.clip(np.abs(root[:, 0]) / (0.8 * u), 0.05, 1))
    d = np.stack([side * (1 - 0.35 * ahead), np.full(m, -0.15), -0.30 - 0.95 * ahead], 1)
    d = unit(d - nn * (d * nn).sum(1, keepdims=True))
    # and then turn down, close to the head
    over = np.maximum(0, 1 - np.arange(k) / (3.2 + 2.2 * ahead[:, None]))[..., None]
    way = unit(d[:, None] * over + nn[:, None] * 0.25 * over + np.array([0, -1.0, -0.10]) * (1 - over))
    x = root[:, None] + np.concatenate([np.zeros((m, 1, 3)), np.cumsum(way[:, :-1] * seg[..., None], 1)], 1)
    # what they lie on: the capped head, the neck and shoulders, the shirt
    c = np.concatenate([cap.v[::3], body.v[::4], top.v[::4]])
    cn = np.concatenate([n[::3], body.normals()[::4], top.normals()[::4]])
    tree = cKDTree(c)
    layer = rng.uniform(0.0, 1.0, m)
    off = (0.03 + 0.10 * layer)[:, None] * u * np.minimum(1, np.arange(k) / 2.5)[None]
    fore = rng.uniform(0, 1, m) ** 0.8
    vel = np.zeros_like(x)
    for s in range(600):
        was = x.copy()
        vel[..., 1] -= 0.012 * u
        x = x + vel * 0.93
        x[:, 0] = root
        x[:, 1] = root + d * seg[:, :1]
        for _ in range(8):
            q = x[:, 1:] - x[:, :-1]
            L = np.linalg.norm(q, axis=2, keepdims=True)
            fix = q * (1 - seg[..., None] / np.maximum(L, 1e-6))
            x[:, 2:] -= fix[:, 1:] * 0.5
            x[:, 1:-1] += fix[:, 1:] * 0.5 * (np.arange(1, k - 1) > 1)[None, :, None]
            # hair doesn't kink
            mid = (x[:, :-2] + x[:, 2:]) / 2 - x[:, 1:-1]
            x[:, 2:-1] += mid[:, 1:] * 0.18
        i = tree.query(x.reshape(-1, 3), workers=-1)[1]
        a, b = c[i].reshape(x.shape), cn[i].reshape(x.shape)
        gap = ((x - a) * b).sum(2)
        push = np.maximum(0, off - gap)
        x += b * push[..., None]
        # kept clear of the face: behind the line of the ears' front
        fr = (x[..., 1] < F.eye[1] + 0.75 * u) & (x[..., 1] > F.at["neck"][1] - 0.2 * u)
        lim = head[2] - 0.15 * u + 0.72 * u * fore[:, None]
        x[..., 2] -= np.where(fr, np.maximum(0, x[..., 2] - lim), 0) * 0.3
        # and close to the neck until it reaches the shoulders
        way = (x - head) * [1, 0, 1]
        far = np.linalg.norm(way, axis=2)
        most = (0.92 + 0.26 * layer[:, None]) * u
        above = smoothstep(F.new_at["neck"][1] - 0.5 * u, F.new_at["neck"][1] + 0.1 * u, x[..., 1])
        x -= unit(way) * (np.maximum(0, far - most) * above * 0.4)[..., None]
        x[:, 0] = root
        x[:, 1] = root + d * seg[:, :1]
        vel = np.clip(x - was, -0.12 * u, 0.12 * u)
        touching = gap < off + 0.02 * u
        vel *= np.where(touching, 0.75, 1)[..., None]
    # one that caught on something and stands off is left out
    flat = np.linalg.norm((x - head) * [1, 0, 1], axis=2)
    good = (x[..., 1].max(1) < F.crown + 0.22 * u) & (flat.max(1) < 1.5 * u) & (np.linalg.norm(np.diff(x, axis=1), axis=2).max(1) < 1.6 * seg[:, -1])
    nn_root = nn[good][:, None]
    x, b, root, layer, m = x[good], b[good], root[good], layer[good], int(good.sum())
    # a loose wave, more towards the ends
    t = np.linspace(0, 1, k)[None]
    ph = rng.uniform(0, 0.8, m)[:, None] + root[:, 2:3] / u * 0.8
    dirn = unit(np.gradient(x, axis=1))
    outw = b
    sd = unit(np.cross(dirn, outw))
    x = x - nn_root * 0.05 * u * (1 - smoothstep(0, 0.12, t))[..., None]
    x = x + sd * (0.085 * u * smoothstep(0.15, 0.8, t) * np.sin(t * 13 + ph * 6))[..., None]
    # the shading follows the head of hair as a whole
    axis = np.stack([np.zeros_like(x[..., 0]), x[..., 1] * 0, np.full_like(x[..., 0], head[2] - 0.1 * u)], 2)
    round_ = (x - axis) * [1, 0, 1]
    nn2 = unit(unit(round_) * 0.75 + b * 0.6 + np.stack([t * 0, 0.9 * (1 - smoothstep(0.0, 0.25, t)), t * 0], 2))
    wide = u * (0.120 * (0.45 + 0.55 * smoothstep(0, 0.2, t)) * (1 - 0.35 * smoothstep(0.7, 1, t))) * rng.uniform(0.8, 1.25, m)[:, None]
    return x, nn2, wide


def lock_pictures(w, h):
    """The locks: colour, height and cover, BANDS of them one above the other, roots at the left."""
    rng = np.random.default_rng(9)
    x = np.linspace(0, 1, w)[None]
    tone, high, cover = np.zeros((h, w)), np.zeros((h, w)), np.zeros((h, w))
    bh = h // BANDS
    for b in range(BANDS):
        yy = np.arange(bh)[:, None] + 0.5
        T, H, C = np.zeros((bh, w)), np.zeros((bh, w)), np.zeros((bh, w))
        for _ in range(90):
            y0 = rng.uniform(0.10, 0.90)
            # strands gather a little towards the tip, and end at different places
            y = (0.5 + (y0 - 0.5) * (1 - 0.25 * x**2) + 0.035 * np.sin(x * rng.uniform(3, 9) + rng.uniform(0, 6))) * bh
            r = bh * rng.uniform(0.012, 0.030)
            end = rng.uniform(0.78, 1.0)
            begin = rng.uniform(-0.03, 0.05)
            r = r * np.clip((end - x) / 0.25, 0, 1) ** 0.6 * np.clip((x - begin) / 0.03, 0, 1)
            a = np.clip((r - np.abs(yy - y)) + 0.5, 0, 1) * (r > 0.05)
            z = rng.uniform(0.3, 1)
            shape = z * np.sqrt(np.clip(1 - ((yy - y) / np.maximum(r, 0.3)) ** 2, 0, 1))
            over = (shape >= H) & (a > 0.2)
            T = np.where(over, rng.uniform(0.62, 1.2) * (0.82 + 0.25 * x), T)
            H = np.where(over, shape, H)
            C = np.maximum(C, a)
        s = slice(b * bh, (b + 1) * bh)
        tone[s], high[s], cover[s] = np.where(T > 0, T, 0.7), H, C
    return tone, high, cover
