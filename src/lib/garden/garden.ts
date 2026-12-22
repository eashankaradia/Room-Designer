import { createRoom } from "../defaults";
import { planUpBearing, seasonalSun } from "../daylight";
import { migrateRoomV5 } from "../designs";
import { houseBounds } from "../house";
import { editLighting, defaultRoomLighting } from "../lighting";
import type { Boundary, FloorMaterialId, Room, RoomCompass, WallId, WallSide } from "../types";
import { boundaryIn, isGarden } from "./boundaries";

/**
 * Gardens are rooms without a roof (`Room.kind = "garden"`), so designs, the
 * plan, the house view, saving, sharing and undo all work for them as they
 * are. What differs: the sides are fences, walls or hedges (`boundary`), the
 * floor is ground, and the light is the sun and the sky.
 */

export interface GardenInput {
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

export const GARDEN_LIMITS = { lengthCm: { min: 100, max: 5000 }, widthCm: { min: 100, max: 5000 } } as const;

/** The side of the garden that touches the house, for a garden on a given side of it. */
const HOUSE_SIDE: Record<WallSide, WallId> = { south: "north", north: "south", east: "west", west: "east" };

const isOutsideDoor = (f: Room["features"][number]) =>
  !f.sharedId && ((f.type === "window" && (f.style === "frenchDoors" || f.style === "slidingDoors")) || (f.type === "door" && !!f.leadsOutside));

/** The best guess at which side of the house the garden is: where the patio doors are, otherwise below the plan. */
export function likelySide(rooms: Room[]): WallSide {
  const b = houseBounds(rooms.filter((r) => !isGarden(r) && r.house.level === 0));
  for (const r of rooms) {
    if (isGarden(r) || r.house.level !== 0) continue;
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
  const ground = rooms.filter((r) => !isGarden(r) && r.house.level === 0);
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
  const hasHouse = rooms.some((r) => !isGarden(r) && r.house.level === 0);
  const houseSide = HOUSE_SIDE[input.side];
  const { up, ...sun } = seasonalSun("summer", 16);
  void up;
  return migrateRoomV5({
    ...base,
    kind: "garden",
    // the house wall is brick outside
    wallFinish: { kind: "decorative", color: "#a4553c", decorative: "brick" },
    lighting: editLighting(defaultRoomLighting(), { ...sun, sunTime: { season: "summer", hour: 16 }, fixtures: 1 }),
    boundary: input.boundary,
    boundaries: hasHouse && input.againstHouse ? { [houseSide]: boundaryIn("house") } : {},
    ...(gardenCompass(rooms) ? { compass: gardenCompass(rooms) } : {}),
    designs: [],
    activeDesignId: "",
    house: { ...placeGarden(rooms, input), rotationDeg: 0, level: 0 },
  });
}
