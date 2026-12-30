"""Thins a figure out, lays it flat, and paints what was lost into its pictures. Writes <name>.bin and its .webp files."""
import ctypes
import json
import numba as nb
import numpy as np
import meshoptimizer
import xatlas
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.spatial import cKDTree
from shapes import *
from detail import surface
from hair import BANDS, lock_pictures

SIZE = 2048
# below the square with everything in it, a strip of locks of hair
LOCKS = 288
TALL = SIZE + LOCKS
# how wide the pictures are as they are sent: colour, relief, roughness
SENT = {"colour": 1536, "relief": 1536, "rough": 512}
#               triangles, how large it is laid out compared with its real size
KEEP = {"skin": (9500, 1.0), "top": (3600, 0.72), "bottom": (3000, 0.66), "shoe": (2200, 0.8), "hair": (1500, 0.55), "eye": (900, 3.4)}
FACE = 1.75  # the face and hands get more of the picture still
# colours are stored as shares of this, so that a picture can be lighter than the colour it is laid on
ROOM = 1.6


def thin(m, count, n, weight):
    f = m.f.astype(np.uint32).ravel()
    out = np.zeros(len(f), np.uint32)
    p = np.ascontiguousarray(m.v / 100, np.float32)
    q = np.ascontiguousarray(n * weight[:, None], np.float32)
    k = np.array([0.5, 0.5, 0.5], np.float32)
    # called directly: the package's own way in doesn't say what kinds of numbers it hands over
    simplify = meshoptimizer.simplifier.lib.meshopt_simplifyWithAttributes
    ptr, size = ctypes.c_void_p, ctypes.c_size_t
    simplify.argtypes = [ptr, ptr, size, ptr, size, size, ptr, size, ptr, size, ptr, size, ctypes.c_float, ctypes.c_uint, ptr]
    simplify.restype = size
    got = simplify(out.ctypes.data, f.ctypes.data, len(f), p.ctypes.data, len(p), 12, q.ctypes.data, 12, k.ctypes.data, 3, None, count * 3, 0.05, 0, None)
    r = Mesh(m.v, out[:got].reshape(-1, 3).astype(int), n=n, **m.a)
    return r.compact()


def shade_of(points, n, scene, far, rays=40):
    """How much of the light from all round reaches each point, 0 to 1."""
    from trimesh.ray.ray_pyembree import RayMeshIntersector

    hit = RayMeshIntersector(scene)
    rng = np.random.default_rng(1)
    total = np.zeros(len(points))
    for _ in range(rays):
        d = rng.normal(size=points.shape)
        d = unit(unit(d) + n * 1.02)
        t = hit.intersects_first(points + n * 0.12 + d * 0.05, d)
        # near things count, far ones hardly
        hitting = t >= 0
        if hitting.any():
            idx = np.nonzero(hitting)[0]
            tri = scene.vertices[scene.faces[t[idx]]]
            fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
            o = points[idx] + n[idx] * 0.12
            dist = ((tri[:, 0] - o) * fn).sum(1) / np.where(np.abs((d[idx] * fn).sum(1)) < 1e-9, 1e-9, (d[idx] * fn).sum(1))
            total[idx] += np.clip(1 - dist / far, 0, 1)
    return 1 - total / rays


@nb.njit
def _fill(uv, f, size):
    tri = np.full((size, size), -1, np.int32)
    ba = np.zeros((size, size, 2), np.float32)
    for t in range(len(f)):
        a, b, c = uv[f[t, 0]] * size - 0.5, uv[f[t, 1]] * size - 0.5, uv[f[t, 2]] * size - 0.5
        det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(det) < 1e-12:
            continue
        x0, x1 = int(max(0, np.floor(min(a[0], b[0], c[0])))), int(min(size - 1, np.ceil(max(a[0], b[0], c[0]))))
        y0, y1 = int(max(0, np.floor(min(a[1], b[1], c[1])))), int(min(size - 1, np.ceil(max(a[1], b[1], c[1]))))
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / det
                v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / det
                if u >= -1e-4 and v >= -1e-4 and u + v <= 1.0001:
                    tri[y, x] = t
                    ba[y, x, 0], ba[y, x, 1] = u, v
    return tri, ba


def lay_flat(F, low):
    """Room in the pictures for every part, as large as it deserves."""
    names = []
    for k, m in low.items():
        s = KEEP[k][1]
        if k == "skin":
            # the face, and then the hands, get more of the picture
            near = m.a["w"][m.f]
            head = near[:, :, B["head"]].mean(1) > 0.5
            face = head & (m.a["p0"][m.f][:, :, 2].mean(1) > F.at["head"][2] - 0.1 * F.u)
            hand = near[:, :, [B["handL"], B["handR"], B["fingersL"], B["fingersR"]]].sum(2).mean(1) > 0.5
            names += [(k, face, s * FACE), (k, hand, s * 1.15), (k, ~face & ~hand, s * 0.75)]
        else:
            names.append((k, np.ones(len(m.f), bool), s))
    c, p = xatlas.ChartOptions(), xatlas.PackOptions()
    c.max_iterations = 4
    c.normal_deviation_weight = 1.0
    c.max_cost = 6
    # find how many texels a cm can have for it all to fit
    lo, hi = 4.0, 16.0
    best = None
    for _ in range(6):
        p.texels_per_unit = (lo + hi) / 2
        p.resolution = SIZE
        p.padding = 5
        p.bruteForce = False
        a = xatlas.Atlas()
        for k, on, s in names:
            m = low[k]
            a.add_mesh((m.v * s).astype(np.float32), m.f[on].astype(np.uint32), m.a["n"].astype(np.float32))
        a.generate(c, p)
        if a.atlas_count == 1:
            lo, best = p.texels_per_unit, a
        else:
            hi = p.texels_per_unit
    print("  texels per cm", round(lo, 1), "charts", best.chart_count, flush=True)
    out = {}
    for i, (k, _, _) in enumerate(names):
        vm, idx, uv = best[i]
        m = low[k]
        piece = Mesh(m.v[vm], idx.astype(int), **{q: x[vm] for q, x in m.a.items()}, uv=uv * [1, SIZE / TALL])
        out[k] = joined([out[k], piece]) if k in out else piece
    return out


def bake(F, fine, cards, PARTS, OUT):
    import trimesh

    u = F.u
    low, look = {}, {}
    for k, m in fine.items():
        n = m.normals()
        weight = np.ones(len(m.v))
        if k == "skin":
            # keep the features of the face and the fingers
            head = m.a["w"][:, B["head"]] > 0.5
            weight = np.where(head & (m.a["p0"][:, 2] > F.at["head"][2] + 0.1 * u), 2.2, 1.0)
        low[k] = thin(m, KEEP[k][0], n, weight)
        look[k] = (m, n)
    # cloth has a thickness where it ends
    for k, deep, thick in (("top", 0.10 * u, 0.028 * u), ("bottom", 0.16 * u, 0.03 * u)):
        m = low[k]
        before = len(m.v)
        nn = m.a["n"]
        m.normals = lambda nn=nn: nn
        m.hem(deep, thick)
        del m.normals
        m.a["n"][before:] *= -1
        m.a["inside"] = (np.arange(len(m.v)) >= before).astype(float)
    flat = lay_flat(F, low)

    # arms swing, so they and the body don't darken each other: that would stay behind like a stain
    arm = {k: m.a["w"][:, [B[b + s] for b in ("arm", "fore", "hand", "fingers") for s in "LR"]].sum(1) if "w" in m.a else np.zeros(len(m.v)) for k, m in fine.items()}
    solid = ("skin", "top", "bottom", "shoe", "eye")
    from_ = np.cumsum([0] + [len(fine[k].v) for k in solid])
    faces = np.concatenate([fine[k].f + o for k, o in zip(solid, from_)])
    limb = np.concatenate([arm[k] for k in solid])[faces].mean(1) > 0.5
    arms, trunk = (trimesh.Trimesh(np.concatenate([fine[k].v for k in solid]), faces[pick], process=False) for pick in (limb, ~limb))
    for k, (m, n) in look.items():
        far = {"skin": 0.7, "eye": 0.25, "top": 0.9, "bottom": 0.9, "shoe": 0.5, "hair": 0.5}[k] * u
        step = np.arange(0, len(m.v), 1 if len(m.v) < 60000 else 3)
        w = np.clip(arm[k][step], 0, 1)
        s = np.zeros(len(step))
        for scene, share in ((arms, w), (trunk, 1 - w)):
            on = share > 0.01
            if on.any():
                s[on] += share[on] * shade_of(m.v[step][on], n[step][on], scene, far)
        if len(step) < len(m.v):
            d, i = cKDTree(m.v[step]).query(m.v, k=3, workers=-1)
            s = (s[i] / (d + 0.02)).sum(1) / (1 / (d + 0.02)).sum(1)
        m.a["shade"] = s
    print("  shaded", flush=True)

    colour = np.zeros((SIZE, SIZE, 4), np.float32)
    colour[..., :3] = 1 / ROOM
    relief = np.zeros((SIZE, SIZE, 3), np.float32) + [0, 0, 1]
    rough = np.full((SIZE, SIZE), 0.8, np.float32)
    done = np.zeros((SIZE, SIZE), bool)
    for k in flat:
        m = flat[k]
        tri, ba = _fill(m.a["uv"] * [1, TALL / SIZE], m.f, SIZE)
        yx = np.nonzero(tri >= 0)
        t, (b1, b2) = tri[yx], ba[yx].T.astype(float)
        f = m.f[t]
        mix = lambda a: a[f[:, 0]] * (1 - b1 - b2).reshape((-1,) + (1,) * (a.ndim - 1)) + a[f[:, 1]] * b1.reshape((-1,) + (1,) * (a.ndim - 1)) + a[f[:, 2]] * b2.reshape((-1,) + (1,) * (a.ndim - 1))
        N = unit(mix(m.a["n"]))
        P = mix(m.v)
        inside = mix(m.a["inside"]) if "inside" in m.a else np.zeros(len(P))
        # what the fine shape is like here: the nearest places on it that face the same way
        src, sn = look[k]
        reach = 0.35
        d, i = cKDTree(np.concatenate([src.v, sn * reach], 1)).query(np.concatenate([P, N * reach], 1), k=4, workers=-1)
        near = 1 / (d + 0.004) ** 2
        near /= near.sum(1, keepdims=True)
        take = lambda a: np.einsum("ij,ij...->i...", near, a[i])
        fineN = unit(take(sn))
        at_ = {"p0": take(src.a["p0"]), "w": take(src.a["w"]), "mask": take(src.a["mask"]), "p": P, "n": fineN}
        shade = take(src.a["shade"])
        # directions along the picture, for this triangle
        e1, e2 = m.v[m.f[:, 1]] - m.v[m.f[:, 0]], m.v[m.f[:, 2]] - m.v[m.f[:, 0]]
        q = m.a["uv"]
        d1, d2 = q[m.f[:, 1]] - q[m.f[:, 0]], q[m.f[:, 2]] - q[m.f[:, 0]]
        det = d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]
        det = np.where(np.abs(det) < 1e-14, 1e-14, det)
        Pu = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det[:, None]
        Pv = (e2 * d1[:, :1] - e1 * d2[:, :1]) / det[:, None]
        fn = unit(np.cross(e1, e2))
        area = (np.cross(Pu, Pv) * fn).sum(1)
        area = np.where(np.abs(area) < 1e-12, 1e-12, area)
        gu, gv = np.cross(Pv, fn) / area[:, None], np.cross(fn, Pu) / area[:, None]
        rgb, height, ro = surface(F, k, at_, shade)
        # the height's slope, from what it is a little way along: worked out in the picture, where neighbours are neighbours
        img = np.full((SIZE, SIZE), np.nan, np.float32)
        img[yx] = height

        def slope(axis):
            a, b = np.roll(img, -1, axis), np.roll(img, 1, axis)
            ga, gb = a - img, img - b
            g = np.where(np.isnan(ga), gb, np.where(np.isnan(gb), ga, (ga + gb) / 2))
            return np.nan_to_num(g)[yx]

        hu, hv = slope(1) * SIZE, slope(0) * TALL
        bumped = unit(fineN - np.clip(gu[t] * hu[:, None] + gv[t] * hv[:, None], -1.2, 1.2))
        bumped = np.where((inside > 0.01)[:, None], N, bumped)
        # as the graphics card will undo it (three.js: normalmap_pars_fragment)
        T, Bt = gu[t], gv[t]
        T = T - N * (T * N).sum(1, keepdims=True)
        Bt = Bt - N * (Bt * N).sum(1, keepdims=True)
        s = 1 / np.sqrt(np.maximum((T * T).sum(1), (Bt * Bt).sum(1)))[:, None]
        M = np.stack([T * s, Bt * s, N], 2)
        q = np.linalg.solve(M + np.eye(3) * 1e-9, bumped[..., None])[..., 0]
        q[:, 2] = np.maximum(q[:, 2], 0.15)
        relief[yx] = unit(q)
        if rgb.shape[1] == 3:
            rgb = np.concatenate([rgb, np.ones((len(rgb), 1))], 1)
        rgb[:, :3] *= np.where(inside > 0.01, 0.6, 1)[:, None]
        colour[yx] = np.concatenate([rgb[:, :3] / ROOM, rgb[:, 3:]], 1)
        rough[yx] = ro
        done |= tri >= 0
        print("  painted", k, len(P), flush=True)
    # spill over the edges, so that nothing of the background shows when it is drawn small
    i = distance_transform_edt(~done, return_distances=False, return_indices=True)
    colour, relief, rough = colour[i[0], i[1]], relief[i[0], i[1]], rough[i[0], i[1]]

    # the locks of hair
    strip = lambda a: np.concatenate([a, np.zeros((LOCKS,) + a.shape[1:], a.dtype)])
    colour, relief, rough = strip(colour), strip(relief), strip(rough)
    h, y0 = LOCKS, SIZE
    tone, high, cover = lock_pictures(SIZE, h)
    colour[y0:, :, :3] = (tone / ROOM)[..., None]
    colour[y0:, :, 3] = cover
    soft = gaussian_filter(high, (1.2, 2.5))
    dv = np.gradient(soft, axis=0) * 3.2
    relief[y0:] = unit(np.stack([np.zeros_like(dv), -dv, np.ones_like(dv)], 2))
    rough[y0:] = 0.36 + 0.2 * (1 - high)

    # ---- all of it, as one mesh
    v, n, uv, w, f, part, tint, o = [], [], [], [], [], [], [], 0
    for k, m in flat.items():
        v.append(m.v), n.append(m.a["n"]), uv.append(m.a["uv"]), w.append(m.a["w"]), f.append(m.f + o)
        part.append(np.full(len(m.v), PARTS.index(k))), tint.append(np.ones(len(m.v)))
        o += len(m.v)
    cuv = np.stack([cards["uv"][:, 0], (y0 + cards["uv"][:, 1] * h) / TALL], 1)
    v.append(cards["v"]), n.append(cards["n"]), uv.append(cuv), w.append(cards["w"]), f.append(cards["f"] + o)
    part.append(np.full(len(cards["v"]), PARTS.index("hair"))), tint.append(cards["tone"])
    v, n, uv, w, f, part, tint = (np.concatenate(x) for x in (v, n, uv, w, f, part, tint))
    write(F, OUT, v, n, uv, w, f, part, tint, PARTS)

    def srgb(x):
        x = np.clip(x, 0, 1)
        return np.where(x < 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055)

    def save(a, kind, mode, **o):
        img = Image.fromarray(np.round(np.clip(a, 0, 1) * 255).astype(np.uint8), mode)
        img.resize((SENT[kind], SENT[kind] * TALL // SIZE), Image.LANCZOS).save(f"{OUT}/{F.name}-{kind}.webp", method=6, **o)

    save(np.concatenate([srgb(colour[..., :3]), colour[..., 3:]], 2), "colour", "RGBA", quality=84, alpha_quality=80, exact=True)
    save(relief * 0.5 + 0.5, "relief", "RGB", quality=82)
    save(np.repeat(rough[..., None], 3, 2), "rough", "RGB", quality=75)


def write(F, OUT, v, n, uv, w, f, part, tint, PARTS):
    top = np.argsort(-w, 1)[:, :4]
    ww = np.take_along_axis(w, top, 1)
    ww = np.round(ww / ww.sum(1, keepdims=True) * 255).astype(int)
    ww[:, 0] += 255 - ww.sum(1)
    idx = f.astype(np.uint32).ravel()
    origin = np.array([0, F.new_at["footL"][1] - (F.at["footL"][1] - F.floor), F.new_at["footL"][2] + 0.35 * F.u])
    v = (v - origin) / F.tall
    scale = 1.2
    pad = lambda a, x: np.concatenate([a, np.full((len(a), 1), x)], 1)
    arrays = {
        "index": idx.astype("<u2"),
        "position": np.round(v / scale * 32767).astype("<i2"),
        "normal": np.round(n * 32767).astype("<i2"),
        "uv": np.round(np.clip(uv, 0, 1) * 65535).astype("<u2"),
        "skinIndex": np.where(ww > 0, top, 0).astype("u1"),
        "skinWeight": ww.astype("u1"),
        "part": part.astype("u1"),
        "shade": np.round(tint * 200).astype("u1"),
    }
    joints = {k: ((p - origin) / F.tall).round(5).tolist() for k, p in F.new_at.items()}
    joints["eye"] = ((F.eye - origin) / F.tall).round(5).tolist()
    at, chunks, size = {}, [], 0
    for k, a in arrays.items():
        b = a.tobytes()
        b += b"\0" * (-len(b) % 4)
        at[k] = [size, a.size]
        chunks.append(b)
        size += len(b)
    head = json.dumps({"bones": BONES, "parents": [-1 if b == "hips" else B[parent_of(b)] for b in BONES], "joints": joints, "parts": PARTS, "scale": scale, "room": ROOM, "arrays": at}, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    with open(f"{OUT}/{F.name}.bin", "wb") as o:
        o.write(len(head).to_bytes(4, "little") + head + b"".join(chunks))
    print(F.name, len(v), "vertices", len(f), "triangles", size // 1024, "KB", {PARTS[i]: int((part[f[:, 0]] == i).sum()) for i in range(len(PARTS))}, flush=True)
