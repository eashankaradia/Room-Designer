import { createProject, createRoom } from "../defaults";
import { PRESETS, placementFromPreset } from "../furniture/catalog";
import { LIGHTING_PRESETS } from "../lighting";
import type { ArchitecturalFeature, FurniturePlacement, LightingPresetId, Project, Room, SavedView } from "../types";

/**
 * The test room: one of every main kind of piece, set out in rooms the way a
 * home would have them, to judge how things really look at a normal distance
 * and close up, by day and in the evening. Open it at /test-room, and take the
 * same pictures every time with tests/e2e/test-room.mjs. To add a piece, add a
 * line to a room below.
 */

/** Which way a piece faces: into the room from the wall it stands against. */
type Side = "north" | "south" | "east" | "west";
const TURN: Record<Side, number> = { north: 0, east: 90, south: 180, west: 270 };

interface Spot {
  /** The piece, by its id in the catalogue. */
  id: string;
  /** Against this wall, with its middle `at` cm along it (from the west or north end)… */
  wall?: Side;
  at?: number;
  /** …or standing free, by its middle, turned `turn` degrees. */
  x?: number;
  z?: number;
  turn?: number;
  /** On top of the piece at this place in the list. */
  on?: number;
  up?: number;
  change?: Partial<FurniturePlacement>;
}

export interface TestRoomDef {
  id: string;
  name: string;
  size: [number, number];
  floor?: Room["floorMaterial"];
  wall?: string;
  spots: Spot[];
  features?: ArchitecturalFeature[];
  /** Where to stand and what to look at, in cm on the plan and up from the floor. */
  normal: [[number, number, number], [number, number, number]];
  close: [[number, number, number], [number, number, number]];
}

const window_ = (id: string, wall: string, offsetCm: number, more: Partial<Extract<ArchitecturalFeature, { type: "window" }>> = {}): ArchitecturalFeature => ({
  id, type: "window", label: "Window", wall, offsetCm, elevationCm: 80, widthCm: 160, heightCm: 135, paneColumns: 2, paneRows: 1, sillDepthCm: 12, frameColor: "#f6f4ef", ...more,
});
const curtains = { kind: "curtains", color: "#e6dfd2", length: "floor", closedPct: 0, extendCm: 28, hardwareColor: "#2d2a27" } as const;
const finish = (main?: NonNullable<FurniturePlacement["finish"]>["main"], accent?: NonNullable<FurniturePlacement["finish"]>["accent"]) => ({ finish: { ...(main && { main }), ...(accent && { accent }) } });

export const TEST_ROOMS: TestRoomDef[] = [
  {
    id: "living", name: "Living room", size: [520, 420],
    features: [window_("w", "west", 110, { widthCm: 200, dressing: curtains })],
    spots: [
      { id: "rug-large", x: 250, z: 215 },
      { id: "sofa-3", x: 58, z: 215, turn: 270, change: { ...finish("linen", "walnut"), params: { scatter: 2, throwOver: true, parts: { scatter: { color: "#8b6f55", finish: "wool" } } } } },
      { id: "coffee-rect", x: 210, z: 215, turn: 90, change: { color: "#c19a6b", accentColor: "#c19a6b", ...finish("oak", "oak") } },
      { id: "armchair", x: 265, z: 345, turn: 180, change: { color: "#8a9a83", ...finish("velvet", "oak") } },
      { id: "tv-unit", wall: "north", at: 300, change: { color: "#5d3d29", ...finish("walnut", "brass"), params: { legs: "tapered" } } },
      { id: "tv-55-stand", x: 300, z: 22, on: 4 },
      { id: "lamp-floor", x: 45, z: 60 },
      { id: "plant-fiddleLeafFig-tall", x: 455, z: 55 },
      { id: "sideboard", wall: "east", at: 260, change: { color: "#c19a6b", ...finish("oak", "blackMetal") } },
      { id: "lamp-table", x: 498, z: 205, on: 8 },
      { id: "vase", x: 498, z: 310, on: 8 },
      { id: "decor-booksStack", x: 210, z: 195, on: 2 },
      { id: "decor-candles", x: 212, z: 245, on: 2 },
      { id: "art-landscape", wall: "east", at: 260 },
      { id: "side-table", x: 45, z: 350, change: { color: "#efebe5", ...finish("marble", "brass") } },
      { id: "decor-clock", x: 45, z: 350, turn: 300, on: 14 },
    ],
    normal: [[470, 140, 395], [150, 70, 110]],
    close: [[250, 105, 330], [70, 50, 215]],
  },
  {
    id: "seating", name: "Sofas and chairs", size: [760, 520],
    features: [window_("w", "west", 180)],
    spots: [
      { id: "sofa-corner", x: 142, z: 125, change: finish("chenille") },
      { id: "sofa-2", x: 400, z: 52, change: { color: "#6e2f35", ...finish("velvet", "walnut"), params: { backStyle: "buttoned", armStyle: "rolled", legs: "turned" } } },
      { id: "sofa-chaise", x: 610, z: 90, change: { color: "#eee8dc", ...finish("boucle", "oak"), params: { armStyle: "round" } } },
      { id: "recliner", x: 60, z: 420, turn: 270, change: { color: "#7a4b2e", ...finish("leather") } },
      { id: "armchair", x: 200, z: 410, turn: 200, change: { color: "#b8a68c", ...finish("wool", "oak"), params: { backStyle: "channelled", scatter: 1, parts: { scatter: { color: "#4d5a4a", finish: "velvet" } } } } },
      { id: "footstool", x: 300, z: 230, change: { color: "#6e2f35", ...finish("velvet", "walnut"), params: { buttoned: true } } },
      { id: "chair-fabric-oak", x: 330, z: 400, turn: 180 },
      { id: "chair-wishbone", x: 420, z: 400, turn: 160 },
      { id: "chair-cane", x: 505, z: 400, turn: 180 },
      { id: "chair-leather", x: 585, z: 400, turn: 180 },
      { id: "stool-fabric-oak", x: 660, z: 400, turn: 180 },
      { id: "pouffe", x: 430, z: 240, change: finish("knit") },
      { id: "bench-hall", x: 610, z: 290, turn: 180, change: finish("oak") },
    ],
    normal: [[700, 165, 500], [250, 45, 120]],
    close: [[400, 105, 210], [400, 52, 50]],
  },
  {
    id: "bedroom", name: "Bedroom", size: [480, 430], floor: "carpet-oatmeal",
    features: [window_("w", "west", 130, { dressing: { ...curtains, color: "#b7b4a6" } })],
    spots: [
      { id: "bed-king", x: 250, z: 109, change: finish("linen") },
      { id: "bedside", wall: "north", at: 135, change: { color: "#c19a6b", ...finish("oak", "brass") } },
      { id: "bedside", wall: "north", at: 365, change: { color: "#c19a6b", ...finish("oak", "brass") } },
      { id: "lamp-table", x: 135, z: 22, on: 1 },
      { id: "light-mushroom", x: 365, z: 22, on: 2 },
      { id: "chest", wall: "east", at: 220, change: { color: "#c19a6b", ...finish("oak", "brass") } },
      { id: "decor-jewelleryBox", x: 455, z: 200, on: 5 },
      { id: "wardrobe", wall: "west", at: 375,  change: { color: "#e6e1d6" } },
      { id: "dressing-table", wall: "south", at: 200, change: { color: "#c19a6b", ...finish("oak", "brass") } },
      { id: "dressing-stool", x: 200, z: 355 },
      { id: "blanket-box", x: 250, z: 245, change: finish("oak") },
      { id: "plant-olive-medium", x: 440, z: 45 },
    ],
    normal: [[430, 150, 400], [170, 60, 110]],
    close: [[215, 110, 235], [150, 62, 45]],
  },
  {
    id: "storage", name: "Cabinets and storage", size: [640, 460],
    features: [window_("w", "west", 150)],
    spots: [
      { id: "wardrobe-fluted", wall: "north", at: 70, change: { color: "#c19a6b", ...finish("oak", "brass") } },
      { id: "bookcase-tall", wall: "north", at: 180, change: { color: "#5d3d29", ...finish("walnut"), params: { filled: true } } },
      { id: "cabinet-display", wall: "north", at: 270, change: { color: "#3d4a43" } },
      { id: "cabinet-rattan", wall: "north", at: 365, change: { color: "#c19a6b", ...finish("oak", "brass") } },
      { id: "media-wall-shelves", wall: "east", at: 270 },
      { id: "sideboard", wall: "south", at: 250, change: { color: "#5d3d29", ...finish("walnut", "brass"), params: { doorStyle: "fluted" } } },
      { id: "chest-tallboy", wall: "south", at: 400, change: { color: "#c19a6b", ...finish("oak", "brass") } },
      { id: "shelf-bracket", wall: "north", at: 475, up: 130, change: finish("oak", "blackMetal") },
      { id: "shelf-ledge", wall: "north", at: 475, up: 95, change: finish("walnut") },
      { id: "decor-booksRow", wall: "south", at: 215, on: 5 },
      { id: "dressing-wallRail", wall: "west", at: 80, up: 95 },
    ],
    normal: [[60, 155, 330], [420, 85, 95]],
    close: [[430, 115, 190], [365, 62, 25]],
  },
  {
    id: "lights", name: "Lights and technology", size: [560, 420], wall: "#d9d2c5",
    features: [window_("w", "west", 160, { widthCm: 120 })],
    spots: [
      { id: "light-chandelier", x: 180, z: 210 },
      { id: "lamp-pendant", x: 330, z: 210 },
      { id: "light-cluster", x: 450, z: 260 },
      { id: "lamp-wall", wall: "north", at: 60 },
      { id: "light-upDown", wall: "north", at: 520 },
      { id: "tv-unit", wall: "north", at: 290, change: finish("walnut") },
      { id: "tv-65-wall", wall: "north", at: 290 },
      { id: "decor-soundbar", x: 290, z: 28, on: 5 },
      { id: "decor-gamesConsole", x: 225, z: 24, on: 5 },
      { id: "decor-speaker", x: 180, z: 22 },
      { id: "decor-speaker", x: 402, z: 22 },
      { id: "light-arc", x: 80, z: 340, turn: 200 },
      { id: "light-tripod", x: 500, z: 90 },
      { id: "desk", wall: "east", at: 260, change: finish("oak", "blackMetal") },
      { id: "monitor", x: 535, z: 260, turn: 90, on: 13 },
      { id: "light-desk", x: 530, z: 215, turn: 90, on: 13 },
      { id: "decor-keyboardMouse", x: 510, z: 262, turn: 90, on: 13 },
      { id: "coffee-round", x: 250, z: 300, change: finish("marble", "brass") },
      { id: "decor-candles", x: 235, z: 300, on: 17 },
      { id: "decor-smartSpeaker", x: 265, z: 310, on: 17 },
    ],
    normal: [[430, 150, 400], [230, 95, 20]],
    close: [[290, 105, 170], [290, 62, 20]],
  },
  {
    id: "frames", name: "Mirrors and frames", size: [520, 380], wall: "#e4ddd0",
    features: [window_("w", "west", 110)],
    spots: [
      { id: "mirror-leaning", x: 50, z: 15 },
      { id: "mirror", wall: "north", at: 150, up: 95 },
      { id: "mirror-arch", wall: "north", at: 245, up: 105 },
      { id: "art-print", wall: "north", at: 330 },
      { id: "art-photo", wall: "north", at: 400 },
      { id: "art-landscape", wall: "north", at: 475 },
      { id: "art-canvas", wall: "east", at: 120 },
      { id: "art-lit-portrait", wall: "east", at: 250 },
      { id: "household-consoleTable", wall: "north", at: 200, change: finish("oak", "blackMetal") },
      { id: "decor-photoFrame", x: 180, z: 18, on: 8 },
      { id: "decor-flowers", x: 225, z: 18, on: 8 },
    ],
    normal: [[330, 150, 355], [250, 115, 5]],
    close: [[330, 150, 95], [365, 152, 3]],
  },
  {
    id: "kitchen", name: "Kitchen and dining", size: [560, 420], floor: "stone-tile",
    features: [window_("w", "west", 120)],
    spots: [
      { id: "fridge-freezer", wall: "north", at: 32 },
      { id: "kitchen-base-600", wall: "north", at: 95 },
      { id: "kitchen-base-oven", wall: "north", at: 155 },
      { id: "kitchen-base-drawers", wall: "north", at: 215 },
      { id: "kitchen-base-1000", wall: "north", at: 295 },
      { id: "worktop-300", x: 215, z: 31, change: finish("marble") },
      { id: "hob", x: 155, z: 31 },
      { id: "sink", x: 295, z: 31 },
      { id: "kitchen-wall-1000", wall: "north", at: 295 },
      { id: "kettle", x: 90, z: 28, on: 5 },
      { id: "decor-knifeBlock", x: 225, z: 20, on: 5 },
      { id: "dining-rect", x: 300, z: 270, change: { color: "#c19a6b", ...finish("oak", "oak") } },
      { id: "chair-fabric-oak", x: 260, z: 205, turn: 0 },
      { id: "chair-fabric-oak", x: 340, z: 205, turn: 0 },
      { id: "chair-fabric-oak", x: 260, z: 340, turn: 180 },
      { id: "chair-fabric-oak", x: 340, z: 340, turn: 180 },
      { id: "decor-placeSetting", x: 260, z: 247, turn: 180, on: 11 },
      { id: "decor-bowl", x: 320, z: 270, on: 11 },
    ],
    normal: [[505, 155, 395], [190, 85, 60]],
    close: [[210, 140, 165], [165, 88, 30]],
  },
  {
    id: "bathroom", name: "Bathroom", size: [400, 320], floor: "porcelain-tile", wall: "#dfe3e0",
    features: [window_("w", "west", 90, { widthCm: 90, heightCm: 90, elevationCm: 130, paneColumns: 1 })],
    spots: [
      { id: "bath-bathroomSink-vanity", wall: "north", at: 60, change: { color: "#c19a6b", ...finish("oak", "brass") } },
      { id: "mirror-cabinet", wall: "north", at: 60 },
      { id: "bath-toilet-closeCoupled", wall: "north", at: 150 },
      { id: "bath-shower-enclosure", x: 353, z: 47 },
      { id: "bath-bath-freestanding", x: 200, z: 270, turn: 180 },
      { id: "household-towelRail", wall: "east", at: 170, up: 60 },
      { id: "decor-soapSet", x: 42, z: 20, on: 0 },
      { id: "decor-towels", x: 340, z: 280 },
      { id: "bath-mat", x: 200, z: 200 },
      { id: "decor-toiletBrush", x: 192, z: 12 },
    ],
    normal: [[350, 155, 295], [100, 70, 40]],
    close: [[125, 135, 130], [60, 88, 25]],
  },
  {
    id: "plants", name: "Plants and ornaments", size: [600, 420],
    features: [window_("w", "west", 130)],
    spots: [
      { id: "plant-fiddleLeafFig-medium", x: 45, z: 50 },
      { id: "plant-olive-tall", x: 135, z: 55 },
      { id: "plant-monstera-medium", x: 230, z: 55 },
      { id: "plant-snakePlant-medium", x: 310, z: 40 },
      { id: "plant-rubberPlant-medium", x: 385, z: 45 },
      { id: "plant-peaceLily-medium", x: 460, z: 45 },
      { id: "plant-bostonFern-medium", x: 545, z: 50 },
      { id: "plant-pothos-small", x: 540, z: 170 },
      { id: "dining-rect", x: 280, z: 230, change: { color: "#5d3d29", ...finish("walnut", "walnut") } },
      { id: "decor-booksStack", x: 215, z: 240, on: 8 },
      { id: "decor-booksRow", x: 265, z: 205, on: 8 },
      { id: "vase", x: 320, z: 225, on: 8 },
      { id: "decor-flowers", x: 350, z: 215, on: 8 },
      { id: "decor-bowl", x: 262, z: 250, on: 8 },
      { id: "decor-candles", x: 310, z: 256, on: 8 },
      { id: "plant-succulents-medium", x: 345, z: 255, on: 8 },
      { id: "decor-globe", x: 210, z: 210, on: 8 },
    ],
    normal: [[480, 160, 390], [250, 65, 60]],
    close: [[285, 125, 340], [280, 85, 225]],
  },
  {
    id: "openings", name: "Windows, doors and rugs", size: [640, 460],
    features: [
      window_("wc", "north", 40, { widthCm: 130, dressing: { ...curtains, closedPct: 30, color: "#a9b0a2" } }),
      window_("wr", "north", 250, { widthCm: 100, dressing: { kind: "roman", color: "#d8cbb4", length: "sill", closedPct: 45, extendCm: 0, hardwareColor: "#2d2a27" } }),
      window_("wv", "north", 420, { widthCm: 120, dressing: { kind: "venetian", color: "#b98d5c", length: "sill", closedPct: 70, extendCm: 0, hardwareColor: "#2d2a27" } }),
      window_("fd", "west", 120, { style: "frenchDoors", widthCm: 150, heightCm: 210, elevationCm: 0, sillDepthCm: 0, leaves: 2, swing: "outward", openAngleDeg: 0, paneColumns: 1, paneRows: 1 }),
      { id: "d1", type: "door", label: "Door", wall: "east", offsetCm: 60, elevationCm: 0, widthCm: 76, heightCm: 198, leaves: 1, hinge: "left", swing: "inward", openAngleDeg: 25, color: "#f4f1ea" },
      { id: "r1", type: "radiator", label: "Radiator", wall: "east", offsetCm: 220, elevationCm: 15, widthCm: 100, heightCm: 60, depthCm: 10, style: "column", color: "#f4f3ef" },
    ],
    spots: [
      { id: "rug-large", x: 200, z: 250, change: { params: { rugPattern: "medallion", fringe: true }, color: "#a5493c", accentColor: "#e7dcc6" } },
      { id: "rug-medium", x: 480, z: 230, change: { color: "#e9e2d4", params: { shaggy: true } } },
      { id: "rug-runner", x: 480, z: 370, change: { color: "#b99a6b", params: { rugPattern: "stripes" } } },
    ],
    normal: [[560, 155, 430], [180, 75, 60]],
    close: [[230, 135, 170], [110, 110, 5]],
  },
  {
    id: "people", name: "People and clothes", size: [560, 420], floor: "natural-oak",
    features: [window_("w", "west", 130)],
    spots: [
      { id: "person-standing", x: 190, z: 170, turn: 10 },
      { id: "person-girl-standing", x: 270, z: 185, turn: 350 },
      { id: "person-child", x: 335, z: 200 },
      { id: "wardrobe-rail", wall: "north", at: 90 },
      { id: "dressing-unitDouble", wall: "north", at: 220 },
      { id: "dressing-unitShoes", wall: "north", at: 325 },
      { id: "dressing-coatStand", x: 410, z: 45 },
      { id: "dressing-shoeRack", wall: "east", at: 130 },
      { id: "decor-foldedClothes", x: 540, z: 120, turn: 90, on: 7 },
      { id: "decor-handbag", x: 480, z: 45 },
      { id: "decor-towels", x: 500, z: 230 },
      { id: "decor-trainers", x: 440, z: 250 },
      { id: "lamp-pendant", x: 270, z: 270 },
      { id: "lamp-floor", x: 45, z: 60 },
    ],
    normal: [[340, 150, 395], [235, 95, 60]],
    close: [[150, 130, 170], [90, 110, 25]],
  },
];

const at = ([x, y, z]: [number, number, number], [w, d]: [number, number]): [number, number, number] => [(x - w / 2) / 100, y / 100, (z - d / 2) / 100];
const T = "2026-12-29T00:00:00.000Z";

function placed(def: TestRoomDef, spot: Spot, i: number, room: Room, before: FurniturePlacement[]): FurniturePlacement {
  const preset = PRESETS.find((p) => p.id === spot.id);
  if (!preset) throw new Error(`The test room asks for "${spot.id}", which isn't in the catalogue`);
  const base = placementFromPreset(preset, room);
  const { params, ...change } = spot.change ?? {};
  const f = { ...base, ...change, id: `test-${def.id}-${i}`, params: { ...base.params, ...params } };
  const [w, d] = def.size;
  const back = f.depthCm / 2;
  const along = spot.at ?? 0;
  const where = spot.wall
    ? { north: { xCm: along, zCm: back }, south: { xCm: along, zCm: d - back }, west: { xCm: back, zCm: along }, east: { xCm: w - back, zCm: along } }[spot.wall]
    : { xCm: spot.x ?? f.xCm, zCm: spot.z ?? f.zCm };
  const under = spot.on === undefined ? null : before[spot.on];
  return { ...f, ...where, rotationDeg: spot.wall ? TURN[spot.wall] : (spot.turn ?? 0), elevationCm: under ? under.elevationCm + under.heightCm : (spot.up ?? f.elevationCm) };
}

export type TestView = "normal" | "close" | "detail";
export function testView(def: TestRoomDef, which: TestView): SavedView {
  const [near, to] = def[which === "detail" ? "close" : which];
  // "detail" is a hand's reach from the same thing
  const from = which === "detail" ? (near.map((v, i) => to[i] + (v - to[i]) * 0.42) as typeof near) : near;
  return { id: `test-${which}`, name: { normal: "Normal distance", close: "Close up", detail: "Very close" }[which], mode: "walk", projection: "perspective", position: at(from, def.size), target: at(to, def.size), createdAt: T };
}

export function testHome(light: LightingPresetId = "daylight"): { project: Project; rooms: Room[] } {
  const project = { ...createProject("Test home"), id: "test-home" };
  let x = 0;
  const rooms = TEST_ROOMS.map((def) => {
    const [lengthCm, widthCm] = def.size;
    const made = createRoom(project.id, { name: def.name, lengthCm, widthCm, ceilingHeightCm: 250, wallThicknessCm: 20, skirtingHeightCm: 14, floorMaterial: def.floor ?? "natural-oak", wallColor: def.wall ?? "#efe9df" });
    const room: Room = {
      ...made, id: `test-${def.id}`, features: def.features ?? [], views: [testView(def, "normal"), testView(def, "close")],
      // the sun comes in at the west windows
      lighting: { preset: "custom", ...LIGHTING_PRESETS[light].values, ...(light === "daylight" ? { sunAzimuthDeg: 245, sunElevationDeg: 33 } : {}) },
      house: { xCm: x, zCm: 0, rotationDeg: 0, level: 0 },
    };
    x += lengthCm + 20;
    const furniture: FurniturePlacement[] = [];
    def.spots.forEach((s, i) => furniture.push(placed(def, s, i, room, furniture)));
    return { ...room, furniture };
  });
  return { project, rooms };
}
