import { createGarageDoor, createRoom } from "../defaults";
import { PRESETS, placementFromPreset } from "../furniture/catalog";
import { planUpBearing, seasonalSun } from "../daylight";
import { migrateRoomV5 } from "../designs";
import { houseBounds, isOutside } from "../house";
import { editLighting, defaultRoomLighting } from "../lighting";
import type { Boundary, FloorMaterialId, GarageDoor, HousePlacement, Room, RoomCompass, WallId, WallSide } from "../types";
import { boundaryIn, isGarden } from "./boundaries";
import { driveways } from "./drives";
import { defaultStreet } from "./street";

/**
 * Gardens are rooms without a roof (`Room.kind = "garden"`), so designs, the
 * plan, the house view, saving, sharing and undo all work for them as they
 * are. What differs: the sides are fences, walls or hedges (`boundary`), the
 * floor is ground, and the light is the sun and the sky.
 */

export interface GardenInput {
  /** A front garden or a driveway; missing means the garden behind the house. */
  outside?: "frontGarden" | "driveway";
  /** With the road and pavement along its outer side. */
  street?: boolean;
  name: string;
  lengthCm: number;
  widthCm: number;
  /** Which side of the house it's on, as the house plan is drawn. */
  side: WallSide;
  boundary: Boundary;
  ground: FloorMaterialId;
  /** Next to the house: that side is the house's back wall. */
  againstHouse: boolean;
}

export const DEFAULT_GARDEN: GardenInput = {
  name: "Garden",
  lengthCm: 900,
  widthCm: 1000,
  side: "south",
  boundary: boundaryIn("closeboard"),
  ground: "lawn",
  againstHouse: true,
};

export const DEFAULT_FRONT_GARDEN: GardenInput = {
  outside: "frontGarden",
  street: true,
  name: "Front garden",
  lengthCm: 500,
  widthCm: 600,
  side: "north",
  boundary: { ...boundaryIn("brick"), heightCm: 70 },
  ground: "lawn",
  againstHouse: true,
};

export const DEFAULT_DRIVEWAY: GardenInput = {
  outside: "driveway",
  street: true,
  name: "Driveway",
  lengthCm: 550,
  widthCm: 600,
  side: "north",
  boundary: boundaryIn("open"),
  ground: "block-paving",
  againstHouse: true,
};

export const GARDEN_LIMITS = { lengthCm: { min: 100, max: 5000 }, widthCm: { min: 100, max: 5000 } } as const;

/** The side of the garden that touches the house, for a garden on a given side of it. */
const HOUSE_SIDE: Record<WallSide, WallId> = { south: "north", north: "south", east: "west", west: "east" };

const isOutsideDoor = (f: Room["features"][number]) =>
  !f.sharedId && ((f.type === "window" && (f.style === "frenchDoors" || f.style === "slidingDoors")) || (f.type === "door" && !!f.leadsOutside));

const OPPOSITE: Record<WallSide, WallSide> = { north: "south", south: "north", east: "west", west: "east" };

/** The side of the house a place outside is on: the way its road is, otherwise by where its middle is. */
export function sideOfHouse(r: Room, rooms: Room[]): WallSide {
  const b = houseBounds(indoors(rooms));
  const q = rect(r);
  // off a corner of the house it could be either: the road says which way it faces
  const street = r.street && facing(r, r.street.side);
  if (street && { east: q.x0 >= b.x1 - 5, west: q.x1 <= b.x0 + 5, south: q.z0 >= b.z1 - 5, north: q.z1 <= b.z0 + 5 }[street]) return street;
  const dx = (q.x0 + q.x1) / 2 - (b.x0 + b.x1) / 2;
  const dz = (q.z0 + q.z1) / 2 - (b.z0 + b.z1) / 2;
  const [w, d] = [(b.x1 - b.x0 + q.x1 - q.x0) / 2, (b.z1 - b.z0 + q.z1 - q.z0) / 2];
  return Math.abs(dx) / w > Math.abs(dz) / d ? (dx > 0 ? "east" : "west") : dz > 0 ? "south" : "north";
}

/** The ground floor rooms people live in. */
export const indoors = (rooms: Room[]) => rooms.filter((r) => !isOutside(r) && r.house.level === 0);

/** The best guess at the front of the house: where the front garden or drive already is, across from the back garden, or where the front door is. */
export function frontSide(rooms: Room[]): WallSide {
  const house = indoors(rooms);
  if (!house.length) return "north";
  const front = rooms.find((r) => isGarden(r) && r.outside);
  if (front) return sideOfHouse(front, rooms);
  const back = rooms.find((r) => isGarden(r));
  if (back) return OPPOSITE[sideOfHouse(back, rooms)];
  const b = houseBounds(house);
  for (const r of house)
    for (const f of r.features) {
      if (f.type !== "door" || !f.leadsOutside || f.sharedId) continue;
      const base = { north: 0, east: 1, south: 2, west: 3 }[f.wall];
      if (base === undefined) continue;
      const side = (["north", "east", "south", "west"] as const)[(base + r.house.rotationDeg / 90) % 4];
      if (touching(r, side, b)) return side;
    }
  const patio = likelySide(rooms);
  return house.some((r) => r.features.some(isOutsideDoor)) ? OPPOSITE[patio] : "north";
}

/** The best guess at which side of the house the garden is: where the patio doors are, otherwise below the plan. */
export function likelySide(rooms: Room[]): WallSide {
  const b = houseBounds(indoors(rooms));
  for (const r of rooms) {
    if (isOutside(r) || r.house.level !== 0) continue;
    for (const f of r.features) {
      if (!isOutsideDoor(f)) continue;
      const base = { north: 0, east: 1, south: 2, west: 3 }[f.wall];
      if (base === undefined) continue;
      const side = (["north", "east", "south", "west"] as const)[(base + r.house.rotationDeg / 90) % 4];
      if (touching(r, side, b)) return side;
    }
  }
  return "south";
}

function rect(r: Room) {
  const turned = r.house.rotationDeg % 180 !== 0;
  const w = turned ? r.widthCm : r.lengthCm;
  const d = turned ? r.lengthCm : r.widthCm;
  return { x0: r.house.xCm, z0: r.house.zCm, x1: r.house.xCm + w, z1: r.house.zCm + d, t: r.wallThicknessCm };
}

/** Is a room on the outside edge of the house on this side? */
function touching(r: Room, side: WallSide, b: ReturnType<typeof houseBounds>) {
  const q = rect(r);
  if (side === "south") return Math.abs(q.z1 + q.t - b.z1) < 5;
  if (side === "north") return Math.abs(q.z0 - q.t - b.z0) < 5;
  if (side === "east") return Math.abs(q.x1 + q.t - b.x1) < 5;
  return Math.abs(q.x0 - q.t - b.x0) < 5;
}

/**
 * Where a garden goes in the house plan: up against the house on its side,
 * lined up so it covers as much of the house as it can, sharing the outside
 * wall so patio doors open straight onto it.
 */
export function placeGarden(rooms: Room[], g: Pick<GardenInput, "lengthCm" | "widthCm" | "side" | "againstHouse">): { xCm: number; zCm: number } {
  // the house itself; a garage only counts when there's nothing else
  const ground = indoors(rooms).length ? indoors(rooms) : rooms.filter((r) => !isGarden(r) && r.house.level === 0);
  if (!ground.length) return { xCm: 0, zCm: 0 };
  const b = houseBounds(ground);
  const away = g.againstHouse ? 0 : 200;
  const L = g.lengthCm;
  const W = g.widthCm;
  const edge = ground.filter((r) => touching(r, g.side, b)).map(rect);
  // centre it on the rooms along that edge
  const cx = (Math.min(...edge.map((e) => e.x0)) + Math.max(...edge.map((e) => e.x1))) / 2;
  const cz = (Math.min(...edge.map((e) => e.z0)) + Math.max(...edge.map((e) => e.z1))) / 2;
  const at =
    g.side === "south"
      ? { xCm: cx - L / 2, zCm: b.z1 + away }
      : g.side === "north"
        ? { xCm: cx - L / 2, zCm: b.z0 - W - away }
        : g.side === "east"
          ? { xCm: b.x1 + away, zCm: cz - W / 2 }
          : { xCm: b.x0 - L - away, zCm: cz - W / 2 };
  return { xCm: Math.round(at.xCm), zCm: Math.round(at.zCm) };
}

type Spot = { xCm: number; zCm: number };

/** The free spot nearest to `ideal`, moving only along the side of the house. */
function slideToFree(ideal: Spot, size: { w: number; d: number }, alongX: boolean, others: Room[], gap = 0): Spot {
  const boxes = others.map(rect);
  const free = (s: Spot) => boxes.every((b) => s.xCm >= b.x1 + gap - 1 || s.xCm + size.w <= b.x0 - gap + 1 || s.zCm >= b.z1 + gap - 1 || s.zCm + size.d <= b.z0 - gap + 1);
  const tries = [ideal, ...boxes.flatMap((b): Spot[] => (alongX ? [{ ...ideal, xCm: b.x1 + gap }, { ...ideal, xCm: b.x0 - gap - size.w }] : [{ ...ideal, zCm: b.z1 + gap }, { ...ideal, zCm: b.z0 - gap - size.d }]))];
  const far = (s: Spot) => Math.abs(s.xCm - ideal.xCm) + Math.abs(s.zCm - ideal.zCm);
  const best = tries.filter(free).sort((p, q) => far(p) - far(q))[0] ?? ideal;
  return { xCm: Math.round(best.xCm), zCm: Math.round(best.zCm) };
}

/** Where a garden, front garden or driveway goes: on its side of the house, clear of what's already there. A driveway goes in front of the garage. */
export function placeOutdoors(rooms: Room[], g: GardenInput): Spot {
  const ground = rooms.filter((r) => r.house.level === 0);
  const spot = placeGarden(rooms, g);
  const alongX = g.side === "north" || g.side === "south";
  if (g.outside === "driveway") {
    const garage = ground.find((r) => r.outside === "garage" && r.features.some((f) => f.type === "door" && f.garage && facing(r, f.wall) === g.side));
    const house = garage ?? null;
    if (house) {
      const q = rect(house);
      if (alongX) {
        spot.xCm = (q.x0 + q.x1 - g.lengthCm) / 2;
        spot.zCm = g.side === "south" ? q.z1 + q.t : q.z0 - q.t - g.widthCm;
      } else {
        spot.zCm = (q.z0 + q.z1 - g.widthCm) / 2;
        spot.xCm = g.side === "east" ? q.x1 + q.t : q.x0 - q.t - g.lengthCm;
      }
    } else if (indoors(rooms).length) {
      // at the end of the house, where there's room for a garage beside it
      const b = houseBounds(indoors(rooms));
      if (alongX) spot.xCm = b.x1 - g.lengthCm;
      else spot.zCm = b.z1 - g.widthCm;
    }
  }
  return slideToFree(spot, { w: g.lengthCm, d: g.widthCm }, alongX, ground);
}

/** The way a wall of a room looks out, in the house plan. */
export function facing(r: Room, wall: WallId): WallSide | null {
  const base = { north: 0, east: 1, south: 2, west: 3 }[wall];
  return base === undefined ? null : (["north", "east", "south", "west"] as const)[(base + r.house.rotationDeg / 90) % 4];
}

/** Is there house or garage right behind most of this side of a place? */
export function backed(room: Room, side: WallSide, rooms: Room[]): boolean {
  const q = rect(room);
  const alongX = side === "north" || side === "south";
  const [a0, a1] = alongX ? [q.x0, q.x1] : [q.z0, q.z1];
  const covered = rooms
    .filter((r) => !isGarden(r) && r.house.level === 0)
    .map(rect)
    .filter((b) => Math.abs(side === "north" ? q.z0 - b.z1 - b.t : side === "south" ? b.z0 - b.t - q.z1 : side === "west" ? q.x0 - b.x1 - b.t : b.x0 - b.t - q.x1) < 5)
    .reduce((n, b) => n + Math.max(0, Math.min(a1, (alongX ? b.x1 : b.z1) + b.t) - Math.max(a0, (alongX ? b.x0 : b.z0) - b.t)), 0);
  return covered > (a1 - a0) / 2;
}

/** Which way the garden's plan faces, from any room of the house that has its compass set. */
export function gardenCompass(rooms: Room[]): RoomCompass | undefined {
  const r = rooms.find((x) => x.compass);
  if (!r) return undefined;
  const up = planUpBearing(r.compass, r) - r.house.rotationDeg;
  return { wall: "north", bearingDeg: Math.round(((up % 360) + 360) % 360) };
}

/** A new garden for a home, placed beside the house. */
export function createGarden(projectId: string, input: GardenInput, rooms: Room[]): Room {
  const base = createRoom(projectId, {
    name: input.name.trim() || "Garden",
    lengthCm: input.lengthCm,
    widthCm: input.widthCm,
    ceilingHeightCm: 240,
    wallThicknessCm: 10,
    skirtingHeightCm: 0,
    floorMaterial: input.ground,
    wallColor: "#eeeae1",
  });
  const houseSide = HOUSE_SIDE[input.side];
  const { up, ...sun } = seasonalSun("summer", 16);
  void up;
  const house: HousePlacement = { ...placeOutdoors(rooms, input), rotationDeg: 0, level: 0 };
  const joined = input.againstHouse && backed({ ...base, house }, houseSide as WallSide, rooms);
  return migrateRoomV5({
    ...base,
    kind: "garden",
    ...(input.outside ? { outside: input.outside } : {}),
    ...(input.street ? { street: defaultStreet(input.side, input.outside === "driveway") } : {}),
    // the house wall is brick outside
    wallFinish: { kind: "decorative", color: "#a4553c", decorative: "brick" },
    lighting: editLighting(defaultRoomLighting(), { ...sun, sunTime: { season: "summer", hour: 16 }, fixtures: 1 }),
    boundary: input.boundary,
    boundaries: joined ? { [houseSide]: boundaryIn("house") } : {},
    ...(gardenCompass(rooms) ? { compass: gardenCompass(rooms) } : {}),
    designs: [],
    activeDesignId: "",
    house,
  });
}

/* ---------------------------------- Garage ---------------------------------- */

export interface GarageInput {
  name: string;
  /** Inside, across the door and from the door to the back. */
  acrossCm: number;
  deepCm: number;
  heightCm: number;
  /** The way its door faces, as the house plan is drawn. */
  side: WallSide;
  door: GarageDoor;
}

export const DEFAULT_GARAGE: GarageInput = { name: "Garage", acrossCm: 300, deepCm: 600, heightCm: 250, side: "north", door: { opens: "sectional", look: "ribbed" } };
export const GARAGE_LIMITS = { acrossCm: { min: 200, max: 1200 }, deepCm: { min: 200, max: 1500 }, heightCm: { min: 200, max: 500 } } as const;

/** The ground kept clear in front of a garage door, and the furthest a garage moves over for it. */
const FORECOURT_CM = 100;

/**
 * Where a garage goes: beside the house with its front level with the front of
 * the house, at the end where the driveway is. If there's room right behind the
 * driveway it goes there.
 */
function placeGarage(rooms: Room[], g: GarageInput, size: { w: number; d: number }, wall: number): Spot {
  const house = indoors(rooms);
  const drive = driveways(rooms)[0];
  if (!house.length && !drive) return { xCm: 0, zCm: 0 };
  const b = houseBounds(house.length ? house : [drive!]);
  const alongX = g.side === "north" || g.side === "south";
  const front = drive && sideOfHouse(drive, rooms) === g.side ? rect(drive) : null;
  // the outside face of its front
  const line = g.side === "south" ? (front?.z0 ?? b.z1) : g.side === "north" ? (front?.z1 ?? b.z0) : g.side === "east" ? (front?.x0 ?? b.x1) : (front?.x1 ?? b.x0);
  const back = g.side === "south" ? line - wall - size.d : g.side === "north" ? line + wall : g.side === "east" ? line - wall - size.w : line + wall;
  const ideal = alongX
    ? { xCm: front ? (front.x0 + front.x1 - size.w) / 2 : b.x1, zCm: back }
    : { zCm: front ? (front.z0 + front.z1 - size.d) / 2 : b.z1, xCm: back };
  const ground = rooms.filter((r) => r.house.level === 0);
  const beside = slideToFree(ideal, size, alongX, ground, wall);
  if (front) return beside;
  // a front garden a little wider than the house would leave no way in: stand just clear of it
  const inFront = {
    w: alongX ? size.w : size.w + FORECOURT_CM,
    d: alongX ? size.d + FORECOURT_CM : size.d,
    dx: g.side === "west" ? -FORECOURT_CM : 0,
    dz: g.side === "north" ? -FORECOURT_CM : 0,
  };
  const s = slideToFree({ xCm: beside.xCm + inFront.dx, zCm: beside.zCm + inFront.dz }, inFront, alongX, ground, wall);
  const clear = { xCm: s.xCm - inFront.dx, zCm: s.zCm - inFront.dz };
  return Math.abs(clear.xCm - beside.xCm) + Math.abs(clear.zCm - beside.zCm) <= FORECOURT_CM ? clear : beside;
}

/**
 * Where the driveway goes to meet a new garage: slid along the front of the
 * house just far enough for the garage door to open onto it. Null when it
 * already does, or there's something in the way.
 */
export function driveToMeet(garage: Room, side: WallSide, rooms: Room[]): { id: string; xCm: number; zCm: number } | null {
  const drive = rooms.find((r) => r.outside === "driveway");
  if (!drive || sideOfHouse(drive, rooms) !== side) return null;
  const g = rect(garage);
  const d = rect(drive);
  const alongX = side === "north" || side === "south";
  const line = side === "south" ? d.z0 - g.z1 - g.t : side === "north" ? g.z0 - g.t - d.z1 : side === "east" ? d.x0 - g.x1 - g.t : g.x0 - g.t - d.x1;
  if (Math.abs(line) > 5) return null;
  const [g0, g1, d0, d1] = alongX ? [g.x0 - g.t, g.x1 + g.t, d.x0, d.x1] : [g.z0 - g.t, g.z1 + g.t, d.z0, d.z1];
  const shift = g1 > d1 ? g1 - d1 : g0 < d0 ? g0 - d0 : 0;
  if (!shift) return null;
  const to = { xCm: Math.round(drive.house.xCm + (alongX ? shift : 0)), zCm: Math.round(drive.house.zCm + (alongX ? 0 : shift)) };
  const free = slideToFree(to, { w: d.x1 - d.x0, d: d.z1 - d.z0 }, alongX, [...rooms.filter((r) => r.id !== drive.id && r.house.level === 0), garage]);
  return free.xCm === to.xCm && free.zCm === to.zCm ? { id: drive.id, ...to } : null;
}

/** A new garage: a room with a big door that lifts, a concrete floor and a light. */
export function createGarage(projectId: string, input: GarageInput, rooms: Room[]): Room {
  const alongX = input.side === "north" || input.side === "south";
  const size = alongX ? { w: input.acrossCm, d: input.deepCm } : { w: input.deepCm, d: input.acrossCm };
  const wallThicknessCm = 12;
  const base = createRoom(projectId, {
    name: input.name.trim() || "Garage",
    lengthCm: size.w,
    widthCm: size.d,
    ceilingHeightCm: input.heightCm,
    wallThicknessCm,
    skirtingHeightCm: 0,
    floorMaterial: "polished-concrete",
    wallColor: "#e9e6df",
  });
  const room: Room = {
    ...base,
    outside: "garage",
    ...(gardenCompass(rooms) ? { compass: gardenCompass(rooms) } : {}),
    features: [createGarageDoor(input.side, base, input.door)],
    house: { ...placeGarage(rooms, input, size, wallThicknessCm), rotationDeg: 0, level: 0 },
  };
  const light = PRESETS.find((p) => p.id === "lamp-ceiling");
  if (light) {
    const p = placementFromPreset(light, room);
    room.furniture = [{ ...p, xCm: size.w / 2, zCm: size.d / 2 }];
  }
  return room;
}
