import type { Boundary, BoundaryStyle, Room, WallId } from "../types";

/**
 * What can stand along the sides of a garden, and on its own as a "garden
 * wall" piece. To add a style: add its id to BoundaryStyle in types.ts, an
 * entry here, and (unless one of the existing builds draws it) a case in
 * buildBoundary.ts. The picker, the plan and the shadows follow.
 */

export type BoundaryGroup = "Fences" | "Walls" | "Hedges" | "None";

export interface BoundaryDef {
  id: BoundaryStyle;
  name: string;
  group: BoundaryGroup;
  /** Usual height and how thick it is, cm. */
  heightCm: number;
  thicknessCm: number;
  color: string;
  /** Colours it commonly comes in, offered as quick picks. */
  colors: string[];
  /** Can be placed as a separate piece anywhere in the garden. */
  freestanding: boolean;
}

const TIMBER = ["#a87d52", "#8a6a4a", "#7d7468", "#5d6b5a", "#3a3d3f", "#ece8df"];

export const BOUNDARIES: BoundaryDef[] = [
  { id: "closeboard", name: "Close-board fence", group: "Fences", heightCm: 180, thicknessCm: 10, color: "#a87d52", colors: TIMBER, freestanding: true },
  { id: "lapPanel", name: "Fence panels", group: "Fences", heightCm: 180, thicknessCm: 10, color: "#9b7048", colors: TIMBER, freestanding: true },
  { id: "slatted", name: "Slatted fence", group: "Fences", heightCm: 180, thicknessCm: 8, color: "#b58a5e", colors: TIMBER, freestanding: true },
  { id: "trellis", name: "Trellis", group: "Fences", heightCm: 180, thicknessCm: 7, color: "#a87d52", colors: TIMBER, freestanding: true },
  { id: "picket", name: "Picket fence", group: "Fences", heightCm: 90, thicknessCm: 9, color: "#f2efe8", colors: ["#f2efe8", "#a87d52", "#9fb0a4", "#3a3d3f"], freestanding: true },
  { id: "postRail", name: "Post and rail", group: "Fences", heightCm: 110, thicknessCm: 12, color: "#8a6a4a", colors: TIMBER, freestanding: true },
  { id: "railings", name: "Metal railings", group: "Fences", heightCm: 110, thicknessCm: 5, color: "#232527", colors: ["#232527", "#4a5a4c", "#e9e7e1"], freestanding: true },
  { id: "brick", name: "Brick wall", group: "Walls", heightCm: 180, thicknessCm: 22, color: "#a4553c", colors: ["#a4553c", "#8d4a3a", "#b98a5e", "#6b5a52", "#d8d0c2"], freestanding: true },
  { id: "rendered", name: "Rendered wall", group: "Walls", heightCm: 180, thicknessCm: 20, color: "#eeeae1", colors: ["#eeeae1", "#d9cfbe", "#b9b6b0", "#6f7472"], freestanding: true },
  { id: "stone", name: "Stone wall", group: "Walls", heightCm: 120, thicknessCm: 35, color: "#b3a78f", colors: ["#b3a78f", "#8f8d88", "#cbb98f", "#6d6b69"], freestanding: true },
  { id: "hedge", name: "Hedge", group: "Hedges", heightCm: 180, thicknessCm: 60, color: "#4c6a35", colors: ["#4c6a35", "#3d5a30", "#6b8040", "#7a3d38"], freestanding: true },
  { id: "house", name: "House wall", group: "Walls", heightCm: 260, thicknessCm: 20, color: "#a4553c", colors: [], freestanding: false },
  { id: "open", name: "Open, nothing here", group: "None", heightCm: 0, thicknessCm: 0, color: "#a87d52", colors: [], freestanding: false },
];

export const BOUNDARY_BY_ID = Object.fromEntries(BOUNDARIES.map((b) => [b.id, b])) as Record<BoundaryStyle, BoundaryDef>;
export const boundaryDef = (id: BoundaryStyle): BoundaryDef => BOUNDARY_BY_ID[id] ?? BOUNDARY_BY_ID.closeboard;

export const BOUNDARY_LIMITS = { min: 30, max: 400 } as const;

/** A boundary in a style, at its usual height and colour. Height is kept when changing between similar styles. */
export function boundaryIn(style: BoundaryStyle, prev?: Boundary): Boundary {
  const def = boundaryDef(style);
  const was = prev && prev.style !== "open" && prev.style !== "house" ? boundaryDef(prev.style) : null;
  // a height you set yourself carries over; a style's usual height doesn't
  const heightCm = was && prev!.heightCm !== was.heightCm ? prev!.heightCm : def.heightCm;
  return { style, heightCm, color: def.color };
}

export const isGarden = (room: Pick<Room, "kind"> | null | undefined): boolean => room?.kind === "garden";

/** What to call a place in a sentence. */
export const placeNoun = (room: Pick<Room, "kind" | "outside">): string =>
  room.outside === "frontGarden" ? "front garden" : room.outside === "driveway" ? "driveway" : room.outside === "garage" ? "garage" : isGarden(room) ? "garden" : "room";

/** The same as a heading: "Front garden". */
export const placeName = (room: Pick<Room, "kind" | "outside">): string => placeNoun(room).replace(/^./, (c) => c.toUpperCase());

/** What stands along one side of a garden. */
export function boundaryOf(room: Pick<Room, "boundary" | "boundaries">, wall: WallId): Boundary {
  return room.boundaries?.[wall] ?? room.boundary ?? boundaryIn("closeboard");
}

/** A side of a garden that isn't a wall of the house (those are drawn and edited like a room's walls). */
export const isFenceSide = (room: Pick<Room, "kind" | "boundary" | "boundaries">, wall: WallId): boolean => isGarden(room) && boundaryOf(room, wall).style !== "house";

/** Height of what stands on a side: the fence, or the room's walls. */
export const sideHeight = (room: Pick<Room, "kind" | "boundary" | "boundaries" | "ceilingHeightCm">, wall: WallId): number =>
  isFenceSide(room, wall) ? boundaryOf(room, wall).heightCm : room.ceilingHeightCm;

/** Presets for the catalogue: each style as a length of wall or fence to put anywhere. */
export function boundaryPresets() {
  return BOUNDARIES.filter((b) => b.freestanding).map((b) => ({
    id: `garden-wall-${b.id}`,
    name: b.name,
    category: "gardenWall" as const,
    widthCm: 300,
    depthCm: b.thicknessCm,
    heightCm: b.heightCm,
    elevationCm: 0,
    color: b.color,
    accentColor: b.color,
    params: { boundary: b.id },
  }));
}
