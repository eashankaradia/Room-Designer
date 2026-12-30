import type { BalconyFeature, RailingFeature, BayWindowFeature, DoorFeature, ExteriorWall, Room, WallId, WindowFeature } from "../types";
import { fromWallFinish } from "../exterior/walls";
import { alignFloors } from "../alignFloors";
import { houseRect, roomToHouse, SLAB_CM, storeyHeights } from "../house";
import { openingRect, type Rect } from "../geometry/room";
import { outerCorners, outline, pointInPolygon, type Pt } from "../geometry/shape";
import { resolveWallFinish } from "../materials/walls";
import { houseWalls, type HouseWall } from "../sharedDoors";
import { openingOf, seeThrough, turnY } from "../doorways";
import { boundaryOf, isGarden } from "./boundaries";

/**
 * The house and its gardens seen from outside, as one place: which windows look
 * onto a garden, and what the outside of the house looks like from one. It all
 * comes from where the rooms are in the house plan, so nothing has to line up
 * exactly or be marked as a "house wall" first.
 */

/** Rooms whose walls are closer together than this have one wall between them, not a gap you could see into. */
const SAME_WALL_CM = 40;
/** Gardens closer together than this are drawn together. */
const BESIDE_CM = 60;

const dot = (a: Pt, b: Pt) => a.x * b.x + a.z * b.z;
const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, z: a.z - b.z });
const housePts = (r: Room, pts: Pt[]) => pts.map((p) => roomToHouse(r, p.x, p.z));

/** Where the house plan's origin is in a room's own plan, and the turn (degrees, three.js rotation.y) that draws the house around it. */
export function houseInRoom(room: Pick<Room, "lengthCm" | "widthCm" | "house">): { x: number; z: number; turnDeg: number } {
  const o = roomToHouse(room, 0, 0);
  const at = turnY(-o.x, -o.z, room.house.rotationDeg);
  return { x: at.x, z: at.z, turnDeg: room.house.rotationDeg };
}

/** This garden and every other one of the home that joins on to it (a front garden and its driveway), this one first. */
export function gardensTogether(garden: Room, rooms: Room[]): Room[] {
  const out = [garden];
  const left = rooms.filter((r) => r.id !== garden.id && r.projectId === garden.projectId && isGarden(r) && r.house.level === garden.house.level);
  for (let i = 0; i < out.length; i++) {
    const a = houseRect(out[i]);
    for (const r of [...left]) {
      const b = houseRect(r);
      if (a.x0 - BESIDE_CM > b.x1 || b.x0 - BESIDE_CM > a.x1 || a.z0 - BESIDE_CM > b.z1 || b.z0 - BESIDE_CM > a.z1) continue;
      out.push(r);
      left.splice(left.indexOf(r), 1);
    }
  }
  return out;
}

/* ----------------------------- Looking out ----------------------------- */

export type OutsideOpening = DoorFeature | WindowFeature | BayWindowFeature;
/** Somewhere to see out from: also where there is only a handrail. */
export type WayOut = OutsideOpening | RailingFeature;

const blocked = (a: Pt, b: Pt, walls: Pt[][]) => {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 15);
  for (let i = 0; i <= n; i++) {
    const p = { x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n };
    if (walls.some((w) => pointInPolygon(w, p, 0))) return true;
  }
  return false;
};

/** Points to look for in a garden: its corners and the middles of its sides, a little way in, and its middle. */
function lookFor(garden: Room): Pt[] {
  const pts = outline(garden);
  const c = { x: pts.reduce((n, p) => n + p.x, 0) / pts.length, z: pts.reduce((n, p) => n + p.z, 0) / pts.length };
  const edge = pts.flatMap((p, i) => {
    const q = pts[(i + 1) % pts.length];
    return [p, { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 }];
  });
  return housePts(garden, [c, ...edge.map((p) => ({ x: p.x + (c.x - p.x) * 0.06, z: p.z + (c.z - p.z) * 0.06 }))]);
}

/**
 * The windows and glazed or open outside doors of a room you can see a garden
 * through: the garden is in front of them, however far off, with none of the
 * house in the way. Upstairs windows look down on it. `closing` are doors (by
 * shared id) on their way shut, which can still be seen under.
 */
export function openingsOntoGardens(room: Room, rooms: Room[], closing: string[] = []): { opening: WayOut; gardens: Room[] }[] {
  if (isGarden(room)) return [];
  const home = rooms.filter((r) => r.projectId === room.projectId);
  const gardens = home.filter((r) => isGarden(r) && r.house.level <= room.house.level);
  if (!gardens.length) return [];
  const targets = gardens.map((g) => ({ g, pts: lookFor(g) }));
  const house = home.filter((r) => !isGarden(r) && r.house.level === room.house.level).map((r) => housePts(r, outline(r)));
  const walls = houseWalls(room);
  const out: { opening: WayOut; gardens: Room[] }[] = [];
  for (const f of room.features) {
    if (f.type !== "window" && f.type !== "bayWindow" && f.type !== "door" && !(f.type === "railing" && f.outside)) continue;
    if (f.type === "door" && !((seeThrough(f) || closing.includes(f.sharedId ?? f.id)) && (f.toGarden || f.leadsOutside))) continue;
    const w = walls.find((x) => x.id === f.wall);
    if (!w) continue;
    const away = { x: -w.normal.x, z: -w.normal.z };
    const u = f.offsetCm + f.widthCm / 2;
    const from = { x: w.a.x + w.dir.x * u + away.x * (room.wallThicknessCm + 1), z: w.a.z + w.dir.z * u + away.z * (room.wallThicknessCm + 1) };
    const seen = targets.filter(({ g, pts }) => {
      if (f.sharedId && g.features.some((x) => x.sharedId === f.sharedId)) return true;
      return pts.some((p) => {
        const d = sub(p, from);
        const front = dot(d, away);
        return front > 5 && front > 0.2 * Math.hypot(d.x, d.z) && !blocked(from, p, house);
      });
    });
    if (seen.length) out.push({ opening: f, gardens: seen.map((s) => s.g) });
  }
  return out;
}

/** The see-through part of an opening on its wall, wall-local cm. */
export const outsideRect = (f: Exclude<WayOut, BayWindowFeature>, ceilingCm: number): Rect => (f.type === "railing" ? { x0: f.offsetCm, x1: f.offsetCm + f.widthCm, y0: 0, y1: ceilingCm } : openingOf(f));

/* ---------------------------- Looking back ---------------------------- */

/** One outside wall of the house, as seen from outdoors. Lengths are along the room's wall (its own left to right), heights from this storey's floor. */
export interface OutsideWall {
  room: Room;
  wall: HouseWall;
  /** How thick it is drawn: thicker than the room's own where that lines the floors up. */
  thick: number;
  /** Ends of the outer face, out to the corners. */
  x0: number;
  x1: number;
  /** Bottom and top, from the storey's floor. */
  y0: number;
  y1: number;
  /** Parts not drawn: up against another room, or already drawn as a garden's own house wall. */
  gaps: Rect[];
  /** Windows, doors and bays to draw in it. */
  features: OutsideOpening[];
  /** Where there is only a handrail, open to the outdoors, and balconies. */
  rails: (RailingFeature | BalconyFeature)[];
}

export interface OutsideRoom {
  room: Room;
  /** This storey's floor, cm above the ground floor. */
  floor: number;
  /** Top of its walls from its floor. */
  top: number;
  /** Outer edge of its walls, house plan. */
  edge: Pt[];
  /** Rooms on the storeys above that stand over it, by id. With one straight on top it has no roof of its own. */
  over: string[];
  under: boolean;
  walls: OutsideWall[];
}

const rectsMeet = (a: ReturnType<typeof houseRect>, b: ReturnType<typeof houseRect>, by: number) => a.x0 - by < b.x1 && b.x0 - by < a.x1 && a.z0 - by < b.z1 && b.z0 - by < a.z1;

/** The stretch of wall `w` that another wall stands against (facing it, at most `apart` away), or null. */
function against(w: HouseWall, o: HouseWall, apart: number): [number, number] | null {
  if (dot(o.normal, w.normal) > -0.999) return null;
  const gap = -dot(sub(o.a, w.a), w.normal);
  if (gap < -5 || gap > apart) return null;
  const u0 = dot(sub({ x: o.a.x + o.dir.x * o.length, z: o.a.z + o.dir.z * o.length }, w.a), w.dir);
  const u1 = dot(sub(o.a, w.a), w.dir);
  return u1 > 0 && u0 < w.length ? [u0, u1] : null;
}

/** How far behind a garden's house side the house itself can stand and still be the wall meant there. */
export const HOUSE_BEHIND_CM = 60;
/** How much of a side the house has to stand along to take its place. */
const MOST = 0.8;
const flush = (a: Room, b: Room) => Math.max(a.wallThicknessCm, b.wallThicknessCm) + 3;

/**
 * The house sides of a garden where the walls of the house itself are what you see, and which walls those are. A garden
 * drawn a little off the house would otherwise put a blank wall of its own in front of the real one, hiding its windows.
 * One lined up with the house all the way draws its house walls itself, as does any side with doors of its own.
 */
export function realHouseSides(garden: Room, rooms: Room[]): Map<WallId, { roomId: string; wall: WallId }[]> {
  const house = rooms.filter((r) => r.projectId === garden.projectId && !isGarden(r) && r.house.level === garden.house.level).map((r) => ({ r, walls: houseWalls(r) }));
  let off = false;
  const out = new Map<WallId, { roomId: string; wall: WallId }[]>();
  for (const side of houseWalls(garden)) {
    if (boundaryOf(garden, side.id).style !== "house") continue;
    const behind = house.flatMap(({ r, walls }) =>
      walls.flatMap((w) => {
        const s = against(side, w, HOUSE_BEHIND_CM);
        return s ? [{ roomId: r.id, wall: w.id, from: Math.max(0, s[0] - r.wallThicknessCm), to: Math.min(side.length, s[1] + r.wallThicknessCm), apart: !against(side, w, flush(garden, r)) }] : [];
      }),
    );
    if (behind.some((b) => b.apart)) off = true;
    let [covered, at] = [0, 0];
    for (const b of behind.sort((p, q) => p.from - q.from)) {
      covered += Math.max(0, b.to - Math.max(at, b.from));
      at = Math.max(at, b.to);
    }
    if (covered >= side.length * MOST && !garden.features.some((f) => f.wall === side.id)) out.set(side.id, behind.map(({ roomId, wall }) => ({ roomId, wall })));
  }
  return off ? out : new Map();
}

/** With the whole house drawn, how far off a garden's house side it can stand and still be the wall that side means. */
const MEANT_CM = 200;

/** Does the house stand behind this side of a garden, so that drawing the whole house leaves nothing for the garden to draw there? A side with a door only the garden has keeps its own wall. */
export function houseBehind(garden: Room, side: WallId, rooms: Room[]): boolean {
  const w = houseWalls(garden).find((x) => x.id === side);
  if (!w || garden.features.some((f) => f.wall === side && !f.sharedId)) return false;
  return rooms.some((r) => r.projectId === garden.projectId && !isGarden(r) && r.house.level === garden.house.level && houseWalls(r).some((o) => against(w, o, MEANT_CM)));
}

/** The outside of the house, storey by storey, as seen from these gardens. Walls a garden draws as its own house wall are left out, unless `whole`. */
export function houseFromOutside(rooms: Room[], gardens: Room[], whole = false): OutsideRoom[] {
  const saved = rooms.filter((r) => r.projectId === (gardens[0] ?? rooms[0])?.projectId && !isGarden(r) && r.house.level >= 0);
  // the same house as in the picture of all its rooms, its floors lined up
  const aligned = alignFloors(saved);
  const home = saved.map((r) => ({ ...r, house: aligned.get(r.id)!.house }));
  const heights = storeyHeights(home);
  const wallsOfRoom = new Map([...home, ...gardens].map((r) => [r.id, houseWalls(r)] as const));
  const real = new Map(whole ? [] : gardens.map((g) => [g.id, realHouseSides(g, rooms)] as const));
  return home.map((room) => {
    const level = room.house.level;
    const floor = heights.get(level) ?? 0;
    const storey = home.filter((r) => r.house.level === level);
    const top = Math.max(...storey.map((r) => r.ceilingHeightCm));
    const under = home.some((r) => r.house.level === level + 1 && rectsMeet(houseRect(r), houseRect(room), -5));
    const over = home.filter((r) => r.house.level > level && rectsMeet(houseRect(r), houseRect(room), -5)).map((r) => r.id);
    const t = room.wallThicknessCm;
    const thicker = aligned.get(room.id)!.walls;
    const corners = housePts(room, outerCorners(room, (id) => thicker[id] ?? t));
    const mine = wallsOfRoom.get(room.id)!;
    // the wall of the storey above starts where this one's roof would
    const y0 = level > 0 ? -SLAB_CM : -4;
    const walls = mine.map((wall, i): OutsideWall => {
      const gaps: Rect[] = [];
      for (const o of storey) {
        if (o.id === room.id) continue;
        for (const ow of wallsOfRoom.get(o.id)!) {
          const s = against(wall, ow, Math.max(SAME_WALL_CM, t, o.wallThicknessCm));
          if (s) gaps.push({ x0: s[0] - o.wallThicknessCm, x1: s[1] + o.wallThicknessCm, y0: -1000, y1: 10000 });
        }
      }
      if (level === 0 && !whole)
        for (const g of gardens)
          for (const gw of wallsOfRoom.get(g.id)!) {
            if (boundaryOf(g, gw.id).style !== "house" || real.get(g.id)!.has(gw.id)) continue;
            const s = against(wall, gw, flush(room, g));
            if (s) gaps.push({ x0: s[0], x1: s[1], y0: -1000, y1: g.ceilingHeightCm });
          }
      const features = room.features.filter((f): f is OutsideOpening => {
        if (f.wall !== wall.id || (f.type !== "window" && f.type !== "bayWindow" && f.type !== "door")) return false;
        const mid = f.offsetCm + f.widthCm / 2;
        const r = openingRect(f)!;
        return !gaps.some((g) => mid > g.x0 && mid < g.x1 && r.y0 < g.y1);
      });
      const rails = room.features.filter((f): f is RailingFeature | BalconyFeature => {
        const mid = f.offsetCm + f.widthCm / 2;
        return f.wall === wall.id && ((f.type === "railing" && !!f.outside) || f.type === "balcony") && !gaps.some((g) => mid > g.x0 && mid < g.x1);
      });
      return { room, wall, thick: thicker[wall.id] ?? t, x0: dot(sub(corners[i], wall.a), wall.dir), x1: dot(sub(corners[(i + 1) % corners.length], wall.a), wall.dir), y0, y1: top, gaps, features, rails };
    });
    return { room, floor, top, edge: corners, over, under, walls };
  });
}

/** The wall of the house a garden's side stands against, the one along most of it. */
export function wallBehind(garden: Room, side: HouseWall, rooms: Room[]): { roomId: string; wall: WallId } | null {
  let best: { roomId: string; wall: WallId; along: number } | null = null;
  for (const r of rooms) {
    if (r.projectId !== garden.projectId || isGarden(r) || r.house.level !== garden.house.level) continue;
    for (const w of houseWalls(r)) {
      const s = against(side, w, Math.max(r.wallThicknessCm, garden.wallThicknessCm) + 3);
      const along = s ? Math.min(side.length, s[1]) - Math.max(0, s[0]) : 0;
      if (along > (best?.along ?? 0)) best = { roomId: r.id, wall: w.id, along };
    }
  }
  return best;
}

/** Does another storey stand right behind this side of a garden, so its house wall carries on up? */
export function storeyAbove(garden: Room, side: WallId, rooms: Room[]): boolean {
  const w = houseWalls(garden).find((x) => x.id === side);
  if (!w) return false;
  return rooms.some((r) => r.projectId === garden.projectId && !isGarden(r) && r.house.level === garden.house.level + 1 && houseWalls(r).some((o) => against(w, o, Math.max(r.wallThicknessCm, garden.wallThicknessCm) + 3)));
}

/** The outside of a house nobody has chosen a finish for: as a garden's house wall was given, otherwise brick. */
export function outsideFinish(gardens: Room[]): ExteriorWall {
  for (const g of gardens) for (const w of houseWalls(g)) if (boundaryOf(g, w.id).style === "house") return fromWallFinish(resolveWallFinish(g, w.id));
  return { material: "redBrick", color: "#a4553c" };
}

/* ------------------------------ Out of the way ------------------------------ */

/** Places in a garden that should stay in view as you turn it: its middle, and most of the way to each corner of its plan. */
export function keepInView(garden: Room): Pt[] {
  const b = houseRect(garden);
  const c = { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 };
  return [c, ...[[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0, b.z1]].map(([x, z]) => ({ x: c.x + (x - c.x) * 0.6, z: c.z + (z - c.z) * 0.6 }))];
}

/** Is a room of the house between the camera (house plan cm, y up) and the garden, hiding a good part of it? */
export function inTheWay(r: Pick<OutsideRoom, "edge" | "floor" | "top">, eye: { x: number; y: number; z: number }, targets: Pt[]): boolean {
  const roof = r.floor + r.top + 20;
  let hidden = 0;
  for (const p of targets) {
    // only the last stretch of the line of sight is low enough to meet the house
    const from = eye.y > roof ? 1 - roof / eye.y : 0;
    const a = { x: eye.x + (p.x - eye.x) * from, z: eye.z + (p.z - eye.z) * from };
    if (blocked(a, p, [r.edge]) && !pointInPolygon(r.edge, p, 0)) hidden += 1;
  }
  return hidden >= 2;
}

/** Does this room of the house come before every one of these windows, on the way to them from the camera (house plan cm, y up)? */
export function beforeAll(r: Pick<OutsideRoom, "edge" | "floor" | "top">, eye: { x: number; y: number; z: number }, panes: { x: number; y: number; z: number }[]): boolean {
  return panes.every((p) => {
    const n = Math.ceil(Math.hypot(p.x - eye.x, p.z - eye.z) / 20);
    for (let i = 0; i < n; i++) {
      const at = (a: number, b: number) => a + ((b - a) * i) / n;
      const y = at(eye.y, p.y);
      if (y > r.floor && y < r.floor + r.top + 20 && pointInPolygon(r.edge, { x: at(eye.x, p.x), z: at(eye.z, p.z) }, 0)) return true;
    }
    return false;
  });
}
