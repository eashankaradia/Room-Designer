import type { BayWindowFeature, DoorFeature, ExteriorDesign, ExteriorScheme, ExteriorWall, HouseFacing, OpeningLook, Project, Room, SurfaceFinishId, WallId, WindowFeature } from "../types";
import type { OutsideRoom, OutsideWall } from "../garden/outside";
import { isGarden } from "../garden/boundaries";
import { houseWalls } from "../sharedDoors";

/**
 * How the house looks from outside. A home keeps any number of schemes and one
 * is in use; changes go into that one, so switching never loses another.
 */

export const wallKey = (roomId: string, wall: WallId) => `${roomId}/${wall}`;

/** The house can have one finish on its bottom half and another on its top half. `rest` is any side in one finish while others have two. */
export type HouseHalf = "bottom" | "top" | "rest";
const HALF_FIELD = { bottom: "wall", top: "upper", rest: "rest" } as const;
/** A stretch of a wall in one finish, from and to in cm above the ground. `key` is where a finish of its own is kept. */
export interface WallStretch {
  from: number;
  to: number;
  half: HouseHalf;
  key: string;
  wall: ExteriorWall;
}
/** Where a wall is: its storey, the way it faces, and its bottom and top in cm above the ground. */
export interface WallPlace {
  level: number;
  way: HouseFacing;
  y0: number;
  y1: number;
}

/** A wall's finishes from the bottom up: one, or two where the halves of the house meet part of the way up it. */
export function stretchesOf(design: ExteriorDesign, roomId: string, wall: WallId, { level, way, y0, y1 }: WallPlace): WallStretch[] {
  const at = design.splitCm;
  const plain = wallKey(roomId, wall);
  const make = (half: HouseHalf, from: number, to: number, key = plain): WallStretch => ({ from, to, half, key, wall: design.walls?.[key] ?? (half === "top" ? design.upper! : half === "rest" ? (design.rest ?? design.wall) : design.wall) });
  if (!design.upper) return [make("bottom", y0, y1)];
  if (design.splitSides && !design.splitSides.includes(way)) return [make("rest", y0, y1)];
  if (at === undefined) return [make(level > 0 ? "top" : "bottom", y0, y1)];
  if (at <= y0 + 2) return [make("top", y0, y1)];
  if (at >= y1 - 2) return [make("bottom", y0, y1)];
  return [make("bottom", y0, at), make("top", at, y1, `${plain}^`)];
}

/** The stretch of a wall at a height. */
export const stretchAt = (stretches: WallStretch[], y: number) => stretches.find((s) => y < s.to) ?? stretches[stretches.length - 1];
/** Its biggest stretch, for what can only show one. */
export const mainStretch = (stretches: WallStretch[]) => stretches.reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
export const placeOf = (r: Pick<OutsideRoom, "room" | "floor">, w: Pick<OutsideWall, "wall" | "y0" | "y1">): WallPlace => ({ level: r.room.house.level, way: wayOut(w.wall), y0: r.floor + w.y0, y1: r.floor + w.y1 });

/** The house with a different top half, or all one again. A house with no upstairs is divided part of the way up. */
export function withHalves(design: ExteriorDesign, on: boolean, upstairs: boolean): ExteriorDesign {
  if (!on) return { ...design, upper: undefined, splitCm: undefined, splitSides: undefined, rest: undefined, walls: dropTops(design.walls) };
  const like = /Render/.test(design.wall.material) ? ({ material: "timberBoards", color: "#a8744a" } as const) : ({ material: "smoothRender", color: "#eceae3" } as const);
  return { ...design, upper: design.upper ?? like, splitCm: upstairs ? design.splitCm : (design.splitCm ?? 120) };
}
const dropTops = (walls: ExteriorDesign["walls"]) => {
  const left = Object.entries(walls ?? {}).filter(([k]) => !k.endsWith("^"));
  return left.length ? Object.fromEntries(left) : undefined;
};
/** Top for bottom. Other sides, and walls with a finish of their own, keep it. */
export const swapHalves = (design: ExteriorDesign): ExteriorDesign => (design.upper ? { ...design, wall: design.upper, upper: design.wall, ...(design.splitSides && { rest: design.rest ?? design.wall }) } : design);

export function activeExterior(project: Pick<Project, "exteriors" | "activeExteriorId"> | null | undefined): ExteriorScheme | null {
  return project?.exteriors?.find((s) => s.id === project.activeExteriorId) ?? project?.exteriors?.[0] ?? null;
}

/** What belongs to the house itself, whatever it is dressed in: kept when a ready-made scheme is chosen. */
export const houseParts = ({ front, roof, windowTrim, trims, band, corners, plinth, splitCm, splitSides }: ExteriorDesign): Partial<ExteriorDesign> =>
  Object.fromEntries(Object.entries({ front, roof, windowTrim, trims, band, corners, plinth, splitCm, splitSides }).filter(([, v]) => v !== undefined));

/* ---------------------------------- Sides --------------------------------- */

export type HouseSide = "front" | "back" | "left" | "right";
export const HOUSE_SIDES: HouseSide[] = ["front", "back", "left", "right"];
export const SIDE_NAMES: Record<HouseSide, string> = { front: "Front", back: "Back", left: "Left side", right: "Right side" };

const FACINGS: HouseFacing[] = ["north", "east", "south", "west"];
/** The way out of the house on each side (house plan, x east and z south). */
export const FACING_DIR: Record<HouseFacing, { x: number; z: number }> = { north: { x: 0, z: -1 }, east: { x: 1, z: 0 }, south: { x: 0, z: 1 }, west: { x: -1, z: 0 } };

const facing = (out: { x: number; z: number }): HouseFacing => (Math.abs(out.x) > Math.abs(out.z) ? (out.x > 0 ? "east" : "west") : out.z > 0 ? "south" : "north");

/** The way a wall faces from outside. */
export const wayOut = (wall: Pick<OutsideWall["wall"], "normal">): HouseFacing => facing({ x: -wall.normal.x, z: -wall.normal.z });

/** Which way the front of the house faces: as chosen, else where the road is, else where the front door is, else south. */
export function frontOf(rooms: Room[], chosen?: HouseFacing): HouseFacing {
  if (chosen) return chosen;
  const toOut = (r: Room, wall: WallId) => {
    const w = houseWalls(r).find((x) => x.id === wall);
    return w && facing({ x: -w.normal.x, z: -w.normal.z });
  };
  const road = rooms.find((r) => isGarden(r) && r.street);
  const byRoad = road && toOut(road, road.street!.side);
  if (byRoad) return byRoad;
  for (const r of rooms) {
    if (isGarden(r) || r.outside || r.house.level !== 0) continue;
    const door = r.features.find((f) => f.type === "door" && f.leadsOutside && !f.toGarden && !f.garage);
    const at = door && toOut(r, door.wall);
    if (at) return at;
  }
  return "south";
}

/** The front door: the middle of it on the outside of its wall (house plan, cm), and the way it faces. One on the front of the house if there is one. */
export function entranceOf(outside: OutsideRoom[], front: HouseFacing): { x: number; z: number; way: HouseFacing } | null {
  const doors = outside
    .filter((r) => r.room.house.level === 0 && !r.room.outside)
    .flatMap((r) =>
      r.walls.flatMap((w) =>
        w.features.flatMap((f) => {
          if (f.type !== "door" || f.garage) return [];
          const { a, dir, normal } = w.wall;
          const u = f.offsetCm + f.widthCm / 2;
          return [{ x: a.x + dir.x * u - normal.x * w.thick, z: a.z + dir.z * u - normal.z * w.thick, way: facing({ x: -normal.x, z: -normal.z }) }];
        }),
      ),
    );
  return doors.find((q) => q.way === front) ?? doors[0] ?? null;
}

/** The side of the house a facing is, as you stand looking at the front: left is on your left. */
export function sideFacing(way: HouseFacing, front: HouseFacing): HouseSide {
  const turn = (FACINGS.indexOf(way) - FACINGS.indexOf(front) + 4) % 4;
  return (["front", "left", "back", "right"] as const)[turn];
}
export const facingOf = (side: HouseSide, front: HouseFacing): HouseFacing => FACINGS[(FACINGS.indexOf(front) + { front: 0, left: 1, back: 2, right: 3 }[side]) % 4];

export const sideOf = (w: Pick<OutsideWall, "wall">, front: HouseFacing): HouseSide => sideFacing(wayOut(w.wall), front);

/** Another side called the front. Sides picked by name stay with their names. */
export const withFront = (design: ExteriorDesign, was: HouseFacing, front: HouseFacing): ExteriorDesign => ({ ...design, front, ...(design.splitSides && { splitSides: design.splitSides.map((way) => facingOf(sideFacing(way, was), front)) }) });

/* ------------------------------ Choosing walls ----------------------------- */

/** How much of the house a change is for, starting from the wall that was tapped. */
export type WallReach = "part" | "side" | "floor" | "half" | "house";
/** With two halves, a change never reaches from one into the other. */
export const reachFor = (design: ExteriorDesign, reach: WallReach): WallReach => (design.upper ? (reach === "floor" || reach === "house" ? "half" : reach) : reach === "half" ? "house" : reach);

/** Is anything of this wall seen from outside? */
export const isSeen = (w: OutsideWall): boolean => {
  const cut = [...w.gaps].filter((g) => g.y0 <= 0 && g.y1 >= w.y1).sort((a, b) => a.x0 - b.x0);
  let from = w.x0;
  for (const g of cut) {
    if (g.x0 > from + 1) return true;
    from = Math.max(from, g.x1);
  }
  return from < w.x1 - 1;
};

/** The stretches of wall a change reaches, starting from the one tapped at height `y`. */
export function stretchesWithin(outside: OutsideRoom[], design: ExteriorDesign, at: { roomId: string; wall: WallId; y: number }, reach: WallReach, front: HouseFacing): WallStretch[] {
  const all = outside.flatMap((r) => r.walls.filter(isSeen).map((wall) => ({ room: r.room, wall, stretches: stretchesOf(design, r.room.id, wall.wall.id, placeOf(r, wall)) })));
  const tapped = all.find((x) => x.room.id === at.roomId && x.wall.wall.id === at.wall);
  if (!tapped) return [];
  const on = stretchAt(tapped.stretches, at.y);
  if (reach === "part") return [on];
  const same = reach === "floor" ? all.filter((x) => x.room.house.level === tapped.room.house.level) : reach === "side" ? all.filter((x) => sideOf(x.wall, front) === sideOf(tapped.wall, front)) : all;
  return same.flatMap((x) => x.stretches.filter((s) => reach === "house" || s.half === on.half));
}

/** The design with these stretches in a finish; `null` puts them back to the house's own. The whole house, or half of it, takes it as its own, and nothing in it keeps another. */
export function withWalls(design: ExteriorDesign, reached: Pick<WallStretch, "key" | "half">[], reach: WallReach, wall: ExteriorWall | null): ExteriorDesign {
  if (reach === "house" && wall) return { ...design, wall, walls: undefined };
  const walls = { ...design.walls };
  for (const { key } of reached) {
    if (wall && reach !== "half") walls[key] = wall;
    else delete walls[key];
  }
  const next = { ...design, walls: Object.keys(walls).length ? walls : undefined };
  return reach === "half" && wall && reached.length ? { ...next, [HALF_FIELD[reached[0].half]]: wall } : next;
}

/** One half in a finish, and nothing in it keeps another. */
export const withHalf = (design: ExteriorDesign, outside: OutsideRoom[], half: HouseHalf, wall: ExteriorWall): ExteriorDesign => {
  const reached = outside.flatMap((r) => r.walls.flatMap((w) => stretchesOf(design, r.room.id, w.wall.id, placeOf(r, w)))).filter((s) => s.half === half);
  return { ...withWalls(design, reached, "half", null), [HALF_FIELD[half]]: wall };
};

/* ---------------------------- Windows and doors --------------------------- */

export type OutsideFeature = WindowFeature | BayWindowFeature | DoorFeature;

/** A window, or a door that shows from outside: not one between two rooms. */
export const isOutsideOpening = (f: Room["features"][number]): f is OutsideFeature => f.type === "window" || f.type === "bayWindow" || (f.type === "door" && (!f.sharedId || !!f.toGarden));

const lookOf = (f: OutsideFeature): OpeningLook => (f.type === "door" ? { color: f.color, finish: f.finish ?? null } : { frameColor: f.frameColor, finish: f.finish ?? null, metal: f.metal ?? null, frame: f.frame ?? null });

/** How every window and outside door looks now, to put away with a scheme. */
export function openingLooks(rooms: Room[]): Record<string, OpeningLook> {
  return Object.fromEntries(rooms.filter((r) => !isGarden(r)).flatMap((r) => r.features.filter(isOutsideOpening).map((f) => [f.id, lookOf(f)] as const)));
}

/** Rooms with their windows and outside doors as a scheme had them. Ones it doesn't know stay as they are. */
export function withOpeningLooks(rooms: Room[], looks: Record<string, OpeningLook> | undefined): Room[] {
  if (!looks) return rooms;
  // the garden's side of a shared door goes by the house's side
  const shared = new Map<string, OpeningLook>();
  for (const r of rooms) for (const f of r.features) if (f.sharedId && looks[f.id]) shared.set(f.sharedId, looks[f.id]);
  return rooms.map((r) => {
    let changed = false;
    const features = r.features.map((f) => {
      const look = isOutsideOpening(f) || isGarden(r) ? (looks[f.id] ?? (f.sharedId ? shared.get(f.sharedId) : undefined)) : undefined;
      if (!look || Object.entries(look).every(([k, v]) => ((f as unknown as Record<string, unknown>)[k] ?? null) === v)) return f;
      changed = true;
      return { ...f, ...Object.fromEntries(Object.entries(look).map(([k, v]) => [k, v ?? undefined])) } as typeof f;
    });
    return changed ? { ...r, features } : r;
  });
}

/* ------------------------------- Ready made ------------------------------- */

export interface ReadyMade {
  id: string;
  name: string;
  design: ExteriorDesign;
  windows: string;
  /** Windows and doors of this wood, or aluminium windows, rather than painted. */
  wood?: SurfaceFinishId;
  metal?: true;
  door: string;
}

export const READY_MADE: ReadyMade[] = [
  { id: "red-white", name: "Red brick, white windows", design: { wall: { material: "redBrick", color: "#a4553c", pattern: "flemish" } }, windows: "#f4f3ef", door: "#2f4a3e" },
  { id: "red-anthracite", name: "Red brick, anthracite windows", design: { wall: { material: "redBrick", color: "#95503a" } }, windows: "#383e42", door: "#383e42" },
  { id: "render-dark", name: "Light render, dark windows", design: { wall: { material: "smoothRender", color: "#eceae3" } }, windows: "#2b2d2f", door: "#2b2d2f", metal: true },
  { id: "grey-brick", name: "Contemporary grey brick", design: { wall: { material: "greyBrick", color: "#8b8a86", pattern: "stack" } }, windows: "#232527", door: "#232527", metal: true },
  { id: "stone-timber", name: "Natural stone and timber", design: { wall: { material: "rubbleStone", color: "#b9a988" }, upper: { material: "timberBoards", color: "#a8744a", pattern: "vertical" } }, windows: "#7d5a3c", door: "#7d5a3c", wood: "oak" },
  { id: "warm-neutral", name: "Warm neutral", design: { wall: { material: "texturedRender", color: "#d6c8ae" } }, windows: "#e9e0cb", door: "#6f7a68" },
  { id: "brick-render", name: "Brick below, white render above", design: { wall: { material: "redBrick", color: "#a4553c" }, upper: { material: "smoothRender", color: "#eceae3" } }, windows: "#f4f3ef", door: "#263248" },
  { id: "brick-tudor", name: "Brick below, Tudor timbers above", design: { wall: { material: "multiBrick", color: "#9a5b45" }, upper: { material: "tudorFrame", color: "#ece5d3" } }, windows: "#f4f3ef", door: "#3a2c24" },
  { id: "brick-tiles", name: "Buff brick, hung tiles above", design: { wall: { material: "buffBrick", color: "#c9a878" }, upper: { material: "tileHanging", color: "#9c523a" } }, windows: "#e9e0cb", door: "#8f9d86" },
  { id: "render-slats", name: "Pale render, timber slats above", design: { wall: { material: "smoothRender", color: "#c8c8c4" }, upper: { material: "timberSlats", color: "#a8744a" } }, windows: "#383e42", door: "#383e42", metal: true },
];

/** A ready-made scheme for this house. */
export function readyMadeFor(r: ReadyMade, rooms: Room[], outside: OutsideRoom[]): { design: ExteriorDesign; openings: Record<string, OpeningLook> } {
  const design = structuredClone(r.design);
  // with no upstairs, the halves meet part of the way up
  if (design.upper && !outside.some((o) => o.room.house.level > 0)) design.splitCm = 120;
  const openings = Object.fromEntries(rooms.filter((x) => !isGarden(x)).flatMap((x) => x.features.filter(isOutsideOpening).map((f) => [f.id, f.type === "door" ? { color: r.door, finish: r.wood ?? null } : { frameColor: r.windows, finish: r.wood ?? null, metal: r.metal ?? null }] as const)));
  return { design, openings };
}
