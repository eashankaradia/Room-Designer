import { wallLines } from "./alignFloors";
import { DEFAULT_ROOM_INPUT, createRoom } from "./defaults";
import { gardenCompass } from "./garden/garden";
import { isGarden } from "./garden/boundaries";
import { isValidOutline, shapeFromCorners, signedArea2 } from "./geometry/shape";
import { withShape } from "./geometry/shapeEdit";
import type { Room } from "./types";

/**
 * Drawing a new room straight onto the house plan. Corners are the room's
 * inside corners in house coordinates (cm). Drawn walls catch on the rooms
 * already there, so a new room backs onto its neighbour with exactly one wall
 * between them.
 */

export interface Corner {
  xCm: number;
  zCm: number;
  /** When changing a room that's already there: its wall that starts at this corner. */
  wall?: string;
}

export type Axis = "x" | "z";

/** A place a drawn wall can catch. */
export interface Stop {
  axis: Axis;
  at: number;
  /** Which way the drawn wall must face out of the new room. */
  out: 1 | -1;
  /** Backing onto a neighbour's wall, or level with a wall elsewhere. */
  kind: "back" | "level";
  /** The stretch of wall it backs onto. */
  from: number;
  to: number;
}

export interface Guide {
  x?: number;
  z?: number;
}

/** Thinnest and narrowest a drawn room can be: smaller is a slip of the finger. */
export const MIN_ROOM_CM = 50;
const r1 = (n: number) => Math.round(n * 10) / 10;
const to5 = (n: number) => Math.round(n / 5) * 5;

/** In place of a floor's number: drawing outside, on the ground, round the house and everything else out there. */
export const OUTDOORS = -100;
/** How much wall a place has round it: gardens and driveways are bare ground right to their edge. */
export const wallRound = (r: Room) => (isGarden(r) ? 0 : r.wallThicknessCm);

/** Outside, places meet the house and each other edge to edge, and line up with the outside faces of walls. */
function outdoorStops(rooms: Room[], thick: number): Stop[] {
  const stops = rooms.filter((r) => r.house.level === 0).flatMap((r) =>
    wallLines(r).flatMap((l): Stop[] => {
      const where = { axis: l.axis, from: l.from, to: l.to };
      const wall = wallRound(r);
      return [
        { ...where, kind: "back", out: l.out === 1 ? -1 : 1, at: r1(l.face + l.out * Math.max(thick, wall)) },
        { ...where, kind: "level", out: l.out, at: r1(l.face + l.out * (wall - thick)) },
      ];
    }),
  );
  // where lining up is only a wall's thickness from sharing that wall, sharing it is what's meant
  return stops.filter((s) => s.kind === "back" || !stops.some((b) => b.kind === "back" && b.axis === s.axis && b.out === s.out && b.at !== s.at && Math.abs(b.at - s.at) <= 15));
}

/** Everything a room `thick` cm of wall can catch on, on this floor and over the walls of the floors next to it. */
export function stopsFor(rooms: Room[], level: number, thick: number): Stop[] {
  if (level === OUTDOORS) return outdoorStops(rooms, thick);
  return rooms.filter((r) => !isGarden(r) && Math.abs(r.house.level - level) <= 1).flatMap((r) =>
    wallLines(r).flatMap((l): Stop[] => {
      const where = { axis: l.axis, from: l.from, to: l.to };
      if (r.house.level !== level) return [{ ...where, kind: "level", out: l.out, at: r1(l.face + l.out * (l.thick - thick)) }];
      return [
        { ...where, kind: "back", out: l.out === 1 ? -1 : 1, at: r1(l.face + l.out * Math.max(thick, l.thick)) },
        { ...where, kind: "level", out: l.out, at: r1(l.face) },
      ];
    }),
  );
}

/** The nearest stop for a wall, leaning towards sharing a wall. `span` is what the wall covers the other way. */
export function catchOn(stops: Stop[], axis: Axis, at: number, tol: number, span: [number, number], out?: 1 | -1): number | null {
  let best: { at: number; far: number } | null = null;
  for (const s of stops) {
    if (s.axis !== axis || (out && s.out !== out)) continue;
    const err = Math.abs(s.at - at);
    if (err > tol) continue;
    if (s.kind === "back" && (span[0] > s.to + tol || span[1] < s.from - tol)) continue;
    const far = s.kind === "back" ? err / 2 : err;
    if (!best || far < best.far) best = { at: s.at, far };
  }
  return best && best.at;
}

export interface Box {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export const boxCorners = (b: Box): Corner[] => [
  { xCm: b.x0, zCm: b.z0 },
  { xCm: b.x1, zCm: b.z0 },
  { xCm: b.x1, zCm: b.z1 },
  { xCm: b.x0, zCm: b.z1 },
];

/** The room dragged out from one corner to the other. Sides that catch on nothing give a size in 5 cm steps. `tol` 0 turns catching off. */
export function snapBox(start: Corner, end: Corner, stops: Stop[], tol: number): { box: Box; guides: Guide[] } {
  const side = (axis: Axis, a: number, b: number, span: [number, number]) => {
    const round = tol > 0 ? to5 : Math.round;
    const [lo, hi] = [Math.min(a, b), Math.max(a, b)];
    let from = tol > 0 ? catchOn(stops, axis, lo, tol, span, -1) : null;
    let to = tol > 0 ? catchOn(stops, axis, hi, tol, span, 1) : null;
    // a sliver can catch both sides on the same wall: leave it as drawn
    if (from !== null && to !== null && to - from < MIN_ROOM_CM) from = to = null;
    const size = Math.max(round(hi - lo), 0);
    const guides = [from, to].filter((n) => n !== null);
    if (from === null && to === null) from = a <= b ? round(a) : round(a) - size;
    from ??= to! - size;
    to ??= from + size;
    return { from: r1(from), to: r1(to), guides };
  };
  const x = side("x", start.xCm, end.xCm, [Math.min(start.zCm, end.zCm), Math.max(start.zCm, end.zCm)]);
  const z = side("z", start.zCm, end.zCm, [x.from, x.to]);
  return { box: { x0: x.from, x1: x.to, z0: z.from, z1: z.to }, guides: [...x.guides.map((n) => ({ x: n })), ...z.guides.map((n) => ({ z: n }))] };
}

/** Where the next corner goes when drawing corner by corner: straight on from the last when nearly so, and caught on the rooms around it. */
export function snapNextCorner(points: Corner[], to: Corner, stops: Stop[], tol: number): { corner: Corner; guides: Guide[] } {
  if (tol <= 0) return { corner: { xCm: Math.round(to.xCm), zCm: Math.round(to.zCm) }, guides: [] };
  const last = points[points.length - 1];
  const first = points[0];
  const flat = last && Math.abs(to.zCm - last.zCm) < Math.abs(to.xCm - last.xCm) * 0.18;
  const upright = last && Math.abs(to.xCm - last.xCm) < Math.abs(to.zCm - last.zCm) * 0.18;
  const guides: Guide[] = [];
  const along = (axis: Axis, value: number, other: number, was?: number, start?: number) => {
    // lining up with the first corner lets the room close square
    if (points.length >= 2 && start !== undefined && Math.abs(value - start) < tol / 2) return start;
    const caught = catchOn(stops, axis, value, tol, [other, other]);
    if (caught !== null) {
      guides.push(axis === "x" ? { x: caught } : { z: caught });
      return caught;
    }
    return was === undefined ? to5(value) : r1(was + to5(value - was));
  };
  const xCm = upright ? last.xCm : along("x", to.xCm, to.zCm, last?.xCm, first?.xCm);
  const zCm = flat ? last.zCm : along("z", to.zCm, to.xCm, last?.zCm, first?.zCm);
  return { corner: { xCm, zCm }, guides };
}

/**
 * Once the outline is closed it is clear which side of each wall is inside, so
 * walls drawn along a neighbour's wall move by up to its thickness to sit
 * exactly one wall away from it.
 */
export function settleOutline(points: Corner[], stops: Stop[], thick: number): Corner[] {
  const inOrder = signedArea2(points.map((p) => ({ x: p.xCm, z: p.zCm }))) < 0 ? [...points].reverse() : points;
  const out = inOrder.map((p) => ({ ...p }));
  inOrder.forEach((a, i) => {
    const j = (i + 1) % inOrder.length;
    const b = inOrder[j];
    const axis: Axis | null = a.xCm === b.xCm ? "x" : a.zCm === b.zCm ? "z" : null;
    if (!axis) return;
    // clockwise from above, as in wallLines
    const way = axis === "x" ? (b.zCm > a.zCm ? 1 : -1) : b.xCm > a.xCm ? -1 : 1;
    const span: [number, number] = axis === "x" ? [Math.min(a.zCm, b.zCm), Math.max(a.zCm, b.zCm)] : [Math.min(a.xCm, b.xCm), Math.max(a.xCm, b.xCm)];
    // only a wall that really runs along the neighbour's, not one that meets its end
    const beside = stops.filter((s) => s.kind === "back" && Math.min(s.to, span[1]) - Math.max(s.from, span[0]) > 20);
    const at = catchOn(beside, axis, axis === "x" ? a.xCm : a.zCm, thick + 3, span, way);
    if (at === null) return;
    if (axis === "x") out[i].xCm = out[j].xCm = at;
    else out[i].zCm = out[j].zCm = at;
  });
  return isValidOutline(out) ? out : points;
}

/** What a new room on this floor takes after: the room it's drawn against, or any room of the home. */
export function likeRoom(rooms: Room[], level: number): Room | undefined {
  const indoors = rooms.filter((r) => !isGarden(r) && !r.outside);
  return indoors.find((r) => r.house.level === level) ?? indoors[0];
}

/** The drawn outline as a room of its own, in place on the plan, with walls and ceiling like the rooms around it. */
export function roomFromCorners(projectId: string, name: string, corners: Corner[], level: number, home: Room[]): Room {
  const like = likeRoom(home, level);
  const base = createRoom(projectId, {
    ...DEFAULT_ROOM_INPUT,
    name,
    ...(like && { ceilingHeightCm: like.ceilingHeightCm, wallThicknessCm: like.wallThicknessCm, skirtingHeightCm: like.skirtingHeightCm }),
  });
  const compass = gardenCompass(home);
  return {
    ...withShape(base, shapeFromCorners(corners)),
    ...(compass && { compass }),
    house: { xCm: Math.min(...corners.map((c) => c.xCm)), zCm: Math.min(...corners.map((c) => c.zCm)), rotationDeg: 0, level },
  };
}

/** A name nobody in the home has yet: "Bedroom", then "Bedroom 2". */
export function freeName(name: string, rooms: Pick<Room, "name">[]): string {
  const taken = new Set(rooms.map((r) => r.name.trim().toLowerCase()));
  let free = name;
  for (let n = 2; taken.has(free.toLowerCase()); n++) free = `${name} ${n}`;
  return free;
}

/** Common room names for each kind of floor, to pick with a tap. */
export const namesFor = (level: number) =>
  level > 0 ? ["Bedroom", "Bathroom", "Landing", "Ensuite", "Office", "Nursery"] : ["Living room", "Kitchen", "Hallway", "Dining room", "Bathroom", "Utility room", "Bedroom"];
