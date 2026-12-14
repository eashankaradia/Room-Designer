import { nanoid } from "nanoid";
import type { FurnitureCategory, FurniturePlacement, ProceduralParams, Room } from "../types";
import { defaultLight } from "../lighting";
import { footprint, footprintParts, polygonsOverlap, bounds } from "../geometry/furniture";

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
  sideTable: { label: "Side table", plural: "Side tables" },
  tvUnit: { label: "TV unit", plural: "TV units", needsCirculation: true },
  tv: { label: "TV", plural: "TVs" },
  sideboard: { label: "Sideboard", plural: "Sideboards", needsCirculation: true },
  diningTable: { label: "Dining table", plural: "Dining tables", needsCirculation: true },
  diningChair: { label: "Dining chair", plural: "Dining chairs" },
  barStool: { label: "Bar stool", plural: "Bar stools" },
  bed: { label: "Bed", plural: "Beds", needsCirculation: true },
  bedsideTable: { label: "Bedside table", plural: "Bedside tables" },
  wardrobe: { label: "Wardrobe", plural: "Wardrobes", needsCirculation: true },
  chestOfDrawers: { label: "Chest of drawers", plural: "Chests of drawers", needsCirculation: true },
  rug: { label: "Rug", plural: "Rugs", underlay: true },
  lighting: { label: "Lighting", plural: "Lighting" },
  mirror: { label: "Mirror", plural: "Mirrors", wallMounted: true },
  mirrorCabinet: { label: "Mirror cabinet", plural: "Mirror cabinets", wallMounted: true },
  curtains: { label: "Curtains", plural: "Curtains", wallMounted: true },
  plant: { label: "Plant", plural: "Plants" },
  decoration: { label: "Decoration", plural: "Decorations" },
  person: { label: "Person", plural: "People" },
  desk: { label: "Desk", plural: "Desks", needsCirculation: true },
  officeChair: { label: "Office chair", plural: "Office chairs" },
  dressingTable: { label: "Dressing table", plural: "Dressing tables", needsCirculation: true },
  footstool: { label: "Footstool", plural: "Footstools" },
  bench: { label: "Bench", plural: "Benches" },
  bin: { label: "Bin", plural: "Bins" },
  doormat: { label: "Doormat", plural: "Doormats", underlay: true },
  cushion: { label: "Cushion", plural: "Cushions" },
  monitor: { label: "Monitor", plural: "Monitors" },
  laptop: { label: "Laptop", plural: "Laptops" },
  appliance: { label: "Appliance", plural: "Appliances" },
  other: { label: "Other", plural: "Other" },
};

/**
 * Real-world size of a 16:9 TV from its diagonal: panel plus a slim bezel; on a
 * stand it gains about 7 cm of height and 25 cm of footprint depth.
 */
export function tvSize(inches: number, mount: "wall" | "stand") {
  const diag = inches * 2.54;
  const w = diag * (16 / Math.hypot(16, 9)) + 2;
  const h = diag * (9 / Math.hypot(16, 9)) + 2;
  return {
    widthCm: Math.round(w * 10) / 10,
    heightCm: Math.round((h + (mount === "stand" ? 7 : 0)) * 10) / 10,
    depthCm: mount === "stand" ? 25 : 6,
  };
}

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
  { id: "sofa-corner", name: "Corner sofa with chaise end", category: "sofa", widthCm: 274, depthCm: 241, heightCm: 83, color: "#9a8f86", accentColor: BLACK, params: { corner: "right", returnEnd: "open", seatDepthCm: 106, cushionDepthCm: 53, seatHeightCm: 49, armWidthCm: 22, armHeightCm: 66, legHeightCm: 15, legs: "metal", openDepthCm: 168 } },
  { id: "armchair", name: "Armchair", category: "armchair", widthCm: 82, depthCm: 85, heightCm: 88, color: "#b9a387", accentColor: WALNUT, params: { arms: "both", seatHeightCm: 44, legs: "tapered" } },
  { id: "coffee-rect", name: "Rectangular coffee table", category: "coffeeTable", widthCm: 120, depthCm: 60, heightCm: 42, color: OAK, accentColor: OAK, params: { shape: "rect", legs: "block" } },
  { id: "coffee-round", name: "Round coffee table", category: "coffeeTable", widthCm: 80, depthCm: 80, heightCm: 40, color: WALNUT, accentColor: WALNUT, params: { shape: "round", legs: "block" } },
  { id: "recliner", name: "Recliner armchair", category: "armchair", widthCm: 90, depthCm: 95, heightCm: 100, color: "#8c7b6b", accentColor: BLACK, params: { arms: "both", seatHeightCm: 47, recliners: [0], openDepthCm: 160, legs: "block", legHeightCm: 4 } },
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
  { id: "lamp-floor", name: "Floor lamp", category: "lighting", widthCm: 40, depthCm: 40, heightCm: 160, color: "#f1e7d6", accentColor: BLACK, params: { lamp: "floor", shade: "drum" } },
  { id: "lamp-table", name: "Table lamp", category: "lighting", widthCm: 30, depthCm: 30, heightCm: 50, elevationCm: 55, color: "#efe4d0", accentColor: "#c7b59a", params: { lamp: "table", shade: "drum" } },
  { id: "lamp-pendant", name: "Pendant light", category: "lighting", widthCm: 45, depthCm: 45, heightCm: 30, elevationCm: -1, color: "#e9e2d6", accentColor: BLACK, params: { lamp: "pendant", shade: "cone" } },
  { id: "lamp-ceiling", name: "Ceiling light", category: "lighting", widthCm: 40, depthCm: 40, heightCm: 22, elevationCm: -1, color: "#f1ece3", accentColor: "#d9d4cc", params: { lamp: "ceiling", shade: "drum" } },
  { id: "lamp-spot", name: "Ceiling spotlight", category: "lighting", widthCm: 9, depthCm: 9, heightCm: 6, elevationCm: -1, color: "#f4f2ee", accentColor: "#f4f2ee", params: { lamp: "spot", shade: "none" } },
  { id: "lamp-wall", name: "Wall light", category: "lighting", widthCm: 20, depthCm: 18, heightCm: 25, elevationCm: 170, color: "#efe6d6", accentColor: "#b8934f", params: { lamp: "wall", shade: "drum" } },
  { id: "lamp-strip", name: "LED strip", category: "lighting", widthCm: 200, depthCm: 2, heightCm: 1, elevationCm: 200, color: "#f7f5f0", accentColor: "#d8d8d8", params: { lamp: "strip", shade: "none" } },
  { id: "mirror-leaning", name: "Leaning floor mirror", category: "mirror", widthCm: 60, depthCm: 25, heightCm: 170, color: "#2b2826", accentColor: "#2b2826", params: { shape: "rect", mount: "leaning" } },
  { id: "mirror-cabinet", name: "Bathroom mirror cabinet", category: "mirrorCabinet", widthCm: 60, depthCm: 15, heightCm: 70, elevationCm: 120, color: "#f4f2ee", accentColor: "#c0c0c0", params: { sections: 2 } },
  { id: "side-table", name: "Side table", category: "sideTable", widthCm: 45, depthCm: 45, heightCm: 52, color: OAK, accentColor: BLACK, params: { shape: "round", legs: "tapered" } },
  { id: "bar-stool", name: "Bar stool", category: "barStool", widthCm: 40, depthCm: 40, heightCm: 75, color: "#8a6a4c", accentColor: BLACK, params: { seatHeightCm: 75 } },
  { id: "tv-55-stand", name: "55\" TV on stand", category: "tv", ...tvSize(55, "stand"), color: "#111111", accentColor: "#2b2826", params: { screenInches: 55, tvMount: "stand", tvOn: false } },
  { id: "tv-65-wall", name: "65\" TV, wall-mounted", category: "tv", ...tvSize(65, "wall"), elevationCm: 80, color: "#111111", accentColor: "#2b2826", params: { screenInches: 65, tvMount: "wall", tvOn: false } },
  { id: "mirror", name: "Wall mirror", category: "mirror", widthCm: 70, depthCm: 3, heightCm: 110, elevationCm: 100, color: "#c9b48d", accentColor: "#c9b48d", params: { shape: "rect" } },
  { id: "curtains", name: "Pair of curtains", category: "curtains", widthCm: 180, depthCm: 12, heightCm: 220, elevationCm: 2, color: "#d9cfbf", accentColor: BLACK, params: {} },
  { id: "plant", name: "Floor plant", category: "plant", widthCm: 55, depthCm: 55, heightCm: 130, color: "#5f7a52", accentColor: "#c9bba5", params: {} },
  { id: "vase", name: "Vase", category: "decoration", widthCm: 20, depthCm: 20, heightCm: 35, elevationCm: 0, color: "#b49a7d", accentColor: "#b49a7d", params: {} },
  { id: "box", name: "Generic box", category: "other", widthCm: 60, depthCm: 60, heightCm: 60, color: "#cbbfae", accentColor: BLACK, params: {} },
  { id: "desk", name: "Desk", category: "desk", widthCm: 120, depthCm: 60, heightCm: 75, color: OAK, accentColor: BLACK, params: { legs: "metal", pedestal: "none" } },
  { id: "desk-drawers", name: "Desk with drawers", category: "desk", widthCm: 140, depthCm: 70, heightCm: 75, color: WHITE, accentColor: OAK, params: { legs: "block", pedestal: "right" } },
  { id: "office-chair", name: "Office chair", category: "officeChair", widthCm: 64, depthCm: 64, heightCm: 110, color: "#3b3d42", accentColor: BLACK, params: { seatHeightCm: 48 } },
  { id: "dressing-table", name: "Dressing table with mirror", category: "dressingTable", widthCm: 110, depthCm: 45, heightCm: 140, color: WHITE, accentColor: "#c9b48d", params: { legs: "tapered", pedestal: "none", withMirror: true } },
  { id: "footstool", name: "Footstool", category: "footstool", widthCm: 70, depthCm: 50, heightCm: 42, color: OATMEAL, accentColor: WALNUT, params: { legs: "tapered", upholstered: true } },
  { id: "pouffe", name: "Round pouffe", category: "footstool", widthCm: 50, depthCm: 50, heightCm: 40, color: "#a4927d", accentColor: "#a4927d", params: { shape: "round", legs: "none", upholstered: true } },
  { id: "bench-dining", name: "Dining bench", category: "bench", widthCm: 150, depthCm: 38, heightCm: 46, color: OAK, accentColor: OAK, params: { legs: "block", upholstered: false } },
  { id: "bench-hall", name: "Hallway bench with cushion", category: "bench", widthCm: 100, depthCm: 35, heightCm: 48, color: WALNUT, accentColor: LINEN, params: { legs: "block", upholstered: true } },
  { id: "bin-pedal", name: "Pedal bin", category: "bin", widthCm: 30, depthCm: 30, heightCm: 45, color: "#cfd2d4", accentColor: BLACK, params: { shape: "round" } },
  { id: "bin-kitchen", name: "Kitchen bin (two compartments)", category: "bin", widthCm: 40, depthCm: 32, heightCm: 70, color: "#2f3033", accentColor: "#8d9094", params: { shape: "rect" } },
  { id: "bin-paper", name: "Waste paper basket", category: "bin", widthCm: 26, depthCm: 26, heightCm: 30, color: "#c9b28c", accentColor: "#c9b28c", params: { shape: "round" } },
  { id: "doormat", name: "Doormat", category: "doormat", widthCm: 75, depthCm: 45, heightCm: 1.5, color: "#a6844f", accentColor: "#5b4a33", params: { shape: "rect" } },
  { id: "cushion", name: "Scatter cushion", category: "cushion", widthCm: 45, depthCm: 14, heightCm: 45, color: "#c78c5b", accentColor: "#c78c5b", params: {} },
  { id: "cushion-lumbar", name: "Long cushion", category: "cushion", widthCm: 60, depthCm: 12, heightCm: 30, color: SAGE, accentColor: SAGE, params: {} },
  { id: "monitor", name: "Computer monitor (27\")", category: "monitor", widthCm: 61, depthCm: 20, heightCm: 46, color: "#151515", accentColor: "#3a3a3a", params: { screenInches: 27 } },
  { id: "laptop", name: "Laptop (open)", category: "laptop", widthCm: 31, depthCm: 22, heightCm: 21, color: "#b9bcc0", accentColor: "#1c1c1c", params: {} },
  { id: "washer", name: "Washing machine", category: "appliance", widthCm: 60, depthCm: 60, heightCm: 85, color: "#f2f2f0", accentColor: "#3c3f44", params: { appliance: "washer" } },
  { id: "dryer", name: "Tumble dryer", category: "appliance", widthCm: 60, depthCm: 60, heightCm: 85, color: "#f2f2f0", accentColor: "#3c3f44", params: { appliance: "dryer" } },
  { id: "dishwasher-free", name: "Freestanding dishwasher", category: "appliance", widthCm: 60, depthCm: 60, heightCm: 85, color: "#d8dadb", accentColor: "#3c3f44", params: { appliance: "dishwasher" } },
  { id: "fridge-freezer", name: "Fridge freezer (freestanding)", category: "appliance", widthCm: 60, depthCm: 66, heightCm: 185, color: "#d8dadb", accentColor: "#8d9094", params: { appliance: "fridgeFreezer" } },
  { id: "microwave", name: "Microwave", category: "appliance", widthCm: 48, depthCm: 36, heightCm: 28, color: "#2b2b2b", accentColor: "#8d9094", params: { appliance: "microwave" } },
  { id: "coffee-machine", name: "Coffee machine", category: "appliance", widthCm: 24, depthCm: 40, heightCm: 35, color: "#2b2b2b", accentColor: "#b9bcc0", params: { appliance: "coffeeMachine" } },
  { id: "kettle", name: "Kettle", category: "appliance", widthCm: 22, depthCm: 16, heightCm: 25, color: "#e9e6df", accentColor: BLACK, params: { appliance: "kettle" } },
  { id: "toaster", name: "Toaster", category: "appliance", widthCm: 30, depthCm: 18, heightCm: 20, color: "#e9e6df", accentColor: BLACK, params: { appliance: "toaster" } },
  { id: "person-standing", name: "Person standing", category: "person", widthCm: 50, depthCm: 30, heightCm: 175, color: "#6f7f8f", accentColor: "#3c3f45", params: { pose: "stand" } },
  { id: "person-walking", name: "Person walking", category: "person", widthCm: 50, depthCm: 30, heightCm: 170, color: "#a0705a", accentColor: "#2f3640", params: { pose: "walk" } },
  { id: "person-child", name: "Child", category: "person", widthCm: 36, depthCm: 22, heightCm: 120, color: "#d0a33f", accentColor: "#4a5a6a", params: { pose: "stand" } },
];

/** Create a placement from a preset, centred in the room (or offset so it doesn't stack). */
export function placementFromPreset(preset: FurniturePreset, room: Pick<Room, "lengthCm" | "widthCm" | "ceilingHeightCm" | "furniture">): FurniturePlacement {
  let elevation = preset.elevationCm ?? 0;
  const lamp = preset.params.lamp;
  // pendants hang 40 cm below the ceiling; ceiling lights and spots sit on it
  if (lamp === "pendant") elevation = Math.max(0, room.ceilingHeightCm - preset.heightCm - 40);
  if (lamp === "ceiling" || lamp === "spot") elevation = Math.max(0, room.ceilingHeightCm - preset.heightCm);
  const meta = CATEGORY_META[preset.category];
  const onWall = (meta.wallMounted && preset.params.mount !== "leaning") || lamp === "wall" || lamp === "strip" || preset.params.tvMount === "wall";
  const overhead = lamp === "pendant" || lamp === "ceiling" || lamp === "spot";
  // wall-mounted pieces start against the north wall, facing into the room; ceiling lights start in the middle
  const spot = onWall
    ? { x: Math.round(room.lengthCm / 2), z: preset.depthCm / 2 }
    : overhead
      ? { x: Math.round(room.lengthCm / 2), z: Math.round(room.widthCm / 2) }
      : freeSpot(preset, room);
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
    ...(preset.category === "lighting" ? { light: defaultLight(lamp) } : {}),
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
  const others = room.furniture.filter((o) => !CATEGORY_META[o.category].underlay).flatMap((o) => footprintParts(o));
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

/** "sofa", "TV unit": a piece's type for short labels, where a product's full name would be too long. */
export function typeName(category: FurnitureCategory): string {
  const l = CATEGORY_META[category].label;
  return /^[A-Z][a-z]/.test(l) ? l[0].toLowerCase() + l.slice(1) : l;
}
