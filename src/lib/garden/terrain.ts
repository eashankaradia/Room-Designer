import type { AreaTerrain, FurniturePlacement, SideWall } from "../types";
import { areaPolygon, currentOutline, outlineLine, outlineOf, polygonAreaCm2 } from "../geometry/areaShape";
import { distToSegment, pointInPolygon, signedArea2, type Pt } from "../geometry/shape";

/**
 * How a garden area's surface lies: raised, dug down, sloping, higher at some
 * corners than others, with grassy banks, or in steps. `surfaceOf` is the one
 * source: the 3D ground, what stands on it, walking and the plan all use it.
 * Heights are cm above the ground the area lies on (its elevation), in the
 * piece's own frame. Pure numbers, no three.js.
 */

type Area = Pick<FurniturePlacement, "category" | "widthCm" | "depthCm" | "heightCm" | "params">;

export const TERRAIN_LIMITS = {
  sunkCm: { min: 5, max: 250 },
  riseCm: { min: -300, max: 300 },
  upCm: { min: -200, max: 300 },
  bankCm: { min: 10, max: 600 },
  steps: { min: 1, max: 20 },
} as const;

/** Walls that hold ground up, with how thick they are and what they are capped with (0: nothing). */
export const SIDE_WALLS: { id: SideWall; name: string; widthCm: number; capCm: number; color: string; colors: string[] }[] = [
  { id: "none", name: "No wall", widthCm: 0, capCm: 0, color: "#b9a88c", colors: [] },
  { id: "brick", name: "Brick", widthCm: 21, capCm: 5, color: "#a4553c", colors: ["#a4553c", "#8d4a3a", "#b98a5e", "#6b5a52", "#d8d0c2"] },
  { id: "stone", name: "Stone", widthCm: 30, capCm: 5, color: "#b3a78f", colors: ["#b3a78f", "#8f8d88", "#cbb98f", "#6d6b69"] },
  { id: "render", name: "Render", widthCm: 20, capCm: 4, color: "#eeeae1", colors: ["#eeeae1", "#d9cfbe", "#b9b6b0", "#6f7472"] },
  { id: "sleepers", name: "Sleepers", widthCm: 10, capCm: 0, color: "#8a6a4a", colors: ["#8a6a4a", "#a87d52", "#6b5340", "#4a4038"] },
];
export const sideWallDef = (id: SideWall | undefined) => SIDE_WALLS.find((w) => w.id === id) ?? SIDE_WALLS[0];

const smooth = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

export const terrainOf = (p: Pick<Area, "params">): AreaTerrain => p.params.terrain ?? {};
const hasUps = (p: Pick<Area, "params">) => !!outlineOf(p)?.points.some((q) => q.upCm);
const takesTerrain = (p: Pick<Area, "category" | "params">) => p.category === "gardenArea" && (p.params.area ?? "plain") === "plain";

/** Does its surface lie any other way than flat at its own thickness? */
export function isShaped(p: Pick<Area, "category" | "params">): boolean {
  const t = terrainOf(p);
  return takesTerrain(p) && !!(t.sunkCm || t.slope?.riseCm || t.bankCm || hasUps(p));
}

/** Ground you can stand on at a height of its own: paving, lawn and decking, steps, and beds raised enough to fill. */
export const RAISED_BED_CM = 20;
export const isGround = (p: Pick<Area, "category" | "params" | "heightCm">) => p.category === "gardenArea" && (["plain", "steps"].includes(p.params.area ?? "plain") || (p.params.area === "flowerBed" && p.heightCm >= RAISED_BED_CM));

/* ----------------------------------- Steps ----------------------------------- */

/** How many steps a flight has: what was asked for, or risers of about 15 cm. */
export const stepsIn = (p: Pick<Area, "heightCm" | "params">) => Math.max(TERRAIN_LIMITS.steps.min, Math.min(TERRAIN_LIMITS.steps.max, Math.round(p.params.stepCount ?? p.heightCm / 15)));

/** What a flight of steps comes to, for the panel: each riser and tread, and whether they are easy to walk. */
export function stepSizes(p: Pick<Area, "heightCm" | "depthCm" | "params">) {
  const n = stepsIn(p);
  const riser = p.heightCm / n;
  const tread = p.depthCm / n;
  return { count: n, riserCm: Math.round(riser * 10) / 10, treadCm: Math.round(tread * 10) / 10, easy: riser <= 18.5 && riser >= 7 && tread >= 28 };
}

/** The part of a flight that is at least `k` steps up (0: all of it), front at the bottom, in its own frame. */
export function stepOutline(p: Pick<Area, "widthCm" | "depthCm" | "heightCm" | "params">, k: number): Pt[] {
  const [hw, hd] = [p.widthCm / 2, p.depthCm / 2];
  const left = 1 - k / stepsIn(p);
  if (p.params.shape !== "round") return [{ x: -hw, z: -hd }, { x: hw, z: -hd }, { x: hw, z: -hd + p.depthCm * left }, { x: -hw, z: -hd + p.depthCm * left }];
  // half ovals round the middle of the back
  const n = 28;
  return Array.from({ length: n + 1 }, (_, i) => ({ x: hw * left * Math.cos((i / n) * Math.PI), z: -hd + p.depthCm * left * Math.sin((i / n) * Math.PI) }));
}

/* ---------------------------------- Surfaces --------------------------------- */

/** Heights at the corners of the drawn polygon, from the heights at the outline's own points. */
function edgeHeights(p: Area): number[] | null {
  const o = outlineOf(p);
  if (!o || o.pathCm || !hasUps(p)) return null;
  const line = outlineLine(o);
  const up: number[] = [];
  // the outline's points are among the drawn ones, in order
  const at = o.points.reduce<number[]>((found, q) => {
    const from = found.length ? found[found.length - 1] + 1 : 0;
    found.push(line.findIndex((l, i) => i >= from && l.x === q.xCm && l.z === q.zCm));
    return found;
  }, []);
  at.forEach((from, i) => {
    const last = i === at.length - 1;
    const run = [...line.slice(from, last ? undefined : at[i + 1]), line[last ? 0 : at[i + 1]]];
    const far = run.slice(1).reduce<number[]>((d, q, k) => [...d, d[k] + Math.hypot(q.x - run[k].x, q.z - run[k].z)], [0]);
    const [a, b] = [o.points[i].upCm ?? 0, o.points[(i + 1) % o.points.length].upCm ?? 0];
    for (let k = 0; k < run.length - 1; k++) up.push(a + ((b - a) * far[k]) / (far[far.length - 1] || 1));
  });
  // the polygon is always clockwise, however the outline was drawn
  return signedArea2(line) < 0 ? up.reverse() : up;
}

/** A height at each corner of a shape, carried smoothly over all of it (mean value coordinates). */
export function blend(poly: Pt[], up: number[]): (q: Pt) => number {
  const [low, high] = [Math.min(...up), Math.max(...up)];
  const n = poly.length;
  return ({ x, z }) => {
    let sum = 0;
    let all = 0;
    const s = poly.map((a) => ({ x: a.x - x, z: a.z - z, r: Math.hypot(a.x - x, a.z - z) }));
    for (let i = 0; i < n; i++) if (s[i].r < 0.01) return up[i];
    const half = s.map((a, i) => {
      const b = s[(i + 1) % n];
      const cross = a.x * b.z - a.z * b.x;
      const dot = a.x * b.x + a.z * b.z;
      // on the side itself
      if (Math.abs(cross) < 0.01 * Math.hypot(b.x - a.x, b.z - a.z) && dot < 0) return null;
      return Math.abs(cross) < 1e-9 ? 0 : (a.r * b.r - dot) / cross;
    });
    const on = half.indexOf(null);
    if (on >= 0) {
      const [a, b] = [s[on].r, s[(on + 1) % n].r];
      return (up[on] * b + up[(on + 1) % n] * a) / (a + b);
    }
    for (let i = 0; i < n; i++) {
      const w = (half[(i + n - 1) % n]! + half[i]!) / s[i].r;
      sum += w * up[i];
      all += w;
    }
    return Math.min(high, Math.max(low, all ? sum / all : low));
  };
}

/** Heights along the middle of a path. */
function alongPath(p: Area): ((q: Pt) => number) | null {
  const o = outlineOf(p) && currentOutline(p);
  if (!o?.pathCm || !hasUps(p)) return null;
  const line = outlineLine(o);
  const at = o.points.map((q) => line.findIndex((l) => l.x === q.xCm && l.z === q.zCm));
  const far = line.slice(1).reduce<number[]>((n, q, k) => [...n, n[k] + Math.hypot(q.x - line[k].x, q.z - line[k].z)], [0]);
  const up = line.map((_, k) => {
    const i = Math.max(0, at.findIndex((a, j) => k >= a && (j === at.length - 1 || k < at[j + 1])));
    const j = Math.min(at.length - 1, i + 1);
    const [a, c] = [o.points[i].upCm ?? 0, o.points[j].upCm ?? 0];
    return j === i ? a : a + ((c - a) * (far[k] - far[at[i]])) / (far[at[j]] - far[at[i]] || 1);
  });
  return (q) => {
    let best = Infinity;
    let h = 0;
    for (let i = 0; i < line.length - 1; i++) {
      const [a, c] = [line[i], line[i + 1]];
      const l2 = (c.x - a.x) ** 2 + (c.z - a.z) ** 2 || 1;
      const t = Math.max(0, Math.min(1, ((q.x - a.x) * (c.x - a.x) + (q.z - a.z) * (c.z - a.z)) / l2));
      const dist = Math.hypot(q.x - a.x - (c.x - a.x) * t, q.z - a.z - (c.z - a.z) * t);
      if (dist < best - 1e-6) [best, h] = [dist, up[i] + (up[i + 1] - up[i]) * t];
    }
    return h;
  };
}

/** The unit vector pointing up a slope, in the piece's frame. */
export const wayUp = (towardsDeg: number): Pt => ({ x: Math.sin((towardsDeg * Math.PI) / 180), z: -Math.cos((towardsDeg * Math.PI) / 180) });

export interface Surface {
  /** Height above the area's elevation at a point in its own frame. */
  at: (q: Pt) => number;
  /** The highest and lowest it gets. */
  top: number;
  low: number;
  /** Straight between any two corners, so its corners say all there is to say. */
  straight: boolean;
}

const cache = new WeakMap<object, { of: string; s: Surface }>();

/** How an area's surface lies. */
export function surfaceOf(p: Area): Surface {
  const of = `${p.widthCm} ${p.depthCm} ${p.heightCm}`;
  const hit = cache.get(p.params);
  if (hit?.of === of) return hit.s;
  const s = make(p);
  cache.set(p.params, { of, s });
  return s;
}

function make(p: Area): Surface {
  if (p.params.area === "steps") {
    const n = stepsIn(p);
    const rise = p.heightCm / n;
    const [hw, hd] = [p.widthCm / 2, p.depthCm / 2];
    const round = p.params.shape === "round";
    const at = (q: Pt) => {
      const from = round ? Math.hypot(q.x / hw, (q.z + hd) / p.depthCm) : (q.z + hd) / p.depthCm;
      return rise * Math.min(n, Math.max(1, Math.floor((1 - from) * n + 1e-6) + 1));
    };
    return { at, top: p.heightCm, low: rise, straight: false };
  }
  if (!isShaped(p)) {
    const h = p.params.area === "flowerBed" ? p.heightCm - 1.5 : p.heightCm;
    return { at: () => h, top: h, low: h, straight: true };
  }
  const t = terrainOf(p);
  const poly = areaPolygon(p);
  const flat = t.sunkCm ? -t.sunkCm : p.heightCm;
  let slope: (q: Pt) => number = () => 0;
  if (t.slope?.riseCm) {
    const d = wayUp(t.slope.towardsDeg);
    const along = poly.map((q) => q.x * d.x + q.z * d.z);
    const [a, b] = [Math.min(...along), Math.max(...along)];
    const rise = t.slope.riseCm;
    slope = (q) => rise * Math.min(1, Math.max(0, (q.x * d.x + q.z * d.z - a) / (b - a || 1)));
  }
  const ups = edgeHeights(p);
  const points = ups ? blend(poly, ups) : alongPath(p);
  const bank = t.bankCm ?? 0;
  const at = (q: Pt) => {
    const h = flat + slope(q) + (points ? points(q) : 0);
    if (!bank) return h;
    let d = Infinity;
    for (let i = 0; i < poly.length; i++) d = Math.min(d, distToSegment(q, poly[i], poly[(i + 1) % poly.length]));
    return h * smooth(d / bank);
  };
  // the ends of its range: at its corners, or in the middle of a banked one
  const x = poly.map((q) => q.x);
  const z = poly.map((q) => q.z);
  const seen = bank
    ? Array.from({ length: 121 }, (_, i) => ({ x: Math.min(...x) + ((i % 11) / 10) * (Math.max(...x) - Math.min(...x)), z: Math.min(...z) + (Math.floor(i / 11) / 10) * (Math.max(...z) - Math.min(...z)) })).filter((q) => pointInPolygon(poly, q, 0))
    : poly;
  const hs = [...seen.map(at), ...(bank ? [0] : [])];
  return { at, top: Math.max(...hs), low: Math.min(...hs), straight: !points && !bank };
}

/** Does it go below the ground round it, so that ground has to be left out there? */
export const digsIn = (p: Area): boolean => isShaped(p) && surfaceOf(p).low < -0.5;

export const sizeOf = (p: Area) => polygonAreaCm2(areaPolygon(p));

/** How steep its slope is, for the panel: one in so many, or null when it is level. */
export function steepness(p: Area): number | null {
  const s = terrainOf(p).slope;
  if (!s?.riseCm) return null;
  const d = wayUp(s.towardsDeg);
  const along = areaPolygon(p).map((q) => q.x * d.x + q.z * d.z);
  return Math.round(((Math.max(...along) - Math.min(...along)) / Math.abs(s.riseCm)) * 10) / 10;
}
