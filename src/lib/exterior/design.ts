import type { BayWindowFeature, DoorFeature, ExteriorDesign, ExteriorScheme, ExteriorWall, HouseFacing, OpeningLook, Project, Room, SurfaceFinishId, WallId, WindowFeature } from "../types";
import type { OutsideRoom, OutsideWall } from "../garden/outside";
import { isGarden } from "../garden/boundaries";
import { houseWalls } from "../sharedDoors";

/**
 * How the house looks from outside. A home keeps any number of schemes and one
 * is in use; changes go into that one, so switching never loses another.
 */

export const wallKey = (roomId: string, wall: WallId) => `${roomId}/${wall}`;
export const wallOf = (design: ExteriorDesign, roomId: string, wall: WallId): ExteriorWall => design.walls?.[wallKey(roomId, wall)] ?? design.wall;

export function activeExterior(project: Pick<Project, "exteriors" | "activeExteriorId"> | null | undefined): ExteriorScheme | null {
  return project?.exteriors?.find((s) => s.id === project.activeExteriorId) ?? project?.exteriors?.[0] ?? null;
}

/** What belongs to the house itself, whatever it is dressed in: kept when a ready-made scheme is chosen. */
export const houseParts = ({ front, roof, windowTrim, trims, band }: ExteriorDesign): Partial<ExteriorDesign> => ({ front, roof, windowTrim, trims, band });

/* ---------------------------------- Sides --------------------------------- */

export type HouseSide = "front" | "back" | "left" | "right";
export const HOUSE_SIDES: HouseSide[] = ["front", "back", "left", "right"];
export const SIDE_NAMES: Record<HouseSide, string> = { front: "Front", back: "Back", left: "Left side", right: "Right side" };

const FACINGS: HouseFacing[] = ["north", "east", "south", "west"];
/** The way out of the house on each side (house plan, x east and z south). */
export const FACING_DIR: Record<HouseFacing, { x: number; z: number }> = { north: { x: 0, z: -1 }, east: { x: 1, z: 0 }, south: { x: 0, z: 1 }, west: { x: -1, z: 0 } };

const facing = (out: { x: number; z: number }): HouseFacing => (Math.abs(out.x) > Math.abs(out.z) ? (out.x > 0 ? "east" : "west") : out.z > 0 ? "south" : "north");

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

export const sideOf = (w: Pick<OutsideWall, "wall">, front: HouseFacing): HouseSide => sideFacing(facing({ x: -w.wall.normal.x, z: -w.wall.normal.z }), front);

/* ------------------------------ Choosing walls ----------------------------- */

/** How much of the house a change is for, starting from the wall that was tapped. */
export type WallReach = "part" | "side" | "floor" | "house";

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

/** The walls a change reaches, by key. */
export function wallsWithin(outside: OutsideRoom[], at: { roomId: string; wall: WallId }, reach: WallReach, front: HouseFacing): string[] {
  if (reach === "part") return [wallKey(at.roomId, at.wall)];
  const all = outside.flatMap((r) => r.walls.filter(isSeen).map((wall) => ({ room: r.room, wall })));
  const tapped = all.find((x) => x.room.id === at.roomId && x.wall.wall.id === at.wall);
  if (!tapped) return [];
  const same = reach === "house" ? all : reach === "floor" ? all.filter((x) => x.room.house.level === tapped.room.house.level) : all.filter((x) => sideOf(x.wall, front) === sideOf(tapped.wall, front));
  return same.map((x) => wallKey(x.room.id, x.wall.wall.id));
}

/** The design with these walls in a finish; `null` puts them back to the house's own. The whole house takes it as its own, and no wall keeps another. */
export function withWalls(design: ExteriorDesign, keys: string[], reach: WallReach, wall: ExteriorWall | null): ExteriorDesign {
  if (reach === "house" && wall) return { ...design, wall, walls: undefined };
  const walls = { ...design.walls };
  for (const k of keys) {
    if (wall) walls[k] = wall;
    else delete walls[k];
  }
  return { ...design, walls: Object.keys(walls).length ? walls : undefined };
}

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
  { id: "stone-timber", name: "Natural stone and timber", design: { wall: { material: "rubbleStone", color: "#b9a988" } }, windows: "#7d5a3c", door: "#7d5a3c", wood: "oak" },
  { id: "warm-neutral", name: "Warm neutral", design: { wall: { material: "texturedRender", color: "#d6c8ae" } }, windows: "#e9e0cb", door: "#6f7a68" },
];

/** A ready-made scheme for this house. Stone and timber puts boards upstairs, over stone. */
export function readyMadeFor(r: ReadyMade, rooms: Room[], outside: OutsideRoom[]): { design: ExteriorDesign; openings: Record<string, OpeningLook> } {
  const design = structuredClone(r.design);
  if (r.id === "stone-timber") {
    const boards: ExteriorWall = { material: "timberBoards", color: "#a8744a", pattern: "vertical" };
    const up = outside.filter((o) => o.room.house.level > 0).flatMap((o) => o.walls.filter(isSeen).map((w) => [wallKey(o.room.id, w.wall.id), boards] as const));
    if (up.length) design.walls = Object.fromEntries(up);
  }
  const openings = Object.fromEntries(rooms.filter((x) => !isGarden(x)).flatMap((x) => x.features.filter(isOutsideOpening).map((f) => [f.id, f.type === "door" ? { color: r.door, finish: r.wood ?? null } : { frameColor: r.windows, finish: r.wood ?? null, metal: r.metal ?? null }] as const)));
  return { design, openings };
}
