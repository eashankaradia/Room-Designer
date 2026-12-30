import type { AreaOutline, AreaPoint, FurniturePlacement, RoomShape } from "../types";
import { distToSegment, isValidOutline, moveWall, pointInPolygon, setDrawnLength, setWallLength, signedArea2, type Pt } from "./shape";

/**
 * Outlines of garden areas (patios, lawns, beds, paths, ponds). An area is a
 * piece like any other; `params.outline` gives it a shape of its own, in the
 * piece's frame (cm, centred on it, before it is turned). Without one it is the
 * rectangle or oval it always was.
 *
 * An outline's sides can be straight or bowed into an arc, or the whole of it
 * can run smoothly through its points. With `pathCm` its points are the middle
 * of a path that wide instead of a closed edge.
 *
 * Everything drawn, measured or stood on comes from `areaPolygon`, so the plan,
 * the 3D surface and the ground height always agree.
 */

type Area = Pick<FurniturePlacement, "xCm" | "zCm" | "widthCm" | "depthCm" | "rotationDeg" | "params">;

const r1 = (n: number) => Math.round(n * 10) / 10;
/** Outline coordinates keep hundredths: snapped corners of turned areas still meet to within a hair. */
const r2 = (n: number) => Math.round(n * 100) / 100;

export const MIN_SIDE_CM = 5;
export const PATH_LIMITS = { min: 20, max: 1000 } as const;

export const outlineOf = (p: Pick<Area, "params">): AreaOutline | null => {
  const o = p.params.outline;
  return o && o.points.length >= (o.pathCm ? 2 : 3) && p.params.area !== "steppingStones" ? o : null;
};

/** Number of sides: a closed edge has as many as corners, a path one fewer. */
export const sideCount = (o: AreaOutline) => (o.pathCm ? o.points.length - 1 : o.points.length);

const boundsOf = (pts: Pt[]) => {
  const xs = pts.map((p) => p.x);
  const zs = pts.map((p) => p.z);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
};

/* ------------------------------- Drawing it out ------------------------------- */

/** Points along the arc from a to b whose middle stands `bow` cm out to the left of a -> b (outwards, on a clockwise outline), without b. */
function arc(a: Pt, b: Pt, bow: number): Pt[] {
  const c = Math.hypot(b.x - a.x, b.z - a.z);
  if (Math.abs(bow) < 0.05 || c < 0.05) return [a];
  const s = Math.abs(bow);
  const R = (c * c) / (8 * s) + s / 2;
  const half = 2 * Math.atan2(2 * s, c); // half the angle the arc covers
  const n = Math.max(4, Math.min(48, Math.ceil(half / (Math.PI / 36))));
  // out from the side: the left of a -> b, with z pointing down the plan
  const out = { x: ((b.z - a.z) / c) * Math.sign(bow), z: (-(b.x - a.x) / c) * Math.sign(bow) };
  const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  const o = { x: mid.x + out.x * (s - R), z: mid.z + out.z * (s - R) };
  const along = { x: (b.x - a.x) / c, z: (b.z - a.z) / c };
  return Array.from({ length: n }, (_, i) => {
    if (!i) return a;
    const t = -half + (2 * half * i) / n;
    return { x: o.x + along.x * R * Math.sin(t) + out.x * R * Math.cos(t), z: o.z + along.z * R * Math.sin(t) + out.z * R * Math.cos(t) };
  });
}

/** A smooth line through points (centripetal Catmull-Rom, which never loops back between them). */
function smooth(pts: Pt[], closed: boolean): Pt[] {
  const n = pts.length;
  if (n < 3) return pts;
  const at = (i: number): Pt => {
    if (closed) return pts[((i % n) + n) % n];
    if (i < 0) return { x: 2 * pts[0].x - pts[1].x, z: 2 * pts[0].z - pts[1].z };
    if (i >= n) return { x: 2 * pts[n - 1].x - pts[n - 2].x, z: 2 * pts[n - 1].z - pts[n - 2].z };
    return pts[i];
  };
  const out: Pt[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const gap = (a: Pt, b: Pt) => Math.max(1e-3, Math.sqrt(Math.hypot(b.x - a.x, b.z - a.z)));
    const t1 = gap(p0, p1);
    const t2 = t1 + gap(p1, p2);
    const t3 = t2 + gap(p2, p3);
    const mix = (a: Pt, b: Pt, ta: number, tb: number, t: number): Pt => ({ x: (a.x * (tb - t) + b.x * (t - ta)) / (tb - ta), z: (a.z * (tb - t) + b.z * (t - ta)) / (tb - ta) });
    const steps = Math.max(4, Math.min(24, Math.ceil(Math.hypot(p2.x - p1.x, p2.z - p1.z) / 15)));
    for (let k = 0; k < steps; k++) {
      if (!k) {
        out.push(p1);
        continue;
      }
      const t = t1 + ((t2 - t1) * k) / steps;
      const a1 = mix(p0, p1, 0, t1, t);
      const a2 = mix(p1, p2, t1, t2, t);
      const a3 = mix(p2, p3, t2, t3, t);
      out.push(mix(mix(a1, a2, 0, t2, t), mix(a2, a3, t1, t3, t), t1, t2, t));
    }
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}

/** The line the points make: the closed edge, or the middle of a path. */
export function outlineLine(o: AreaOutline): Pt[] {
  const pts = o.points.map((p) => ({ x: p.xCm, z: p.zCm }));
  if (o.smooth) return smooth(pts, !o.pathCm);
  const out: Pt[] = [];
  for (let i = 0; i < sideCount(o); i++) out.push(...arc(pts[i], pts[(i + 1) % pts.length], o.points[i].bowCm ?? 0));
  if (o.pathCm) out.push(pts[pts.length - 1]);
  return out;
}

/** The edge of a path `w` wide along a line: both sides, square at the ends, mitred at the bends. */
function pathEdge(line: Pt[], w: number): Pt[] {
  const pts = line.filter((p, i) => !i || Math.hypot(p.x - line[i - 1].x, p.z - line[i - 1].z) > 0.05);
  if (pts.length < 2) return pts;
  const half = w / 2;
  const side = (sign: number) =>
    pts.flatMap((p, i) => {
      const unit = (a: Pt, b: Pt) => {
        const l = Math.hypot(b.x - a.x, b.z - a.z);
        return { x: (b.x - a.x) / l, z: (b.z - a.z) / l };
      };
      const before = unit(pts[Math.max(0, i - 1)], pts[Math.max(1, i)]);
      const after = unit(pts[Math.min(pts.length - 2, i)], pts[Math.min(pts.length - 1, i + 1)]);
      const n = { x: before.z + after.z, z: -(before.x + after.x) };
      const l = Math.hypot(n.x, n.z);
      // doubling straight back: no mitre to speak of
      if (l < 0.2) return [{ x: p.x + before.z * half * sign, z: p.z - before.x * half * sign }];
      const k = (half * sign * 2) / (l * l);
      const q = { x: p.x + n.x * k, z: p.z + n.z * k };
      return [q];
    })
      // round the inside of a tight bend, points cross over the line's own width: leave those out
      .filter((q) => {
        for (let i = 1; i < pts.length; i++) if (distToSegment(q, pts[i - 1], pts[i]) < half - 0.1) return false;
        return true;
      });
  return [...side(1), ...side(-1).reverse()];
}

/** An outline drawn out as a many-sided shape in its own coordinates, clockwise. */
export function outlinePolygon(o: AreaOutline): Pt[] {
  const line = outlineLine(o);
  const pts = o.pathCm ? pathEdge(line, o.pathCm) : line;
  return signedArea2(pts) < 0 ? [...pts].reverse() : pts;
}

const OVAL = 48;
const cache = new WeakMap<AreaOutline, { pts: Pt[]; b: ReturnType<typeof boundsOf> }>();
const drawn = (o: AreaOutline) => {
  const hit = cache.get(o);
  if (hit) return hit;
  const pts = outlinePolygon(o);
  const made = { pts, b: boundsOf(pts) };
  cache.set(o, made);
  return made;
};

/** The shape an area covers, in its own frame (cm), clockwise. A piece stretched with the Resize handles stretches its outline. */
export function areaPolygon(p: Pick<Area, "widthCm" | "depthCm" | "params">): Pt[] {
  const [hw, hd] = [p.widthCm / 2, p.depthCm / 2];
  const o = outlineOf(p);
  if (o) {
    const { pts, b } = drawn(o);
    const { sx, sz, cx, cz } = stretch(p, b);
    return pts.map((q) => ({ x: (q.x - cx) * sx, z: (q.z - cz) * sz }));
  }
  if (p.params.shape === "round") return Array.from({ length: OVAL }, (_, i) => ({ x: hw * Math.cos((i / OVAL) * Math.PI * 2), z: hd * Math.sin((i / OVAL) * Math.PI * 2) }));
  return [{ x: -hw, z: -hd }, { x: hw, z: -hd }, { x: hw, z: hd }, { x: -hw, z: hd }];
}

function stretch(p: Pick<Area, "widthCm" | "depthCm">, b: ReturnType<typeof boundsOf>) {
  const [w, d] = [b.x1 - b.x0 || 1, b.z1 - b.z0 || 1];
  // sizes are kept to a tenth: what is only rounding isn't stretching
  const k = (size: number, own: number) => (Math.abs(size - own) < 0.11 ? 1 : size / own);
  return { sx: k(p.widthCm, w), sz: k(p.depthCm, d), cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2 };
}

/** The outline as it now is, with any stretching worked into its points. */
function current(p: Area): AreaOutline {
  const o = outlineOf(p);
  if (!o) return startingOutline(p);
  const { sx, sz, cx, cz } = stretch(p, drawn(o).b);
  if (sx === 1 && sz === 1 && Math.abs(cx) < 0.01 && Math.abs(cz) < 0.01) return o;
  const mean = Math.sqrt(sx * sz);
  return {
    ...o,
    ...(o.pathCm ? { pathCm: r1(o.pathCm * mean) } : {}),
    points: o.points.map((q) => ({ xCm: r2((q.xCm - cx) * sx), zCm: r2((q.zCm - cz) * sz), ...(q.bowCm ? { bowCm: r1(q.bowCm * mean) } : {}) })),
  };
}

/** The outline a plain area starts from when it is given a shape of its own: its four corners, or eight points round an oval. */
export function startingOutline(p: Pick<Area, "widthCm" | "depthCm" | "params">): AreaOutline {
  const [hw, hd] = [p.widthCm / 2, p.depthCm / 2];
  if (p.params.shape === "round") return { smooth: true, points: Array.from({ length: 8 }, (_, i) => ({ xCm: r2(hw * Math.cos((i / 4) * Math.PI)), zCm: r2(hd * Math.sin((i / 4) * Math.PI)) })) };
  return { points: [{ xCm: -hw, zCm: -hd }, { xCm: hw, zCm: -hd }, { xCm: hw, zCm: hd }, { xCm: -hw, zCm: hd }] };
}

/* -------------------------------- In the garden -------------------------------- */

const turn = (deg: number) => {
  const t = (deg * Math.PI) / 180;
  return { c: Math.cos(t), s: Math.sin(t) };
};
export const toPlan = (p: Pick<Area, "xCm" | "zCm" | "rotationDeg">, q: Pt): Pt => {
  const { c, s } = turn(p.rotationDeg);
  return { x: p.xCm + q.x * c - q.z * s, z: p.zCm + q.x * s + q.z * c };
};
export const fromPlan = (p: Pick<Area, "xCm" | "zCm" | "rotationDeg">, q: Pt): Pt => {
  const { c, s } = turn(p.rotationDeg);
  const [dx, dz] = [q.x - p.xCm, q.z - p.zCm];
  return { x: dx * c + dz * s, z: -dx * s + dz * c };
};

export const areaPolygonInPlan = (p: Area): Pt[] => areaPolygon(p).map((q) => toPlan(p, q));

/** Is a garden point on this area, give or take `eps`? */
export const inArea = (p: Area, x: number, z: number, eps = 0.01): boolean => pointInPolygon(areaPolygon(p), fromPlan(p, { x, z }), eps);

/** Its outline with the points where they are in the garden, to edit on the plan. */
export function outlineInPlan(p: Area): AreaOutline {
  const o = current(p);
  return { ...o, points: o.points.map((q) => { const at = toPlan(p, { x: q.xCm, z: q.zCm }); return { ...q, xCm: at.x, zCm: at.z }; }) };
}

/** What to change on a piece for it to have this outline, given in the garden: its place and size follow the outline, and its turn stays. */
export function placedOutline(p: Pick<Area, "rotationDeg" | "params">, o: AreaOutline): Pick<FurniturePlacement, "xCm" | "zCm" | "widthCm" | "depthCm" | "params"> {
  const spin = { xCm: 0, zCm: 0, rotationDeg: p.rotationDeg };
  const own = (q: { xCm: number; zCm: number }) => fromPlan(spin, { x: q.xCm, z: q.zCm });
  const flat: AreaOutline = { ...o, points: o.points.map((q) => { const at = own(q); return { ...q, xCm: at.x, zCm: at.z }; }) };
  const b = boundsOf(outlinePolygon(flat));
  const at = toPlan(spin, { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 });
  const place = { xCm: r1(at.x), zCm: r1(at.z), rotationDeg: p.rotationDeg };
  // measured from the rounded place, so nothing creeps
  const points: AreaPoint[] = o.points.map((q) => {
    const l = fromPlan(place, { x: q.xCm, z: q.zCm });
    return { xCm: r2(l.x), zCm: r2(l.z), ...(q.bowCm && !o.smooth ? { bowCm: r1(q.bowCm) } : {}) };
  });
  const outline: AreaOutline = { points, ...(o.smooth ? { smooth: true } : {}), ...(o.pathCm ? { pathCm: r1(o.pathCm) } : {}) };
  return { xCm: place.xCm, zCm: place.zCm, widthCm: r1(b.x1 - b.x0), depthCm: r1(b.z1 - b.z0), params: { ...p.params, shape: "rect", outline } };
}

/* ----------------------------------- Editing ----------------------------------- */

/** Can this be laid? Its edge mustn't cross itself, and no side may be shorter than 5 cm. */
export function validArea(o: AreaOutline): boolean {
  const n = o.points.length;
  if (n < (o.pathCm ? 2 : 3)) return false;
  for (let i = 0; i < sideCount(o); i++) if (sideLength(o, i) < MIN_SIDE_CM) return false;
  return isValidOutline(outlinePolygon(o).map((p) => ({ xCm: p.x, zCm: p.z })), 0);
}

/** A side's length, corner to corner. */
export function sideLength(o: AreaOutline, i: number): number {
  const a = o.points[i];
  const b = o.points[(i + 1) % o.points.length];
  return Math.hypot(b.xCm - a.xCm, b.zCm - a.zCm);
}

/** Length of the edge between two corners along its curve. */
export function curveLength(o: AreaOutline, i: number): number {
  const a = o.points[i];
  const b = o.points[(i + 1) % o.points.length];
  const pts = [...arc({ x: a.xCm, z: a.zCm }, { x: b.xCm, z: b.zCm }, o.smooth ? 0 : a.bowCm ?? 0), { x: b.xCm, z: b.zCm }];
  return pts.slice(1).reduce((n, q, k) => n + Math.hypot(q.x - pts[k].x, q.z - pts[k].z), 0);
}

/** An outline as a room's, for the editing that rooms and areas share. */
export const asShape = (o: AreaOutline): RoomShape => ({ points: o.points.map((p) => ({ xCm: p.xCm, zCm: p.zCm })), wallIds: o.points.map((_, i) => String(i)) });
const withPoints = (o: AreaOutline, points: Array<{ xCm: number; zCm: number }>): AreaOutline => ({ ...o, points: points.map((p, i) => ({ ...o.points[i], xCm: p.xCm, zCm: p.zCm })) });

export const movePoint = (o: AreaOutline, i: number, to: { xCm: number; zCm: number }): AreaOutline => ({ ...o, points: o.points.map((p, k) => (k === i ? { ...p, xCm: to.xCm, zCm: to.zCm } : p)) });

/** Move a whole side straight in by this much (negative: out); the sides next to it follow. */
export const pushSide = (o: AreaOutline, i: number, by: number): AreaOutline => withPoints(o, moveWall(asShape(o), String(i), by).points);

export const setSideLength = (o: AreaOutline, i: number, cm: number): AreaOutline => withPoints(o, o.pathCm ? setDrawnLength(asShape(o).points, i, cm) : setWallLength(asShape(o), String(i), cm).points);

/** Bow a side into an arc whose middle is this far out (negative: in). At most a little over a half circle. */
export function bowSide(o: AreaOutline, i: number, cm: number): AreaOutline {
  const most = sideLength(o, i) * 0.6;
  const bowCm = r1(Math.max(-most, Math.min(most, cm)));
  return { ...o, smooth: undefined, points: o.points.map((p, k) => (k === i ? { xCm: p.xCm, zCm: p.zCm, ...(bowCm ? { bowCm } : {}) } : p)) };
}

/** The middle of a side, on its curve, and the way out from there. */
export function sideMiddle(o: AreaOutline, i: number): Pt & { nx: number; nz: number } {
  const a = o.points[i];
  const b = o.points[(i + 1) % o.points.length];
  const len = sideLength(o, i) || 1;
  const [nx, nz] = [(b.zCm - a.zCm) / len, -(b.xCm - a.xCm) / len];
  if (o.smooth && o.points.length > 2) {
    const line = outlineLine(o);
    const from = line.findIndex((q) => q.x === a.xCm && q.z === a.zCm);
    const to = line.findIndex((q, k) => k > from && q.x === b.xCm && q.z === b.zCm);
    const run = line.slice(from, to < 0 ? undefined : to + 1);
    const q = run[Math.floor(run.length / 2)];
    if (q) return { ...q, nx, nz };
  }
  const bow = o.smooth ? 0 : a.bowCm ?? 0;
  return { x: (a.xCm + b.xCm) / 2 + nx * bow, z: (a.zCm + b.zCm) / 2 + nz * bow, nx, nz };
}

/** Add a corner on a side, half way or `atCm` along it. On an arc it goes in the middle, and both halves keep its curve. */
export function splitSide(o: AreaOutline, i: number, atCm?: number): AreaOutline {
  const a = o.points[i];
  const b = o.points[(i + 1) % o.points.length];
  const len = sideLength(o, i) || 1;
  const bow = o.smooth ? 0 : a.bowCm ?? 0;
  const t = Math.max(0, Math.min(1, (atCm ?? len / 2) / len));
  const mid = bow || atCm === undefined ? sideMiddle(o, i) : { x: a.xCm + (b.xCm - a.xCm) * t, z: a.zCm + (b.zCm - a.zCm) * t };
  // half the arc, on the same circle
  const s = Math.abs(bow);
  const R = s ? (len * len) / (8 * s) + s / 2 : 0;
  const half = s ? r1(R * (1 - Math.cos(Math.atan2(2 * s, len))) * Math.sign(bow)) : 0;
  const bowed = half ? { bowCm: half } : {};
  return { ...o, points: [...o.points.slice(0, i), { xCm: a.xCm, zCm: a.zCm, ...bowed }, { xCm: r2(mid.x), zCm: r2(mid.z), ...bowed }, ...o.points.slice(i + 1)] };
}

export function removePoint(o: AreaOutline, i: number): AreaOutline {
  if (o.points.length <= (o.pathCm ? 2 : 3)) return o;
  const before = (i - 1 + o.points.length) % o.points.length;
  // the two sides become one straight one
  return { ...o, points: o.points.map((p, k) => (k === before ? { xCm: p.xCm, zCm: p.zCm } : p)).filter((_, k) => k !== i) };
}

/* ----------------------------------- Measuring ---------------------------------- */

export const polygonAreaCm2 = (pts: Pt[]) => Math.abs(signedArea2(pts)) / 2;
export const areaOfCm2 = (p: Pick<Area, "widthCm" | "depthCm" | "params">): number => (p.params.shape === "round" && !outlineOf(p) ? (Math.PI * p.widthCm * p.depthCm) / 4 : polygonAreaCm2(areaPolygon(p)));
export const edgeOfCm = (p: Pick<Area, "widthCm" | "depthCm" | "params">): number => areaPolygon(p).reduce((n, a, i, all) => n + Math.hypot(all[(i + 1) % all.length].x - a.x, all[(i + 1) % all.length].z - a.z), 0);

/** A shape drawn in by `d` all round (clockwise in, clockwise out), for the soil inside a bed's edging. Corners stay sharp up to a point. */
export function inset(pts: Pt[], d: number): Pt[] {
  const clean = pts.filter((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.hypot(q.x - p.x, q.z - p.z) > 0.05; });
  const n = clean.length;
  const moved = clean.map((p, i) => {
    const a = clean[(i - 1 + n) % n];
    const b = clean[(i + 1) % n];
    const l1 = Math.hypot(p.x - a.x, p.z - a.z);
    const l2 = Math.hypot(b.x - p.x, b.z - p.z);
    // inward normals of the sides either side
    const n1 = { x: -(p.z - a.z) / l1, z: (p.x - a.x) / l1 };
    const n2 = { x: -(b.z - p.z) / l2, z: (b.x - p.x) / l2 };
    const m = { x: n1.x + n2.x, z: n1.z + n2.z };
    const l = Math.max(0.4, m.x * m.x + m.z * m.z);
    return { x: p.x + (m.x * 2 * d) / l, z: p.z + (m.z * 2 * d) / l };
  });
  // in a narrow neck the two sides would pass each other: leave those points out
  const kept = moved.filter((q) => pointInPolygon(clean, q, 0) && !clean.some((a, i) => distToSegment(q, a, clean[(i + 1) % n]) < d * 0.8 - 0.05));
  return kept.length >= 3 ? kept : [];
}

/* ----------------------------------- Cutting ----------------------------------- */

/**
 * What is left of a shape with others taken out of it, in convex pieces that
 * share their edges: strips between every corner and crossing, in each of which
 * every side is one straight line.
 */
export function cutShape(shape: Pt[], holes: Pt[][] = []): Pt[][] {
  type Side = readonly [Pt, Pt];
  const sides = (pts: Pt[]): Side[] => pts.map((a, i) => [a, pts[(i + 1) % pts.length]] as const);
  const own = sides(shape);
  const { x0, x1 } = boundsOf(shape);
  const taken = holes.map(sides);
  const all = [own, ...taken];
  const cuts = [x0, x1];
  all.forEach((es, i) => {
    for (const [a, b] of es) {
      cuts.push(a.x);
      for (const other of all.slice(i + 1))
        for (const [c, d] of other) {
          const den = (b.x - a.x) * (d.z - c.z) - (b.z - a.z) * (d.x - c.x);
          if (Math.abs(den) < 1e-9) continue;
          const t = ((c.x - a.x) * (d.z - c.z) - (c.z - a.z) * (d.x - c.x)) / den;
          const u = ((c.x - a.x) * (b.z - a.z) - (c.z - a.z) * (b.x - a.x)) / den;
          if (t > 0 && t < 1 && u > 0 && u < 1) cuts.push(a.x + (b.x - a.x) * t);
        }
    }
  });
  const xs = cuts.filter((x) => x >= x0 && x <= x1).sort((a, b) => a - b).filter((x, i, list) => !i || x - list[i - 1] > 0.02);
  if (xs.length) xs[xs.length - 1] = x1;
  const out: Pt[][] = [];
  for (let i = 1; i < xs.length; i++) {
    const [l, r] = [xs[i - 1], xs[i]];
    const mid = (l + r) / 2;
    const zAt = ([a, b]: Side, x: number) => a.z + ((b.z - a.z) * (x - a.x)) / (b.x - a.x);
    // the stretches of this strip a shape covers, top to bottom
    const spans = (es: Side[]) => {
      const hits = es.filter(([a, b]) => a.x > mid !== b.x > mid).sort((e, f) => zAt(e, mid) - zAt(f, mid));
      return Array.from({ length: Math.floor(hits.length / 2) }, (_, k) => [hits[2 * k], hits[2 * k + 1]] as const);
    };
    const gone = taken.flatMap(spans).sort((a, b) => zAt(a[0], mid) - zAt(b[0], mid));
    for (const [top, foot] of spans(own)) {
      let from = top;
      const end = zAt(foot, mid);
      const piece = (a: Side, b: Side) => {
        if (zAt(b, mid) - zAt(a, mid) < 0.05) return;
        const pts = [{ x: l, z: zAt(a, l) }, { x: r, z: zAt(a, r) }, { x: r, z: zAt(b, r) }, { x: l, z: zAt(b, l) }];
        out.push(pts.filter((p, k) => { const q = pts[(k + 1) % 4]; return Math.hypot(p.x - q.x, p.z - q.z) > 1e-3; }));
      };
      for (const [a, b] of gone) {
        if (zAt(b, mid) <= zAt(from, mid) || zAt(a, mid) >= end) continue;
        piece(from, a);
        from = b;
        if (zAt(from, mid) >= end) break;
      }
      if (zAt(from, mid) < end) piece(from, foot);
    }
  }
  return out.filter((p) => p.length >= 3);
}

/* ----------------------------------- Snapping ----------------------------------- */

/**
 * Where a dragged or drawn point goes: onto a corner of something close by (the
 * garden's edge, the house, another area) so the two meet exactly, else where
 * `usual` puts it (in line, on the grid) and from there onto a side it is next to.
 */
export function snapToShapes(to: { xCm: number; zCm: number }, shapes: Pt[][], tol: number, usual: { xCm: number; zCm: number } = to): { xCm: number; zCm: number } {
  let best: Pt | null = null;
  let bd = tol;
  for (const q of shapes.flat()) {
    const d = Math.hypot(q.x - to.xCm, q.z - to.zCm);
    if (d < bd) [best, bd] = [q, d];
  }
  if (!best)
    for (const pts of shapes)
      pts.forEach((a, i) => {
        const b = pts[(i + 1) % pts.length];
        const l2 = (b.x - a.x) ** 2 + (b.z - a.z) ** 2;
        if (l2 < 1) return;
        const t = Math.max(0, Math.min(1, ((usual.xCm - a.x) * (b.x - a.x) + (usual.zCm - a.z) * (b.z - a.z)) / l2));
        const q = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
        const d = Math.hypot(q.x - usual.xCm, q.z - usual.zCm);
        if (d < bd) [best, bd] = [q, d];
      });
  return best ? { xCm: r2((best as Pt).x), zCm: r2((best as Pt).z) } : usual;
}
