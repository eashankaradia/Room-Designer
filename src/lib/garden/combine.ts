import { nanoid } from "nanoid";
import { facingWalls } from "../connections";
import { contentOf, designContent, lockedForMe } from "../designs";
import type { Corner } from "../drawRoom";
import { placementFromPreset, PRESETS } from "../furniture/catalog";
import { placedOutline } from "../geometry/areaShape";
import { distToSegment, isValidOutline, pointInPolygon, type Pt } from "../geometry/shape";
import { houseToRoom, roomToHouse } from "../house";
import { outlineInHouse, reshapeRoom } from "../reshapeRoom";
import { houseWalls, reconcileSharedDoors } from "../sharedDoors";
import type { ArchitecturalFeature, Boundary, DesignContent, FurniturePlacement, Room, RoomDesign, SavedView, Street, WallId } from "../types";
import { boundaryDef, boundaryOf, boundaryThickness } from "./boundaries";

/**
 * Making the front garden and the driveway one place. The front garden grows
 * to take in the driveway's ground, which becomes an area in it like a patio;
 * everything on either, in every design, stays where it is in the house.
 */

const r1 = (n: number) => Math.round(n * 10) / 10;
const same = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z) < 0.6;
/** Places this far apart are still meant to be touching. */
const NEARLY_CM = 30;
/** How far the driveway's ground stands above the garden's. */
const DRIVE_CM = 2;

type Owner = "garden" | "drive";
/** Part of a side of one of the two places, in house coordinates. */
interface Stretch {
  a: Pt;
  b: Pt;
  of: Owner;
  wall: WallId;
  /** The driveway is drawn over it, so what stood there goes. */
  gone?: boolean;
}
interface Side extends Omit<Stretch, "of" | "wall"> {
  /** What it's made up of: the sides of the two places that run along it. */
  parts: Stretch[];
}

/** The sides of a polygon cut wherever another crosses or meets them. */
function cutAt(poly: Pt[], ids: WallId[], other: Pt[], of: Owner): Stretch[] {
  return poly.flatMap((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const d = { x: b.x - a.x, z: b.z - a.z };
    const len = Math.hypot(d.x, d.z);
    if (len < 0.1) return [];
    const at = [0, 1];
    other.forEach((p, j) => {
      const q = other[(j + 1) % other.length];
      if (distToSegment(p, a, b) < 0.5) at.push(((p.x - a.x) * d.x + (p.z - a.z) * d.z) / (len * len));
      const e = { x: q.x - p.x, z: q.z - p.z };
      const cross = d.x * e.z - d.z * e.x;
      if (Math.abs(cross) < 1e-6 * len) return;
      const t = ((p.x - a.x) * e.z - (p.z - a.z) * e.x) / cross;
      const u = ((p.x - a.x) * d.z - (p.z - a.z) * d.x) / cross;
      if (t > 0 && t < 1 && u >= 0 && u <= 1) at.push(t);
    });
    const ts = at.filter((t) => t >= 0 && t <= 1).sort((p, q) => p - q).filter((t, k, all) => !k || (t - all[k - 1]) * len > 0.6);
    const point = (t: number): Pt => (t === 0 ? a : t === 1 ? b : { x: a.x + d.x * t, z: a.z + d.z * t });
    // a cut too close to the far end is that end
    if (ts[ts.length - 1] !== 1) ts[ts.length - 1] = 1;
    return ts.slice(1).map((t, k) => ({ a: point(ts[k]), b: point(t), of, wall: ids[i] }));
  });
}

/** Where a stretch is against the other place: outside it, inside it, or along its edge. */
function against(s: Stretch, other: Pt[]): "out" | "in" | "along" | "facing" {
  const mid = { x: (s.a.x + s.b.x) / 2, z: (s.a.z + s.b.z) / 2 };
  for (let i = 0; i < other.length; i++) {
    const [p, q] = [other[i], other[(i + 1) % other.length]];
    if (distToSegment(mid, p, q) > 0.5) continue;
    return (s.b.x - s.a.x) * (q.x - p.x) + (s.b.z - s.a.z) * (q.z - p.z) > 0 ? "along" : "facing";
  }
  return pointInPolygon(other, mid, 0) ? "in" : "out";
}

/**
 * The two outlines as one: the sides round the outside, and the stretches between the two that go. Null when they aren't one piece of ground.
 * Where both have the same edge it is the garden's, unless that side `givesWay` to the driveway.
 */
function together(garden: Corner[], drive: Corner[], givesWay: ((wall: WallId) => boolean) | null = null): { round: Stretch[]; between: Stretch[] } | null {
  const pts = (c: Corner[]) => c.map((p) => ({ x: p.xCm, z: p.zCm }));
  const [g, d] = [pts(garden), pts(drive)];
  const round: Stretch[] = [];
  const between: Stretch[] = [];
  const given: Stretch[] = [];
  for (const s of cutAt(g, garden.map((c) => c.wall!), d, "garden")) {
    const w = against(s, d);
    if (w === "along" && givesWay?.(s.wall)) given.push(s);
    else if (w === "out" || w === "along") round.push(s);
    else between.push(w === "in" && givesWay ? { ...s, gone: true } : s);
  }
  for (const s of cutAt(d, drive.map((c) => c.wall!), g, "drive")) {
    const w = against(s, g);
    const mid = { x: (s.a.x + s.b.x) / 2, z: (s.a.z + s.b.z) / 2 };
    if (w === "out" || (w === "along" && given.some((q) => distToSegment(mid, q.a, q.b) < 0.6))) round.push(s);
    else if (w !== "along") between.push(s);
  }
  if (!round.length) return null;
  const left = [...round];
  const loop = [left.shift()!];
  while (left.length) {
    const end = loop[loop.length - 1].b;
    const i = left.findIndex((s) => same(s.a, end));
    if (i < 0) return null;
    loop.push(...left.splice(i, 1));
    // back at the start with some left over: two pieces, or a hole in the middle
    if (left.length && same(loop[loop.length - 1].b, loop[0].a)) return null;
  }
  return same(loop[loop.length - 1].b, loop[0].a) ? { round: loop, between: [...between, ...given.map((s) => ({ ...s, gone: true }))] } : null;
}

/** The driveway's outline with any side that nearly meets the garden brought up to it. */
function closed(garden: Room, drive: Room): Corner[] {
  const c = outlineInHouse(drive);
  const moved = new Set<WallId>();
  for (const f of facingWalls(drive, garden, NEARLY_CM)) {
    if (moved.has(f.wall.id) || f.to - f.from < 50) continue;
    moved.add(f.wall.id);
    const i = c.findIndex((p) => p.wall === f.wall.id);
    for (const p of [c[i], c[(i + 1) % c.length]]) {
      p.xCm = r1(p.xCm - f.wall.normal.x * f.gap);
      p.zCm = r1(p.zCm - f.wall.normal.z * f.gap);
    }
  }
  return c;
}

/** The driveway's contents are designs too: every way the two places looked, with nothing left out. */
function pairs(garden: Room, drive: Room): { design: RoomDesign | null; garden: DesignContent; drive: DesignContent; name: string }[] {
  const now = contentOf(drive);
  const base = drive.designs.find((d) => d.isBase);
  const starter = base ? designContent(drive, base.id)! : now;
  const used = new Set<string>();
  const first = garden.designs.map((design) => {
    const active = design.id === garden.activeDesignId;
    const from = design.isBase && !active ? (base?.id ?? drive.activeDesignId) : drive.activeDesignId;
    used.add(from);
    return { design, garden: designContent(garden, design.id)!, drive: design.isBase && !active ? starter : now, name: design.name };
  });
  const rest = drive.designs.filter((d) => !used.has(d.id)).map((d) => ({ design: null, garden: contentOf(garden), drive: designContent(drive, d.id)!, name: `${drive.name}: ${d.name}` }));
  return [...first, ...rest];
}

/** A point of one room's plan, in another's. */
const moveTo = (from: Room, to: Room) => (p: Pt): Pt => {
  const h = roomToHouse(from, p.x, p.z);
  return houseToRoom(to, h.x, h.z);
};

function movedView(v: SavedView, from: Room, to: Room): SavedView {
  const at = moveTo(from, to);
  const point = ([x, y, z]: SavedView["position"]): SavedView["position"] => {
    const p = at({ x: x * 100 + from.lengthCm / 2, z: z * 100 + from.widthCm / 2 });
    return [(p.x - to.lengthCm / 2) / 100, y, (p.z - to.widthCm / 2) / 100];
  };
  return { ...v, position: point(v.position), target: point(v.target) };
}

/** A fence that stood between the two, as a piece of its own, with gaps where its gates were. */
function fenceBetween(s: Stretch, b: Boundary, gates: ArchitecturalFeature[], from: Room, to: Room): FurniturePlacement[] {
  const preset = PRESETS.find((p) => p.id === `garden-wall-${b.style}`);
  const wall = houseWalls(from).find((w) => w.id === s.wall);
  if (!preset || !boundaryDef(b.style).freestanding || !wall) return [];
  const along = (p: Pt) => (p.x - wall.a.x) * wall.dir.x + (p.z - wall.a.z) * wall.dir.z;
  const thick = boundaryThickness(b);
  let at = along(s.a);
  const end = along(s.b);
  const runs: [number, number][] = [];
  for (const g of gates.filter((f) => f.wall === s.wall).sort((p, q) => p.offsetCm - q.offsetCm)) {
    if (g.offsetCm > at && g.offsetCm < end) runs.push([at, g.offsetCm]);
    at = Math.max(at, g.offsetCm + g.widthCm);
  }
  runs.push([at, end]);
  return runs.filter(([p, q]) => q - p >= 20).map(([p, q]) => {
    const u = (p + q) / 2;
    // it stood just outside its own place
    const mid = { x: wall.a.x + wall.dir.x * u - (wall.normal.x * thick) / 2, z: wall.a.z + wall.dir.z * u - (wall.normal.z * thick) / 2 };
    const c = houseToRoom(to, mid.x, mid.z);
    const deg = (Math.atan2(wall.dir.z, wall.dir.x) * 180) / Math.PI - to.house.rotationDeg;
    return { ...placementFromPreset(preset, to), id: nanoid(), xCm: r1(c.x), zCm: r1(c.z), rotationDeg: Math.round((((deg % 360) + 360) % 360)), widthCm: r1(q - p), depthCm: thick, heightCm: b.heightCm, color: b.color, accentColor: b.color, elevationCm: 0 };
  });
}

/** Can these two become one place? */
export const canCombine = (garden: Room, drive: Room): boolean => {
  if (garden.outside !== "frontGarden" || drive.outside !== "driveway" || garden.projectId !== drive.projectId) return false;
  const joined = together(outlineInHouse(garden), closed(garden, drive));
  return !!joined && isValidOutline(joined.round.map((s) => ({ xCm: s.a.x, zCm: s.a.z })), 1);
};

/** Has someone else locked a design of either? Then it isn't ours to change. */
export const combineLocked = (rooms: Room[], me: string | null): boolean => rooms.some((r) => r.designs.some((d) => lockedForMe(d, me)));

/** The other half of a front garden or driveway: the one it can be combined with. */
export function halfOf(room: Room, rooms: Room[]): { garden: Room; drive: Room } | null {
  for (const other of rooms) {
    if (other.id === room.id) continue;
    const [garden, drive] = room.outside === "driveway" ? [other, room] : [room, other];
    if (canCombine(garden, drive)) return { garden, drive };
  }
  return null;
}

/**
 * The front garden with the driveway in it. The driveway itself is then no longer needed.
 * A `drawn` one is new, so fences and gates give way where it goes: cars have to get in.
 */
export function combine(garden: Room, drive: Room, drawn = false): Room | null {
  if (!canCombine(garden, drive)) return null;
  const laid = closed(garden, drive);
  const joined = together(outlineInHouse(garden), laid, drawn ? (w) => boundaryOf(garden, w).style !== "house" : null);
  if (!joined) return null;
  const all = pairs(garden, drive);
  const room = { garden, drive };

  // stretches in one line that look the same in every design are one side
  const looks = (s: Stretch) =>
    [...new Set(all.map((p) => JSON.stringify([boundaryOf(p[s.of], s.wall), boundaryOf(p[s.of], s.wall).style === "house" && (p[s.of].wallFinishes[s.wall] ?? p[s.of].wallFinish)])))].sort().join();
  const inLine = (p: Stretch, q: Stretch) => distToSegment(p.b, p.a, q.b) < 0.3 && looks(p) === looks(q);
  const start = Math.max(0, joined.round.findIndex((s, i, r) => !inLine(r[(i - 1 + r.length) % r.length], s)));
  const sides: Side[] = [];
  for (const s of [...joined.round.slice(start), ...joined.round.slice(0, start)]) {
    const last = sides[sides.length - 1];
    if (last && inLine(last.parts[last.parts.length - 1], s)) {
      last.b = s.b;
      last.parts.push(s);
    } else sides.push({ a: s.a, b: s.b, parts: [s] });
  }

  // gates in a side that is now in the middle go with it
  const middle = (of: Owner) => {
    const walls = new Map(houseWalls(room[of]).map((w) => [w.id, w]));
    return room[of].features.filter((f) => {
      const w = walls.get(f.wall);
      if (!w) return false;
      const u = Math.min(w.length, Math.max(0, f.offsetCm + f.widthCm / 2));
      const p = { x: w.a.x + w.dir.x * u, z: w.a.z + w.dir.z * u };
      const on = (s: Stretch) => s.of === of && s.wall === f.wall && distToSegment(p, s.a, s.b) < 1;
      return joined.between.some(on) && !joined.round.some(on);
    });
  };
  const gone = { garden: middle("garden"), drive: middle("drive") };
  const lost = new Set([...gone.garden, ...gone.drive].map((f) => f.id));

  const corners: Corner[] = sides.map((s) => ({ xCm: r1(s.a.x), zCm: r1(s.a.z), wall: s.parts.find((p) => p.of === "garden")?.wall }));
  const grown = reshapeRoom({ ...garden, features: garden.features.filter((f) => !lost.has(f.id)) }, corners);
  const ids = outlineInHouse(grown);
  const idOf = (s: Side): WallId => ids.find((c) => same({ x: c.xCm, z: c.zCm }, s.a))!.wall!;
  const walls = new Map(houseWalls(grown).map((w) => [w.id, w]));

  // doors and gates of the driveway, in the same place along the new sides
  const theirs = new Map(houseWalls(drive).map((w) => [w.id, w]));
  const features = drive.features.flatMap((f) => {
    const w = theirs.get(f.wall);
    if (!w || lost.has(f.id)) return [];
    const u = Math.min(w.length, Math.max(0, f.offsetCm + f.widthCm / 2));
    const p = { x: w.a.x + w.dir.x * u, z: w.a.z + w.dir.z * u };
    const near = (s: Side) => Math.min(...s.parts.filter((q) => q.wall === f.wall && q.of === "drive").map((q) => distToSegment(p, q.a, q.b)), Infinity);
    // along a side of the garden's that ran the same way, it is the garden's
    const onto = sides.reduce((m, s) => (near(s) < near(m) ? s : m));
    const side = near(onto) < NEARLY_CM + 1 ? onto : sides.find((s) => distToSegment(p, s.a, s.b) < NEARLY_CM + 1);
    if (!side) return [];
    const to = walls.get(idOf(side))!;
    const from = { x: w.a.x + w.dir.x * f.offsetCm, z: w.a.z + w.dir.z * f.offsetCm };
    return [{ ...f, wall: to.id, offsetCm: r1((from.x - to.a.x) * to.dir.x + (from.z - to.a.z) * to.dir.z) }];
  });

  const into = moveTo(drive, grown);
  const turn = drive.house.rotationDeg - grown.house.rotationDeg;
  const parking = PRESETS.find((p) => p.id === "garden-area-parking")!;
  /** One design of both. */
  const both = (g: DesignContent, d: DesignContent): DesignContent => {
    const plain = { ...placementFromPreset(parking, grown), id: nanoid(), name: drive.name, rotationDeg: 0, elevationCm: 0, heightCm: DRIVE_CM, owned: true };
    const points = laid.map((c) => houseToRoom(grown, c.xCm, c.zCm)).map((p) => ({ xCm: p.x, zCm: p.z }));
    const ground: FurniturePlacement = { ...plain, ...placedOutline({ rotationDeg: 0, params: { ...plain.params, ground: d.floorMaterial, drive: true, ...(d.floorLaying && { laying: d.floorLaying }) } }, { points }) };
    const things = d.furniture.map((f) => {
      const at = into({ x: f.xCm, z: f.zCm });
      return { ...f, xCm: r1(at.x), zCm: r1(at.z), rotationDeg: (((f.rotationDeg + turn) % 360) + 360) % 360, ...(f.category === "gardenArea" ? {} : { elevationCm: r1(f.elevationCm + DRIVE_CM) }) };
    });
    const fences: FurniturePlacement[] = [];
    for (const s of [...joined.between].sort((a, b) => (a.of === b.of ? 0 : a.of === "garden" ? -1 : 1))) {
      if (s.gone) continue;
      const b = boundaryOf(s.of === "garden" ? g : d, s.wall);
      const mid = houseToRoom(grown, (s.a.x + s.b.x) / 2, (s.a.z + s.b.z) / 2);
      // both had one along the same line: one is enough
      if (s.of === "drive" && fences.some((f) => { const t = (f.rotationDeg * Math.PI) / 180; const h = { x: (Math.cos(t) * f.widthCm) / 2, z: (Math.sin(t) * f.widthCm) / 2 }; return distToSegment(mid, { x: f.xCm - h.x, z: f.zCm - h.z }, { x: f.xCm + h.x, z: f.zCm + h.z }) < 40; })) continue;
      fences.push(...fenceBetween(s, b, gone[s.of], room[s.of], grown));
    }
    const boundaries: Partial<Record<WallId, Boundary>> = {};
    const wallFinishes = {} as DesignContent["wallFinishes"];
    for (const s of sides) {
      const p = s.parts.find((x) => x.of === "garden") ?? s.parts[0];
      const from = p.of === "garden" ? g : d;
      const id = idOf(s);
      if (p.of === "drive" || from.boundaries?.[p.wall]) boundaries[id] = boundaryOf(from, p.wall);
      const finish = from.wallFinishes[p.wall] ?? (p.of === "drive" ? d.wallFinish : undefined);
      if (finish) wallFinishes[id] = finish;
    }
    const area = (f: FurniturePlacement) => f.category === "gardenArea";
    return { ...g, boundaries, wallFinishes, furniture: [...g.furniture.filter(area), ground, ...things.filter(area), ...g.furniture.filter((f) => !area(f)), ...things.filter((f) => !area(f)), ...fences] };
  };
  // the garden's own pieces as they are now it has grown
  const shifted = (c: DesignContent): DesignContent => {
    const at = moveTo(garden, grown);
    return { ...c, furniture: c.furniture.map((f) => { const p = at({ x: f.xCm, z: f.zCm }); return { ...f, xCm: r1(p.x), zCm: r1(p.z) }; }) };
  };

  const stamp = new Date().toISOString();
  const designs = all.map((p): RoomDesign => ({ ...(p.design ?? { id: nanoid(), createdAt: stamp }), name: p.name, ...both(shifted(p.garden), p.drive), updatedAt: stamp }));
  const now = designs.find((d) => d.id === garden.activeDesignId);
  const content = now ? contentOf(now as DesignContent) : both(shifted(contentOf(garden)), contentOf(drive));

  const sideFor = (of: Owner, street: Street | undefined): Street | undefined => {
    if (!street) return undefined;
    const long = (s: Side) => s.parts.filter((p) => p.of === of && p.wall === street.side).reduce((n, p) => n + Math.hypot(p.b.x - p.a.x, p.b.z - p.a.z), 0);
    const best = sides.reduce((m, s) => (long(s) > long(m) ? s : m));
    return long(best) > 0 ? { ...street, side: idOf(best) } : undefined;
  };
  // the garden's own road, unless the driveway comes off a different one
  const out = (of: Owner) => houseWalls(room[of]).find((w) => w.id === room[of].street?.side)?.normal;
  const [mine, its] = [out("garden"), out("drive")];
  const other = mine && its && mine.x * its.x + mine.z * its.z < 0.99;
  const [ofGarden, ofDrive] = [sideFor("garden", garden.street), sideFor("drive", drive.street)];
  const road = other ? (ofDrive ?? ofGarden) : (ofGarden ?? ofDrive);
  const names = Object.fromEntries(sides.flatMap((s) => {
    const p = s.parts.find((x) => room[x.of].wallNames?.[x.wall]);
    return p ? [[idOf(s), room[p.of].wallNames![p.wall]]] : [];
  }));
  const { street: _, ...rest } = grown;
  void _;
  return {
    ...rest,
    ...content,
    ...(road && { street: { ...road, droppedKerb: !!(road.droppedKerb || garden.street?.droppedKerb || drive.street?.droppedKerb) } }),
    ...(Object.keys(names).length ? { wallNames: names } : {}),
    features: [...grown.features, ...features],
    designs,
    photos: [...garden.photos, ...drive.photos],
    ...(garden.prices || drive.prices ? { prices: { ...drive.prices, ...garden.prices } } : {}),
    views: [...garden.views.map((v) => movedView(v, garden, grown)), ...drive.views.map((v) => movedView(v, drive, grown))],
  };
}

/** The home's rooms with the two made one. */
export function combinedRooms(rooms: Room[], gardenId: string, driveId: string, drawn = false): Room[] | null {
  const [garden, drive] = [gardenId, driveId].map((id) => rooms.find((r) => r.id === id));
  const one = garden && drive && combine(garden, drive, drawn);
  if (!one) return null;
  const stamp = new Date().toISOString();
  return reconcileSharedDoors(rooms.flatMap((r) => (r.id === driveId ? [] : r.id === gardenId ? [{ ...one, updatedAt: stamp }] : [r])), one.projectId, { movedRoomId: gardenId }, stamp);
}
