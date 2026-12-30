import type { FurniturePlacement, ProceduralParams } from "@/lib/types";
import type { FlatRect } from "@/lib/geometry/cut";

/**
 * Staircase layout in the piece's local frame (cm): origin at the footprint
 * centre on the floor, X = width, Z = depth, front = +Z. You start at the front
 * and climb towards the back. A quarter turn climbs one side, crosses a square
 * landing in the back corner and finishes along the back, heading left or right;
 * a half turn crosses a landing along the back and comes forward again beside
 * the first flight. The plan, the 3D model and the opening in the floor above
 * all come from this, so they always agree.
 */

/** UK building regs: a rise of at most 22 cm for a private stair, a going of at least 22, and 2 m of headroom. */
export const MAX_RISE_CM = 22;
export const MIN_GOING_CM = 22;
export const HEADROOM_CM = 200;
export const MOST_STEPS = 30;

export interface Tread extends FlatRect {
  /** Height of the top of the tread. */
  top: number;
  landing?: boolean;
}

type Pt = { x: number; z: number };

export interface Flight {
  treads: Tread[];
  /** Unit direction of travel going up, in plan. */
  dir: Pt;
  /** Edges along the flight (bottom to top), on the left and right as you go up. */
  left: [Pt, Pt];
  right: [Pt, Pt];
  /** Tread heights at the bottom and top of the flight. */
  y0: number;
  y1: number;
}

/** One straight length of the edge of a stair, bottom to top: up a flight, or level along the landing. */
export interface Leg {
  from: Pt;
  to: Pt;
  /** Which flight it climbs; none along a landing. */
  flight?: number;
}

export interface StairLayout {
  risers: number;
  riseCm: number;
  /** Going of the first flight's treads. */
  goingCm: number;
  flights: Flight[];
  /** Every tread including the landing. */
  treads: Tread[];
  stairWidth: number;
  /** The whole of each edge, as you go up. */
  edges: { left: Leg[]; right: Leg[] };
  /** Where you step off onto the floor above. */
  arrival: { a: Pt; b: Pt; dir: Pt };
  /** The space between the two flights of a half turn. */
  between?: FlatRect;
}

export type StairSize = Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm" | "params">;
export type StairShape = NonNullable<ProceduralParams["stairShape"]>;

export const STAIR_SHAPES: { value: StairShape; label: string }[] = [
  { value: "straight", label: "Straight" },
  { value: "landing", label: "Straight, with a landing" },
  { value: "turnLeft", label: "Quarter turn to the left" },
  { value: "turnRight", label: "Quarter turn to the right" },
  { value: "halfLeft", label: "Half turn to the left" },
  { value: "halfRight", label: "Half turn to the right" },
];

export const shapeOf = (p: Pick<FurniturePlacement, "params">): StairShape => p.params.stairShape ?? "straight";
export const isHalfTurn = (s: StairShape) => s === "halfLeft" || s === "halfRight";
export const isTurning = (s: StairShape) => s !== "straight" && s !== "landing";
const isRightHand = (s: StairShape) => s === "turnRight" || s === "halfRight";

/** The fewest steps a shape can be made of: a landing needs a flight either side of it. */
export const fewestSteps = (s: StairShape) => (s === "straight" ? 2 : 4);

export function stepsOf(p: StairSize): number {
  const H = Math.max(20, p.heightCm);
  const wanted = p.params.stairSteps ?? Math.ceil(H / MAX_RISE_CM);
  return Math.max(fewestSteps(shapeOf(p)), Math.min(MOST_STEPS, Math.round(wanted)));
}

const mirrorPt = (q: Pt): Pt => ({ x: -q.x, z: q.z });
const mirrorRect = <T extends FlatRect>(t: T): T => ({ ...t, x0: -t.x1, x1: -t.x0 });
const mirrorLegs = (legs: Leg[]) => legs.map((l) => ({ ...l, from: mirrorPt(l.from), to: mirrorPt(l.to) }));

/** The same stair turning the other way. Mirroring swaps left and right. */
function mirrored(L: StairLayout): StairLayout {
  const flights = L.flights.map((f) => ({
    ...f,
    treads: f.treads.map(mirrorRect),
    dir: { x: f.dir.x ? -f.dir.x : 0, z: f.dir.z },
    left: [mirrorPt(f.right[0]), mirrorPt(f.right[1])] as [Pt, Pt],
    right: [mirrorPt(f.left[0]), mirrorPt(f.left[1])] as [Pt, Pt],
  }));
  return {
    ...L,
    flights,
    treads: L.treads.map(mirrorRect),
    edges: { left: mirrorLegs(L.edges.right), right: mirrorLegs(L.edges.left) },
    arrival: { a: mirrorPt(L.arrival.b), b: mirrorPt(L.arrival.a), dir: { x: L.arrival.dir.x ? -L.arrival.dir.x : 0, z: L.arrival.dir.z } },
    between: L.between && mirrorRect(L.between),
  };
}

export function stairLayout(p: StairSize): StairLayout {
  const shape = shapeOf(p);
  // turning stairs are built turning left (lower flight on the right)
  const L = isHalfTurn(shape) ? halfTurn(p) : isTurning(shape) ? quarterTurn(p) : straight(p, shape === "landing");
  return isRightHand(shape) ? mirrored(L) : L;
}

/** Treads going back (-Z) from `z`, the first at height `y0`. */
const goingBack = (n: number, x0: number, x1: number, z: number, going: number, y0: number, rise: number): Tread[] =>
  Array.from({ length: n }, (_, i) => ({ x0, x1, z1: z - i * going, z0: z - (i + 1) * going, top: y0 + i * rise }));

function straight(p: StairSize, withLanding: boolean): StairLayout {
  const { widthCm: w, depthCm: d } = p;
  const risers = stepsOf(p);
  const rise = Math.max(20, p.heightCm) / risers;
  const [l, r] = [-w / 2, w / 2];
  const flight = (treads: Tread[], from: number, to: number): Flight => ({ treads, dir: { x: 0, z: -1 }, left: [{ x: l, z: from }, { x: l, z: to }], right: [{ x: r, z: from }, { x: r, z: to }], y0: treads[0].top, y1: treads[treads.length - 1].top });
  const leg = (x: number, from: number, to: number, f?: number): Leg => ({ from: { x, z: from }, to: { x, z: to }, ...(f === undefined ? {} : { flight: f }) });
  const arrival = { a: { x: l, z: -d / 2 }, b: { x: r, z: -d / 2 }, dir: { x: 0, z: -1 } };
  const base = { risers, riseCm: rise, stairWidth: w, arrival };
  if (!withLanding) {
    const n = risers - 1; // the last riser steps onto the floor above
    const treads = goingBack(n, l, r, d / 2, d / n, rise, rise);
    return { ...base, goingCm: d / n, treads, flights: [flight(treads, d / 2, -d / 2)], edges: { left: [leg(l, d / 2, -d / 2, 0)], right: [leg(r, d / 2, -d / 2, 0)] } };
  }
  const n = risers - 2; // treads besides the landing
  const deep = Math.min(w, d / 3);
  const going = (d - deep) / n;
  const nL = Math.ceil(n / 2);
  const front = d / 2 - nL * going; // of the landing
  const back = front - deep;
  const lower = goingBack(nL, l, r, d / 2, going, rise, rise);
  const landing: Tread = { x0: l, x1: r, z0: back, z1: front, top: (nL + 1) * rise, landing: true };
  const upper = goingBack(n - nL, l, r, back, going, (nL + 2) * rise, rise);
  const legs = (x: number) => [leg(x, d / 2, front, 0), leg(x, front, back), leg(x, back, -d / 2, 1)];
  return { ...base, goingCm: going, treads: [...lower, landing, ...upper], flights: [flight(lower, d / 2, front), flight(upper, back, -d / 2)], edges: { left: legs(l), right: legs(r) } };
}

function quarterTurn(p: StairSize): StairLayout {
  const { widthCm: w, depthCm: d } = p;
  const risers = stepsOf(p);
  const rise = Math.max(20, p.heightCm) / risers;
  const sw = Math.min(p.params.stairWidthCm ?? 90, w - 20, d - 20);
  const lowLen = d - sw;
  const upLen = w - sw;
  const treadCount = risers - 2; // treads besides the landing
  const g = (lowLen + upLen) / Math.max(1, treadCount);
  const nL = Math.max(1, Math.min(treadCount - 1, Math.round(lowLen / g)));
  const nU = treadCount - nL;
  const gL = lowLen / nL;
  const gU = upLen / nU;
  const xr = w / 2;
  const xi = xr - sw;
  const front = -d / 2 + sw; // of the landing
  const lower = goingBack(nL, xi, xr, d / 2, gL, rise, rise);
  const landing: Tread = { x0: xi, x1: xr, z0: -d / 2, z1: front, top: (nL + 1) * rise, landing: true };
  const upper: Tread[] = Array.from({ length: nU }, (_, j) => ({ x1: xi - j * gU, x0: xi - (j + 1) * gU, z0: -d / 2, z1: front, top: (nL + 2 + j) * rise }));
  const start = { x: xr, z: d / 2 };
  const corner = { x: xr, z: -d / 2 };
  const inner = { x: xi, z: front };
  const end = { x: -w / 2, z: -d / 2 };
  return {
    risers,
    riseCm: rise,
    goingCm: gL,
    stairWidth: sw,
    treads: [...lower, landing, ...upper],
    flights: [
      { treads: lower, dir: { x: 0, z: -1 }, left: [{ x: xi, z: d / 2 }, inner], right: [start, corner], y0: rise, y1: nL * rise },
      { treads: upper, dir: { x: -1, z: 0 }, left: [inner, { x: -w / 2, z: front }], right: [corner, end], y0: (nL + 2) * rise, y1: (nL + 1 + nU) * rise },
    ],
    edges: {
      left: [{ from: { x: xi, z: d / 2 }, to: inner, flight: 0 }, { from: inner, to: { x: -w / 2, z: front }, flight: 1 }],
      right: [{ from: start, to: { x: xr, z: front }, flight: 0 }, { from: { x: xr, z: front }, to: corner }, { from: corner, to: { x: xi, z: -d / 2 } }, { from: { x: xi, z: -d / 2 }, to: end, flight: 1 }],
    },
    arrival: { a: { x: -w / 2, z: front }, b: end, dir: { x: -1, z: 0 } },
  };
}

/** Space kept between the two flights of a half turn, for their rails. */
const BETWEEN_CM = 10;

function halfTurn(p: StairSize): StairLayout {
  const { widthCm: w, depthCm: d } = p;
  const risers = stepsOf(p);
  const rise = Math.max(20, p.heightCm) / risers;
  const sw = Math.max(20, Math.min(p.params.stairWidthCm ?? 90, (w - BETWEEN_CM) / 2, d - 20));
  const n = risers - 2; // treads besides the landing
  const nL = Math.ceil(n / 2);
  const nU = n - nL;
  const front = -d / 2 + sw; // of the landing
  const going = (d - sw) / nL;
  const xr = w / 2;
  const xi = xr - sw;
  const xl = -w / 2;
  const xj = xl + sw;
  const top = front + nU * going; // where the upper flight ends
  const lower = goingBack(nL, xi, xr, d / 2, going, rise, rise);
  const landing: Tread = { x0: xl, x1: xr, z0: -d / 2, z1: front, top: (nL + 1) * rise, landing: true };
  const upper: Tread[] = Array.from({ length: nU }, (_, j) => ({ x0: xl, x1: xj, z0: front + j * going, z1: front + (j + 1) * going, top: (nL + 2 + j) * rise }));
  const at = (x: number, z: number): Pt => ({ x, z });
  return {
    risers,
    riseCm: rise,
    goingCm: going,
    stairWidth: sw,
    treads: [...lower, landing, ...upper],
    flights: [
      { treads: lower, dir: { x: 0, z: -1 }, left: [at(xi, d / 2), at(xi, front)], right: [at(xr, d / 2), at(xr, front)], y0: rise, y1: nL * rise },
      { treads: upper, dir: { x: 0, z: 1 }, left: [at(xj, front), at(xj, top)], right: [at(xl, front), at(xl, top)], y0: (nL + 2) * rise, y1: (nL + 1 + nU) * rise },
    ],
    edges: {
      left: [{ from: at(xi, d / 2), to: at(xi, front), flight: 0 }, { from: at(xi, front), to: at(xj, front) }, { from: at(xj, front), to: at(xj, top), flight: 1 }],
      right: [{ from: at(xr, d / 2), to: at(xr, front), flight: 0 }, { from: at(xr, front), to: at(xr, -d / 2) }, { from: at(xr, -d / 2), to: at(xl, -d / 2) }, { from: at(xl, -d / 2), to: at(xl, front) }, { from: at(xl, front), to: at(xl, top), flight: 1 }],
    },
    arrival: { a: at(xj, top), b: at(xl, top), dir: { x: 0, z: 1 } },
    between: { x0: xj, x1: xi, z0: front, z1: top },
  };
}

/* ------------------------------ The opening above ----------------------------- */

/** Room for the finish round the edge of the opening. */
const OPENING_GAP_CM = 1;

/**
 * The opening a stair needs through a ceiling `ceilingCm` up, as rectangles in
 * its local frame: over every step with less than 2 m of headroom under it.
 * It ends exactly where you step off, so the floor above meets the last step.
 */
export function stairOpening(p: StairSize, ceilingCm: number): FlatRect[] {
  const L = stairLayout(p);
  const tooLow = (t: Tread) => t.top > ceilingCm - HEADROOM_CM;
  const over = (ts: Tread[]): FlatRect[] => (ts.length ? [{ x0: Math.min(...ts.map((t) => t.x0)), x1: Math.max(...ts.map((t) => t.x1)), z0: Math.min(...ts.map((t) => t.z0)), z1: Math.max(...ts.map((t) => t.z1)) }] : []);
  const last = L.flights[L.flights.length - 1];
  const { dir } = L.arrival;
  const g = OPENING_GAP_CM;
  const wider = (r: FlatRect) => ({ x0: r.x0 - g, x1: r.x1 + g, z0: r.z0 - g, z1: r.z1 + g });
  const upTo = (r: FlatRect): FlatRect => {
    const w = wider(r);
    return dir.x < 0 ? { ...w, x0: r.x0 } : dir.x > 0 ? { ...w, x1: r.x1 } : dir.z < 0 ? { ...w, z0: r.z0 } : { ...w, z1: r.z1 };
  };
  return [
    ...L.flights.flatMap((f) => over(f.treads.filter(tooLow)).map(f === last ? upTo : wider)),
    ...over(L.treads.filter((t) => t.landing && tooLow(t))).map(wider),
    ...(L.between ? [L.between] : []),
  ];
}

/* ------------------------------- Changing its size ------------------------------ */

type Sized = Pick<FurniturePlacement, "widthCm" | "depthCm" | "xCm" | "zCm">;

/** A new footprint, with the bottom step staying where it is. */
function resized(p: FurniturePlacement, widthCm: number, depthCm: number): Sized {
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const side = !isTurning(shapeOf(p)) ? 0 : isRightHand(shapeOf(p)) ? -1 : 1;
  const x = ((p.widthCm - widthCm) / 2) * side;
  const z = (p.depthCm - depthCm) / 2;
  const a = (p.rotationDeg * Math.PI) / 180;
  return { widthCm: r1(widthCm), depthCm: r1(depthCm), xCm: r1(p.xCm + x * Math.cos(a) - z * Math.sin(a)), zCm: r1(p.zCm + x * Math.sin(a) + z * Math.cos(a)) };
}

/** The size that gives every step this tread depth. */
export function withGoing(p: FurniturePlacement, goingCm: number): Sized {
  const L = stairLayout(p);
  const shape = shapeOf(p);
  const [lower, upper] = L.flights.map((f) => f.treads.length);
  if (shape === "straight") return resized(p, p.widthCm, goingCm * lower);
  if (shape === "landing") {
    // the landing is as deep as the stair is wide, but never more than a third of its length
    const steps = goingCm * (lower + upper);
    return resized(p, p.widthCm, steps + Math.min(p.widthCm, steps / 2));
  }
  if (isHalfTurn(shape)) return resized(p, p.widthCm, goingCm * lower + L.stairWidth);
  return resized(p, goingCm * upper + L.stairWidth, goingCm * lower + L.stairWidth);
}

/** A size that suits a shape, when a stair changes to it: comfortable steps, starting from the same place. */
export function withShape(p: FurniturePlacement, stairShape: StairShape): Partial<FurniturePlacement> {
  const was = shapeOf(p);
  const flight = isTurning(was) ? stairLayout(p).stairWidth : p.widthCm;
  const params = { ...p.params, stairShape, stairWidthCm: flight };
  // only turning the other way: the same size, mirrored
  if (isTurning(was) && isTurning(stairShape) && isHalfTurn(was) === isHalfTurn(stairShape)) return { params };
  const going = Math.max(MIN_GOING_CM + 1, Math.min(28, stairLayout(p).goingCm));
  const rough = { ...p, params, widthCm: isHalfTurn(stairShape) ? flight * 2 + BETWEEN_CM : isTurning(stairShape) ? flight * 2.2 : flight, depthCm: isTurning(stairShape) ? flight + 150 : 300 };
  const { widthCm, depthCm } = withGoing(rough, going);
  return { params, ...resized({ ...p, params }, widthCm, depthCm) };
}

/**
 * Where the under-stairs cupboard door goes: on the open side of the first
 * flight (the banister side, else the right), near its tall end. Local frame,
 * cm. Null when the space is too low for a door.
 */
export function cupboardDoor(p: StairSize): { x: number; z: number; rotY: number; width: number; height: number } | null {
  const L = stairLayout(p);
  const f = L.flights[0];
  if (!f) return null;
  const side = p.params.banister === "left" ? f.left : f.right;
  const [a, b] = side;
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  if (len < 60) return null;
  const u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
  const width = Math.min(75, len * 0.4);
  const s0 = len - 12 - width; // the door's low edge, measured from the bottom of the flight
  // underside height at a point along the flight, under the tread above it
  const heightAt = (s: number) => (L.riseCm * (1 + (s / len) * Math.max(1, f.treads.length - 1))) - 4;
  const height = Math.min(190, heightAt(s0) - 10);
  if (height < 80) return null;
  const sc = s0 + width / 2;
  return { x: a.x + u.x * sc, z: a.z + u.z * sc, rotY: Math.atan2(-u.z, u.x), width, height };
}
