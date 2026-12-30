"""What skin, cloth, shoes, hair and eyes look like close up: colour (as a share of the part's own), height in cm, and roughness, at any place on them."""
import numpy as np
from shapes import *

PAINT = {}


def paints(k):
    def add(f):
        PAINT[k] = f
        return f

    return add


def surface(F, k, at, shade):
    rgb, high, rough = PAINT[k](F, at)
    # light reaches less into folds and hollows; what little does is warmer on skin
    warm = np.array([0.62, 0.85, 0.92]) if k == "skin" else np.array([1.0, 1.0, 1.0])
    strength = {"skin": 0.62, "eye": 0.9, "top": 0.62, "bottom": 0.62, "shoe": 0.7, "hair": 0.7}[k]
    dark = np.clip((1 - shade) * strength, 0, 0.9)[:, None] * warm
    out = rgb.copy()
    out[:, :3] = rgb[:, :3] * (1 - dark)
    return out, high, np.clip(rough, 0.04, 1)


def lerp(a, b, t):
    t = np.asarray(t)[:, None]
    return a * (1 - t) + np.asarray(b) * t


@paints("skin")
def skin(F, at):
    p, w, (lips, nails, lids, ears, within) = at["p0"], at["w"], at["mask"].T
    u, eye = F.u, F.eye
    x, y, z = np.abs(p[:, 0]) / u, p[:, 1], p[:, 2]
    n = len(p)
    rgb = np.ones((n, 3))
    # uneven like all skin: blotches, then freckles too small to see one by one
    m = noise(p, 1.6, 1, 3)
    fine = noise(p, 0.16, 5, 2)
    rgb *= 1 + 0.035 * m[:, None] * [0.6, 1, 1.1] + 0.022 * fine[:, None]
    head = w[:, B["head"]] > 0.5
    front = head & (z > F.at["head"][2])
    blush = np.zeros(n)
    dy = (y - eye[1]) / u
    # cheeks, the tip and wings of the nose, chin, ears, and wherever blood is near: knuckles, fingertips, elbows
    blush += 0.50 * np.exp(-(((x - 0.40) / 0.20) ** 2 + ((dy + 0.38) / 0.17) ** 2)) * front
    blush += 0.55 * np.exp(-((x / 0.17) ** 2 + ((dy + 0.42) / 0.12) ** 2)) * front
    blush += 0.25 * np.exp(-((x / 0.20) ** 2 + ((dy + 1.13) / 0.12) ** 2)) * front
    blush += 0.45 * np.clip(ears * 1.4, 0, 1)
    hand = w[:, [B["handL"], B["handR"], B["fingersL"], B["fingersR"]]].sum(1)
    finger = w[:, [B["fingersL"], B["fingersR"]]].sum(1)
    blush += 0.22 * hand + 0.30 * finger * (0.6 + 0.4 * noise(p, 0.7, 9))
    along = F.along_arm(p, w)
    blush += 0.25 * bump(along, 1.0, 0.07)
    blush = np.clip(blush * (1 + 0.35 * m), 0, 1)
    rgb *= 1 - blush[:, None] * [-0.02, 0.17, 0.17]
    # thinner, cooler skin under the eyes and round the lids
    ex = (p[:, 0] * np.sign(p[:, 0]) - eye[0]) / u
    ez = (z - eye[2]) / u
    under = np.exp(-((ex / 0.17) ** 2 + ((dy + 0.13) / 0.065) ** 2)) * front
    rgb *= 1 - under[:, None] * [0.10, 0.15, 0.12] * (0.7 if F.child else 1)
    over = np.exp(-((ex / 0.19) ** 2 + ((dy - 0.10) / 0.06) ** 2)) * front
    rgb *= 1 - over[:, None] * [0.08, 0.14, 0.14]
    # the edge of the lids, where the lashes grow
    r = np.linalg.norm(np.stack([p[:, 0] * np.sign(p[:, 0]), y, z], 1) - F.eye_at, axis=1) / F.eye_r
    rim = smoothstep(1.13, 1.03, r) * front
    upper = smoothstep(-0.02, 0.02, dy)
    rgb = lerp(rgb, [0.30, 0.22, 0.20], rim * (0.30 + (0.35 if F.man else 0.55) * upper))
    # lips: a soft line, lighter in the middle
    lip = smoothstep(0.30, 0.62, lips)
    tone = np.array([0.84, 0.50, 0.54] if not F.man else [0.80, 0.60, 0.60])
    tone = 1 - (1 - tone) * (0.7 if F.child else 1)
    creases = noise(np.stack([p[:, 0], y * 0.15, z * 0.15], 1), 0.09, 3, 2)
    rgb = rgb * (1 - lip[:, None]) + lip[:, None] * tone * (1 + 0.06 * creases[:, None])
    # dark between them
    rgb = lerp(rgb, [0.20, 0.10, 0.10], smoothstep(0.12, 0.6, within))
    high = 0.0035 * fine + 0.004 * creases * lip
    # eyebrows, hair by hair
    t = (x - (eye[0] / u - 0.175)) / 0.45
    lift = (0.245 if F.man else 0.275) + (0.045 if F.man else 0.07) * np.sin(np.pi * np.clip(t * 0.82 + 0.06, 0, 1)) - 0.03 * t**2
    half = (0.040 if F.man else 0.027) * (0.75 if F.child else 1) * np.interp(t, [-0.03, 0.08, 0.35, 0.7, 1.0], [0.7, 1.0, 1.05, 0.75, 0.15])
    d = (dy - lift) / half
    lean = np.stack([p[:, 0] * np.sign(p[:, 0]) * 0.22 - (y * 0.12) , y * 1.0 - x * u * 0.35, z * 0.05], 1)
    hairs = noise(lean, 0.055, 7, 2)
    brow = smoothstep(1.45, 0.75, np.abs(d) + 0.55 * hairs) * smoothstep(-0.06, 0.10, t) * smoothstep(1.05, 0.86, t) * front
    brow = np.clip(brow * (1.7 if F.man else 1.45), 0, 0.95 if F.man else 0.86)
    if F.child:
        brow *= 0.75
    rgb = lerp(rgb, [0.16, 0.135, 0.12], brow)
    high += 0.012 * brow * hairs
    # his beard, shaved this morning
    if F.man and not F.child:
        low = smoothstep(-0.52, -0.78, dy + 0.55 * np.maximum(0, x - 0.52)) * smoothstep(-2.0, -1.45, dy) * smoothstep(F.at["head"][2] + 0.0 * u, F.at["head"][2] + 0.35 * u, z) * w[:, B["head"]]
        lipless = 1 - lip
        dots = noise(p, 0.07, 13)
        shadow = low * lipless * (0.55 + 0.45 * smoothstep(-0.2, 0.6, dots))
        rgb *= 1 - shadow[:, None] * [0.27, 0.23, 0.19]
        high += 0.003 * shadow * dots
    # nails, and the lines across the knuckles and palms
    nail = smoothstep(0.35, 0.65, nails) * finger
    rgb = lerp(rgb, [1.12, 0.98, 0.96], nail)
    lines = np.abs(noise(p * [1, 1, 1], 0.55, 21, 2))
    high += 0.010 * smoothstep(0.0, 0.10, lines) * hand * (1 - nail) + 0.006 * noise(p, 0.10, 23) * hand
    rough = 0.56 + 0.04 * fine
    # skin shines a little on the forehead, the nose and the cheekbones; lips and nails more
    rough -= 0.10 * np.exp(-((x / 0.35) ** 2 + ((dy - 0.55) / 0.3) ** 2)) * front + 0.12 * np.exp(-((x / 0.09) ** 2 + ((dy + 0.25) / 0.25) ** 2)) * front
    rough = rough * (1 - lip) + 0.40 * lip
    rough = rough * (1 - nail) + 0.30 * nail
    return rgb, high, rough + 0.2 * brow


def seam(d, wide=0.10, deep=0.05):
    """The groove where two pieces of cloth are sewn together, d cm from the line."""
    return -deep * np.exp(-((d / wide) ** 2))


def stitches(d, s, off, every=0.34, wide=0.045):
    """A line of stitches `off` cm from a line, d away from it and s along it: 1 on the thread."""
    return smoothstep(wide * 1.7, wide * 0.6, np.abs(d - off)) * smoothstep(0.30, 0.16, np.abs((s / every) % 1 - 0.5) * 1.0 - 0.18)


def pucker(d, s, reach=0.7):
    """Cloth gathers a little along a seam."""
    return 0.022 * np.sin(s * 5.1 + 1.7 * np.sin(s * 1.3)) * np.exp(-np.abs(d) / reach)


@paints("top")
def tshirt(F, at):
    p, w, u = at["p0"], at["w"], F.u
    n = len(p)
    arm = F.along_arm(p, w)
    # jersey: tiny ribs, and yarn that is never quite one colour
    yarn = noise(p * [1, 0.35, 1], 0.09, 31, 2)
    patch = noise(p, 4.0, 33, 3)
    tone = 1 + 0.045 * yarn + 0.03 * patch
    high = 0.004 * yarn
    reach = np.linalg.norm(F.at["foreL"] - F.at["armL"])
    # round, for lengths along a seam
    ang = np.arctan2(p[:, 0], p[:, 2] - F.at["spine"][2])
    s = ang * 1.5 * u
    # the hem and the sleeve ends: turned up and sewn twice
    up = np.where(arm >= 0, (F.sleeve - arm) * reach, p[:, 1] - F.hem)
    along = np.where(arm >= 0, np.arctan2(p[:, 2] - F.at["armL"][2], p[:, 1] - np.interp(np.abs(p[:, 0]), [F.at["armL"][0], F.at["foreL"][0]], [F.at["armL"][1], F.at["foreL"][1]])) * 0.6 * u, s)
    deep = 0.19 * u
    high += 0.035 * smoothstep(deep + 0.10, deep - 0.05, up) + pucker(up - deep, along)
    for off in (deep - 0.10, deep - 0.38):
        st = stitches(up, along, off, 0.30)
        high += seam(up - off, 0.06, 0.018) + 0.016 * st
        tone *= 1 + 0.05 * st - 0.10 * bump(up, off, 0.07)
    tone *= 1 - 0.18 * bump(up, deep + 0.05, 0.07)
    # the ribbed band round the neck
    g = F.neckline(p) * 0.80 * u
    band = 0.155 * u
    on = smoothstep(band + 0.05, band - 0.05, g)
    round_ = np.arctan2(p[:, 0], p[:, 2] - F.at["neck"][2])
    ribs = np.cos(round_ * 150)
    high += on * (0.05 + 0.014 * ribs) + seam(g - band, 0.09, 0.05) + pucker(g - band, round_ * u)
    tone *= 1 + on * (0.05 * ribs - 0.02)
    tone *= 1 - 0.22 * bump(g, band, 0.08)
    # where the sleeves are set in, along the shoulders, and down the sides
    for sgn, side in ((1, "L"), (-1, "R")):
        a = F.at["arm" + side]
        way = unit(unit(F.at["fore" + side] - a) + np.array([sgn * 0.9, 0.1, 0]))
        d = (p - a) @ way - 0.02 * u
        near = (np.linalg.norm(p - a, axis=1) < 1.35 * u) & (p[:, 0] * sgn > a[0] * sgn - 0.7 * u) & (p[:, 1] > a[1] - 0.95 * u)
        high += np.where(near, seam(d, 0.11, 0.06) + pucker(d, p[:, 1]), 0)
        tone *= 1 - np.where(near, 0.20 * bump(d, 0, 0.09), 0)
        zs = p[:, 2] - a[2] + 0.10 * u
        top = (np.abs(p[:, 0]) < abs(a[0])) & (np.abs(p[:, 0]) > 0.4 * u) & (p[:, 1] > a[1])
        if sgn > 0:
            high += np.where(top, seam(zs, 0.10, 0.04), 0)
            tone *= 1 - np.where(top, 0.14 * bump(zs, 0, 0.08), 0)
    side_ = (p[:, 2] - F.at["spine"][2]) - 0.05 * u
    body = (arm < 0) & (np.abs(p[:, 0]) > 0.7 * u)
    high += np.where(body, seam(side_, 0.10, 0.04) + pucker(side_, p[:, 1]), 0)
    tone *= 1 - np.where(body, 0.12 * bump(side_, 0, 0.08), 0)
    return np.repeat(tone[:, None], 3, 1), high, 0.90 + 0.05 * yarn


@paints("bottom")
def jeans(F, at):
    p, w, u = at["p0"], at["w"], F.u
    hip, knee, ankle = F.at["thighL"][1], F.at["shinL"][1], F.at["footL"][1]
    y = p[:, 1]
    ax = F.leg_axis(p)
    sgn = np.where(p[:, 0] >= 0, 1.0, -1.0)
    dx, dz = (p[:, 0] - ax[:, 0]) * sgn, p[:, 2] - ax[:, 2]
    # round the leg: 0 at the outside, a quarter turn at the front
    ang = np.arctan2(dz, dx)
    r = 0.72 * u
    # denim: a slanting weave of light and dark threads
    d = np.stack([ang * r, y * 0.22 + ang * r * 0.22, dz * 0], 1)
    twill = noise(np.stack([ang * r * 1.0 + y * 0.6, (y - ang * r) * 0.10, p[:, 0] * 0.02], 1), 0.085, 41, 2)
    slub = noise(p * [1, 0.12, 1], 0.22, 43, 2)
    patch = noise(p, 3.2, 45, 3)
    tone = 1 + 0.10 * twill + 0.06 * slub + 0.05 * patch
    high = 0.006 * twill
    # worn paler where it rubs: the thighs, the knees, the seat
    front, back = smoothstep(0.1, 0.9, np.sin(ang)), smoothstep(0.1, 0.9, -np.sin(ang))
    pale = 0.55 * front * smoothstep(knee - 0.2 * u, knee + 1.4 * u, y) * smoothstep(hip + 0.3 * u, hip - 1.0 * u, y) + 0.45 * front * bump(y, knee + 0.1 * u, 0.8 * u) + 0.4 * back * bump(y, hip - 0.1 * u, 1.0 * u) + 0.15 * front * smoothstep(ankle, knee, y)
    pale *= 1 + 0.3 * patch + 0.35 * twill
    # whiskers: creases worn in at the top of the legs
    slant = (y - (hip - 0.35 * u)) - 0.30 * dx
    whisk = sum(bump(slant, -k * 0.42 * u + 0.10 * u, 0.09 * u) for k in range(4)) * front * smoothstep(1.1 * u, 0.1 * u, np.abs(dx + 0.2 * u))
    tone *= 1 + 0.42 * pale + 0.14 * whisk
    thread = np.zeros(len(p))
    # seams down the outside and inside of each leg
    for line, sewn in ((0.0, True), (np.pi, False)):
        a = (ang - line + np.pi) % (2 * np.pi) - np.pi
        q = a * r
        legs = smoothstep(hip + (1.4 if sewn else -0.55) * u, hip + (1.2 if sewn else -0.8) * u, y)
        high += legs * (0.05 * smoothstep(0.55, 0.45, q) * smoothstep(-0.12, 0.0, q) + pucker(q, y, 0.9) * 1.3)
        # rubbed paler along the ridges
        tone *= 1 + legs * (0.16 * bump(q, 0.15, 0.22) * (1 + 0.8 * np.sin(y * 6.0)) - 0.20 * bump(q, -0.08, 0.07))
        if not sewn:
            thread = np.maximum(thread, legs * stitches(q, y, 0.42))
    # the hems, turned up and sewn, with their rope-like twist
    up = y - (ankle - 0.10 * u)
    deep = 0.17 * u
    s = ang * r
    high += 0.05 * smoothstep(deep + 0.08, deep - 0.05, up) + 0.03 * np.sin((s + up) * 5) * smoothstep(deep, 0, up)
    tone *= 1 + 0.22 * smoothstep(deep * 0.9, 0, up) * (0.5 + 0.5 * np.sin((s + up * 1.2) * 5)) - 0.18 * bump(up, deep + 0.05, 0.08)
    thread = np.maximum(thread, stitches(up, s, deep - 0.15))
    # the middle seam, the fly, and the pockets
    cx = p[:, 0]
    mid = (np.abs(cx) < 0.25 * u) & (y > hip - 0.75 * u)
    high += np.where(mid, seam(cx, 0.09, 0.06) + pucker(cx, y), 0)
    tone *= 1 - np.where(mid, 0.22 * bump(cx, 0, 0.08), 0)
    ahead = p[:, 2] > F.at["thighL"][2]
    thread = np.maximum(thread, np.where(mid & ~ahead, np.maximum(stitches(cx, y, 0.18), stitches(cx, y, 0.42)), 0))
    fly = np.where((y > hip + 0.0 * u), 0.36 * u, 0.36 * u * np.sqrt(np.clip(1 - ((hip - y) / (0.42 * u)) ** 2, 0, 1)))
    fl = ahead & (y > hip - 0.42 * u) & (cx > 0)
    for o in (0, 0.25):
        thread = np.maximum(thread, np.where(fl, stitches(cx - fly, y, -o), 0))
    # front pockets: a curved opening from the waist to the side seam
    px, py = (np.abs(p[:, 0]) - 1.62 * u) / (0.85 * u), (y - (hip + 1.05 * u)) / (0.95 * u)
    pr = (np.hypot(px, py) - 1) * 0.9 * u
    pk = ahead & (y > hip - 0.2 * u) & (dx > -0.2 * u)
    high += np.where(pk, 0.05 * smoothstep(-0.05, 0.06, pr), 0)
    tone *= 1 - np.where(pk, 0.28 * bump(pr, -0.06, 0.09), 0)
    for o in (0.18, 0.45):
        thread = np.maximum(thread, np.where(pk, stitches(pr, np.arctan2(py, px) * 0.9 * u, o), 0))
    # back pockets: a patch with a pointed end
    qx, qy = np.abs(p[:, 0]) - 0.82 * u, y - (hip + 0.10 * u)
    half, tall = 0.52 * u, 0.60 * u
    edge = np.maximum(np.maximum(np.abs(qx) - half * (1 + 0.10 * qy / tall), qy - tall), -(qy + tall - 0.16 * u * np.abs(qx) / half))
    bk = ~ahead
    high += np.where(bk, 0.07 * smoothstep(0.05, -0.05, edge), 0)
    tone *= 1 + np.where(bk, 0.10 * bump(edge, -0.1, 0.15) - 0.25 * bump(edge, 0.07, 0.08), 0)
    for o in (-0.15, -0.42):
        thread = np.maximum(thread, np.where(bk, stitches(edge, qx + qy, o), 0))
    # the yoke above them
    yk = (y - (hip + 0.88 * u)) + 0.22 * (np.abs(p[:, 0]))
    high += np.where(bk, seam(yk, 0.1, 0.05), 0)
    thread = np.maximum(thread, np.where(bk, np.maximum(stitches(yk, p[:, 0], 0.18), stitches(yk, p[:, 0], 0.42)), 0))
    high += 0.014 * thread
    rgb = np.repeat(tone[:, None], 3, 1)
    rgb = lerp(rgb, [1.6, 1.38, 1.05], thread * 0.75)
    return rgb, high, 0.86 + 0.05 * twill


@paints("shoe")
def shoe(F, at):
    k, a, kind = at["mask"][:, 0], at["mask"][:, 1], at["mask"][:, 2]
    p, u = at["p0"], F.u
    n = len(p)
    sole, lace = (kind > 0.5) & (kind < 1.5), kind > 1.5
    grain = noise(p, 0.10, 51, 2)
    rgb = np.ones((n, 3)) * np.array([0.93, 0.92, 0.90]) * (1 + 0.02 * grain[:, None])
    high = 0.004 * grain
    rough = 0.55 + 0.05 * grain
    # panels: a toe cap, the lace stays, a tab at the heel, each with its stitching
    thread = np.zeros(n)
    long = 2.65 * u
    toe = (k - (0.79 - 0.10 * a**2)) * long
    stay = (a - np.interp(k, [0.30, 0.42, 0.66, 0.72], [0.62, 0.42, 0.40, 0.0])) * 0.62 * u
    in_stay = (k > 0.30) & (k < 0.70)
    heel = (k - (0.13 + 0.10 * a)) * long
    for d, where, lift in ((toe, np.ones(n, bool), -0.05), (stay, in_stay, 0.05), (-heel, k < 0.45, 0.05)):
        on = where & ~sole & ~lace
        high += np.where(on, lift * smoothstep(-0.05, 0.05, d), 0)
        thread = np.maximum(thread, np.where(on, stitches(d, p[:, 1] + p[:, 0], 0.16 * np.sign(lift), 0.24, 0.035), 0))
        rgb *= (1 - np.where(on, 0.30 * bump(d, -0.03 * np.sign(lift), 0.06), 0))[:, None]
    tab = ~sole & ~lace & (heel < 0)
    rgb = np.where(tab[:, None], rgb * [0.52, 0.56, 0.60], rgb)
    # the tongue between the stays is cloth
    tongue = in_stay & (stay < -0.05) & ~sole & ~lace
    rgb = np.where(tongue[:, None], rgb * 0.86, rgb)
    rough = np.where(tongue, 0.9, rough)
    rgb = lerp(rgb, [0.80, 0.80, 0.80], thread * 0.6)
    high += 0.01 * thread
    # small holes over the toes
    hx, hz = p[:, 0] / 0.42, p[:, 2] / 0.42
    hole = smoothstep(0.20, 0.12, np.hypot(hx - np.round(hx), hz - np.round(hz))) * (~sole & ~lace & (toe > 0.35) & (k < 0.93) & (a < 0.55))
    rgb *= (1 - 0.6 * hole)[:, None]
    high -= 0.03 * hole
    # the sole: a line round it, a textured strip at the toe, a little scuffed
    h = p[:, 1] - F.floor
    ridge = np.sin(p[:, 0] * 14 + p[:, 2] * 14) * smoothstep(0.80, 0.86, k)
    groove = bump(h, 0.15 * u, 0.06)
    rgb = np.where(sole[:, None], np.array([0.98, 0.97, 0.94]) * (1 - 0.35 * groove - 0.10 * smoothstep(0.05 * u, 0, h) * (1 + noise(p, 0.8, 55, 2)))[:, None], rgb)
    high = np.where(sole, -0.05 * groove + 0.02 * ridge, high)
    rough = np.where(sole, 0.62, rough)
    weave = np.sin(k * 260)
    rgb = np.where(lace[:, None], np.array([1.05, 1.04, 1.02]) * (1 + 0.05 * weave)[:, None], rgb)
    high = np.where(lace, 0.0, high)
    rough = np.where(lace, 0.92, rough)
    return rgb, high, rough


@paints("hair")
def cap(F, at):
    p, u = at["p0"], F.u
    d, up = at["mask"][:, 0], at["mask"][:, 1]
    # strands running from the parting, or out from the crown
    if F.long:
        part = 0.22 * u
        s = p[:, 2] * 1.0 + 0.25 * p[:, 1]
        q = np.stack([s, np.abs(p[:, 0] - part) * 0.06, p[:, 1] * 0.04], 1)
    else:
        c = np.array([0.1 * u, 0, F.at["head"][2] - 0.45 * u])
        a = np.arctan2(p[:, 0] - c[0], p[:, 2] - c[2])
        q = np.stack([np.cos(a) * 0.9 * u, np.sin(a) * 0.9 * u, np.hypot(p[:, 0] - c[0], p[:, 2] - c[2]) * 0.10 + p[:, 1] * 0.08], 1)
    s1, s2 = noise(q, 0.10, 61, 2), noise(q, 0.45, 63, 2)
    tone = 0.80 + 0.16 * s1 + 0.10 * s2
    if F.long:
        line = bump(p[:, 0] - 0.22 * u, 0, 0.055 * u) * smoothstep(-0.6 * u, 0.2 * u, p[:, 2] - F.at["head"][2])
        tone *= 1 - 0.35 * line
    # it thins out at the hairline instead of ending in a line
    cover = smoothstep(-0.15, 0.9, d + 0.55 * s1 + 0.25 * s2)
    rgb = np.concatenate([np.repeat(tone[:, None], 3, 1), np.clip(cover, 0, 1)[:, None]], 1)
    return rgb, 0.02 * s1 + 0.03 * s2, 0.52 - 0.08 * s1


@paints("eye")
def eye(F, at):
    x, y, a, sgn = at["mask"].T
    r = np.hypot(x, y)
    th = np.arctan2(y, x)
    n = len(r)
    iris, pupil = 0.455, 0.165
    q = np.stack([np.cos(th) * 3, np.sin(th) * 3, r * 1.2], 1)
    fibre = noise(q, 0.16, 71, 2)
    # the white: not white, pinker at the corners, with a few veins
    veins = smoothstep(0.10, 0.0, np.abs(noise(np.stack([x * 2, y * 9, r], 1), 1.0, 75, 2))) * smoothstep(0.55, 1.0, r)
    white = np.array([0.70, 0.68, 0.66]) * (1 - veins[:, None] * [0.03, 0.16, 0.16]) * (1 - smoothstep(0.65, 1, r)[:, None] * [0.05, 0.16, 0.18])
    ring = r / iris
    brown = lerp(np.tile([0.085, 0.040, 0.020], (n, 1)), [0.17, 0.080, 0.034], smoothstep(0.75, 0.42, ring) * (0.6 + 0.4 * fibre))
    brown = brown * (1 + 0.42 * fibre[:, None])
    brown *= (1 - 0.72 * smoothstep(0.80, 1.0, ring))[:, None]
    rgb = lerp(white, brown, smoothstep(iris + 0.022, iris - 0.022, r))
    rgb = lerp(rgb, [0.006, 0.005, 0.005], smoothstep(pupil + 0.014, pupil - 0.014, r))
    # shaded by the upper lid
    rgb = rgb * (1 - 0.45 * smoothstep(0.10, 0.50, y))[:, None]
    return rgb, np.zeros(n), np.full(n, 0.10)
