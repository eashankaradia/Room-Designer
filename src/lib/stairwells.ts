import { ShapeUtils, Vector2 } from "three";
import { nanoid } from "nanoid";
import { alignFloors } from "./alignFloors";
import { POST_CM, rightOf, type RailLayout } from "./furniture/stairRail";
import { stairLayout, stairOpening } from "./furniture/stairs";
import { areaOf, intersect, rectsOutline, subtract } from "./geometry/cut";
import { distToSegment, outerCorners, outline, pointInPolygon, pointInRoom, wallsOf, type Pt, type ShapeRoom } from "./geometry/shape";
import { createRoom } from "./defaults";
import { houseToRoom, isOutside, overlappingRooms, roomToHouse, storeyHeights } from "./house";
import type { FurniturePlacement, HousePlacement, Room, RoomWells, Stairwell } from "./types";

/**
 * Stairs between floors. A staircase stands in one room, and everything else
 * about it follows from where that room is in the house: it climbs from its
 * own floor to the floor above, the floor above has an opening over it, and it
 * arrives in whichever room is at the top. None of that is saved. It is worked
 * out here each time and handed on as `room.wells`, so moving, turning or
 * resizing the stairs, or changing a ceiling height, can't leave it behind.
 *
 * Rooms are taken where the 3D house draws them (alignFloors), so the opening
 * is over the stairs to the centimetre.
 */

/** Floor needed at the top of the stairs. Also how far on a room can be and still be where the stairs arrive (a wall may be in the way). */
const STEP_OFF_CM = 40;
/** The opening in a wall that stairs arrive through. */
const GAP_HEIGHT_CM = 210;
/** An opening this close to a wall has no rail on that side: there is nowhere to fall from. */
const AT_WALL_CM = 12;

/** Does the app draw these stairs itself? One from a 3D file is whatever size it is. */
export const isStairs = (f: FurniturePlacement) => f.category === "staircase" && f.modelKind !== "manufacturer";

/** A room's floor as triangles. */
export function trianglesOf(pts: Pt[]): Pt[][] {
  return ShapeUtils.triangulateShape(pts.map((p) => new Vector2(p.x, p.z)), []).map((t) => t.map((i) => pts[i]));
}

/** The parts of an opening that are in this room's floor. */
export const cutsIn = (room: ShapeRoom, parts: Pt[][]) => intersect(parts, trianglesOf(outline(room)));

type Placed = Room & { house: HousePlacement };
const turned = (d: Pt, deg: number): Pt => {
  const a = (deg * Math.PI) / 180;
  const [c, s] = [Math.round(Math.cos(a) * 1e9) / 1e9, Math.round(Math.sin(a) * 1e9) / 1e9];
  return { x: d.x * c - d.z * s || 0, z: d.x * s + d.z * c || 0 };
};
const norm = (deg: number) => ((deg % 360) + 360) % 360;

/** Something in one room's plan, in another's. */
function between(from: Placed, to: Placed) {
  const turnDeg = norm(from.house.rotationDeg - to.house.rotationDeg);
  return {
    turnDeg,
    pt: (p: Pt): Pt => {
      const h = roomToHouse(from, p.x, p.z);
      return houseToRoom(to, h.x, h.z);
    },
    dir: (d: Pt) => turned(d, turnDeg),
  };
}

const middle = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
const along = (p: Pt, d: Pt, n: number): Pt => ({ x: p.x + d.x * n, z: p.z + d.z * n });

/** Where a line from `p` first meets a wall, for each wall it crosses square on within `max` cm. */
function crossings(room: ShapeRoom, p: Pt, d: Pt, max: number) {
  return wallsOf(room).flatMap((w) => {
    const facing = d.x * w.normal.x + d.z * w.normal.z;
    if (Math.abs(facing) < 0.95) return [];
    const t = ((w.a.x - p.x) * w.normal.x + (w.a.z - p.z) * w.normal.z) / facing;
    const u = (along(p, d, t).x - w.a.x) * w.dir.x + (along(p, d, t).z - w.a.z) * w.dir.z;
    return t > -1 && t <= max && u > 0 && u < w.length ? [{ w, t }] : [];
  });
}

/** How far from a railing the stairs can be and still be what it looks down on. */
const OVERLOOK_CM = 200;
/** How far past the ends of the opening a railing still looks into the space over it. */
const BESIDE_CM = 60;

/** The part of a room's railings that looks down on an opening: just the other side of the wall, with no other room between. */
function overlooking(u: Placed, edge: Pt[], above: Placed[]) {
  return wallsOf(u).flatMap((w) => {
    const s = edge.map((p) => ({ u: (p.x - w.a.x) * w.dir.x + (p.z - w.a.z) * w.dir.z, out: -((p.x - w.a.x) * w.normal.x + (p.z - w.a.z) * w.normal.z) }));
    const near = Math.min(...s.map((q) => q.out));
    if (near < -5 || near > OVERLOOK_CM) return [];
    const [a0, a1] = [Math.min(...s.map((q) => q.u)), Math.max(...s.map((q) => q.u))];
    return u.features.flatMap((f) => {
      if (f.type !== "railing" || f.wall !== w.id || f.outside) return [];
      const [x0, x1] = [Math.max(0, f.offsetCm, a0 - BESIDE_CM), Math.min(w.length, f.offsetCm + f.widthCm, a1 + BESIDE_CM)];
      const [m0, m1] = [Math.max(x0, a0), Math.min(x1, a1)];
      if (m1 - m0 < 20) return [];
      const between_ = along(along(w.a, w.dir, (m0 + m1) / 2), w.normal, -Math.max(u.wallThicknessCm, near) - 1);
      const h = roomToHouse(u, between_.x, between_.z);
      if (above.some((o) => o !== u && pointInRoom(o, houseToRoom(o, h.x, h.z)))) return [];
      const back = (x: number) => along(along(w.a, w.dir, x), w.normal, -u.wallThicknessCm);
      return [{ featureId: f.id, wall: w.id, x0, x1, a: back(x0), b: back(x1) }];
    });
  });
}

/**
 * The space over stairs that railings look into: the smallest box round the
 * opening and the railings, walled where nothing opens onto it, with floor
 * round the opening where no room has any. In the plan of the stairs' room.
 */
function hallOver(edge: Pt[], parts: Pt[][], open: [Pt, Pt][], rooms: Pt[][]) {
  const all = [...edge, ...open.flat()];
  const [x0, x1] = [Math.min(...all.map((p) => p.x)), Math.max(...all.map((p) => p.x))];
  const [z0, z1] = [Math.min(...all.map((p) => p.z)), Math.max(...all.map((p) => p.z))];
  const lid = [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
  const walls = lid.flatMap((p, i): [Pt, Pt][] => {
    const q = lid[(i + 1) % 4];
    const len = Math.hypot(q.x - p.x, q.z - p.z);
    const dir = { x: (q.x - p.x) / len, z: (q.z - p.z) / len };
    // a hair behind the backs of the rooms' own walls, which are in the same plane
    const out = { x: dir.z * 0.3, z: -dir.x * 0.3 };
    const holes = open.flatMap(([a, b]) => {
      const at = [a, b].map((v) => ({ s: (v.x - p.x) * dir.x + (v.z - p.z) * dir.z, d: Math.abs((v.x - p.x) * dir.z - (v.z - p.z) * dir.x) }));
      return at.every((v) => v.d <= STEP_OFF_CM) && Math.abs(at[0].s - at[1].s) > 5 ? [[Math.min(at[0].s, at[1].s), Math.max(at[0].s, at[1].s)]] : [];
    }).sort((a, b) => a[0] - b[0]);
    const runs: [Pt, Pt][] = [];
    let from = -0.3;
    for (const [a, b] of [...holes, [len + 0.3, len + 0.3]]) {
      if (a > from + 0.5) runs.push([along(p, dir, a), along(p, dir, from)].map((v) => ({ x: v.x + out.x, z: v.z + out.z })) as [Pt, Pt]);
      from = Math.max(from, b);
    }
    return runs;
  });
  const under = [{ x: x0 - 0.4, z: z0 - 0.4 }, { x: x1 + 0.4, z: z0 - 0.4 }, { x: x1 + 0.4, z: z1 + 0.4 }, { x: x0 - 0.4, z: z1 + 0.4 }];
  return { walls, lid: under, ledge: subtract([under], [...parts, ...rooms.flatMap((r) => trianglesOf(r))]) };
}

/** Does a wall of this room run through the opening, not just along its edge? */
function wallCrosses(room: ShapeRoom, parts: Pt[][], edge: Pt[]): boolean {
  let n = 0;
  for (const w of wallsOf(room))
    for (let s = 2; s < w.length; s += 5) {
      const q = along(w.a, w.dir, s);
      if (parts.some((p) => pointInPolygon(p, q)) && edge.every((a, i) => distToSegment(q, a, edge[(i + 1) % edge.length]) > 15)) n += 5;
    }
  return n > 20;
}

const noWells = (): RoomWells => ({ up: [], down: [], gaps: [], over: [] });

/** Every room of one home that stairs join, with its stairs at their full height. */
function wellsOf(home: Room[]): Map<string, RoomWells> {
  const out = new Map<string, RoomWells>();
  const of = (id: string) => out.get(id) ?? (out.set(id, noWells()), out.get(id)!);
  const indoors = home.filter((r) => !isOutside(r));
  const climbs = indoors.filter((r) => r.furniture.some(isStairs) && indoors.some((o) => o.house.level === r.house.level + 1));
  if (!climbs.length) return out;
  const base = storeyHeights(home);
  const aligned = alignFloors(home);
  const place = (r: Room): Placed => ({ ...r, house: aligned.get(r.id)!.house });
  for (const own of climbs) {
    const room = place(own);
    const riseCm = base.get(own.house.level + 1)! - base.get(own.house.level)!;
    const above = indoors.filter((r) => r.house.level === own.house.level + 1).map(place);
    for (const f of own.furniture.filter(isStairs)) {
      const stair = { ...f, heightCm: riseCm };
      const toPlan = (p: Pt): Pt => {
        const q = turned(p, f.rotationDeg);
        return { x: f.xCm + q.x, z: f.zCm + q.z };
      };
      const rects = stairOpening(stair, own.ceilingHeightCm);
      const parts = rects.map((r) => [{ x: r.x0, z: r.z0 }, { x: r.x1, z: r.z0 }, { x: r.x1, z: r.z1 }, { x: r.x0, z: r.z1 }].map(toPlan));
      const edge = rectsOutline(rects).map(toPlan);
      const top = stairLayout(stair).arrival;
      const arrival = { a: toPlan(top.a), b: toPlan(top.b), dir: turned(top.dir, f.rotationDeg) };
      const off = middle(arrival.a, arrival.b);

      const covering = above.filter((u) => {
        const { pt } = between(room, u);
        return areaOf(cutsIn(u, parts.map((p) => p.map(pt)))) > 100;
      });
      const landing = above.find((u) => pointInRoom(u, between(room, u).pt(along(off, arrival.dir, STEP_OFF_CM))));
      const joined = landing && !covering.includes(landing) ? [...covering, landing] : [...covering];
      const crossed = above.find((u) => {
        const { pt } = between(room, u);
        return wallCrosses(u, parts.map((p) => p.map(pt)), edge.map(pt));
      });

      let gapCm = 0;
      if (landing) {
        for (const u of joined) {
          const { pt, dir } = between(room, u);
          const p = pt(off);
          const d = dir(arrival.dir);
          for (const { w, t } of crossings(u, p, d, STEP_OFF_CM)) {
            // into the room you arrive in: its floor starts there
            if (u === landing && d.x * w.normal.x + d.z * w.normal.z > 0 && !pointInRoom(u, along(p, d, 0.5))) gapCm = Math.max(gapCm, t);
            const s = [pt(arrival.a), pt(arrival.b)].map((q) => (q.x - w.a.x) * w.dir.x + (q.z - w.a.z) * w.dir.z);
            const x0 = Math.max(0, Math.min(...s));
            const x1 = Math.min(w.length, Math.max(...s));
            // a door already there is the way through
            const door = u.features.some((x) => x.wall === w.id && x.type === "door" && x.offsetCm < x1 && x.offsetCm + x.widthCm > x0);
            if (x1 - x0 > 20 && !door) of(u.id).gaps.push({ stairId: f.id, wall: w.id, x0, x1, heightCm: Math.min(GAP_HEIGHT_CM, u.ceilingHeightCm - 5) });
          }
        }
      }

      // railings upstairs that look down on them, from rooms that aren't over them
      const views = covering.length ? [] : above.flatMap((u) => overlooking(u, edge.map(between(room, u).pt), above).map((v) => ({ ...v, u })));
      for (const v of views) of(v.u.id).over.push({ stairId: f.id, featureId: v.featureId, wall: v.wall, x0: v.x0, x1: v.x1 });
      for (const v of views) if (!joined.includes(v.u)) joined.push(v.u);
      const hall = views.length
        ? {
            ...hallOver(edge, parts, [...views.map((v) => [v.a, v.b].map(between(v.u, room).pt) as [Pt, Pt]), ...(landing ? [[arrival.a, arrival.b] as [Pt, Pt]] : [])], above.map((u) => outerCorners(u, u.wallThicknessCm).map(between(u, room).pt))),
            floorOf: views[0].u.id,
          }
        : undefined;

      const common = { roomId: own.id, riseCm, ceilingCm: own.ceilingHeightCm, gapCm, uncovered: !covering.length, ...(landing ? { arrivesIn: landing.id } : {}), ...(crossed ? { crossedBy: crossed.name } : {}) };
      const seenFrom = (r: Placed, others: Placed[]): Stairwell => {
        const { pt, dir, turnDeg } = between(room, r);
        const at = pt({ x: f.xCm, z: f.zCm });
        return {
          ...common,
          stair: { ...stair, xCm: at.x, zCm: at.z, rotationDeg: norm(f.rotationDeg + turnDeg) },
          parts: parts.map((p) => p.map(pt)),
          outline: edge.map(pt),
          arrival: { a: pt(arrival.a), b: pt(arrival.b), dir: dir(arrival.dir) },
          ...(hall ? { hall: { walls: hall.walls.map(([p, q]): [Pt, Pt] => [pt(p), pt(q)]), lid: hall.lid.map(pt), ledge: hall.ledge.map((p) => p.map(pt)), floorOf: hall.floorOf } } : {}),
          others: others.map((o) => {
            const to = between(o, r);
            return { roomId: o.id, ...to.pt({ x: o.lengthCm / 2, z: o.widthCm / 2 }), y: (o.house.level - r.house.level) * riseCm, turnDeg: to.turnDeg };
          }),
        };
      };
      of(own.id).down.push(seenFrom(room, joined));
      for (const u of joined) of(u.id).up.push(seenFrom(u, [room, ...joined.filter((o) => o !== u)]));
    }
  }
  return out;
}

const done = new WeakMap<Room[], Room[]>();
/** The last answer for each room, so that a room nothing changed about stays the same object. */
const last = new Map<string, { from: Room; key: string; room: Room }>();

/** Rooms with their stairs joined to the floors above and below. Everything drawn or measured starts from these; what is saved never has them. */
export function connected(rooms: Room[]): Room[] {
  const before = done.get(rooms);
  if (before) return before;
  const homes = new Map<string, Room[]>();
  for (const r of rooms) homes.set(r.projectId, [...(homes.get(r.projectId) ?? []), r]);
  const wells = new Map([...homes.values()].flatMap((h) => [...wellsOf(h)]));
  const out = rooms.map((r) => {
    const w = wells.get(r.id);
    const short = r.furniture.some((f) => isStairs(f) && f.heightCm !== r.ceilingHeightCm);
    if (!w && !short && !r.wells) return r;
    const key = JSON.stringify(w ?? null);
    const was = last.get(r.id);
    if (was && was.from === r && was.key === key) return was.room;
    const rise = new Map(w?.down.map((d) => [d.stair.id, d.riseCm]));
    const fit = (f: FurniturePlacement) => (isStairs(f) && f.heightCm !== (rise.get(f.id) ?? r.ceilingHeightCm) ? { ...f, heightCm: rise.get(f.id) ?? r.ceilingHeightCm } : f);
    const room: Room = { ...r, furniture: r.furniture.map(fit), wells: w };
    last.set(r.id, { from: r, key, room });
    return room;
  });
  const same = out.every((r, i) => r === rooms[i]) ? rooms : out;
  done.set(rooms, same);
  if (same !== rooms) done.set(same, same);
  return same;
}

/** Stairs of one room at the height they climb. */
export function withRisenStairs(room: Room, rooms: Room[]): Room {
  if (!room.furniture.some(isStairs)) return room;
  const furniture = connected(rooms).find((r) => r.id === room.id)?.furniture;
  if (!furniture) return room;
  const heights = new Map(furniture.filter(isStairs).map((f) => [f.id, f.heightCm]));
  return { ...room, furniture: room.furniture.map((f) => (heights.has(f.id) && heights.get(f.id) !== f.heightCm ? { ...f, heightCm: heights.get(f.id)! } : f)) };
}

/**
 * A landing to go over stairs that come up where there is no room: the size and
 * place of the room below. Null when a room upstairs is already in part of it.
 */
export function landingOver(home: Room[], roomId: string): Room | null {
  const under = home.find((r) => r.id === roomId);
  if (!under || isOutside(under)) return null;
  const level = under.house.level + 1;
  const room = createRoom(under.projectId, {
    name: "Landing",
    lengthCm: under.lengthCm,
    widthCm: under.widthCm,
    ceilingHeightCm: home.find((r) => !isOutside(r) && r.house.level === level)?.ceilingHeightCm ?? under.ceilingHeightCm,
    wallThicknessCm: under.wallThicknessCm,
    skirtingHeightCm: under.skirtingHeightCm,
    floorMaterial: under.floorMaterial,
    wallColor: "#ece6dc",
  });
  const landing: Room = { ...room, id: nanoid(), ...(under.shape ? { shape: structuredClone(under.shape) } : {}), wallFinish: structuredClone(under.wallFinish), ceilingColor: under.ceilingColor, skirtingColor: under.skirtingColor, skirtingProfile: under.skirtingProfile, ...(under.compass ? { compass: under.compass } : {}), house: { ...under.house, level } };
  return overlappingRooms([landing, ...home.filter((r) => !isOutside(r))]).some((pair) => pair.includes(landing)) ? null : landing;
}

/** The rail round an opening in this room's floor: every side but the one you step off at, and those against a wall. */
export function landingRail(room: ShapeRoom, w: Stairwell): RailLayout {
  const heightCm = Math.max(90, w.stair.params.railHeightCm ?? 90);
  const layout: RailLayout = { heightCm, banisters: [], posts: [], handrails: [], risers: [] };
  if (w.stair.params.noLandingRail) return layout;
  const { a, b } = w.arrival;
  const sides = w.outline.map((p, i) => {
    const q = w.outline[(i + 1) % w.outline.length];
    const len = Math.hypot(q.x - p.x, q.z - p.z);
    const dir = { x: (q.x - p.x) / len, z: (q.z - p.z) / len };
    const r = rightOf(dir);
    // the outline goes round with the opening on its right
    const out = { x: -r.x || 0, z: -r.z || 0 };
    // the longest stretch with floor beside it
    const open = (s: number) => {
      const at = along(p, dir, s);
      return pointInRoom(room, along(at, out, AT_WALL_CM)) && pointInRoom(room, along(at, out, 1)) && distToSegment(at, a, b) > 2.5;
    };
    let best: [number, number] | null = null;
    let from: number | null = null;
    for (let s = 1; s <= len; s += 1) {
      const ok = s <= len - 1 && open(s);
      if (ok && from === null) from = s;
      if (!ok && from !== null) {
        if (!best || s - from > best[1] - best[0]) best = [from, s];
        from = null;
      }
    }
    if (best && best[1] - best[0] < 15) best = null;
    return { p, len, dir, out, best };
  });
  const n = sides.length;
  const half = POST_CM / 2;
  sides.forEach(({ p, len, dir, out, best }, i) => {
    if (!best) return;
    const prev = sides[(i + n - 1) % n];
    const next = sides[(i + 1) % n];
    const meetsPrev = best[0] <= 1 && !!prev.best && prev.best[1] >= prev.len - 1.01;
    const meetsNext = best[1] >= len - 1.01 && !!next.best && next.best[0] <= 1;
    const lean = (o: Pt) => half * (o.x * dir.x + o.z * dir.z);
    const s0 = meetsPrev ? lean(prev.out) : best[0] - 1 + half;
    const s1 = meetsNext ? len + lean(next.out) : best[1] + 1 - half;
    const at = along(p, out, half);
    layout.banisters.push({ at, dir, s0, s1, y0: 0, slope: 0, going: 0, rise: 0, treads: 0, out });
    layout.posts.push({ ...along(at, dir, s0), y0: 0, y1: heightCm });
    if (!meetsNext) layout.posts.push({ ...along(at, dir, s1), y0: 0, y1: heightCm });
  });
  return layout;
}
