import type { FloorMaterialId, FurniturePlacement, GardenAreaKind, GardenKind, ProceduralParams } from "../types";
import { GARDEN_PLANTS, type ColourPick, type PlantHeading } from "./plants";

/**
 * Everything that goes in a garden. To add something new:
 *  1. add its id to GardenKind in types.ts,
 *  2. add one line to GARDEN_ITEMS below (name, group, real size, colours),
 *  3. add its model to RECIPES in viewport/garden/buildItem.ts.
 * Trees and plants have a list of their own in plants.ts.
 * TypeScript points at anything missing. The Add menu, search, plan, layout
 * checks, designs and saving pick it up from here.
 */

export type GardenGroup = "trees" | "plants" | "seating" | "structures" | "cooking" | "play" | "useful" | "tech";

export const GARDEN_GROUPS: Record<GardenGroup, string> = {
  trees: "Trees",
  plants: "Plants and flowers",
  seating: "Seating and tables",
  cooking: "Cooking outdoors",
  structures: "Sheds and structures",
  play: "Water and play",
  useful: "Useful things",
  tech: "Garden tech",
};

export interface GardenItem {
  kind: GardenKind;
  name: string;
  group: GardenGroup;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  color: string;
  accentColor: string;
  round?: boolean;
  /** Height things can be put down on (a table's top). Missing: nothing stands on it. */
  topCm?: number;
  /** You can be under it: a tree's branches, a pergola, a parasol. Only its base is in the way. */
  overhead?: boolean;
  /** Hangs on a wall or fence at this height. */
  onWallCm?: number;
  /** Trees and plants: the heading it is listed under. */
  heading?: PlantHeading;
  /** What its two colours are of ("Leaves", "Flowers"). */
  parts?: [main: string, second: string];
  /** Colours it's really sold in, for its main part and its second. */
  mainPicks?: ColourPick[];
  picks?: ColourPick[];
}

const WOOD = "#a87d52";
const TEAK = "#a9754a";
const DARK = "#2c2e30";
const GREY = "#6d7276";
const LEAF = "#5c7f3a";

export const GARDEN_ITEMS: GardenItem[] = [
  { kind: "tree", name: "Tree", group: "trees", widthCm: 360, depthCm: 360, heightCm: 480, color: "#5f8238", accentColor: "#6b5442", round: true, overhead: true, heading: "shade", parts: ["Leaves", "Bark"] },
  { kind: "birch", name: "Silver birch", group: "trees", widthCm: 260, depthCm: 260, heightCm: 500, color: "#83a04a", accentColor: "#dcd8cf", round: true, overhead: true, heading: "shade", parts: ["Leaves", "Bark"] },
  { kind: "appleTree", name: "Apple tree", group: "trees", widthCm: 280, depthCm: 280, heightCm: 320, color: "#64873d", accentColor: "#6b5442", round: true, overhead: true, heading: "fruitTrees", parts: ["Leaves", "Bark"] },
  { kind: "acer", name: "Japanese maple", group: "trees", widthCm: 180, depthCm: 180, heightCm: 190, color: "#9c3524", accentColor: "#5d4a40", round: true, overhead: true, heading: "shade", parts: ["Leaves", "Bark"], mainPicks: [["Red", "#9c3524"], ["Orange", "#d17a35"], ["Green", "#7d9f45"], ["Purple", "#54262f"]] },
  { kind: "conifer", name: "Conifer", group: "trees", widthCm: 90, depthCm: 90, heightCm: 260, color: "#3f5f38", accentColor: "#5d4a3a", round: true, heading: "evergreen", parts: ["Leaves", "Bark"] },
  { kind: "shrub", name: "Shrub", group: "plants", widthCm: 110, depthCm: 110, heightCm: 100, color: LEAF, accentColor: "#5d4a3a", round: true, heading: "shrubs", parts: ["Leaves", "Stems"] },
  { kind: "hydrangea", name: "Hydrangea", group: "plants", widthCm: 110, depthCm: 110, heightCm: 95, color: "#4f7a3a", accentColor: "#8fa3d8", round: true, heading: "shrubs", parts: ["Leaves", "Flowers"], picks: [["Blue", "#8fa3d8"], ["Pink", "#e29bb8"], ["White", "#f3f1ea"], ["Purple", "#9a78bd"], ["Lime", "#c9d68a"]] },
  { kind: "lavender", name: "Lavender", group: "plants", widthCm: 60, depthCm: 60, heightCm: 55, color: "#7f9170", accentColor: "#7a63b0", round: true, heading: "flowers", parts: ["Leaves", "Flowers"], picks: [["Purple", "#7a63b0"], ["Pink", "#d9a5c4"], ["White", "#eeecea"]] },
  { kind: "topiaryBall", name: "Box ball", group: "plants", widthCm: 55, depthCm: 55, heightCm: 55, color: "#456b31", accentColor: "#5d4a3a", round: true, heading: "topiary", parts: ["Leaves", "Stems"] },
  { kind: "tallGrass", name: "Tall ornamental grass", group: "plants", widthCm: 90, depthCm: 90, heightCm: 140, color: "#93a35b", accentColor: "#d9c79a", round: true, heading: "leaves", parts: ["Leaves", "Plumes"] },
  { kind: "flowers", name: "Patch of flowers", group: "plants", widthCm: 90, depthCm: 60, heightCm: 45, color: "#5d8a3e", accentColor: "#e6799a", heading: "flowers", parts: ["Leaves", "Flowers"], picks: [["Pink", "#e6799a"], ["Yellow", "#f0c040"], ["Purple", "#8f76c4"], ["White", "#f5f2ea"], ["Red", "#cf3a35"]] },
  { kind: "raisedBed", name: "Raised vegetable bed", group: "plants", widthCm: 180, depthCm: 90, heightCm: 75, color: WOOD, accentColor: "#5f8f3c", heading: "edible", parts: ["Timber", "Vegetables"] },
  { kind: "planter", name: "Planter box", group: "plants", widthCm: 90, depthCm: 40, heightCm: 95, color: "#4b4e50", accentColor: LEAF, heading: "pots", parts: ["Box", "Plants"] },
  ...GARDEN_PLANTS,

  { kind: "outdoorSofa", name: "Outdoor corner sofa", group: "seating", widthCm: 230, depthCm: 230, heightCm: 70, color: DARK, accentColor: "#c9c4ba" },
  { kind: "outdoorChair", name: "Outdoor armchair", group: "seating", widthCm: 78, depthCm: 80, heightCm: 78, color: TEAK, accentColor: "#d8d2c5" },
  { kind: "lounger", name: "Sun lounger", group: "seating", widthCm: 68, depthCm: 195, heightCm: 80, color: TEAK, accentColor: "#ece7dc" },
  { kind: "diningSet", name: "Garden table and six chairs", group: "seating", widthCm: 200, depthCm: 210, heightCm: 85, color: TEAK, accentColor: DARK, topCm: 75 },
  { kind: "bistroSet", name: "Bistro table and two chairs", group: "seating", widthCm: 160, depthCm: 62, heightCm: 84, color: "#6f8f86", accentColor: "#6f8f86", topCm: 71 },
  { kind: "gardenBench", name: "Garden bench", group: "seating", widthCm: 150, depthCm: 60, heightCm: 90, color: TEAK, accentColor: TEAK },
  { kind: "parasol", name: "Parasol", group: "seating", widthCm: 300, depthCm: 300, heightCm: 245, color: "#e4dccb", accentColor: "#8b6a47", round: true, overhead: true },
  { kind: "gardenSofa", name: "Outdoor sofa", group: "seating", widthCm: 200, depthCm: 82, heightCm: 72, color: DARK, accentColor: "#d8d2c5" },
  { kind: "gardenTable", name: "Garden dining table", group: "seating", widthCm: 180, depthCm: 90, heightCm: 75, color: TEAK, accentColor: DARK, topCm: 75 },
  { kind: "gardenDiningChair", name: "Garden dining chair", group: "seating", widthCm: 54, depthCm: 56, heightCm: 85, color: TEAK, accentColor: DARK },
  { kind: "gardenCoffeeTable", name: "Outdoor coffee table", group: "seating", widthCm: 110, depthCm: 65, heightCm: 38, color: TEAK, accentColor: DARK, topCm: 38 },
  { kind: "swingSeat", name: "Swing seat", group: "seating", widthCm: 180, depthCm: 125, heightCm: 170, color: "#5d6265", accentColor: "#d8d2c5" },

  { kind: "bbq", name: "Gas barbecue", group: "cooking", widthCm: 130, depthCm: 60, heightCm: 115, color: DARK, accentColor: "#b9bcbe" },
  { kind: "kettleBbq", name: "Kettle barbecue", group: "cooking", widthCm: 62, depthCm: 62, heightCm: 100, color: "#1d1e1f", accentColor: "#b9bcbe", round: true },
  { kind: "pizzaOven", name: "Pizza oven", group: "cooking", widthCm: 90, depthCm: 80, heightCm: 165, color: "#e5ded0", accentColor: "#5a4a3e" },
  { kind: "outdoorKitchen", name: "Outdoor kitchen", group: "cooking", widthCm: 280, depthCm: 70, heightCm: 118, color: "#d9d4c9", accentColor: "#4a4c4e", topCm: 92 },

  { kind: "shed", name: "Shed", group: "structures", widthCm: 180, depthCm: 240, heightCm: 225, color: "#9a7350", accentColor: "#4c4f50" },
  { kind: "greenhouse", name: "Greenhouse", group: "structures", widthCm: 190, depthCm: 250, heightCm: 210, color: "#dfe3e1", accentColor: "#5f8f3c" },
  { kind: "summerHouse", name: "Garden room", group: "structures", widthCm: 400, depthCm: 300, heightCm: 250, color: "#8d6a4c", accentColor: "#34383a" },
  { kind: "pergola", name: "Pergola", group: "structures", widthCm: 360, depthCm: 300, heightCm: 240, color: "#8b6a4a", accentColor: LEAF, overhead: true },
  { kind: "gazebo", name: "Gazebo", group: "structures", widthCm: 340, depthCm: 340, heightCm: 300, color: "#8b6a4a", accentColor: "#4c4f50", overhead: true },
  { kind: "classicSummerHouse", name: "Summerhouse with a veranda", group: "structures", widthCm: 300, depthCm: 300, heightCm: 265, color: "#a9b5a4", accentColor: "#5b5d5e" },
  { kind: "arch", name: "Garden arch", group: "structures", widthCm: 140, depthCm: 60, heightCm: 220, color: "#33363a", accentColor: "#e9a3b0", overhead: true },

  { kind: "hotTub", name: "Hot tub", group: "play", widthCm: 200, depthCm: 200, heightCm: 85, color: "#5b4a3d", accentColor: "#e9ecec" },
  { kind: "trampoline", name: "Trampoline", group: "play", widthCm: 305, depthCm: 305, heightCm: 260, color: "#2f6b4a", accentColor: "#1f2224", round: true },
  { kind: "swingSet", name: "Swings", group: "play", widthCm: 260, depthCm: 170, heightCm: 210, color: WOOD, accentColor: "#c94b3b" },
  { kind: "slide", name: "Slide", group: "play", widthCm: 60, depthCm: 220, heightCm: 145, color: "#d8473a", accentColor: "#e8b63a" },
  { kind: "sandpit", name: "Sandpit", group: "play", widthCm: 150, depthCm: 150, heightCm: 22, color: WOOD, accentColor: "#dfc793" },
  { kind: "birdBath", name: "Bird bath", group: "play", widthCm: 48, depthCm: 48, heightCm: 85, color: "#b8b2a5", accentColor: "#6f98a6", round: true },
  { kind: "fountain", name: "Fountain", group: "play", widthCm: 120, depthCm: 120, heightCm: 140, color: "#bdb6a8", accentColor: "#8fb4c0", round: true },

  { kind: "waterWall", name: "Water wall", group: "play", widthCm: 160, depthCm: 60, heightCm: 170, color: "#8f8d88", accentColor: "#b9bcbe" },
  { kind: "washingLine", name: "Rotary washing line", group: "useful", widthCm: 290, depthCm: 290, heightCm: 200, color: "#b7babc", accentColor: "#dfe6ea", round: true, overhead: true },
  { kind: "waterButt", name: "Water butt", group: "useful", widthCm: 58, depthCm: 58, heightCm: 125, color: "#34503c", accentColor: "#26282a", round: true },
  { kind: "wheelieBin", name: "Wheelie bin", group: "useful", widthCm: 58, depthCm: 74, heightCm: 107, color: "#2e4a3a", accentColor: "#1f2123" },
  { kind: "compostBin", name: "Compost bin", group: "useful", widthCm: 90, depthCm: 90, heightCm: 80, color: "#8a6a4a", accentColor: "#40332a" },
  { kind: "storageBox", name: "Cushion storage box", group: "useful", widthCm: 150, depthCm: 72, heightCm: 65, color: "#6d7276", accentColor: "#3a3d3f", topCm: 65 },
  { kind: "logStore", name: "Log store", group: "useful", widthCm: 180, depthCm: 60, heightCm: 170, color: WOOD, accentColor: "#4c4f50" },
  { kind: "bicycle", name: "Bicycle", group: "useful", widthCm: 175, depthCm: 55, heightCm: 105, color: "#3d6a7d", accentColor: "#1e1f20" },

  { kind: "robotMower", name: "Robot mower on its dock", group: "tech", widthCm: 46, depthCm: 78, heightCm: 27, color: "#3b3e41", accentColor: "#e07b2c" },
  { kind: "gardenSpeaker", name: "Garden speaker", group: "tech", widthCm: 26, depthCm: 26, heightCm: 36, color: "#4c4a45", accentColor: "#26282a", round: true },
  { kind: "securityCamera", name: "Outdoor camera", group: "tech", widthCm: 9, depthCm: 16, heightCm: 10, color: "#eceae5", accentColor: "#1b1c1d", onWallCm: 210 },
  { kind: "evCharger", name: "Car charger", group: "tech", widthCm: 20, depthCm: 12, heightCm: 34, color: "#e9e9e6", accentColor: "#26282a", onWallCm: 110 },
  { kind: "heatPump", name: "Heat pump", group: "tech", widthCm: 110, depthCm: 45, heightCm: 85, color: "#dddcd7", accentColor: GREY },
  { kind: "solarPanel", name: "Solar panel on a stand", group: "tech", widthCm: 175, depthCm: 95, heightCm: 85, color: "#17233c", accentColor: "#b9bcbe" },
];

export const GARDEN_BY_KIND = Object.fromEntries(GARDEN_ITEMS.map((i) => [i.kind, i])) as Record<GardenKind, GardenItem>;

/* ------------------------------- Garden areas ------------------------------- */

export interface GardenArea {
  id: string;
  name: string;
  area: GardenAreaKind;
  ground: FloorMaterialId;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  accentColor: string;
  round?: boolean;
  params?: ProceduralParams;
}

/** Areas of ground laid on the garden: drag them into place and pull their edges to size. */
export const GARDEN_AREAS: GardenArea[] = [
  { id: "patio", name: "Patio", area: "plain", ground: "sandstone-paving", widthCm: 400, depthCm: 300, heightCm: 3, accentColor: "#b9a88c" },
  { id: "patio-round", name: "Round patio", area: "plain", ground: "porcelain-paving", widthCm: 300, depthCm: 300, heightCm: 3, accentColor: "#b9b5ad", round: true },
  { id: "decking", name: "Decking", area: "plain", ground: "deck-softwood", widthCm: 400, depthCm: 300, heightCm: 15, accentColor: "#8f6c49" },
  { id: "path", name: "Path", area: "plain", ground: "block-paving", widthCm: 90, depthCm: 400, heightCm: 2.5, accentColor: "#8d7a6b" },
  { id: "parking", name: "Parking space", area: "plain", ground: "tarmac", widthCm: 300, depthCm: 550, heightCm: 2, accentColor: "#8f8d88" },
  { id: "raised-patio", name: "Raised patio", area: "plain", ground: "sandstone-paving", widthCm: 400, depthCm: 300, heightCm: 45, accentColor: "#b9a88c", params: { sideWall: "stone" } },
  { id: "sunken-seating", name: "Sunken seating area", area: "plain", ground: "porcelain-paving", widthCm: 360, depthCm: 360, heightCm: 3, accentColor: "#b9b5ad", params: { terrain: { sunkCm: 45 }, sideWall: "render" } },
  { id: "raised-lawn", name: "Raised lawn", area: "plain", ground: "lawn", widthCm: 400, depthCm: 400, heightCm: 45, accentColor: "#5f7f3a", params: { sideWall: "sleepers" } },
  { id: "grass-bank", name: "Grassy mound", area: "plain", ground: "lawn", widthCm: 500, depthCm: 400, heightCm: 60, accentColor: "#5f7f3a", round: true, params: { terrain: { bankCm: 150 } } },
  { id: "ramp", name: "Ramp or slope", area: "plain", ground: "block-paving", widthCm: 120, depthCm: 400, heightCm: 2, accentColor: "#8d7a6b", params: { terrain: { slope: { riseCm: 33, towardsDeg: 0 } } } },
  { id: "steps", name: "Garden steps", area: "steps", ground: "sandstone-paving", widthCm: 150, depthCm: 105, heightCm: 45, accentColor: "#b9a88c", params: { stepCount: 3 } },
  { id: "steps-curved", name: "Curved steps", area: "steps", ground: "sandstone-paving", widthCm: 260, depthCm: 120, heightCm: 45, accentColor: "#b9a88c", round: true, params: { stepCount: 3 } },
  { id: "raised-bed", name: "Raised planting bed", area: "flowerBed", ground: "soil", widthCm: 300, depthCm: 90, heightCm: 45, accentColor: "#e6799a", params: { bedEdge: "sleepers" } },
  { id: "stepping-stones", name: "Stepping stones", area: "steppingStones", ground: "sandstone-paving", widthCm: 60, depthCm: 400, heightCm: 2.5, accentColor: "#b9a88c" },
  { id: "gravel-area", name: "Gravel", area: "plain", ground: "gravel", widthCm: 300, depthCm: 200, heightCm: 2, accentColor: "#8f8a80" },
  { id: "lawn-area", name: "Lawn", area: "plain", ground: "lawn", widthCm: 400, depthCm: 400, heightCm: 2, accentColor: "#5f7f3a" },
  { id: "flower-bed", name: "Flower bed", area: "flowerBed", ground: "soil", widthCm: 300, depthCm: 90, heightCm: 6, accentColor: "#e6799a" },
  { id: "pond", name: "Pond", area: "pond", ground: "soil", widthCm: 240, depthCm: 170, heightCm: 8, accentColor: "#a39c8e", round: true },
];

/** The entry a garden piece was made from. */
export const gardenItemOf = (p: Pick<FurniturePlacement, "category" | "params">) => (p.category === "garden" && p.params.garden ? GARDEN_BY_KIND[p.params.garden] : undefined);

/** Something you walk or sit under (a tree, a pergola), which doesn't get in the way of what's below it. */
export const isOverhead = (p: Pick<FurniturePlacement, "category" | "params">): boolean => !!gardenItemOf(p)?.overhead;
/** A tree or plant. Planted close together they grow into each other, which is how a border is meant to look. */
export const isPlanting = (p: Pick<FurniturePlacement, "category" | "params">): boolean => !!gardenItemOf(p)?.heading;
/** Fixed to a wall or fence. */
export const hangsOnFence = (p: Pick<FurniturePlacement, "category" | "params">): boolean => gardenItemOf(p)?.onWallCm !== undefined;
/** Height of the top things can stand on, or null when nothing can. A table made taller keeps its top in proportion. */
export function gardenTop(p: Pick<FurniturePlacement, "category" | "params" | "heightCm">): number | null {
  const i = gardenItemOf(p);
  return i?.topCm === undefined ? null : Math.round((p.heightCm * i.topCm * 10) / i.heightCm) / 10;
}

/** Presets for the catalogue. */
export function gardenPresets() {
  const items = GARDEN_ITEMS.map((i) => {
    const params: ProceduralParams = { garden: i.kind, ...(i.round ? { shape: "round" as const } : {}) };
    return { id: `garden-${i.kind}`, name: i.name, category: "garden" as const, widthCm: i.widthCm, depthCm: i.depthCm, heightCm: i.heightCm, elevationCm: i.onWallCm ?? 0, color: i.color, accentColor: i.accentColor, params };
  });
  const areas = GARDEN_AREAS.map((a) => {
    const params: ProceduralParams = { area: a.area, ground: a.ground, shape: a.round ? "round" : "rect", ...a.params };
    return { id: `garden-area-${a.id}`, name: a.name, category: "gardenArea" as const, widthCm: a.widthCm, depthCm: a.depthCm, heightCm: a.heightCm, elevationCm: 0, color: "#ffffff", accentColor: a.accentColor, params };
  });
  return [...areas, ...items];
}
