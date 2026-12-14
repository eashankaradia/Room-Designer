import { nanoid } from "nanoid";
import type { FurniturePlacement, Room, SavedView, WallId } from "./types";
import { distToSegment, pointInRoom, wallById, wallName, wallsOf, type ShapeRoom } from "./geometry/shape";
import { facingRotation, wallFacedBy } from "./geometry/wallPlace";
import type { Seat } from "./furniture/people";

/** Plan centimetres to scene metres (the room's bounding box is centred on the origin). */
function toScene(room: Pick<Room, "lengthCm" | "widthCm">, xCm: number, yCm: number, zCm: number): [number, number, number] {
  return [(xCm - room.lengthCm / 2) / 100, yCm / 100, (zCm - room.widthCm / 2) / 100];
}

/** How far from a point you can go in a direction before meeting a wall (cm). */
export function distanceToWall(room: ShapeRoom, x: number, z: number, dx: number, dz: number): number {
  let best = Infinity;
  for (const w of wallsOf(room)) {
    const ex = w.b.x - w.a.x;
    const ez = w.b.z - w.a.z;
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((w.a.x - x) * ez - (w.a.z - z) * ex) / den; // along the ray
    const u = ((w.a.x - x) * dz - (w.a.z - z) * dx) / den; // along the wall
    if (t > 1 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.min(best, t);
  }
  return best;
}

/**
 * Look straight at a wall from across the room, far enough back that the whole
 * wall fits on screen (the walls in between are cut away). Stays an orbit view,
 * so you can still turn and zoom from there.
 */
export function wallView(room: Room, wall: WallId, aspect = 1.6): SavedView | null {
  const w = wallById(room, wall);
  if (!w) return null;
  const mid = { x: (w.a.x + w.b.x) / 2, z: (w.a.z + w.b.z) / 2 };
  const H = room.ceilingHeightCm;
  const vfov = (45 * Math.PI) / 180;
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * Math.max(0.4, aspect));
  const margin = 1.12;
  const dist = Math.max(((w.length / 2) * margin) / Math.tan(hfov / 2), ((H / 2) * margin) / Math.tan(vfov / 2));
  const eye = { x: mid.x + w.normal.x * dist, z: mid.z + w.normal.z * dist };
  return {
    id: nanoid(),
    name: `Facing the ${wallName(room, wall).toLowerCase()}`,
    mode: "orbit",
    projection: "perspective",
    position: toScene(room, eye.x, H / 2, eye.z),
    target: toScene(room, mid.x, H / 2, mid.z),
    createdAt: new Date().toISOString(),
  };
}

/** Sit on a seat and look the way it faces: eyes about 72 cm above the seat, near the back cushion. */
export function seatView(room: Room, seat: Seat): SavedView {
  const a = (seat.rotationDeg * Math.PI) / 180;
  const fx = -Math.sin(a);
  const fz = Math.cos(a);
  const eye = { x: seat.xCm - fx * 12, z: seat.zCm - fz * 12 };
  const eyeH = seat.seatCm + 72;
  return {
    id: nanoid(),
    name: "From a seat",
    mode: "walk",
    projection: "perspective",
    position: toScene(room, eye.x, eyeH, eye.z),
    target: toScene(room, eye.x + fx * 300, eyeH - 25, eye.z + fz * 300),
    createdAt: new Date().toISOString(),
  };
}

/**
 * Where a piece stands along the wall its back is against, if it is against
 * one (back within 5 cm, facing into the room).
 */
export function alongWall(room: Room, p: FurniturePlacement): { wall: WallId; leftCm: number; rightCm: number; length: number } | null {
  const w = wallFacedBy(room, p);
  if (!w) return null;
  const turned = Math.abs(((facingRotation(w) - p.rotationDeg + 540) % 360) - 180) > 1;
  if (turned) return null;
  const off = (p.xCm - w.a.x) * w.normal.x + (p.zCm - w.a.z) * w.normal.z - p.depthCm / 2;
  if (Math.abs(off) > 5) return null;
  const along = (p.xCm - w.a.x) * w.dir.x + (p.zCm - w.a.z) * w.dir.z;
  const left = Math.round((along - p.widthCm / 2) * 10) / 10;
  return { wall: w.id, leftCm: left, rightCm: Math.round((w.length - along - p.widthCm / 2) * 10) / 10, length: w.length };
}

/** Move a piece along its wall so its left edge is `leftCm` from the wall's left corner (the back stays where it is). */
export function slideAlongWall(room: Room, p: FurniturePlacement, wall: WallId, leftCm: number): { xCm: number; zCm: number } {
  const w = wallById(room, wall)!;
  const along = (p.xCm - w.a.x) * w.dir.x + (p.zCm - w.a.z) * w.dir.z;
  const d = leftCm + p.widthCm / 2 - along;
  return { xCm: Math.round((p.xCm + w.dir.x * d) * 10) / 10, zCm: Math.round((p.zCm + w.dir.z * d) * 10) / 10 };
}

/** Width / height of the 3D view on screen, so a wall view fits the canvas rather than the window. */
export function viewAspect(): number {
  if (typeof document === "undefined") return 1.6;
  const c = document.querySelector("canvas");
  const w = c?.clientWidth || window.innerWidth;
  const h = c?.clientHeight || window.innerHeight;
  return w / Math.max(1, h);
}

/**
 * A photographer's view of a wall: standing against the opposite side of the
 * room at chest height with a wide lens, so the whole picture is inside the
 * room (used for realistic mock-ups, which shouldn't see the outside).
 */
export function photoView(room: Room, wall: WallId): SavedView | null {
  const w = wallById(room, wall);
  if (!w) return null;
  const mid = { x: (w.a.x + w.b.x) / 2, z: (w.a.z + w.b.z) / 2 };
  const across = distanceToWall(room, mid.x, mid.z, w.normal.x, w.normal.z);
  const back = Number.isFinite(across) ? Math.max(60, across - 25) : 300;
  const eye = { x: mid.x + w.normal.x * back, z: mid.z + w.normal.z * back };
  const H = room.ceilingHeightCm;
  return {
    id: nanoid(),
    name: `Facing the ${wallName(room, wall).toLowerCase()}`,
    mode: "walk",
    projection: "perspective",
    position: toScene(room, eye.x, Math.min(150, H * 0.6), eye.z),
    target: toScene(room, mid.x, Math.min(115, H * 0.48), mid.z),
    createdAt: new Date().toISOString(),
  };
}

/** Standing in each inside corner, looking across the room: the classic interior photo angle. */
export function cornerViews(room: Room): SavedView[] {
  const walls = wallsOf(room);
  const H = room.ceilingHeightCm;
  const cx = walls.reduce((a, w) => a + w.a.x, 0) / walls.length;
  const cz = walls.reduce((a, w) => a + w.a.z, 0) / walls.length;
  const out: SavedView[] = [];
  walls.forEach((w, i) => {
    const prev = walls[(i - 1 + walls.length) % walls.length];
    // only inside corners: the room lies between the two walls' normals
    const bx = prev.normal.x + w.normal.x;
    const bz = prev.normal.z + w.normal.z;
    const len = Math.hypot(bx, bz);
    if (len < 0.5) return;
    const turn = prev.dir.x * w.dir.z - prev.dir.z * w.dir.x;
    if (turn < 0) return; // reflex corner on a clockwise outline
    const eye = { x: w.a.x + (bx / len) * 45, z: w.a.z + (bz / len) * 45 };
    out.push({
      id: nanoid(),
      name: `From the corner of the ${wallName(room, prev.id).toLowerCase()} and ${wallName(room, w.id).toLowerCase()}`,
      mode: "walk",
      projection: "perspective",
      position: toScene(room, eye.x, Math.min(150, H * 0.6), eye.z),
      target: toScene(room, cx, Math.min(95, H * 0.4), cz),
      createdAt: new Date().toISOString(),
    });
  });
  return out;
}

/**
 * Whether a camera stands inside the room, below the ceiling. Realistic
 * mock-ups need this: from outside, the picture shows empty space around the
 * room, and an AI fills that space with more room, making it look bigger.
 */
export function cameraInsideRoom(room: Room, position: [number, number, number], marginCm = 10): boolean {
  const x = position[0] * 100 + room.lengthCm / 2;
  const y = position[1] * 100;
  const z = position[2] * 100 + room.widthCm / 2;
  if (y <= 0 || y >= room.ceilingHeightCm - 5) return false;
  const p = { x, z };
  return pointInRoom(room, p, 0) && wallsOf(room).every((w) => distToSegment(p, w.a, w.b) >= marginCm);
}
