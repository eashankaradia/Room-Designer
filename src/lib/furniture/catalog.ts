import { nanoid } from "nanoid";
import type { FurnitureCategory, FurniturePlacement, ProceduralParams, Room } from "../types";
import { footprint, polygonsOverlap, bounds } from "../geometry/furniture";

export interface CategoryMeta {
  label: string;
  plural: string;
  /** Wall-hung pieces default to an elevation and sit against a wall. */
  wallMounted?: boolean;
  /** Pieces that lie on the floor and can sit under others (rugs). */
  underlay?: boolean;
  /** Large pieces that need walking space around them. */
  needsCirculation?: boolean;
}

export const CATEGORY_META: Record<FurnitureCategory, CategoryMeta> = {
  sofa: { label: "Sofa", plural: "Sofas", needsCirculation: true },
  armchair: { label: "Armchair", plural: "Armchairs", needsCirculation: true },
  coffeeTable: { label: "Coffee table", plural: "Coffee tables" },
  tvUnit: { label: "TV unit", plural: "TV units", needsCirculation: true },
  sideboard: { label: "Sideboard", plural: "Sideboards", needsCirculation: true },
  diningTable: { label: "Dining table", plural: "Dining tables", needsCirculation: true },
  diningChair: { label: "Dining chair", plural: "Dining chairs" },
  bed: { label: "Bed", plural: "Beds", needsCirculation: true },
  bedsideTable: { label: "Bedside table", plural: "Bedside tables" },
  wardrobe: { label: "Wardrobe", plural: "Wardrobes", needsCirculation: true },
  chestOfDrawers: { label: "Chest of drawers", plural: "Chests of drawers", needsCirculation: true },
  rug: { label: "Rug", plural: "Rugs", underlay: true },
  lighting: { label: "Lighting", plural: "Lighting" },
  mirror: { label: "Mirror", plural: "Mirrors", wallMounted: true },
  curtains: { label: "Curtains", plural: "Curtains", wallMounted: true },
  plant: { label: "Plant", plural: "Plants" },
  decoration: { label: "Decoration", plural: "Decorations" },
  other: { label: "Other", plural: "Other" },
};

export const CATEGORY_ORDER = Object.keys(CATEGORY_META) as FurnitureCategory[];

export interface FurniturePreset {
  id: string;
  name: string;
  category: FurnitureCategory;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  elevationCm?: number;
  color: string;
  accentColor: string;
  params: ProceduralParams;
}

const OAK = "#b58d62";
const WALNUT = "#6b4a33";
const BLACK = "#2d2a27";
const LINEN = "#cfc4b2";
const OATMEAL = "#d9cdb8";
const SAGE = "#9aa38a";
const WHITE = "#efece6";

/**
 * Generic pieces with typical UK sizes. They are approximate procedural models:
 * every dimension is editable after placing, and imported products (Phase 3)
 * will carry their real dimensions.
 */
export const PRESETS: FurniturePreset[] = [
  { id: "sofa-3", name: "Three-seater sofa", category: "sofa", widthCm: 210, depthCm: 95, heightCm: 85, color: LINEN, accentColor: WALNUT, params: { arms: "both", chaise: "none", seatHeightCm: 45, legs: "tapered" } },
  { id: "sofa-2", name: "Two-seater sofa", category: "sofa", widthCm: 170, depthCm: 92, heightCm: 85, color: SAGE, accentColor: OAK, params: { arms: "both", chaise: "none", seatHeightCm: 45, legs: "tapered" } },
  { id: "sofa-chaise", name: "Chaise sofa", category: "sofa", widthCm: 260, depthCm: 160, heightCm: 85, color: OATMEAL, accentColor: BLACK, params: { arms: "both", chaise: "right", seatDepthCm: 95, seatHeightCm: 44, legs: "block" } },
  { id: "armchair", name: "Armchair", category: "armchair", widthCm: 82, depthCm: 85, heightCm: 88, color: "#b9a387", accentColor: WALNUT, params: { arms: "both", seatHeightCm: 44, legs: "tapered" } },
  { id: "coffee-rect", name: "Rectangular coffee table", category: "coffeeTable", widthCm: 120, depthCm: 60, heightCm: 42, color: OAK, accentColor: OAK, params: { shape: "rect", legs: "block" } },
  { id: "coffee-round", name: "Round coffee table", category: "coffeeTable", widthCm: 80, depthCm: 80, heightCm: 40, color: WALNUT, accentColor: WALNUT, params: { shape: "round", legs: "block" } },
  { id: "tv-unit", name: "TV unit", category: "tvUnit", widthCm: 180, depthCm: 40, heightCm: 50, color: OAK, accentColor: BLACK, params: { fronts: "mixed", sections: 3, legs: "metal" } },
  { id: "sideboard", name: "Sideboard", category: "sideboard", widthCm: 160, depthCm: 45, heightCm: 80, color: WALNUT, accentColor: BLACK, params: { fronts: "doors", sections: 3, legs: "tapered" } },
  { id: "dining-rect", name: "Dining table (6 seats)", category: "diningTable", widthCm: 180, depthCm: 90, heightCm: 75, color: OAK, accentColor: OAK, params: { shape: "rect", legs: "block" } },
  { id: "dining-round", name: "Round dining table", category: "diningTable", widthCm: 120, depthCm: 120, heightCm: 75, color: WHITE, accentColor: OAK, params: { shape: "round", legs: "block" } },
  { id: "dining-chair", name: "Dining chair", category: "diningChair", widthCm: 45, depthCm: 52, heightCm: 82, color: OAK, accentColor: OAK, params: { seatHeightCm: 46, legs: "tapered" } },
  { id: "bed-double", name: "Double bed (135 × 190)", category: "bed", widthCm: 150, depthCm: 208, heightCm: 105, color: "#c9bda9", accentColor: WHITE, params: { legs: "block" } },
  { id: "bed-king", name: "King bed (150 × 200)", category: "bed", widthCm: 165, depthCm: 218, heightCm: 110, color: "#bdb4a6", accentColor: WHITE, params: { legs: "block" } },
  { id: "bedside", name: "Bedside table", category: "bedsideTable", widthCm: 45, depthCm: 40, heightCm: 55, color: OAK, accentColor: BLACK, params: { fronts: "drawers", sections: 1, legs: "tapered" } },
  { id: "wardrobe", name: "Double wardrobe", category: "wardrobe", widthCm: 100, depthCm: 60, heightCm: 200, color: WHITE, accentColor: BLACK, params: { fronts: "doors", sections: 2, legs: "plinth" } },
  { id: "chest", name: "Chest of drawers", category: "chestOfDrawers", widthCm: 80, depthCm: 45, heightCm: 90, color: OAK, accentColor: BLACK, params: { fronts: "drawers", sections: 2, legs: "plinth" } },
  { id: "rug-large", name: "Rug 200 × 290", category: "rug", widthCm: 290, depthCm: 200, heightCm: 1.5, color: "#d8cbb6", accentColor: "#a8957a", params: { shape: "rect" } },
  { id: "rug-medium", name: "Rug 160 × 230", category: "rug", widthCm: 230, depthCm: 160, heightCm: 1.5, color: "#c7b9a3", accentColor: "#8e7c65", params: { shape: "rect" } },
  { id: "rug-round", name: "Round rug Ø200", category: "rug", widthCm: 200, depthCm: 200, heightCm: 1.5, color: "#d9d2c4", accentColor: "#b3a58f", params: { shape: "round" } },
  { id: "lamp-floor", name: "Floor lamp", category: "lighting", widthCm: 40, depthCm: 40, heightCm: 160, color: "#f1e7d6", accentColor: BLACK, params: { lamp: "floor" } },
  { id: "lamp-table", name: "Table lamp", category: "lighting", widthCm: 30, depthCm: 30, heightCm: 50, elevationCm: 55, color: "#efe4d0", accentColor: "#c7b59a", params: { lamp: "table" } },
  { id: "lamp-pendant", name: "Pendant light", category: "lighting", widthCm: 45, depthCm: 45, heightCm: 30, elevationCm: -1, color: "#e9e2d6", accentColor: BLACK, params: { lamp: "pendant" } },
  { id: "mirror", name: "Wall mirror", category: "mirror", widthCm: 70, depthCm: 3, heightCm: 110, elevationCm: 100, color: "#c9b48d", accentColor: "#c9b48d", params: { shape: "rect" } },
  { id: "curtains", name: "Pair of curtains", category: "curtains", widthCm: 180, depthCm: 12, heightCm: 220, elevationCm: 2, color: "#d9cfbf", accentColor: BLACK, params: {} },
  { id: "plant", name: "Floor plant", category: "plant", widthCm: 55, depthCm: 55, heightCm: 130, color: "#5f7a52", accentColor: "#c9bba5", params: {} },
  { id: "vase", name: "Vase", category: "decoration", widthCm: 20, depthCm: 20, heightCm: 35, elevationCm: 0, color: "#b49a7d", accentColor: "#b49a7d", params: {} },
  { id: "box", name: "Generic box", category: "other", widthCm: 60, depthCm: 60, heightCm: 60, color: "#cbbfae", accentColor: BLACK, params: {} },
];

/** Create a placement from a preset, centred in the room (or offset so it doesn't stack). */
export function placementFromPreset(preset: FurniturePreset, room: Pick<Room, "lengthCm" | "widthCm" | "ceilingHeightCm" | "furniture">): FurniturePlacement {
  let elevation = preset.elevationCm ?? 0;
  // pendants hang so that their top touches the ceiling
  if (preset.params.lamp === "pendant") elevation = Math.max(0, room.ceilingHeightCm - preset.heightCm - 40);
  const meta = CATEGORY_META[preset.category];
  // wall-mounted pieces start against the north wall, facing into the room
  const spot = meta.wallMounted ? { x: Math.round(room.lengthCm / 2), z: preset.depthCm / 2 } : freeSpot(preset, room);
  return {
    id: nanoid(),
    name: preset.name,
    category: preset.category,
    modelKind: "procedural",
    xCm: spot.x,
    zCm: spot.z,
    elevationCm: elevation,
    rotationDeg: 0,
    widthCm: preset.widthCm,
    depthCm: preset.depthCm,
    heightCm: preset.heightCm,
    color: preset.color,
    accentColor: preset.accentColor,
    params: { ...preset.params },
  };
}

/**
 * Where to drop a new piece: the room centre if it is free, otherwise the nearest
 * clear floor (searched outwards in 10 cm steps). Rugs go in the centre, since
 * other pieces stand on them. If nothing fits, the centre is used and the
 * overlap warning tells the user. This only picks a starting point; nothing
 * already placed is moved.
 */
function freeSpot(preset: FurniturePreset, room: Pick<Room, "lengthCm" | "widthCm" | "furniture">) {
  const cx = Math.round(room.lengthCm / 2);
  const cz = Math.round(room.widthCm / 2);
  if (CATEGORY_META[preset.category].underlay) return { x: cx, z: cz };
  const others = room.furniture.filter((o) => !CATEGORY_META[o.category].underlay).map((o) => footprint(o));
  const fits = (x: number, z: number) => {
    const poly = footprint({ xCm: x, zCm: z, widthCm: preset.widthCm, depthCm: preset.depthCm, rotationDeg: 0 });
    const b = bounds(poly);
    if (b.minX < 0 || b.minZ < 0 || b.maxX > room.lengthCm || b.maxZ > room.widthCm) return false;
    return !others.some((o) => polygonsOverlap(poly, o));
  };
  const step = 10;
  const maxR = Math.ceil(Math.max(room.lengthCm, room.widthCm) / step);
  for (let r = 0; r <= maxR; r++) {
    let best: { x: number; z: number; d: number } | null = null;
    for (let i = -r; i <= r; i++)
      for (const [dx, dz] of [[i, -r], [i, r], [-r, i], [r, i]]) {
        const x = cx + dx * step;
        const z = cz + dz * step;
        const d = Math.hypot(dx, dz);
        if ((!best || d < best.d) && fits(x, z)) best = { x, z, d };
      }
    if (best) return { x: best.x, z: best.z };
  }
  return { x: cx, z: cz };
}

/** Furniture dimension limits; values outside are rejected, never clamped. */
export const FURNITURE_LIMITS = {
  widthCm: { min: 1, max: 1000 },
  depthCm: { min: 0.5, max: 1000 },
  heightCm: { min: 0.5, max: 500 },
} as const;
