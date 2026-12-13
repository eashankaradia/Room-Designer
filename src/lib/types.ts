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

/* -------------------------------- Furniture -------------------------------- */

export type FurnitureCategory =
  | "sofa"
  | "armchair"
  | "coffeeTable"
  | "tvUnit"
  | "sideboard"
  | "diningTable"
  | "diningChair"
  | "bed"
  | "bedsideTable"
  | "wardrobe"
  | "chestOfDrawers"
  | "rug"
  | "lighting"
  | "mirror"
  | "curtains"
  | "plant"
  | "decoration"
  | "other";

/**
 * How the piece is represented in 3D. Phase 2 only generates procedural models;
 * "manufacturer" (a real GLB/GLTF) and "image" arrive with product import.
 * The UI always labels procedural models as approximate.
 */
export type ModelKind = "procedural" | "manufacturer" | "image";

/** Shape options for the procedural generators. Every field is optional. */
export interface ProceduralParams {
  /** Sofa / armchair arms. */
  arms?: "both" | "left" | "right" | "none";
  /** Sofa chaise end, seen from the front. */
  chaise?: "none" | "left" | "right";
  /** Depth of the main seating section when the overall depth includes a chaise. */
  seatDepthCm?: number;
  seatHeightCm?: number;
  /** Tables, rugs, mirrors. */
  shape?: "rect" | "round" | "oval";
  /** Cabinets: "doors" | "drawers" | "mixed" | "open". */
  fronts?: "doors" | "drawers" | "mixed" | "open";
  /** Number of doors or drawer columns. */
  sections?: number;
  /** Lighting fixture style. */
  lamp?: "floor" | "table" | "pendant" | "wall";
  legs?: "tapered" | "block" | "metal" | "plinth" | "none";
  /** Manufacturer models: turn the file within its footprint if its front isn't facing +Z. */
  modelYawDeg?: 0 | 90 | 180 | 270;
}

/** How a library product is shown in 3D. */
export type ProductModel =
  /** Generated from the product's dimensions (an approximation). */
  | { kind: "procedural" }
  /** The manufacturer's own 3D file: a GLB/glTF link from the product page, or one the user uploaded. */
  | { kind: "manufacturer"; url?: string; fileKey?: string; fileName?: string };

/** A product in the library. Imported once, placeable in any room or design. */
export interface Product {
  id: string;
  name: string;
  retailer: string;
  brand?: string;
  /** Product page; kept so the retailer can be revisited. */
  url?: string;
  price?: { amount: number; currency: string };
  description?: string;
  /** Remote image URLs (first is the main image). */
  images: string[];
  /** Images the user uploaded, stored in this browser (IndexedDB keys). */
  imageKeys: string[];
  /** Which image to show and sample colours from: "url:<index>" or "key:<index>". */
  mainImage?: string;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  category: FurnitureCategory;
  colours: string[];
  materials: string[];
  notes: string;
  /** Colours of the generated model. */
  color: string;
  accentColor: string;
  params: ProceduralParams;
  model: ProductModel;
  /** Put the product photo on the generated model where that is meaningful (rugs, prints). */
  usePhotoTexture: boolean;
  /** How the details were obtained, for honesty in the UI. */
  source: { kind: "imported"; status: "ok" | "partial" | "blocked" | "failed" | "notProduct"; fetchedAt: string; fieldsFromPage: string[] } | { kind: "manual" };
  createdAt: string;
  updatedAt: string;
}

/** One piece of furniture placed in a room. Position is the centre of its footprint. */
export interface FurniturePlacement {
  id: string;
  name: string;
  category: FurnitureCategory;
  modelKind: ModelKind;
  /** Library product this was placed from (Phase 3). */
  productId?: string;
  /** Centre of the footprint, room plan coordinates (cm). */
  xCm: number;
  zCm: number;
  /** Height of the bottom of the piece above the floor. */
  elevationCm: number;
  /** Clockwise rotation seen from above, degrees. 0 = front faces south (+Z). */
  rotationDeg: number;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  /** Main colour (fabric, carcass, top). */
  color: string;
  /** Secondary colour (legs, frame, handles). */
  accentColor: string;
  params: ProceduralParams;
  locked?: boolean;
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
  furniture: FurniturePlacement[];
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
