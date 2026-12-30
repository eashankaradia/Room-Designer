import { RAIL_LOOKS } from "./furniture/stairRail";
import { boundaryHeightAt, boundaryOf, isGarden } from "./garden/boundaries";
import { migrateRoomV5 } from "./designs";
import { nanoid } from "nanoid";
import type {
  ArchitecturalFeature,
  FeatureType,
  RailDress,
  DoorFeature,
  FloorMaterialId,
  GarageDoor,
  GarageDoorLook,
  GarageDoorOpening,
  GlazingStyle,
  Project,
  Room,
  WallId,
  WindowFeature,
} from "./types";
import { wallLength } from "./geometry/room";
import { clearSpot } from "./geometry/wallSpace";
import { defaultRoomLighting } from "./lighting";

export interface RoomInput {
  name: string;
  lengthCm: number;
  widthCm: number;
  ceilingHeightCm: number;
  wallThicknessCm: number;
  skirtingHeightCm: number;
  floorMaterial: FloorMaterialId;
  wallColor: string;
}

export const DEFAULT_ROOM_INPUT: RoomInput = {
  name: "",
  lengthCm: 500,
  widthCm: 320,
  ceilingHeightCm: 240,
  wallThicknessCm: 12,
  skirtingHeightCm: 12,
  floorMaterial: "natural-oak",
  wallColor: "#ece6dc",
};

/** Allowed ranges. Values outside are rejected with a message, never silently clamped. */
export const ROOM_LIMITS = {
  lengthCm: { min: 50, max: 5000 },
  widthCm: { min: 50, max: 5000 },
  ceilingHeightCm: { min: 150, max: 1000 },
  wallThicknessCm: { min: 5, max: 100 },
  skirtingHeightCm: { min: 0, max: 50 },
} as const;

export function validateRoomInput(input: Partial<RoomInput>): Partial<Record<keyof RoomInput, string>> {
  const errors: Partial<Record<keyof RoomInput, string>> = {};
  if (input.name !== undefined && !input.name.trim()) errors.name = "Give the room a name";
  for (const key of Object.keys(ROOM_LIMITS) as Array<keyof typeof ROOM_LIMITS>) {
    const value = input[key];
    if (value === undefined) continue;
    const { min, max } = ROOM_LIMITS[key];
    if (!Number.isFinite(value)) errors[key] = "Enter a number";
    else if (value < min || value > max) errors[key] = `Must be between ${min} and ${max} cm`;
  }
  if (
    input.skirtingHeightCm !== undefined &&
    input.ceilingHeightCm !== undefined &&
    input.skirtingHeightCm >= input.ceilingHeightCm
  ) {
    errors.skirtingHeightCm = "Must be lower than the ceiling";
  }
  return errors;
}

const now = () => new Date().toISOString();

export function createProject(name: string): Project {
  const t = now();
  return { id: nanoid(), name, createdAt: t, updatedAt: t };
}

export function createRoom(projectId: string, input: RoomInput): Room {
  const t = now();
  const room: Room = {
    id: nanoid(),
    projectId,
    name: input.name.trim(),
    lengthCm: input.lengthCm,
    widthCm: input.widthCm,
    ceilingHeightCm: input.ceilingHeightCm,
    wallThicknessCm: input.wallThicknessCm,
    skirtingHeightCm: input.skirtingHeightCm,
    floorMaterial: input.floorMaterial,
    wallFinish: { kind: "paint", color: input.wallColor, sheen: "matt" },
    wallFinishes: {},
    ceilingColor: "#f7f5f1",
    skirtingColor: "#f4f1ea",
    skirtingProfile: "square",
    lighting: defaultRoomLighting(),
    views: [],
    features: [],
    furniture: [],
    photos: [],
    designs: [],
    activeDesignId: "",
    house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 0 },
    createdAt: t,
    updatedAt: t,
  };
  return migrateRoomV5(room);
}

export const FEATURE_META: Record<FeatureType, { label: string; description: string; cutsWall: boolean }> = {
  door: { label: "Door", description: "Opening with frame and hinged leaf", cutsWall: true },
  window: { label: "Window", description: "Glazed opening with frame and sill", cutsWall: true },
  bayWindow: { label: "Bay window", description: "Three-sided glazed bay projecting outward", cutsWall: true },
  radiator: { label: "Radiator", description: "Wall-mounted panel or column radiator", cutsWall: false },
  cupboard: { label: "Built-in cupboard", description: "Fitted cupboard against the wall", cutsWall: false },
  chimneyBreast: { label: "Chimney breast", description: "Full-height breast, optional fireplace", cutsWall: false },
  alcove: { label: "Alcove / recess", description: "Niche recessed into the wall", cutsWall: true },
  structural: { label: "Pillar / boxing", description: "Structural column, pipe boxing or nib", cutsWall: false },
  socket: { label: "Socket / switch", description: "Electrical socket, switch or data point", cutsWall: false },
  railing: { label: "Handrail instead of wall", description: "Open side with a rail, as over the stairs", cutsWall: true },
  balcony: { label: "Balcony", description: "Outside, with a rail. Add doors to go out", cutsWall: false },
};

export const GLAZING_META: Record<Exclude<GlazingStyle, "window">, { label: string; description: string }> = {
  frenchDoors: { label: "French doors", description: "Pair of glazed doors that open out" },
  slidingDoors: { label: "Sliding glass doors", description: "Patio doors with sliding panels" },
  glassWall: { label: "Glass wall", description: "Floor-to-ceiling glazing across the wall" },
};

/** Glazed doors or a glass wall: a window that runs to the floor. */
export function createGlazing(
  style: Exclude<GlazingStyle, "window">,
  wall: WallId,
  room: Pick<Room, "lengthCm" | "widthCm" | "ceilingHeightCm" | "features"> & Partial<Pick<Room, "shape">>,
): WindowFeature {
  const len = wallLength(room, wall);
  const H = room.ceilingHeightCm;
  const count = room.features.filter((f) => f.type === "window" && (f.style ?? "window") === style).length + 1;
  const label = `${GLAZING_META[style].label} ${count}`;
  const base = { id: nanoid(), type: "window" as const, label, wall, elevationCm: 0, sillDepthCm: 0, frameColor: "#f6f4ef", style };
  if (style === "glassWall") {
    // the whole wall, floor to ceiling: change the width to leave some wall
    return { ...base, widthCm: Math.round(len), heightCm: H, offsetCm: 0, paneColumns: Math.max(1, Math.round(len / 110)), paneRows: 1 };
  }
  const w = Math.min(style === "frenchDoors" ? 150 : 240, len);
  const h = Math.min(210, H - 5);
  return {
    ...base, widthCm: w, heightCm: h, offsetCm: Math.max(0, Math.round((len - w) / 2)),
    paneColumns: 1, paneRows: 1, leaves: 2, swing: "outward", openAngleDeg: 0,
  };
}

export const GARAGE_DOOR_OPENINGS: Record<GarageDoorOpening, { label: string; description: string }> = {
  sectional: { label: "Sectional", description: "Goes straight up in sections and lies under the ceiling" },
  upAndOver: { label: "Up and over", description: "One panel that tips up and back" },
  roller: { label: "Roller", description: "Slats that roll up into a box over the door" },
};
export const GARAGE_DOOR_LOOKS: Record<GarageDoorLook, string> = { ribbed: "Ribbed", boarded: "Boarded", georgian: "Panelled", smooth: "Smooth" };

/** A garage door in the middle of a wall. From a driveway it lifts away from you, into the garage. */
export function createGarageDoor(wall: WallId, room: Pick<Room, "lengthCm" | "widthCm" | "ceilingHeightCm" | "features"> & Partial<Pick<Room, "shape" | "kind">>, garage: GarageDoor = { opens: "sectional", look: "ribbed" }): DoorFeature {
  const len = wallLength(room, wall);
  const w = Math.min(len >= 520 ? 420 : 240, len);
  const count = room.features.filter((f) => f.type === "door" && f.garage).length;
  return {
    id: nanoid(), type: "door", label: count ? `Garage door ${count + 1}` : "Garage door", wall, widthCm: w, heightCm: Math.min(210, room.ceilingHeightCm - 5), offsetCm: Math.max(0, Math.round((len - w) / 2)),
    elevationCm: 0, leaves: 1, hinge: "left", swing: isGarden(room) ? "outward" : "inward", openAngleDeg: 0, color: "#3b4146", leadsOutside: true, garage,
  };
}

/** A rail in one of the ready-made looks. */
function defaultRail(id: string): RailDress {
  const l = RAIL_LOOKS.find((x) => x.id === id)!;
  return { accentColor: l.accentColor, finish: { accent: l.accent }, params: { ...l.params, banister: "right" } };
}

/**
 * Create a feature with sensible UK-typical default sizes, centred on the wall
 * (or placed where it fits). The user then edits real measurements.
 */
export function createFeature(
  type: FeatureType,
  wall: WallId,
  room: Pick<Room, "lengthCm" | "widthCm" | "ceilingHeightCm" | "features"> & Partial<Pick<Room, "shape" | "kind" | "boundary" | "boundaries">>,
): ArchitecturalFeature {
  const len = wallLength(room, wall);
  const H = room.ceilingHeightCm;
  const centred = (w: number) => Math.max(0, Math.round((len - w) / 2));
  /** In the middle of the wall, or beside what is there already. On a full wall it overlaps, and the layout check says so. */
  const beside = (w: number, y0: number, h: number) => clearSpot(room, wall, { offsetCm: centred(w), widthCm: w }, { y0, y1: y0 + h }) ?? { offsetCm: centred(w), widthCm: w };
  const count = room.features.filter((f) => f.type === type).length + 1;
  const label = `${FEATURE_META[type].label} ${count}`;
  const id = nanoid();

  switch (type) {
    case "door": {
      // in a fence or garden wall, a door is a gate as tall as the fence
      if (isGarden(room) && boundaryOf(room, wall).style !== "house") {
        const b = boundaryOf(room, wall);
        const w = Math.min(100, len);
        const wood = !["brick", "rendered", "stone", "hedge"].includes(b.style);
        return {
          id, type, label: `Gate ${count}`, wall, widthCm: w, heightCm: Math.round(boundaryHeightAt(b, len, centred(w), centred(w) + w)), offsetCm: centred(w),
          elevationCm: 0, leaves: 1, hinge: "left", swing: "inward", openAngleDeg: 0, color: wood ? b.color : "#8a6a4a",
        };
      }
      const w = Math.min(76, len);
      return {
        id, type, label, wall, widthCm: w, heightCm: Math.min(198, H - 5), offsetCm: Math.min(15, Math.max(0, len - w)),
        elevationCm: 0, leaves: 1, hinge: "left", swing: "inward", openAngleDeg: 0, color: "#f4f1ea",
      };
    }
    case "window": {
      const w = Math.min(120, len);
      const h = Math.min(120, H - 100);
      return {
        id, type, label, wall, heightCm: h, ...beside(w, 90, h), elevationCm: 90,
        paneColumns: 2, paneRows: 1, sillDepthCm: 4, frameColor: "#f6f4ef",
      };
    }
    case "bayWindow": {
      const h = Math.min(150, H - 70);
      // it takes the wall below it too
      const at = beside(Math.min(240, len), 0, 50 + h);
      return {
        id, type, label, wall, heightCm: h, ...at, elevationCm: 50,
        projectionCm: Math.min(70, Math.floor(at.widthCm / 3)), frameColor: "#f6f4ef",
      };
    }
    case "radiator": {
      const w = Math.min(100, len);
      return { id, type, label, wall, widthCm: w, heightCm: 60, offsetCm: centred(w), elevationCm: 15, depthCm: 10, style: "panel", color: "#f4f3ef" };
    }
    case "cupboard": {
      const w = Math.min(100, len);
      return { id, type, label, wall, widthCm: w, heightCm: H, offsetCm: 0, elevationCm: 0, depthCm: 60, doors: 2, color: "#e9e4da" };
    }
    case "chimneyBreast": {
      const w = Math.min(140, len);
      return {
        id, type, label, wall, widthCm: w, heightCm: H, offsetCm: centred(w), elevationCm: 0, depthCm: 35,
        hasFireplace: true, fireplaceWidthCm: Math.min(80, w - 20), fireplaceHeightCm: 75,
      };
    }
    case "alcove": {
      const w = Math.min(60, len);
      return { id, type, label, wall, widthCm: w, heightCm: 80, offsetCm: centred(w), elevationCm: 100, depthCm: 25 };
    }
    case "structural": {
      const w = Math.min(30, len);
      return { id, type, label, wall, widthCm: w, heightCm: H, offsetCm: 0, elevationCm: 0, depthCm: 30 };
    }
    case "socket":
      return { id, type, label, wall, widthCm: 14.6, heightCm: 8.6, offsetCm: centred(14.6), elevationCm: 30, kind: "socket", gangs: 2 };
    case "railing":
      return { id, type, label: `Handrail ${count}`, wall, widthCm: len, heightCm: 90, offsetCm: 0, elevationCm: 0, rail: defaultRail("oak-white") };
    case "balcony": {
      const w = Math.min(240, len);
      return { id, type, label, wall, widthCm: w, heightCm: 110, offsetCm: centred(w), elevationCm: 0, depthCm: 120, floorColor: "#b9b4aa", rail: defaultRail("black") };
    }
  }
}

export const DEFAULT_PROJECT_NAME = "My Home";

/** Starting values for a window dressing of the given kind, in ordinary or blackout fabric. */
export function defaultDressing(kind: import("./types").WindowDressingKind, prev?: import("./types").WindowDressing, blackout = false): import("./types").WindowDressing {
  const curtains = kind === "curtains" || kind === "sheers";
  return {
    kind,
    color: prev?.color ?? (kind === "sheers" ? "#f4f1ea" : kind === "venetian" || kind === "shutters" ? "#eeebe4" : kind === "vertical" || kind === "pleated" ? "#e4ddd0" : "#cfc2ae"),
    length: prev?.length ?? (curtains ? "floor" : "sill"),
    closedPct: prev?.closedPct ?? (curtains ? 0 : kind === "shutters" ? 0 : 35),
    extendCm: prev?.extendCm ?? 20,
    hardwareColor: prev?.hardwareColor ?? (kind === "shutters" ? "#eeebe4" : "#2d2a27"),
    ...(curtains && prev?.hanging ? { hanging: prev.hanging } : {}),
    ...(curtains && prev?.openWidthCm ? { openWidthCm: prev.openWidthCm } : {}),
    ...(curtains && prev?.blind ? { blind: prev.blind } : {}),
    ...(curtains && prev?.heading ? { heading: prev.heading } : {}),
    ...(curtains && prev?.fullness ? { fullness: prev.fullness } : {}),
    ...(curtains && prev?.aboveCm !== undefined ? { aboveCm: prev.aboveCm } : {}),
    // a fabric goes from curtains to a roman blind and back; wood is only for slats
    ...((curtains || kind === "roman") && prev?.finish && !prev.wooden ? { finish: prev.finish } : {}),
    ...(blackout ? { blackout, ...(prev?.sealed ? { sealed: true } : {}) } : {}),
  };
}

/** A cover sized to box a radiator in: 5 cm clear each side, a shelf 8 cm above it, 8 cm in front. */
export function defaultRadiatorCover(r: Pick<import("./types").RadiatorFeature, "widthCm" | "heightCm" | "elevationCm" | "depthCm">, prev?: import("./types").RadiatorCover): import("./types").RadiatorCover {
  return {
    style: prev?.style ?? "slatted",
    color: prev?.color ?? "#b58d62",
    finish: prev?.finish ?? "oak",
    widthCm: Math.round(r.widthCm + 10),
    heightCm: Math.round(Math.max(70, r.elevationCm + r.heightCm + 8)),
    depthCm: Math.round(Math.max(18, 4 + r.depthCm + 8)),
  };
}
