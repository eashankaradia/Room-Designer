import type { FurniturePlacement } from "../types";
import { surfaceHeight, footprintParts, type Polygon } from "../geometry/furniture";
import { distToSegment, outline, pointInRoom, type Pt } from "../geometry/shape";
import { standingOn } from "../furniture/placeOn";
import type { Seat } from "../furniture/people";
import { hasBack } from "../furniture/seating";
import { builtIn, gapTo, inTheWay, type Floor, type FloorRoom } from "./floor";

/**
 * Chairs at a desk or a table. One that is tucked in has to be pulled out
 * before anyone can sit on it, and drawn up again once they do; getting up is
 * the same the other way round. Everything is measured along the chair: how far
 * back it is from where it was put. Nothing about the room is changed.
 */
export interface ChairMove {
  /** The chair, and whatever lies on it. */
  ids: string[];
  /** Which way it faces, in the plan. */
  forward: Pt;
  /** How far back it stands while someone gets in or out (0: there is room enough as it is), and while they sit on it (less than 0: drawn up closer). */
  out: number;
  seated: number;
  /** Pulling it out: where whoever does it ends up, where their hands go (on the chair where it was put), and their way round to the front of it. */
  end: Pt;
  grip: Pt & { y: number };
  way: Pt[];
  /** On the desk or table in front of them, when there is one. */
  table: (Pt & { y: number; desk: boolean }) | null;
}

const MOVABLE = new Set<FurniturePlacement["category"]>(["diningChair", "officeChair", "barStool"]);
/** From the middle of someone sitting to the edge of the table: at least, and when they draw their chair up to it. */
const CHEST = 19;
const DRAWN_UP = 23;
const FURTHEST = 90;

const movable = (f: FurniturePlacement) => MOVABLE.has(f.category) || (f.category === "dressingRoom" && f.params.dressing !== "chaise" && f.widthCm <= 70);

/** What stands in a room apart from one chair, to see where a body fits. The floor people walk on keeps further off than someone squeezing in at a table does. */
class Around {
  private readonly solids: Array<{ f: FurniturePlacement | null; top: number; shape: Polygon }>;
  private readonly walls: Pt[];
  constructor(private readonly room: FloorRoom, except: ReadonlySet<string>) {
    this.solids = [
      ...room.furniture.filter((f) => inTheWay(f) && !except.has(f.id)).flatMap((f) => footprintParts(f).map((shape) => ({ f, top: f.elevationCm + surfaceHeight(f), shape }))),
      ...builtIn(room).map((shape) => ({ f: null, top: 999, shape })),
    ];
    this.walls = outline(room);
  }
  /** How far a point is from the nearest thing or wall. */
  gap(p: Pt): number {
    if (!pointInRoom(this.room, p)) return 0;
    return Math.min(...this.solids.map((s) => gapTo(s.shape, p)), ...this.walls.map((a, i) => distToSegment(p, a, this.walls[(i + 1) % this.walls.length])));
  }
  /** What a point is over, or under, that is higher than `above`. */
  at(p: Pt, above: number) {
    return this.solids.find((s) => s.top > above && gapTo(s.shape, p) === 0);
  }
}

/** Where the chair is, and so whoever sits on it, when it is `back` cm from its place. */
export const chairAt = (s: Pick<Seat, "xCm" | "zCm">, c: Pick<ChairMove, "forward"> | null | undefined, back: number): Pt => ({ x: s.xCm - (c?.forward.x ?? 0) * back, z: s.zCm - (c?.forward.z ?? 0) * back });

/** How someone sits on this chair: how far back it stands then, and the table they sit at. Null for seats that stay where they are. */
export function seatedChair(room: FloorRoom, s: Seat): (Pick<ChairMove, "ids" | "forward" | "seated" | "table"> & { chair: FurniturePlacement; around: Around }) | null {
  const chair = room.furniture.find((f) => f.id === s.pieceId);
  if (!chair || !movable(chair)) return null;
  const ids = [chair.id, ...room.furniture.filter((f) => f.elevationCm > 0.5 && standingOn(f, room)?.id === chair.id).map((f) => f.id)];
  const around = new Around(room, new Set(ids));
  const a = (s.rotationDeg * Math.PI) / 180;
  const forward = { x: -Math.sin(a), z: Math.cos(a) };
  const right = { x: Math.cos(a), z: Math.sin(a) };
  const at = (ahead: number, side: number): Pt => ({ x: s.xCm + forward.x * ahead + right.x * side, z: s.zCm + forward.z * ahead + right.z * side });
  const above = s.seatCm + 8;
  // from the middle of the chair to the edge of what is in front of it, anywhere across someone's chest
  let edge = Infinity;
  let front: ReturnType<Around["at"]>;
  for (let n = -FURTHEST; n < 70 && !front; n += 1) {
    front = [0, -12, 12].map((side) => around.at(at(n, side), above)).find((x) => x);
    // behind the chair already: a wall unit it backs onto, not a table
    if (front && n < -chair.depthCm / 2) front = undefined;
    if (front) edge = n;
  }
  const table = front?.f && front.top < s.seatCm + 50 ? { ...at(edge + 13, 0), y: front.top, desk: front.f.category === "desk" || front.f.category === "dressingTable" } : null;
  let seated = Math.max(0, CHEST - edge);
  if (!seated && table && edge > DRAWN_UP) {
    // draw it up, as far as its front corners fit under the table
    const wide = chair.widthCm / 2 + 6;
    const under = edge + 4;
    if ([-wide, wide].every((side) => around.at(at(under, side), above)?.f === front!.f)) seated = -Math.min(25, edge - DRAWN_UP);
  }
  return { ids, forward, seated, table, chair, around };
}

/** How to get onto a chair that has to be moved for it, with where to stand first. Null when it can stay put, or there's no room to pull it out. */
export function chairMove(room: FloorRoom, floor: Floor, s: Seat): { move: ChairMove; stand: Pt | null } | null {
  const sits = seatedChair(room, s);
  if (!sits) return null;
  const { chair, around, forward, seated, ids, table } = sits;
  const right = { x: forward.z, z: -forward.x };
  const half = { w: chair.widthCm / 2, d: chair.depthCm / 2 };
  const at = (back: number, ahead: number, side: number): Pt => ({ x: s.xCm + forward.x * (ahead - back) + right.x * side, z: s.zCm + forward.z * (ahead - back) + right.z * side });
  const base = { ids, forward, seated, table };
  const top = (chair.category === "barStool" && !hasBack(chair)) || chair.heightCm < s.seatCm + 15 ? s.seatCm : chair.elevationCm + chair.heightCm - 4;
  const grip = { ...at(0, 5 - half.d, 0), y: top };
  const stay: ChairMove = { ...base, out: 0, end: at(0, 0, 0), grip, way: [] };
  for (const spare of [13, 9]) {
    let out = Math.max(0, Math.ceil(seated));
    while (out <= FURTHEST && around.gap(at(out, half.d + 12, 0)) < spare) out += 2;
    if (out === 0) return { move: stay, stand: null };
    // the chair itself has to fit there
    if (out > FURTHEST || [-half.w + 3, 0, half.w - 3].some((side) => around.gap(at(out, 2 - half.d, side)) < 1)) continue;
    const found: Array<{ room: number; stand: Pt; end: Pt; way: Pt[] }> = [];
    for (const side of [1, -1]) {
      const round = [at(out, 0, side * (half.w + 13)), at(out, half.d + 8, side * (half.w + 9)), at(out, half.d + 12, 0)];
      const tight = Math.min(...round.map((p) => around.gap(p)));
      if (tight < 8) continue;
      // from behind it if there's room to step back, otherwise from beside it
      const behind = floor.nearest(at(0, -half.d - 23, 0), 8);
      if (behind) {
        const end = { x: behind.x - forward.x * out, z: behind.z - forward.z * out };
        const corner = at(out, -half.d - 18, side * (half.w + 13));
        if (around.gap(end) >= 14 && around.gap(corner) >= 9) found.push({ room: 100 + tight, stand: behind, end, way: [corner, ...round] });
      }
      const beside = floor.nearest(at(0, -half.d * 0.6, side * (half.w + 23)), 10);
      if (beside) found.push({ room: tight, stand: beside, end: beside, way: round });
    }
    if (!found.length) continue;
    const best = found.reduce((a, b) => (b.room > a.room ? b : a));
    return { move: { ...base, out, end: best.end, grip, way: best.way }, stand: best.stand };
  }
  return null;
}
