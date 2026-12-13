/**
 * Domain model. All lengths are centimetres. All angles are degrees.
 * The shapes here mirror the Supabase schema in supabase/migrations so that
 * Phase 5 persistence is a mapping exercise rather than a redesign.
 */

export type WallSide = "north" | "east" | "south" | "west";
export const WALL_SIDES: WallSide[] = ["north", "east", "south", "west"];

export type FloorMaterialId =
  | "natural-oak"
  | "dark-oak"
  | "walnut"
  | "herringbone-oak"
  | "carpet-oatmeal"
  | "carpet-grey"
  | "stone-tile"
  | "porcelain-tile"
  | "polished-concrete";

export interface WallFinish {
  /** Hex colour of the paint on the interior face. */
  color: string;
}

export type FeatureType =
  | "door"
  | "window"
  | "bayWindow"
  | "radiator"
  | "cupboard"
  | "chimneyBreast"
  | "alcove"
  | "structural"
  | "socket";

/**
 * Every architectural feature is anchored to one wall.
 * Wall-local coordinates, as seen standing INSIDE the room facing that wall:
 *  - offsetCm: distance from the wall's LEFT interior corner to the feature's left edge
 *  - elevationCm: distance from the finished floor to the feature's bottom edge
 */
interface FeatureBase {
  id: string;
  type: FeatureType;
  label: string;
  wall: WallSide;
  offsetCm: number;
  elevationCm: number;
  widthCm: number;
  heightCm: number;
  locked?: boolean;
}

export interface DoorFeature extends FeatureBase {
  type: "door";
  leaves: 1 | 2;
  hinge: "left" | "right";
  swing: "inward" | "outward";
  /** 0 = closed, 90 = fully open. */
  openAngleDeg: number;
  color: string;
}

export interface WindowFeature extends FeatureBase {
  type: "window";
  /** Vertical glazing bars. */
  paneColumns: number;
  /** Horizontal glazing bars. */
  paneRows: number;
  /** How far the interior window board projects beyond the wall face. */
  sillDepthCm: number;
  frameColor: string;
}

export interface BayWindowFeature extends FeatureBase {
  type: "bayWindow";
  /** How far the bay projects outward beyond the wall's interior face. */
  projectionCm: number;
  frameColor: string;
}

export interface RadiatorFeature extends FeatureBase {
  type: "radiator";
  depthCm: number;
  style: "panel" | "column";
  color: string;
}

export interface CupboardFeature extends FeatureBase {
  type: "cupboard";
  depthCm: number;
  doors: number;
  color: string;
}

export interface ChimneyBreastFeature extends FeatureBase {
  type: "chimneyBreast";
  depthCm: number;
  hasFireplace: boolean;
  fireplaceWidthCm: number;
  fireplaceHeightCm: number;
}

/** A recess cut into the wall (niche / alcove). */
export interface AlcoveFeature extends FeatureBase {
  type: "alcove";
  depthCm: number;
}

/** Pillars, pipe boxing, beams and other structural protrusions. */
export interface StructuralFeature extends FeatureBase {
  type: "structural";
  depthCm: number;
}

export interface SocketFeature extends FeatureBase {
  type: "socket";
  kind: "socket" | "switch" | "data";
  gangs: 1 | 2;
}

export type ArchitecturalFeature =
  | DoorFeature
  | WindowFeature
  | BayWindowFeature
  | RadiatorFeature
  | CupboardFeature
  | ChimneyBreastFeature
  | AlcoveFeature
  | StructuralFeature
  | SocketFeature;

export interface ReferencePhoto {
  id: string;
  /** Key of the image blob in IndexedDB (Supabase Storage path in Phase 5). */
  imageKey: string;
  name: string;
}

export interface FloorPlanReference {
  imageKey: string;
  name: string;
  /** Real-world width the full image represents, used to scale it. */
  widthCm: number;
  /** Position of the image's top-left corner relative to the room's north-west interior corner. */
  offsetXCm: number;
  offsetZCm: number;
  opacity: number;
  showIn3D: boolean;
}

export interface Room {
  id: string;
  projectId: string;
  name: string;
  /** Interior length, west wall to east wall (X axis). */
  lengthCm: number;
  /** Interior width, north wall to south wall (Z axis). */
  widthCm: number;
  ceilingHeightCm: number;
  wallThicknessCm: number;
  skirtingHeightCm: number;
  floorMaterial: FloorMaterialId;
  /** Default wall colour, overridable per wall. */
  wallColor: string;
  wallFinishes: Partial<Record<WallSide, WallFinish>>;
  ceilingColor: string;
  skirtingColor: string;
  features: ArchitecturalFeature[];
  photos: ReferencePhoto[];
  floorPlan?: FloorPlanReference;
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}
