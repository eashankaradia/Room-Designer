import type { FurniturePlacement, Room } from "../types";
import { footprint, isAccessory, sitsOnAPiece } from "../geometry/furniture";
import { pointInPolygon, pointInRoom, wallsOf, type Pt } from "../geometry/shape";
import { distanceToWall } from "../views";

/**
 * Where a photographer would stand. Every shot is taken with the camera held
 * level, so walls and door frames stay upright; the view is raised or lowered by
 * shifting the lens, as architectural photographers do. Lengths are in cm on the
 * room's plan, heights above the floor.
 */
export interface Shot {
  eye: { x: number; y: number; z: number };
  /** The middle of the picture. */
  target: { x: number; y: number; z: number };
  /** Full-frame focal length. */
  focalMm: number;
  fStop: number;
  /** What is in focus, if not the target. */
  focusCm?: number;
  /** The camera stands behind a wall it can see through, this far from the inside of the room. */
  behindCm?: number;
}

export type ShotId = "view" | "wide" | "eye" | "corner" | "closeup" | "presentation";
export const SHOTS: Array<{ id: ShotId; label: string; about: string }> = [
  { id: "wide", label: "Wide interior", about: "As much of the room as fits without stretching it, 20 mm" },
  { id: "eye", label: "Eye level", about: "How the room looks when you stand in it, 35 mm" },
  { id: "corner", label: "Corner", about: "Across the room from a corner, 26 mm" },
  { id: "closeup", label: "Furniture close-up", about: "One piece, with the background a little soft, 60 mm" },
  { id: "presentation", label: "Presentation", about: "Straight on to the main wall, 32 mm" },
];

export type PhotoShape = "landscape" | "wide" | "portrait";
export const SHAPES: Record<PhotoShape, { label: string; ratio: number }> = {
  landscape: { label: "3:2", ratio: 3 / 2 },
  wide: { label: "16:9", ratio: 16 / 9 },
  portrait: { label: "4:5", ratio: 4 / 5 },
};

const FILM_MM = 36;
/** Tangent of half the angle of view, across and up. */
export function halfAngles(focalMm: number, ratio: number) {
  const long = FILM_MM / 2 / focalMm;
  return ratio >= 1 ? { across: long, up: long / ratio } : { across: long * ratio, up: long };
}

/** How far a lens can shift, as a share of the picture's height. */
const MOST_SHIFT = 0.42;

/** The camera for a shot: level, with the picture moved up or down by `shift` of its height; `tiltRad` only when a shift can't reach. */
export function lensFor(shot: Shot, ratio: number) {
  const dx = shot.target.x - shot.eye.x;
  const dz = shot.target.z - shot.eye.z;
  const away = Math.max(1, Math.hypot(dx, dz));
  const slope = (shot.target.y - shot.eye.y) / away;
  const { up } = halfAngles(shot.focalMm, ratio);
  const wanted = slope / (2 * up);
  const shift = Math.max(-MOST_SHIFT, Math.min(MOST_SHIFT, wanted));
  return { shift, tiltRad: Math.atan(slope) - Math.atan(shift * 2 * up), up, away };
}

const stands = (room: Room) => room.furniture.filter((p) => !sitsOnAPiece(p));
const bulk = (p: FurniturePlacement) => Math.cbrt(p.widthCm * p.depthCm * Math.max(20, p.heightCm));
const facing = (p: FurniturePlacement): Pt => {
  const a = (p.rotationDeg * Math.PI) / 180;
  return { x: -Math.sin(a), z: Math.cos(a) };
};

/** Can someone hold a camera here? In the room, and not inside a wardrobe or a plant. */
function clear(room: Room, x: number, y: number, z: number) {
  if (!pointInRoom(room, { x, z })) return false;
  return !stands(room).some((p) => p.elevationCm + p.heightCm > y - 25 && p.elevationCm < y + 15 && pointInPolygon(footprint({ ...p, widthCm: p.widthCm + 30, depthCm: p.depthCm + 30 }), { x, z }));
}

/** Is something else in the way of seeing the middle of a piece? */
function hidden(room: Room, eye: Shot["eye"], p: FurniturePlacement) {
  const aim = p.elevationCm + p.heightCm * 0.6;
  return stands(room).some((o) => {
    if (o.id === p.id || o.category === "rug") return false;
    const poly = footprint(o);
    for (let t = 0.08; t < 0.95; t += 0.04) {
      const y = eye.y + (aim - eye.y) * t;
      if (o.elevationCm + o.heightCm < y || o.elevationCm > y) continue;
      if (pointInPolygon(poly, { x: eye.x + (p.xCm - eye.x) * t, z: eye.z + (p.zCm - eye.z) * t })) return true;
    }
    return false;
  });
}

/** How much a picture shows, and how well: big pieces whole and unhidden, their fronts, and the windows from the side. */
export function worth(room: Room, shot: Shot, ratio: number): number {
  const { across } = halfAngles(shot.focalMm, ratio);
  const d = { x: shot.target.x - shot.eye.x, z: shot.target.z - shot.eye.z };
  const len = Math.hypot(d.x, d.z) || 1;
  const f = { x: d.x / len, z: d.z / len };
  const place = (q: Pt) => {
    const x = q.x - shot.eye.x;
    const z = q.z - shot.eye.z;
    const depth = x * f.x + z * f.z;
    return { depth, side: (x * -f.z + z * f.x) / Math.max(1, depth) / across };
  };
  let sum = 0;
  for (const p of room.furniture) {
    if (p.category === "rug" || isAccessory(p)) continue;
    const at = place({ x: p.xCm, z: p.zCm });
    if (at.depth < 40) continue;
    const corners = footprint(p).map(place);
    const inside = corners.filter((c) => c.depth > 20 && Math.abs(c.side) < 1).length / 4;
    if (!inside) continue;
    const front = facing(p);
    const turned = -(front.x * f.x + front.z * f.z);
    let v = bulk(p) * inside * (0.75 + 0.35 * turned);
    if (hidden(room, shot.eye, p)) v *= 0.35;
    sum += v;
    // something big right in front of the camera fills the picture
    if (at.depth < 130 && p.heightCm > 70 && Math.abs(at.side) < 1) sum -= bulk(p) * 1.4 * (1 - at.depth / 160);
  }
  for (const o of room.features) {
    if (o.type !== "window") continue;
    const w = wallsOf(room).find((x) => x.id === o.wall);
    if (!w) continue;
    const mid = o.offsetCm + o.widthCm / 2;
    const at = place({ x: w.a.x + w.dir.x * mid, z: w.a.z + w.dir.z * mid });
    if (at.depth > 40 && Math.abs(at.side) < 1) sum += 45;
  }
  return sum;
}

function middle(room: Room): Pt {
  const ws = wallsOf(room);
  const things = stands(room).filter((p) => !isAccessory(p));
  const c = ws.reduce((a, w) => ({ x: a.x + w.a.x / ws.length, z: a.z + w.a.z / ws.length }), { x: 0, z: 0 });
  if (!things.length) return c;
  const total = things.reduce((a, p) => a + bulk(p), 0);
  const t = things.reduce((a, p) => ({ x: a.x + (p.xCm * bulk(p)) / total, z: a.z + (p.zCm * bulk(p)) / total }), { x: 0, z: 0 });
  return { x: (c.x + t.x) / 2, z: (c.z + t.z) / 2 };
}

/** From each inside corner, as far into it as there is room to stand. */
function fromCorners(room: Room, y: number, targetY: number, focalMm: number, fStop: number): Shot[] {
  const walls = wallsOf(room);
  const mid = middle(room);
  const out: Shot[] = [];
  walls.forEach((w, i) => {
    const prev = walls[(i - 1 + walls.length) % walls.length];
    const bx = prev.normal.x + w.normal.x;
    const bz = prev.normal.z + w.normal.z;
    const len = Math.hypot(bx, bz);
    if (len < 0.5 || prev.dir.x * w.dir.z - prev.dir.z * w.dir.x < 0) return;
    for (let into = 32; into < 220; into += 14) {
      const x = w.a.x + (bx / len) * into;
      const z = w.a.z + (bz / len) * into;
      if (!clear(room, x, y, z)) continue;
      for (const turn of [-14, -7, 0, 7, 14]) {
        const a = (turn * Math.PI) / 180;
        const dx = mid.x - x;
        const dz = mid.z - z;
        out.push({ eye: { x, y, z }, target: { x: x + dx * Math.cos(a) - dz * Math.sin(a), y: targetY, z: z + dx * Math.sin(a) + dz * Math.cos(a) }, focalMm, fStop });
      }
      break;
    }
  });
  return out;
}

/** From along each wall, as someone standing in the room would look across it. */
function standing(room: Room, y: number, lowest: number, focalMm: number, fStop: number, ratio: number): Shot[] {
  // the lens can look down only so far before the camera itself would have to tilt
  const reach = MOST_SHIFT * 0.98 * 2 * halfAngles(focalMm, ratio).up;
  const mid = middle(room);
  return wallsOf(room).flatMap((w) =>
    [0.25, 0.4, 0.5, 0.6, 0.75].flatMap((share) => {
      const x = w.a.x + w.dir.x * w.length * share + w.normal.x * 35;
      const z = w.a.z + w.dir.z * w.length * share + w.normal.z * 35;
      const dx = mid.x - x;
      const dz = mid.z - z;
      if (Math.hypot(dx, dz) < 90 || !clear(room, x, y, z)) return [];
      const targetY = Math.max(lowest, y - reach * Math.hypot(dx, dz));
      return [-24, -12, 0, 12, 24].map((turn) => {
        const a = (turn * Math.PI) / 180;
        return { eye: { x, y, z }, target: { x: x + dx * Math.cos(a) - dz * Math.sin(a), y: targetY, z: z + dx * Math.sin(a) + dz * Math.cos(a) }, focalMm, fStop };
      });
    }),
  );
}

/** Straight across to each wall, standing back far enough to fit it: through the wall behind if the room is small. */
function straightOn(room: Room, y: number, targetY: number, focalMm: number, fStop: number, ratio: number, fill: number, mostBehind: number): Shot[] {
  const { across, up } = halfAngles(focalMm, ratio);
  const mid = middle(room);
  return wallsOf(room).flatMap((w) => {
    if (w.length < 120) return [];
    const along = Math.max(w.length * 0.3, Math.min(w.length * 0.7, (mid.x - w.a.x) * w.dir.x + (mid.z - w.a.z) * w.dir.z));
    const at = { x: w.a.x + w.dir.x * along, z: w.a.z + w.dir.z * along };
    const space = distanceToWall(room, at.x, at.z, w.normal.x, w.normal.z);
    if (!Number.isFinite(space)) return [];
    const wanted = Math.max((w.length * fill) / 2 / across, (room.ceilingHeightCm * 0.8) / 2 / up);
    let back = Math.min(wanted, space + mostBehind);
    let behindCm: number | undefined;
    if (back > space - 20) {
      if (mostBehind > 0) {
        behindCm = back - space;
        if (behindCm < 25) back = space + (behindCm = 25);
      } else back = space - 20;
    }
    if (behindCm === undefined && !clear(room, at.x + w.normal.x * back, y, at.z + w.normal.z * back)) return [];
    return [{ eye: { x: at.x + w.normal.x * back, y, z: at.z + w.normal.z * back }, target: { x: at.x, y: targetY, z: at.z }, focalMm, fStop, behindCm }];
  });
}

const HEROES: FurniturePlacement["category"][] = ["sofa", "bed", "armchair", "diningTable", "coffeeTable"];

/** One piece from the side of its front, near enough to see what it is made of. */
function closeUp(room: Room, ratio: number, chosenId?: string | null): Shot | null {
  const things = room.furniture.filter((p) => p.category !== "rug");
  const rank = (p: FurniturePlacement) => (HEROES.includes(p.category) ? 10 - HEROES.indexOf(p.category) : 0) * 1000 + bulk(p);
  const hero = things.find((p) => p.id === chosenId) ?? [...things].sort((a, b) => rank(b) - rank(a))[0];
  if (!hero) return null;
  const f = facing(hero);
  const { across } = halfAngles(60, ratio);
  const size = Math.max(45, Math.min(190, hero.widthCm * 0.8), hero.heightCm * 0.8 * ratio);
  const want = size / 2 / across;
  const top = hero.elevationCm + hero.heightCm;
  const y = Math.max(60, Math.min(room.ceilingHeightCm - 40, hero.elevationCm > 60 ? hero.elevationCm + hero.heightCm / 2 : top + 22));
  let best: { shot: Shot; score: number } | null = null;
  for (const turn of [-38, 38, -26, 26, -52, 52, 0, -70, 70]) {
    const a = (turn * Math.PI) / 180;
    const d = { x: f.x * Math.cos(a) - f.z * Math.sin(a), z: f.x * Math.sin(a) + f.z * Math.cos(a) };
    for (let away = want; away > 60; away -= 20) {
      const eye = { x: hero.xCm + d.x * away, y, z: hero.zCm + d.z * away };
      if (!clear(room, eye.x, y, eye.z)) continue;
      // nearer than wanted: a wider lens, but never wide enough to distort the piece
      const focalMm = Math.max(38, 60 * (away / want));
      const target = { x: hero.xCm, y: hero.elevationCm + hero.heightCm * 0.5, z: hero.zCm };
      const front = Math.max(30, away - Math.min(hero.widthCm, hero.depthCm) * 0.3);
      const score = away / want - Math.abs(Math.abs(turn) - 36) / 90 - (hidden(room, eye, hero) ? 0.8 : 0);
      if (!best || score > best.score) best = { score, shot: { eye, target, focalMm: Math.round(focalMm), fStop: 4, focusCm: front } };
      break;
    }
  }
  return best?.shot ?? null;
}

/** The best place in this room for a kind of picture, or null when there is nowhere to stand. */
export function shotFor(room: Room, id: Exclude<ShotId, "view">, ratio: number, chosenId?: string | null): Shot | null {
  if (id === "closeup") return closeUp(room, ratio, chosenId);
  const H = room.ceilingHeightCm;
  const y = (v: number) => Math.min(v, H * 0.62);
  const options =
    id === "wide" ? fromCorners(room, y(128), Math.min(104, H * 0.42), 20, 11)
    : id === "corner" ? fromCorners(room, y(122), Math.min(92, H * 0.38), 26, 8)
    : id === "eye" ? standing(room, y(152), Math.min(88, H * 0.36), 35, 5.6, ratio)
    : straightOn(room, y(118), H * 0.43, 32, 11, ratio, 1.02, 260);
  let best: Shot | null = null;
  let score = -Infinity;
  for (const s of options) {
    const v = worth(room, s, ratio);
    if (v > score) [best, score] = [s, v];
  }
  return best;
}

/** The view on screen as a photo, if the camera is standing in the room: its angle of view kept, but never wider than a real lens would be used. */
export function shotOfView(room: Room, view: { position: [number, number, number]; target: [number, number, number] }, fovDeg: number, ratio: number): Shot | null {
  const plan = (p: [number, number, number]) => ({ x: p[0] * 100 + room.lengthCm / 2, y: p[1] * 100, z: p[2] * 100 + room.widthCm / 2 });
  const eye = plan(view.position);
  if (!pointInRoom(room, eye) || eye.y < 5 || eye.y > room.ceilingHeightCm - 5) return null;
  const up = Math.tan((fovDeg * Math.PI) / 360);
  const focalMm = ratio >= 1 ? FILM_MM / 2 / (up * ratio) : FILM_MM / 2 / up;
  const to = plan(view.target);
  const d = { x: to.x - eye.x, y: to.y - eye.y, z: to.z - eye.z };
  const len = Math.hypot(d.x, d.z);
  if (len < 1e-3) return null;
  // focus on the far side of the room's middle, wherever the view's own target sits
  const reach = Math.max(120, Math.min(600, distanceToWall(room, eye.x, eye.z, d.x / len, d.z / len) * 0.7));
  const k = reach / len;
  return { eye, target: { x: eye.x + d.x * k, y: eye.y + d.y * k, z: eye.z + d.z * k }, focalMm: Math.max(18, Math.min(85, focalMm)), fStop: 8 };
}
