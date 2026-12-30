import type { ArchitecturalFeature, BayWindowFeature, Room, WindowFeature } from "./types";
import { CATEGORY_META } from "./furniture/catalog";
import { OPEN_VALUE, type DoorLike } from "./doorways";
import { footprintParts, partsOverlap, type Polygon } from "./geometry/furniture";
import { featureDepth, wallFrame, wallToPlan } from "./geometry/room";

/* How far doors and windows can really open. */

type SwingRoom = Pick<Room, "lengthCm" | "widthCm" | "features" | "furniture"> & Partial<Pick<Room, "shape">>;

const LEAF_CM = 4;
/** Even a blocked door gives a little. */
const LEAST_DEG = 10;

const swings = (f: DoorLike) => f.type === "door" ? !f.garage : f.style === "frenchDoors";

/** The leaves of a door standing open at `deg` into this room, on its floor plan. */
export function leavesAt(room: SwingRoom, f: DoorLike, deg: number): Polygon[] {
  const frame = wallFrame(room, f.wall);
  const a = (deg * Math.PI) / 180;
  const pair = f.type === "door" ? f.leaves === 2 : f.leaves !== 1;
  const w = pair ? f.widthCm / 2 : f.widthCm;
  const hinges = pair ? (["left", "right"] as const) : ([f.type === "door" ? f.hinge : "left"] as const);
  return hinges.map((h) => {
    const u0 = h === "left" ? f.offsetCm : f.offsetCm + f.widthCm;
    const dir = h === "left" ? 1 : -1;
    // along the leaf, and through its thickness, back towards the wall
    const [lu, ln] = [dir * Math.cos(a), Math.sin(a)];
    const [tu, tn] = [dir * Math.sin(a) * LEAF_CM, -Math.cos(a) * LEAF_CM];
    const at = (along: number, through: number) => wallToPlan(frame, u0 + lu * along + tu * through, ln * along + tn * through);
    return [at(1, 0), at(w, 0), at(w, 1), at(1, 1)];
  });
}

/**
 * How far a door opens before it meets something: its `openAngleDeg` fully open,
 * or less with what stops it. `next` is the room on the other side, for a door
 * that opens away from this one.
 */
export function roomToOpen(room: SwingRoom, f: DoorLike, next?: { room: SwingRoom; twin: DoorLike } | null): { value: number; by: string | null } {
  const full = OPEN_VALUE(f);
  if (!swings(f)) return { value: full, by: null };
  if (f.swing !== "inward") return next && next.twin.swing === "inward" ? roomToOpen(next.room, next.twin) : { value: full, by: null };
  const top = f.elevationCm + f.heightCm;
  const things = room.furniture
    .filter((p) => !CATEGORY_META[p.category].underlay && p.category !== "person" && p.category !== "curtains" && p.elevationCm < top - 2 && p.elevationCm + p.heightCm > 2)
    .map((p) => ({ name: p.name, shape: footprintParts(p) }));
  const frameOf = (o: ArchitecturalFeature) => {
    const frame = wallFrame(room, o.wall);
    const deep = featureDepth(o);
    return [wallToPlan(frame, o.offsetCm, 0), wallToPlan(frame, o.offsetCm + o.widthCm, 0), wallToPlan(frame, o.offsetCm + o.widthCm, deep), wallToPlan(frame, o.offsetCm, deep)];
  };
  for (const o of room.features)
    if (o.id !== f.id && o.type !== "window" && o.type !== "door" && o.type !== "bayWindow" && featureDepth(o) > 2 && o.elevationCm < top) things.push({ name: o.label, shape: [frameOf(o)] });
  let last = 0;
  for (let deg = 5; deg <= full; deg += 5) {
    const leaves = leavesAt(room, f, deg);
    const hit = things.find((t) => partsOverlap(leaves, t.shape));
    if (hit) return { value: Math.max(LEAST_DEG, last), by: hit.name };
    last = deg;
  }
  return { value: full, by: null };
}

/* -------------------------------- Windows -------------------------------- */

type Glazed = WindowFeature | BayWindowFeature;

/** How a window's sashes move: out on their hinges, or the lower half up. Null when it doesn't open. */
export function windowOpens(f: ArchitecturalFeature): "casement" | "sash" | null {
  if (f.type === "bayWindow") return f.opens === "fixed" ? null : (f.opens ?? "casement");
  if (f.type !== "window" || (f.style && f.style !== "window") || f.opens === "fixed") return null;
  return f.opens ?? "casement";
}

/** `openAngleDeg` of a window fully open: degrees on hinges, per cent for one that slides. */
export const WINDOW_OPEN: Record<"casement" | "sash", number> = { casement: 60, sash: 100 };

/** How far open a window is, 0 to 1. */
export function windowOpenness(f: Glazed): number {
  const how = windowOpens(f);
  return how ? Math.min(1, Math.max(0, (f.openAngleDeg ?? 0) / WINDOW_OPEN[how])) : 0;
}
