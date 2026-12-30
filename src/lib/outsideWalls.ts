import { alignFloors } from "./alignFloors";
import { isGarden } from "./garden/boundaries";
import { openingRect, type Rect } from "./geometry/room";
import { outerCorners, outline, pointInPolygon, type Pt } from "./geometry/shape";
import { decomposeWall } from "./geometry/walls";
import { isOutside, roomToHouse } from "./house";
import { houseWalls, type HouseWall } from "./sharedDoors";
import type { Room, WallId } from "./types";

/**
 * Which walls are on the outside of the house. This is the one place that
 * decides it: whatever dresses the outside (brick, render, cladding) goes on
 * the stretches marked `outside` here, and nowhere else.
 *
 * The back of a wall is inside the house when, just beyond it, there is
 *  - another room on the same floor, or a gap too thin to be outdoors;
 *  - a space closed in by rooms on every side; or
 *  - space nobody has drawn, with a room's depth of the house above or below
 *    it (a landing, say). A window or a door out in that stretch means it is
 *    outdoors after all, over a lower part of the house.
 */

/** Walls closer together than this have no outdoors between them. */
const GAP_CM = 40;
/** How deep undrawn space over (or under) another floor must be to count as part of the house: more than a bay sticks out, less than a landing. */
const DEEP_CM = [60, 100, 150];
/** How far apart the wall is looked at, and how exactly its changes are found. */
const STEP_CM = 5;
const EXACT_CM = 0.1;
/** Squares used to find spaces closed in by rooms. */
const CELL_CM = 10;
/** Cracks up to twice this wide don't let the outdoors in. */
const CRACK_CM = 15;

/** A stretch of a wall's back, along the wall from its left end seen from inside the room (cm). */
export interface BackRun {
  x0: number;
  x1: number;
  outside: boolean;
}

/** The back of one wall. */
export interface WallBack {
  /** From one outer corner to the other, so they reach past the wall's own ends (0 and its length) at outward corners. */
  runs: BackRun[];
  /** Where the next room's own wall is in the way, so there is no back to see (along the wall, up from the floor). */
  covered: Rect[];
}

type Side = "outside" | "inside" | "undrawn";

interface Floor {
  walls: { room: Room; wall: HouseWall }[];
  /** Outer edges of its rooms. */
  edges: Pt[][];
  closedIn: (p: Pt) => boolean | null;
}

const within = (edges: Pt[][], p: Pt, eps = 0) => edges.some((e) => pointInPolygon(e, p, eps));

/** Is a point in a space with rooms on every side? Null when it is in or right beside a room. */
function closedInBy(edges: Pt[][]): (p: Pt) => boolean | null {
  const all = edges.flat();
  const x0 = Math.min(...all.map((p) => p.x)) - 60;
  const z0 = Math.min(...all.map((p) => p.z)) - 60;
  const nx = Math.ceil((Math.max(...all.map((p) => p.x)) + 60 - x0) / CELL_CM);
  const nz = Math.ceil((Math.max(...all.map((p) => p.z)) + 60 - z0) / CELL_CM);
  // 0 space, 1 a room, 2 outdoors
  const cells = new Uint8Array(nx * nz);
  const boxes = edges.map((e) => ({ e, x0: Math.min(...e.map((p) => p.x)) - CRACK_CM, x1: Math.max(...e.map((p) => p.x)) + CRACK_CM, z0: Math.min(...e.map((p) => p.z)) - CRACK_CM, z1: Math.max(...e.map((p) => p.z)) + CRACK_CM }));
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const p = { x: x0 + (i + 0.5) * CELL_CM, z: z0 + (j + 0.5) * CELL_CM };
      if (boxes.some((b) => p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1 && pointInPolygon(b.e, p, CRACK_CM))) cells[j * nx + i] = 1;
    }
  const queue = [0];
  cells[0] = 2;
  while (queue.length) {
    const c = queue.pop()!;
    const i = c % nx;
    const next = [i > 0 ? c - 1 : -1, i < nx - 1 ? c + 1 : -1, c - nx, c + nx];
    for (const n of next)
      if (n >= 0 && n < cells.length && cells[n] === 0) {
        cells[n] = 2;
        queue.push(n);
      }
  }
  return (p) => {
    const i = Math.floor((p.x - x0) / CELL_CM);
    const j = Math.floor((p.z - z0) / CELL_CM);
    if (i < 0 || j < 0 || i >= nx || j >= nz) return false;
    const c = cells[j * nx + i];
    return c === 1 ? null : c === 0;
  };
}

/** Does this stretch of wall have a window, or a door marked as leading out? */
const looksOut = (room: Room, wall: WallId, x0: number, x1: number) =>
  room.features.some((f) => {
    if (f.wall !== wall || (f.type !== "window" && f.type !== "bayWindow" && f.type !== "balcony" && !(f.type === "railing" && f.outside) && !(f.type === "door" && (f.leadsOutside || f.toGarden || f.garage)))) return false;
    if ("sharedId" in f && f.sharedId && !(f.type === "door" && f.toGarden)) return false;
    const mid = f.offsetCm + f.widthCm / 2;
    return mid > x0 && mid < x1;
  });

/** The backs of every wall of a home, by room and then wall, with its floors lined up as they are drawn (`alignFloors`). Gardens have none. */
export function outsideWalls(rooms: Room[]): Map<string, Record<WallId, WallBack>> {
  const aligned = alignFloors(rooms);
  const home = rooms.filter((r) => !isGarden(r)).map((r) => ({ ...r, house: aligned.get(r.id)!.house }));
  const thick = (r: Room, id: WallId) => aligned.get(r.id)!.walls[id] ?? r.wallThicknessCm;
  const edgeOf = new Map(home.map((r) => [r.id, outerCorners(r, (id) => thick(r, id)).map((p) => roomToHouse(r, p.x, p.z))] as const));
  const floors = new Map<number, Floor>();
  for (const level of new Set(home.map((r) => r.house.level))) {
    const here = home.filter((r) => r.house.level === level);
    const edges = here.map((r) => edgeOf.get(r.id)!);
    floors.set(level, { walls: here.flatMap((room) => houseWalls(room).map((wall) => ({ room, wall }))), edges, closedIn: closedInBy(edges) });
  }

  return new Map(home.map((room) => {
    const floor = floors.get(room.house.level)!;
    // a garage or shed beside the house isn't a floor of it
    const otherFloors = isOutside(room) ? [] : home.filter((r) => r.house.level !== room.house.level && !isOutside(r)).map((r) => edgeOf.get(r.id)!);
    const corners = edgeOf.get(room.id)!;
    const walls = houseWalls(room);
    return [room.id, Object.fromEntries(walls.map((w, i) => {
      const t = thick(room, w.id);
      const along = (p: Pt) => (p.x - w.a.x) * w.dir.x + (p.z - w.a.z) * w.dir.z;
      const [from, to] = [along(corners[i]), along(corners[(i + 1) % corners.length])];
      const beyond = (u: number, d: number): Pt => ({ x: w.a.x + w.dir.x * u - w.normal.x * (t + d), z: w.a.z + w.dir.z * u - w.normal.z * (t + d) });
      const sideAt = (u: number): Side | null => {
        for (const d of [1, 5, 10, 15, 20, 25, 30, 35, GAP_CM]) if (within(floor.edges, beyond(u, d))) return "inside";
        const closed = floor.closedIn(beyond(u, 30));
        if (closed === null) return null;
        if (closed) return "undrawn";
        return DEEP_CM.every((d) => within(otherFloors, beyond(u, d), 1)) ? "undrawn" : "outside";
      };

      // look along the wall, then close in on each place it changes
      const n = Math.max(2, Math.ceil((to - from) / STEP_CM));
      const seen = Array.from({ length: n }, (_, k) => {
        const u = from + ((k + 0.5) * (to - from)) / n;
        return { u, side: sideAt(u) };
      });
      const known = seen.filter((s): s is { u: number; side: Side } => s.side !== null);
      const runs: { x0: number; x1: number; side: Side }[] = [];
      for (const s of known) {
        const last = runs[runs.length - 1];
        if (last?.side === s.side) {
          last.x1 = s.u;
          continue;
        }
        let at = from;
        if (last) {
          let [a, b] = [last.x1, s.u];
          while (b - a > EXACT_CM) {
            const mid = (a + b) / 2;
            // undecided is close beside a room but not up against it, so it goes with the side that isn't
            const side = sideAt(mid) ?? (last.side === "inside" ? s.side : last.side);
            if (side === last.side) a = mid;
            else b = mid;
          }
          at = last.x1 = (a + b) / 2;
        }
        runs.push({ x0: at, x1: s.u, side: s.side });
      }
      if (runs.length) runs[runs.length - 1].x1 = to;
      else runs.push({ x0: from, x1: to, side: "outside" });

      const backs: BackRun[] = [];
      for (const r of runs) {
        const outside = r.side === "outside" || (r.side === "undrawn" && looksOut(room, w.id, r.x0, r.x1));
        const last = backs[backs.length - 1];
        if (last?.outside === outside) last.x1 = r.x1;
        else backs.push({ x0: r.x0, x1: r.x1, outside });
      }

      const covered = floor.walls.flatMap(({ room: o, wall: ow }) => {
        if (o.id === room.id || ow.normal.x * w.normal.x + ow.normal.z * w.normal.z > -0.999) return [];
        // this wall's back is on or past the face the next room sees
        const apart = -((ow.a.x - w.a.x) * w.normal.x + (ow.a.z - w.a.z) * w.normal.z);
        if (apart < -5 || apart > t + 0.5) return [];
        const end = along(ow.a);
        const openings = [
          ...o.features.filter((f) => f.wall === ow.id).map(openingRect).filter((r): r is Rect => r !== null),
          // where stairs arrive through it
          ...(o.wells?.gaps ?? []).filter((g) => g.wall === ow.id).map((g) => ({ x0: g.x0, x1: g.x1, y0: 0, y1: g.heightCm })),
        ];
        return decomposeWall(0, ow.length, o.ceilingHeightCm, openings)
          .map((r) => ({ x0: Math.max(from, end - r.x1), x1: Math.min(to, end - r.x0), y0: r.y0, y1: r.y1 }))
          .filter((r) => r.x1 - r.x0 > 0.01);
      });
      return [w.id, { runs: backs, covered }];
    }))] as const;
  }));
}

let last: { key: string; backs: ReturnType<typeof outsideWalls> } | null = null;
/** `outsideWalls`, worked out again only when a room's shape, place or openings change: moving furniture or switching a lamp doesn't. */
export function outsideWallsOf(rooms: Room[]): ReturnType<typeof outsideWalls> {
  const key = JSON.stringify(rooms.map((r) => [r.id, r.kind, r.outside, r.house, outline(r), r.lengthCm, r.widthCm, r.wallThicknessCm, r.ceilingHeightCm, r.wells?.gaps,
    r.features.map((f) => [f.type, f.wall, openingRect(f), "sharedId" in f && f.sharedId, f.type === "door" && [f.leadsOutside, f.toGarden, !!f.garage], f.type === "railing" && f.outside])]));
  if (last?.key !== key) last = { key, backs: outsideWalls(rooms) };
  return last.backs;
}

/** What is behind one place along a wall. */
export const isOutsideAt = (back: WallBack | undefined, x: number): boolean => !back || (back.runs.find((r) => x < r.x1) ?? back.runs[back.runs.length - 1]).outside;
