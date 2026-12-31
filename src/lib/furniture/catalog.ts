import { WALL_LAMPS, gardenLampPresets } from "../garden/lamps";
import { mediaWallPresets } from "./mediaWallDesigns";
import { monitorSize } from "./screens";
import { tvSize } from "./tvSize";
import { hoodHeight, kitchenDesign, kitchenwarePresets } from "./kitchenware";
import { nanoid } from "nanoid";
import type { FurnitureCategory, FurniturePlacement, LightSettings, ProceduralParams, Room } from "../types";
import { defaultLight, isLight, lampOf } from "../lighting";
import { shadePresets } from "./shades";
import { LIGHT_STYLES, lightStylePresets, litPicturePresets } from "./lights";
import { plantPresets } from "./plants";
import { decorPresets } from "./decor";
import { bathroomPresets } from "./bathroom";
import { wardrobePresets } from "./wardrobe";
import { shelvingPresets } from "./shelving";
import { seatingPresets } from "./seating";
import { cabinetPresets } from "./cabinets";
import { dressingPresets } from "./dressing";
import { dressingTablePresets } from "./dressingTable";
import { carPresets } from "./cars";
import { HOUSEHOLD_BY_KIND, householdDef, householdPresets } from "./household";
import { garagePresets } from "./garage";
import { gardenPresets, hangsOnFence } from "../garden/items";
import { boundaryPresets } from "../garden/boundaries";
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

const KITCHEN_WHITE = "#f3f1ec";
const HANDLE = "#b9b4ac";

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
  barStool: { label: "Stool", plural: "Bar stools" },
  bed: { label: "Bed", plural: "Beds", needsCirculation: true },
  bedsideTable: { label: "Bedside table", plural: "Bedside tables" },
  wardrobe: { label: "Wardrobe", plural: "Wardrobes", needsCirculation: true },
  chestOfDrawers: { label: "Chest of drawers", plural: "Chests of drawers", needsCirculation: true },
  dressingRoom: { label: "Dressing room piece", plural: "Dressing room" },
  household: { label: "Household piece", plural: "For every room" },
  garageStorage: { label: "Garage storage", plural: "Garage storage" },
  shelf: { label: "Shelf", plural: "Wall shelves", wallMounted: true },
  bookcase: { label: "Bookcase", plural: "Bookcases", needsCirculation: true },
  cabinet: { label: "Cabinet", plural: "Cabinets", needsCirculation: true },
  kitchenBase: { label: "Kitchen base unit", plural: "Kitchen base units" },
  kitchenWall: { label: "Kitchen wall unit", plural: "Kitchen wall units", wallMounted: true },
  kitchenTall: { label: "Kitchen tall unit", plural: "Kitchen tall units" },
  worktop: { label: "Worktop", plural: "Worktops" },
  rug: { label: "Rug", plural: "Rugs", underlay: true },
  lighting: { label: "Lighting", plural: "Lighting" },
  mirror: { label: "Mirror", plural: "Mirrors", wallMounted: true },
  mirrorCabinet: { label: "Mirror cabinet", plural: "Mirror cabinets", wallMounted: true },
  wallArt: { label: "Wall art", plural: "Wall art", wallMounted: true },
  curtains: { label: "Curtains", plural: "Curtains", wallMounted: true },
  plant: { label: "Plant", plural: "Plants" },
  decoration: { label: "Home item", plural: "Home items" },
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
  bathroomSink: { label: "Bathroom sink", plural: "Bathroom sinks" },
  toilet: { label: "Toilet", plural: "Toilets" },
  bath: { label: "Bath", plural: "Baths" },
  shower: { label: "Shower", plural: "Showers" },
  mediaWall: { label: "Media wall", plural: "Media walls" },
  tvPanel: { label: "TV panel", plural: "TV panels", wallMounted: true },
  staircase: { label: "Staircase", plural: "Staircases", needsCirculation: true },
  garden: { label: "Garden item", plural: "Garden items" },
  gardenArea: { label: "Garden area", plural: "Garden areas", underlay: true },
  gardenWall: { label: "Garden wall or fence", plural: "Garden walls and fences" },
  car: { label: "Car", plural: "Cars" },
  other: { label: "Other", plural: "Other" },
};

export { tvSize };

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
  finish?: FurniturePlacement["finish"];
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
  { id: "sofa-modular", name: "Modular sofa", category: "sofa", widthCm: 300, depthCm: 170, heightCm: 72, color: "#d9d0c0", accentColor: "#a8957a", finish: { main: "boucle" }, params: { modular: true, arms: "both", chaise: "left", backStyle: "cushions", armStyle: "round", seatDepthCm: 100, seatHeightCm: 42, legs: "plinth", scatter: 2 } },
  { id: "armchair", name: "Armchair", category: "armchair", widthCm: 82, depthCm: 85, heightCm: 88, color: "#b9a387", accentColor: WALNUT, params: { arms: "both", seatHeightCm: 44, legs: "tapered" } },
  { id: "coffee-rect", name: "Rectangular coffee table", category: "coffeeTable", widthCm: 120, depthCm: 60, heightCm: 42, color: OAK, accentColor: OAK, params: { shape: "rect", legs: "block" } },
  { id: "coffee-round", name: "Round coffee table", category: "coffeeTable", widthCm: 80, depthCm: 80, heightCm: 40, color: WALNUT, accentColor: WALNUT, params: { shape: "round", legs: "block" } },
  { id: "recliner", name: "Recliner armchair", category: "armchair", widthCm: 90, depthCm: 95, heightCm: 100, color: "#8c7b6b", accentColor: BLACK, params: { arms: "both", seatHeightCm: 47, recliners: [0], openDepthCm: 160, legs: "block", legHeightCm: 4 } },
  { id: "tv-unit", name: "TV unit", category: "tvUnit", widthCm: 180, depthCm: 40, heightCm: 50, color: OAK, accentColor: BLACK, params: { fronts: "mixed", sections: 3, legs: "metal" } },
  { id: "sideboard", name: "Sideboard", category: "sideboard", widthCm: 160, depthCm: 45, heightCm: 80, color: WALNUT, accentColor: BLACK, params: { fronts: "doors", sections: 3, legs: "tapered" } },
  { id: "dining-rect", name: "Dining table (6 seats)", category: "diningTable", widthCm: 180, depthCm: 90, heightCm: 75, color: OAK, accentColor: OAK, params: { shape: "rect", legs: "block" } },
  { id: "dining-round", name: "Round dining table", category: "diningTable", widthCm: 120, depthCm: 120, heightCm: 75, color: WHITE, accentColor: OAK, params: { shape: "round", legs: "block" } },
  { id: "dining-chair", name: "Dining chair", category: "diningChair", widthCm: 45, depthCm: 52, heightCm: 82, color: OAK, accentColor: OAK, params: { seatHeightCm: 46, legs: "tapered" } },
  ...seatingPresets("diningChair"),
  { id: "bed-double", name: "Double bed (135 × 190)", category: "bed", widthCm: 150, depthCm: 208, heightCm: 105, color: "#c9bda9", accentColor: WHITE, params: { legs: "block" } },
  { id: "bed-king", name: "King bed (150 × 200)", category: "bed", widthCm: 165, depthCm: 218, heightCm: 110, color: "#bdb4a6", accentColor: WHITE, params: { legs: "block" } },
  { id: "bed-single", name: "Single bed (90 × 190)", category: "bed", widthCm: 100, depthCm: 205, heightCm: 95, color: "#c9bda9", accentColor: "#8aa0b4", params: { legs: "block", headboard: "panel" } },
  { id: "bed-small-double", name: "Small double bed (120 × 190)", category: "bed", widthCm: 132, depthCm: 205, heightCm: 100, color: "#bfb6a8", accentColor: WHITE, params: { legs: "tapered", headboard: "panel" } },
  { id: "bed-superking", name: "Super king bed (180 × 200)", category: "bed", widthCm: 198, depthCm: 220, heightCm: 130, color: "#8f8a84", accentColor: WHITE, params: { legs: "block", headboard: "wingback" } },
  { id: "bed-buttoned", name: "Double bed, buttoned headboard", category: "bed", widthCm: 150, depthCm: 210, heightCm: 125, color: "#7d8a7c", accentColor: "#efe9df", params: { legs: "block", headboard: "buttoned" } },
  { id: "bed-divan", name: "Divan bed with drawers", category: "bed", widthCm: 137, depthCm: 192, heightCm: 105, color: "#a69c90", accentColor: WHITE, params: { bedBase: "drawers", headboard: "panel" } },
  { id: "bed-slatted", name: "Oak bed, slatted headboard", category: "bed", widthCm: 158, depthCm: 212, heightCm: 95, color: "#d9cfbf", accentColor: "#e6e1d8", params: { legs: "block", headboard: "slatted" } },
  { id: "bed-four-poster", name: "Four-poster king bed", category: "bed", widthCm: 168, depthCm: 216, heightCm: 205, color: "#d6cbbb", accentColor: "#efe9df", params: { legs: "block", headboard: "fourPoster" } },
  { id: "bedside", name: "Bedside table", category: "bedsideTable", widthCm: 45, depthCm: 40, heightCm: 55, color: OAK, accentColor: BLACK, params: { fronts: "drawers", sections: 1, legs: "tapered" } },
  { id: "bedside-2", name: "Bedside table, two drawers", category: "bedsideTable", widthCm: 48, depthCm: 40, heightCm: 58, color: WHITE, accentColor: "#b8934f", params: { fronts: "drawers", sections: 1, legs: "plinth" } },
  { id: "bedside-open", name: "Bedside table with open shelf", category: "bedsideTable", widthCm: 45, depthCm: 38, heightCm: 52, color: WALNUT, accentColor: BLACK, params: { fronts: "open", sections: 1, legs: "metal" } },
  ...wardrobePresets(),
  { id: "chest", name: "Chest of drawers", category: "chestOfDrawers", widthCm: 80, depthCm: 45, heightCm: 90, color: OAK, accentColor: BLACK, params: { fronts: "drawers", sections: 2, legs: "plinth" } },
  { id: "chest-tallboy", name: "Tallboy (tall chest of drawers)", category: "chestOfDrawers", widthCm: 50, depthCm: 45, heightCm: 125, color: WHITE, accentColor: BLACK, params: { fronts: "drawers", sections: 1, legs: "plinth" } },
  { id: "chest-wide", name: "Wide chest of drawers", category: "chestOfDrawers", widthCm: 120, depthCm: 45, heightCm: 80, color: OAK, accentColor: BLACK, params: { fronts: "drawers", sections: 2, legs: "tapered" } },
  ...shelvingPresets(),
  ...cabinetPresets(),
  ...dressingPresets(),
  ...householdPresets(),
  ...garagePresets(),
  ...carPresets(),
  { id: "blanket-box", name: "Blanket box for the end of the bed", category: "bench", widthCm: 110, depthCm: 42, heightCm: 46, color: "#cdbfa9", accentColor: WALNUT, params: { legs: "block", upholstered: true } },
  { id: "dressing-stool", name: "Dressing table stool", category: "footstool", widthCm: 45, depthCm: 35, heightCm: 46, color: "#d8c3b8", accentColor: "#b8934f", params: { legs: "metal", upholstered: true } },
  { id: "rug-large", name: "Rug 200 × 290", category: "rug", widthCm: 290, depthCm: 200, heightCm: 1.5, color: "#d8cbb6", accentColor: "#a8957a", params: { shape: "rect" } },
  { id: "rug-medium", name: "Rug 160 × 230", category: "rug", widthCm: 230, depthCm: 160, heightCm: 1.5, color: "#c7b9a3", accentColor: "#8e7c65", params: { shape: "rect" } },
  { id: "rug-round", name: "Round rug Ø200", category: "rug", widthCm: 200, depthCm: 200, heightCm: 1.5, color: "#d9d2c4", accentColor: "#b3a58f", params: { shape: "round" } },
  { id: "rug-shaggy", name: "Shaggy rug", category: "rug", widthCm: 230, depthCm: 160, heightCm: 4, color: "#ece6da", accentColor: "#5a534b", params: { shape: "rect", shaggy: true, rugPattern: "diamond" } },
  { id: "rug-jute", name: "Round jute rug", category: "rug", widthCm: 180, depthCm: 180, heightCm: 1.2, color: "#b99b6e", accentColor: "#8b6f47", params: { shape: "round", rugMade: "jute", rugPattern: "plain" } },
  { id: "rug-flatweave", name: "Flat-woven striped rug", category: "rug", widthCm: 240, depthCm: 170, heightCm: 0.8, color: "#e6dfd0", accentColor: "#5f7482", params: { shape: "rect", rugMade: "flat", rugPattern: "stripes", fringe: true } },
  { id: "rug-runner", name: "Hallway runner 70 × 240", category: "rug", widthCm: 240, depthCm: 70, heightCm: 1.2, color: "#a9886a", accentColor: "#4d3b2e", params: { shape: "rect" } },
  { id: "bath-mat", name: "Bath mat 80 × 50", category: "rug", widthCm: 80, depthCm: 50, heightCm: 2, color: "#e4e2da", accentColor: "#c9cfcc", params: { shape: "rect" } },
  { id: "gym-floor", name: "Gym floor mat 200 × 200", category: "rug", widthCm: 200, depthCm: 200, heightCm: 1.5, color: "#34373a", accentColor: "#5c6165", params: { shape: "rect", rugPattern: "dots" } },
  { id: "yoga-mat", name: "Yoga mat", category: "rug", widthCm: 183, depthCm: 61, heightCm: 0.6, color: "#8f86a8", accentColor: "#8f86a8", params: { shape: "rect" } },
  { id: "lamp-floor", name: "Floor lamp", category: "lighting", widthCm: 40, depthCm: 40, heightCm: 160, color: "#f1e7d6", accentColor: BLACK, params: { lamp: "floor", shade: "drum" } },
  { id: "lamp-table", name: "Table lamp", category: "lighting", widthCm: 30, depthCm: 30, heightCm: 50, elevationCm: 55, color: "#efe4d0", accentColor: "#c7b59a", params: { lamp: "table", shade: "drum" } },
  { id: "lamp-pendant", name: "Pendant light", category: "lighting", widthCm: 45, depthCm: 45, heightCm: 30, elevationCm: -1, color: "#e9e2d6", accentColor: BLACK, params: { lamp: "pendant", shade: "cone" } },
  { id: "lamp-ceiling", name: "Ceiling light", category: "lighting", widthCm: 40, depthCm: 40, heightCm: 22, elevationCm: -1, color: "#f1ece3", accentColor: "#d9d4cc", params: { lamp: "ceiling", shade: "drum" } },
  { id: "lamp-spot", name: "Ceiling spotlight", category: "lighting", widthCm: 9, depthCm: 9, heightCm: 6, elevationCm: -1, color: "#f4f2ee", accentColor: "#f4f2ee", params: { lamp: "spot", shade: "none" } },
  { id: "lamp-wall", name: "Wall light", category: "lighting", widthCm: 20, depthCm: 18, heightCm: 25, elevationCm: 170, color: "#efe6d6", accentColor: "#b8934f", params: { lamp: "wall", shade: "drum" } },
  { id: "lamp-strip", name: "LED strip", category: "lighting", widthCm: 200, depthCm: 2, heightCm: 1, elevationCm: 200, color: "#f7f5f0", accentColor: "#d8d8d8", params: { lamp: "strip", shade: "none" } },
  { id: "lamp-picture", name: "Picture light only", category: "lighting", widthCm: 35, depthCm: 18, heightCm: 10, elevationCm: 190, color: "#b8934f", accentColor: "#b8934f", params: { lamp: "picture", shade: "none" } },
  ...lightStylePresets(),
  ...shadePresets(),
  { id: "mirror-leaning", name: "Leaning floor mirror", category: "mirror", widthCm: 60, depthCm: 25, heightCm: 170, color: "#2b2826", accentColor: "#2b2826", params: { shape: "rect", mount: "leaning" } },
  { id: "mirror-cabinet", name: "Bathroom mirror cabinet", category: "mirrorCabinet", widthCm: 60, depthCm: 15, heightCm: 70, elevationCm: 120, color: "#f4f2ee", accentColor: "#c0c0c0", params: { sections: 2 } },
  { id: "side-table", name: "Side table", category: "sideTable", widthCm: 45, depthCm: 45, heightCm: 52, color: OAK, accentColor: BLACK, params: { shape: "round", legs: "tapered" } },
  { id: "bar-stool", name: "Bar stool", category: "barStool", widthCm: 40, depthCm: 40, heightCm: 75, color: "#8a6a4c", accentColor: BLACK, params: { seatHeightCm: 75 } },
  ...seatingPresets("barStool"),
  { id: "tv-55-stand", name: "55\" TV on stand", category: "tv", ...tvSize(55, "stand"), color: "#111111", accentColor: "#2b2826", params: { screenInches: 55, tvMount: "stand", tvOn: false } },
  { id: "tv-65-wall", name: "65\" TV, wall-mounted", category: "tv", ...tvSize(65, "wall"), elevationCm: 80, color: "#111111", accentColor: "#2b2826", params: { screenInches: 65, tvMount: "wall", tvOn: false } },
  { id: "tv-65-arm", name: "65\" TV on a pull-out bracket", category: "tv", ...tvSize(65, "arm"), elevationCm: 80, color: "#111111", accentColor: "#2b2826", params: { screenInches: 65, tvMount: "wall", tvArm: true, tvPulled: true, tvOn: false } },
  { id: "mirror", name: "Wall mirror", category: "mirror", widthCm: 70, depthCm: 3, heightCm: 110, elevationCm: 100, color: "#c9b48d", accentColor: "#c9b48d", params: { shape: "rect" } },
  { id: "mirror-arch", name: "Arched mirror", category: "mirror", widthCm: 60, depthCm: 3, heightCm: 90, elevationCm: 110, color: "#b8934f", accentColor: "#b8934f", params: { shape: "arch" } },
  { id: "mirror-arch-leaning", name: "Arched floor mirror", category: "mirror", widthCm: 80, depthCm: 25, heightCm: 180, color: "#2b2826", accentColor: "#2b2826", params: { shape: "arch", mount: "leaning" } },
  { id: "mirror-ornate", name: "Ornate gold mirror", category: "mirror", widthCm: 80, depthCm: 6, heightCm: 110, elevationCm: 100, color: "#d9b25a", accentColor: "#d9b25a", finish: { main: "gold" }, params: { shape: "rect", frameDesign: "ornate", bevelledGlass: true } },
  { id: "mirror-panes", name: "Window pane mirror", category: "mirror", widthCm: 80, depthCm: 3, heightCm: 120, elevationCm: 90, color: "#262422", accentColor: "#262422", finish: { main: "blackMetal" }, params: { shape: "arch", frameDesign: "panes" } },
  { id: "mirror-sunburst", name: "Sunburst mirror", category: "mirror", widthCm: 80, depthCm: 3, heightCm: 80, elevationCm: 120, color: "#d9b25a", accentColor: "#d9b25a", finish: { main: "gold" }, params: { shape: "round", frameDesign: "sunburst" } },
  { id: "mirror-scalloped", name: "Scalloped mirror", category: "mirror", widthCm: 60, depthCm: 3.5, heightCm: 80, elevationCm: 110, color: "#b7c4b1", accentColor: "#b7c4b1", params: { shape: "arch", frameDesign: "scalloped" } },
  { id: "mirror-organic", name: "Organic mirror", category: "mirror", widthCm: 70, depthCm: 3.5, heightCm: 100, elevationCm: 100, color: "#b8934f", accentColor: "#b8934f", params: { shape: "organic", frameDesign: "rounded", frameCm: 1.5 } },
  { id: "mirror-sculptural", name: "Sculptural mirror", category: "mirror", widthCm: 90, depthCm: 6, heightCm: 90, elevationCm: 110, color: "#f4f1ea", accentColor: "#f4f1ea", params: { shape: "organic", frameDesign: "sculptural" } },
  { id: "art-print", name: "Framed print (50 × 70)", category: "wallArt", widthCm: 52, depthCm: 3, heightCm: 72, elevationCm: 120, color: "#1f1d1b", accentColor: "#f7f5f0", params: { artDesign: "abstract", artFrame: "thin", artMount: true } },
  { id: "art-landscape", name: "Landscape print (70 × 50)", category: "wallArt", widthCm: 72, depthCm: 3, heightCm: 52, elevationCm: 130, color: "#c9a77c", accentColor: "#f7f5f0", params: { artDesign: "landscape", artFrame: "thin", artMount: false } },
  { id: "art-canvas", name: "Large canvas (120 × 80)", category: "wallArt", widthCm: 120, depthCm: 4, heightCm: 80, elevationCm: 115, color: "#f2efe9", accentColor: "#f7f5f0", params: { artDesign: "coastal", artFrame: "canvas" } },
  { id: "art-gallery", name: "Gallery-framed photo (70 × 50)", category: "wallArt", widthCm: 76, depthCm: 5, heightCm: 56, elevationCm: 130, color: "#d9b25a", accentColor: "#f7f5f0", finish: { main: "gold" }, params: { artDesign: "mistyHills", artFrame: "thin", artMount: true, frameDesign: "gallery" } },
  { id: "art-floating", name: "Canvas in a floating frame (100 × 70)", category: "wallArt", widthCm: 104, depthCm: 5, heightCm: 74, elevationCm: 120, color: "#5d3d29", accentColor: "#f7f5f0", finish: { main: "walnut" }, params: { artDesign: "sunsetSea", artFrame: "canvas", frameDesign: "floating" } },
  { id: "art-photo", name: "Your photo, framed (40 × 50)", category: "wallArt", widthCm: 42, depthCm: 4, heightCm: 52, elevationCm: 135, color: "#ffffff", accentColor: "#f7f5f0", params: { artDesign: "botanical", artFrame: "box", artMount: true } },
  ...litPicturePresets(),
  { id: "curtains", name: "Pair of curtains", category: "curtains", widthCm: 180, depthCm: 12, heightCm: 220, elevationCm: 2, color: "#d9cfbf", accentColor: BLACK, params: {} },
  { id: "plant", name: "Floor plant", category: "plant", widthCm: 55, depthCm: 55, heightCm: 130, color: "#5f7a52", accentColor: "#c9bba5", params: {} },
  ...plantPresets(),
  ...decorPresets(),
  ...bathroomPresets(),
  { id: "box", name: "Generic box", category: "other", widthCm: 60, depthCm: 60, heightCm: 60, color: "#cbbfae", accentColor: BLACK, params: {} },
  { id: "desk", name: "Desk", category: "desk", widthCm: 120, depthCm: 60, heightCm: 75, color: OAK, accentColor: BLACK, params: { legs: "metal", pedestal: "none" } },
  { id: "desk-drawers", name: "Desk with drawers", category: "desk", widthCm: 140, depthCm: 70, heightCm: 75, color: WHITE, accentColor: OAK, params: { legs: "block", pedestal: "right" } },
  { id: "office-chair", name: "Office chair", category: "officeChair", widthCm: 64, depthCm: 64, heightCm: 110, color: "#3b3d42", accentColor: BLACK, params: { seatHeightCm: 48 } },
  { id: "dressing-table", name: "Dressing table with mirror", category: "dressingTable", widthCm: 110, depthCm: 45, heightCm: 140, color: WHITE, accentColor: "#c9b48d", params: { legs: "tapered", pedestal: "none", withMirror: true } },
  { id: "dressing-table-lights", name: "Dressing table with lit mirror", category: "dressingTable", widthCm: 110, depthCm: 45, heightCm: 140, color: WHITE, accentColor: "#c9b48d", params: { legs: "tapered", pedestal: "none", withMirror: true, mirrorLights: "bulbs" } },
  { id: "dressing-table-plain", name: "Dressing table without mirror", category: "dressingTable", widthCm: 110, depthCm: 45, heightCm: 76, color: WHITE, accentColor: "#c9b48d", params: { legs: "tapered", pedestal: "none", withMirror: false } },
  ...dressingTablePresets(),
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
  { id: "monitor-light-bar", name: "Monitor with a light bar (27\")", category: "monitor", widthCm: 61, depthCm: 20, heightCm: 46, color: "#151515", accentColor: "#3a3a3a", params: { screenInches: 27, lightBar: true } },
  { id: "monitor-wide", name: "Ultrawide monitor (34\")", category: "monitor", ...monitorSize(34, true), color: "#151515", accentColor: "#8d9094", params: { screenInches: 34, screenWide: true } },
  { id: "laptop", name: "Laptop (open)", category: "laptop", widthCm: 31, depthCm: 22, heightCm: 21, color: "#b9bcc0", accentColor: "#1c1c1c", params: {} },
  { id: "washer", name: "Washing machine", category: "appliance", widthCm: 60, depthCm: 60, heightCm: 85, color: "#f2f2f0", accentColor: "#3c3f44", params: { appliance: "washer" } },
  { id: "dryer", name: "Tumble dryer", category: "appliance", widthCm: 60, depthCm: 60, heightCm: 85, color: "#f2f2f0", accentColor: "#3c3f44", params: { appliance: "dryer" } },
  { id: "dishwasher-free", name: "Freestanding dishwasher", category: "appliance", widthCm: 60, depthCm: 60, heightCm: 85, color: "#d8dadb", accentColor: "#3c3f44", params: { appliance: "dishwasher" } },
  { id: "fridge-freezer", name: "Fridge freezer (freestanding)", category: "appliance", widthCm: 60, depthCm: 66, heightCm: 185, color: "#d8dadb", accentColor: "#8d9094", params: { appliance: "fridgeFreezer" } },
  { id: "microwave", name: "Microwave", category: "appliance", widthCm: 48, depthCm: 36, heightCm: 28, color: "#2b2b2b", accentColor: "#8d9094", params: { appliance: "microwave" } },
  { id: "coffee-machine", name: "Coffee machine", category: "appliance", widthCm: 24, depthCm: 40, heightCm: 35, color: "#2b2b2b", accentColor: "#b9bcc0", params: { appliance: "coffeeMachine" } },
  { id: "kettle", name: "Kettle", category: "appliance", widthCm: 22, depthCm: 16, heightCm: 25, color: "#e9e6df", accentColor: BLACK, params: { appliance: "kettle" } },
  { id: "toaster", name: "Toaster", category: "appliance", widthCm: 30, depthCm: 18, heightCm: 20, color: "#e9e6df", accentColor: BLACK, params: { appliance: "toaster" } },
  // fitted kitchen: 87 cm base units (15 cm plinth), 4 cm worktops on top at 87, wall units from 145 cm
  { id: "kitchen-base-600", name: "Base unit, door and drawer (60 cm)", category: "kitchenBase", widthCm: 60, depthCm: 60, heightCm: 87, color: KITCHEN_WHITE, accentColor: HANDLE, params: { fronts: "mixed", sections: 1, handle: "bar" } },
  { id: "kitchen-base-1000", name: "Base unit, two doors (100 cm)", category: "kitchenBase", widthCm: 100, depthCm: 60, heightCm: 87, color: KITCHEN_WHITE, accentColor: HANDLE, params: { fronts: "doors", sections: 2, handle: "bar" } },
  { id: "kitchen-base-drawers", name: "Base unit, three drawers (60 cm)", category: "kitchenBase", widthCm: 60, depthCm: 60, heightCm: 87, color: KITCHEN_WHITE, accentColor: HANDLE, params: { fronts: "drawers", sections: 3, handle: "bar" } },
  { id: "kitchen-base-oven", name: "Base unit with built-in oven (60 cm)", category: "kitchenBase", widthCm: 60, depthCm: 60, heightCm: 87, color: KITCHEN_WHITE, accentColor: HANDLE, params: { builtIn: "oven", handle: "bar" } },
  { id: "kitchen-base-dishwasher", name: "Integrated dishwasher (60 cm)", category: "kitchenBase", widthCm: 60, depthCm: 60, heightCm: 87, color: KITCHEN_WHITE, accentColor: HANDLE, params: { builtIn: "dishwasher", handle: "bar" } },
  { id: "kitchen-base-washer", name: "Integrated washing machine (60 cm)", category: "kitchenBase", widthCm: 60, depthCm: 60, heightCm: 87, color: KITCHEN_WHITE, accentColor: HANDLE, params: { builtIn: "washer", handle: "bar" } },
  { id: "kitchen-base-fridge", name: "Under-counter fridge (60 cm)", category: "kitchenBase", widthCm: 60, depthCm: 60, heightCm: 87, color: KITCHEN_WHITE, accentColor: HANDLE, params: { builtIn: "fridge", handle: "bar" } },
  { id: "kitchen-wall-600", name: "Wall unit (60 cm)", category: "kitchenWall", widthCm: 60, depthCm: 33, heightCm: 72, elevationCm: 145, color: KITCHEN_WHITE, accentColor: HANDLE, params: { fronts: "doors", sections: 1, handle: "bar" } },
  { id: "kitchen-wall-1000", name: "Wall unit, two doors (100 cm)", category: "kitchenWall", widthCm: 100, depthCm: 33, heightCm: 72, elevationCm: 145, color: KITCHEN_WHITE, accentColor: HANDLE, params: { fronts: "doors", sections: 2, handle: "bar" } },
  { id: "kitchen-wall-open", name: "Open wall shelf unit (60 cm)", category: "kitchenWall", widthCm: 60, depthCm: 33, heightCm: 72, elevationCm: 145, color: KITCHEN_WHITE, accentColor: HANDLE, params: { fronts: "open", sections: 1 } },
  { id: "kitchen-tall-larder", name: "Tall larder unit (60 cm)", category: "kitchenTall", widthCm: 60, depthCm: 60, heightCm: 220, color: KITCHEN_WHITE, accentColor: HANDLE, params: { builtIn: "none", handle: "bar" } },
  { id: "kitchen-tall-oven", name: "Tall unit with built-in oven (60 cm)", category: "kitchenTall", widthCm: 60, depthCm: 60, heightCm: 220, color: KITCHEN_WHITE, accentColor: HANDLE, params: { builtIn: "oven", handle: "bar" } },
  { id: "kitchen-tall-double-oven", name: "Tall unit with oven and microwave (60 cm)", category: "kitchenTall", widthCm: 60, depthCm: 60, heightCm: 220, color: KITCHEN_WHITE, accentColor: HANDLE, params: { builtIn: "ovenMicrowave", handle: "bar" } },
  { id: "kitchen-tall-fridge", name: "Tall integrated fridge freezer (60 cm)", category: "kitchenTall", widthCm: 60, depthCm: 60, heightCm: 220, color: KITCHEN_WHITE, accentColor: HANDLE, params: { builtIn: "fridgeFreezer", handle: "bar" } },
  { id: "worktop-300", name: "Worktop (300 cm)", category: "worktop", widthCm: 300, depthCm: 62, heightCm: 4, elevationCm: 87, color: "#ece9e3", accentColor: "#ece9e3", params: {} },
  { id: "worktop-bar", name: "Breakfast bar worktop (180 × 92 cm)", category: "worktop", widthCm: 180, depthCm: 92, heightCm: 4, elevationCm: 87, color: "#ece9e3", accentColor: "#ece9e3", params: {} },
  { id: "hob", name: "Induction hob (60 cm)", category: "appliance", widthCm: 59, depthCm: 52, heightCm: 1, elevationCm: 91, color: "#151617", accentColor: "#6d7074", params: { appliance: "hob" } },
  { id: "sink", name: "Inset sink and tap", category: "appliance", widthCm: 58, depthCm: 48, heightCm: 32, elevationCm: 91, color: "#c9ccce", accentColor: "#d9dcde", params: { appliance: "sink", bowls: 1 } },
  { id: "sink-double", name: "One-and-a-half bowl sink and tap", category: "appliance", widthCm: 100, depthCm: 50, heightCm: 32, elevationCm: 91, color: "#c9ccce", accentColor: "#d9dcde", params: { appliance: "sink", bowls: 2 } },
  { id: "extractor", name: "Chimney cooker hood (60 cm)", category: "appliance", widthCm: 60, depthCm: 50, heightCm: 90, elevationCm: 150, color: "#c9ccce", accentColor: "#2b2b2b", params: { appliance: "extractor" } },
  ...kitchenwarePresets(),
  ...mediaWallPresets(),
  { id: "tv-panel-slats", name: "Slatted TV panel, oak", category: "tvPanel", widthCm: 220, depthCm: 4, heightCm: 160, elevationCm: 40, color: "#c19a6b", accentColor: "#25211e", finish: { main: "oak" }, params: { panelStyle: "slats", panelGlow: "warm" } },
  { id: "tv-panel-fluted", name: "Fluted TV panel, walnut", category: "tvPanel", widthCm: 220, depthCm: 4, heightCm: 160, elevationCm: 40, color: "#6b4630", accentColor: "#1f1b19", finish: { main: "walnut" }, params: { panelStyle: "fluted", panelGlow: "off" } },
  { id: "tv-panel-marble", name: "Marble TV panel", category: "tvPanel", widthCm: 240, depthCm: 3, heightCm: 180, elevationCm: 30, color: "#efebe5", accentColor: "#b8934f", finish: { main: "marble" }, params: { panelStyle: "slabs", panelGlow: "warm" } },
  { id: "tv-panel-shaker", name: "Panelled TV backboard, painted", category: "tvPanel", widthCm: 240, depthCm: 4, heightCm: 180, elevationCm: 30, color: "#9aa38a", accentColor: "#5f6853", params: { panelStyle: "shaker", panelWide: true, panelGlow: "off" } },
  { id: "tv-panel-padded", name: "Padded TV panel, bouclé", category: "tvPanel", widthCm: 220, depthCm: 6, heightCm: 150, elevationCm: 40, color: "#e6dccb", accentColor: "#8d7f6b", finish: { main: "boucle" }, params: { panelStyle: "padded", panelGlow: "off" } },
  { id: "stairs-straight", name: "Straight staircase", category: "staircase", widthCm: 90, depthCm: 300, heightCm: 260, color: "#c8a77e", accentColor: "#f1eee8", params: { stairShape: "straight", stairWidthCm: 90, openRisers: false, banister: "right", railStyle: "spindles", railColor: "#c19a6b", railFinish: "oak", railShape: "square", postTop: "cap" } },
  { id: "stairs-turn", name: "Staircase turning at a landing", category: "staircase", widthCm: 190, depthCm: 230, heightCm: 260, color: "#c8a77e", accentColor: "#f1eee8", params: { stairShape: "turnLeft", stairWidthCm: 90, openRisers: false, banister: "right", railStyle: "spindles", railColor: "#c19a6b", railFinish: "oak", railShape: "square", postTop: "cap" } },
  { id: "stairs-half", name: "Staircase with a half turn", category: "staircase", widthCm: 190, depthCm: 255, heightCm: 260, color: "#c8a77e", accentColor: "#f1eee8", params: { stairShape: "halfLeft", stairWidthCm: 90, openRisers: false, banister: "left", railStyle: "spindles", railColor: "#c19a6b", railFinish: "oak", railShape: "square", postTop: "cap" } },
  { id: "stairs-landing", name: "Staircase with a landing halfway", category: "staircase", widthCm: 90, depthCm: 360, heightCm: 260, color: "#c8a77e", accentColor: "#f1eee8", params: { stairShape: "landing", stairWidthCm: 90, openRisers: false, banister: "right", railStyle: "spindles", railColor: "#c19a6b", railFinish: "oak", railShape: "square", postTop: "cap" } },
  { id: "stairs-open", name: "Open-tread staircase", category: "staircase", widthCm: 90, depthCm: 300, heightCm: 260, color: "#9b7350", accentColor: "#2b2a28", params: { stairShape: "straight", stairWidthCm: 90, openRisers: true, banister: "both", railStyle: "metal", railShape: "round", postTop: "plain" } },
  ...gardenPresets(),
  ...boundaryPresets(),
  { id: "garden-light-festoon", name: "Festoon lights on poles", category: "lighting", widthCm: 400, depthCm: 12, heightCm: 240, color: "#2b2c2d", accentColor: "#ffdf9e", params: { lamp: "festoon" } },
  { id: "garden-light-bollard", name: "Path light", category: "lighting", widthCm: 12, depthCm: 12, heightCm: 60, color: "#2b2c2d", accentColor: "#fff1d6", params: { lamp: "bollard" } },
  { id: "garden-light-lantern", name: "Lantern", category: "lighting", widthCm: 20, depthCm: 20, heightCm: 38, color: "#2b2c2d", accentColor: "#ffd9a0", params: { lamp: "lantern" } },
  { id: "garden-light-wall", name: "Outdoor wall light", category: "lighting", widthCm: 14, depthCm: 16, heightCm: 26, elevationCm: 165, color: "#2b2c2d", accentColor: "#fff1d6", params: { lamp: "wall" } },
  { id: "garden-light-fire", name: "Fire pit", category: "lighting", widthCm: 80, depthCm: 80, heightCm: 38, color: "#4a4643", accentColor: "#ff9a3c", params: { lamp: "firePit", shape: "round" } },
  ...gardenLampPresets(),
  { id: "person-girl", name: "Girl", category: "person", widthCm: 47, depthCm: 28, heightCm: 165.1, color: "#b7685c", accentColor: "#36465c", params: { pose: "walk", figure: "girl" } },
  { id: "person-walking", name: "Guy", category: "person", widthCm: 51, depthCm: 30, heightCm: 177.8, color: "#5f7f8f", accentColor: "#3a3d44", params: { pose: "walk", figure: "guy" } },
  { id: "person-girl-standing", name: "Girl standing still", category: "person", widthCm: 47, depthCm: 28, heightCm: 165.1, color: "#6f8a6b", accentColor: "#2f3640", params: { pose: "stand", figure: "girl" } },
  { id: "person-standing", name: "Guy standing still", category: "person", widthCm: 51, depthCm: 30, heightCm: 177.8, color: "#6f7f8f", accentColor: "#3c3f45", params: { pose: "stand", figure: "guy" } },
  { id: "person-scale", name: "Plain figure for scale", category: "person", widthCm: 49, depthCm: 29, heightCm: 172.7, color: "#a9a7a2", accentColor: "#a9a7a2", params: { pose: "stand", figure: "guy", plain: true } },
  { id: "person-child", name: "Child", category: "person", widthCm: 34, depthCm: 20, heightCm: 119.4, color: "#d0a33f", accentColor: "#4a5a6a", params: { pose: "walk", figure: "girl" } },
];

/** Bulb settings for a new light: its kind's, with what its design changes. */
export function newLight(params: ProceduralParams): LightSettings {
  const base = defaultLight(lampOf({ params }));
  const d = params.lampStyle && LIGHT_STYLES[params.lampStyle];
  return d ? { ...base, lumens: d.lumens, kelvin: d.kelvin ?? base.kelvin, ...(d.beamDeg ? { beamDeg: d.beamDeg } : {}) } : base;
}

/** Goes on a wall rather than standing on the floor or hanging from the ceiling. */
export function hangsOnWall(preset: Pick<FurniturePreset, "id" | "category" | "params">): boolean {
  const { lamp, mount, tvMount } = preset.params;
  return (!!CATEGORY_META[preset.category].wallMounted && mount !== "leaning") || lamp === "wall" || lamp === "strip" || lamp === "picture" || WALL_LAMPS.has(lamp ?? "") || tvMount === "wall" || mount === "wall" || hangsOnFence(preset);
}

/** Create a placement from a preset, centred in the room (or offset so it doesn't stack). */
export function placementFromPreset(preset: FurniturePreset, room: Pick<Room, "lengthCm" | "widthCm" | "ceilingHeightCm" | "furniture">): FurniturePlacement {
  let elevation = preset.elevationCm ?? 0;
  const lamp = preset.params.lamp;
  // pendants hang 40 cm below the ceiling; ceiling lights and spots sit on it
  if (lamp === "pendant") elevation = Math.max(0, room.ceilingHeightCm - preset.heightCm - 40);
  if (lamp === "ceiling" || lamp === "spot") elevation = Math.max(0, room.ceilingHeightCm - preset.heightCm);
  // hanging plants hang from the ceiling on their ropes
  if (preset.params.hanging) elevation = Math.max(0, room.ceilingHeightCm - preset.heightCm);
  // chimney hoods go up to the ceiling
  const height = kitchenDesign(preset)?.toCeiling ? hoodHeight(elevation, room.ceilingHeightCm) : householdDef(preset)?.toCeiling ? room.ceilingHeightCm : preset.heightCm;
  if (householdDef(preset)?.toCeiling) elevation = 0;
  const onWall = hangsOnWall(preset);
  const overhead = lamp === "pendant" || lamp === "ceiling" || lamp === "spot";
  // wall-mounted pieces start against the north wall, facing into the room; ceiling lights start in the middle
  const spot = onWall
    ? // corner shelves start in the corner they are made for
      { x: preset.params.shelf === "corner" ? (preset.params.corner === "right" ? room.lengthCm - preset.widthCm / 2 : preset.widthCm / 2) : Math.round(room.lengthCm / 2), z: preset.depthCm / 2 }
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
    heightCm: height,
    color: preset.color,
    accentColor: preset.accentColor,
    params: { ...preset.params },
    ...(preset.finish ? { finish: { ...preset.finish } } : {}),
    // the cars offered are the ones already on the drive, so they aren't something to buy
    ...(preset.params.car ? { owned: true } : {}),
    ...(isLight(preset) ? { light: newLight(preset.params) } : {}),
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
  widthCm: { min: 1, max: 3000 },
  depthCm: { min: 0.5, max: 3000 },
  heightCm: { min: 0.5, max: 500 },
} as const;

/** "sofa", "TV unit": a piece's type for short labels, where a product's full name would be too long. */
export function typeName(category: FurnitureCategory): string {
  const l = CATEGORY_META[category].label;
  return /^[A-Z][a-z]/.test(l) ? l[0].toLowerCase() + l.slice(1) : l;
}

/** Kinds of piece that only belong in a garden. */
export const OUTDOOR_CATEGORIES: ReadonlySet<FurnitureCategory> = new Set<FurnitureCategory>(["garden", "gardenArea", "gardenWall"]);

/** Categories that are part of the building, so they're added from the Architecture menu, not the furniture lists. */
export const ARCHITECTURE_CATEGORIES: ReadonlySet<FurnitureCategory> = new Set<FurnitureCategory>(["staircase"]);
/** The generic pieces offered as furniture (architecture pieces are in the Architecture menu). */
const isGardenPreset = (p: FurniturePreset) => OUTDOOR_CATEGORIES.has(p.category) || p.id.startsWith("garden-");
export const FURNITURE_PRESETS = PRESETS.filter((p) => !ARCHITECTURE_CATEGORIES.has(p.category) && !isGardenPreset(p));
/** Everything made for outdoors: offered in gardens. */
export const GARDEN_PRESETS = PRESETS.filter(isGardenPreset);
/** Indoor kinds of piece that are at home in a garden too. */
const OUTDOORS_TOO: ReadonlySet<FurnitureCategory> = new Set<FurnitureCategory>(["plant", "person", "cushion", "car", "other"]);
/** The generic pieces to offer in a room or a garden. */
export const presetsFor = (garden: boolean): FurniturePreset[] => (garden ? [...GARDEN_PRESETS, ...FURNITURE_PRESETS.filter((p) => OUTDOORS_TOO.has(p.category) || (p.params.household && HOUSEHOLD_BY_KIND[p.params.household]?.outdoors))] : FURNITURE_PRESETS);
export const ARCHITECTURE_PRESETS = PRESETS.filter((p) => ARCHITECTURE_CATEGORIES.has(p.category));
