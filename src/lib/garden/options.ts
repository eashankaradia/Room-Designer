import type { FurniturePlacement, GardenKind } from "../types";
import { gardenItemOf } from "./items";

/**
 * What can be chosen about each garden item beyond its size and colours. To
 * add a choice: one line here, and read it in the item's recipe with
 * `opt(s, id)`. The settings panel, saving and undo follow. The first choice is
 * always how the item has been drawn all along, so nothing saved changes.
 */
export type LookValue = string | number | boolean;
export type GardenOption = { id: string; label: string; when?: (look: Record<string, LookValue>) => boolean } & (
  | { type: "choice"; choices: Array<[id: string, name: string]> }
  | { type: "size"; usual: number; min: number; max: number; step?: number; unit?: string }
  | { type: "switch"; usual: boolean }
  | { type: "color"; usual: string }
);

const madeOf: GardenOption = { id: "frame", label: "Made of", type: "choice", choices: [["timber", "Timber"], ["metal", "Powder-coated metal"], ["composite", "Composite"]] };
const covering: GardenOption = { id: "covering", label: "Roof covering", type: "choice", choices: [["felt", "Felt"], ["shingle", "Shingles"], ["metal", "Metal sheet"], ["cedar", "Cedar boards"], ["green", "Living roof"]] };
const door: GardenOption = { id: "door", label: "Door", type: "choice", choices: [["middle", "In the middle"], ["left", "On the left"], ["right", "On the right"]] };
const windows: GardenOption = { id: "window", label: "Window", type: "choice", choices: [["right", "Right-hand side"], ["left", "Left-hand side"], ["both", "Both sides"], ["none", "None"]] };
const sofaBuild: GardenOption[] = [
  { id: "frame", label: "Frame", type: "choice", choices: [["wicker", "Woven rattan"], ["timber", "Timber"], ["metal", "Metal"]] },
  { id: "legs", label: "Legs", type: "choice", choices: [["none", "To the ground"], ["short", "Short feet"], ["tall", "Tall slim legs"]] },
  { id: "cushion", label: "Seat cushion", type: "size", usual: 14, min: 5, max: 25 },
];

export const GARDEN_OPTIONS: Partial<Record<GardenKind, GardenOption[]>> = {
  pergola: [
    madeOf,
    { id: "post", label: "Post thickness", type: "size", usual: 11, min: 5, max: 30, step: 0.5 },
    { id: "roof", label: "Roof", type: "choice", choices: [["rafters", "Open rafters"], ["slats", "Close slats"], ["louvres", "Tilting louvres"], ["glass", "Glass"], ["canopy", "Fabric canopy"]] },
    { id: "gap", label: "Rafters every", type: "size", usual: 42, min: 15, max: 100, when: (l) => l.roof === "rafters" },
    { id: "close", label: "Gap between slats", type: "size", usual: 8, min: 1, max: 30, when: (l) => l.roof === "slats" },
    { id: "tilt", label: "Louvres open", type: "size", usual: 35, min: 0, max: 90, step: 5, unit: "°", when: (l) => l.roof === "louvres" },
    { id: "run", label: "Running", type: "choice", choices: [["front", "Front to back"], ["side", "Side to side"]], when: (l) => l.roof === "rafters" || l.roof === "slats" || l.roof === "louvres" },
    { id: "climber", label: "Climbing plant", type: "switch", usual: true },
  ],
  gazebo: [madeOf, { id: "post", label: "Post thickness", type: "size", usual: 12, min: 6, max: 30, step: 0.5 }, { ...covering, choices: [["shingle", "Shingles"], ["cedar", "Cedar boards"], ["metal", "Metal sheet"], ["felt", "Felt"], ["green", "Living roof"]] }, { id: "rails", label: "Railings", type: "switch", usual: false }],
  outdoorSofa: [{ id: "layout", label: "Shape", type: "choice", choices: [["left", "Corner on the left"], ["right", "Corner on the right"], ["u", "U shape"], ["straight", "Straight"]] }, ...sofaBuild, { id: "table", label: "Low table", type: "switch", usual: true, when: (l) => l.layout !== "straight" }],
  gardenSofa: sofaBuild,
  outdoorChair: [madeOf],
  lounger: [madeOf],
  gardenBench: [madeOf],
  diningSet: [madeOf, { id: "seats", label: "Chairs", type: "size", usual: 0, min: 0, max: 14, unit: "" }],
  gardenTable: [madeOf, { id: "base", label: "Base", type: "choice", choices: [["legs", "Four legs"], ["cross", "Crossed legs"], ["trestle", "Trestle"]] }],
  gardenCoffeeTable: [{ ...madeOf, choices: [["timber", "Timber"], ["metal", "Metal"], ["concrete", "Concrete"]] }],
  gardenDiningChair: [madeOf],
  raisedBed: [{ id: "frame", label: "Made of", type: "choice", choices: [["timber", "Timber"], ["metal", "Metal"], ["composite", "Composite"], ["brick", "Brick"], ["stone", "Stone"]] }],
  hotTub: [{ ...madeOf, label: "Sides" }, { id: "cover", label: "Cover on", type: "switch", usual: false }],
  shed: [
    { id: "roof", label: "Roof", type: "choice", choices: [["apex", "Pitched"], ["pent", "Sloping one way"], ["reverse", "Ridge side to side"]] },
    covering,
    { id: "walls", label: "Walls", type: "choice", choices: [["lap", "Overlapping boards"], ["upright", "Upright boards"], ["composite", "Composite"], ["metal", "Metal"]] },
    door,
    { id: "doors", label: "Double doors", type: "switch", usual: false },
    windows,
  ],
  summerHouse: [
    { id: "roof", label: "Roof", type: "choice", choices: [["flat", "Flat"], ["pent", "Sloping back"], ["apex", "Pitched"]] },
    covering,
    { id: "walls", label: "Walls", type: "choice", choices: [["timber", "Upright timber"], ["composite", "Composite"], ["render", "Render"], ["brick", "Brick"]] },
    { id: "glazing", label: "Glass doors", type: "choice", choices: [["right", "On the right"], ["left", "On the left"], ["middle", "In the middle"], ["full", "All the way across"]] },
    { id: "side", label: "Side window", type: "switch", usual: false },
  ],
  classicSummerHouse: [covering, { id: "veranda", label: "Veranda", type: "switch", usual: true }, windows],
  outdoorKitchen: [
    { id: "body", label: "Units", type: "choice", choices: [["render", "Render"], ["brick", "Brick"], ["stone", "Stone"], ["timber", "Timber"], ["metal", "Metal"]] },
    { id: "sink", label: "Sink", type: "switch", usual: true },
    { id: "fridge", label: "Fridge", type: "switch", usual: true },
  ],
  storageBox: [madeOf],
  logStore: [madeOf, { id: "full", label: "Full of logs", type: "switch", usual: true }],
  waterWall: [{ id: "frame", label: "Wall", type: "choice", choices: [["stone", "Stone"], ["render", "Render"], ["metal", "Metal"]] }],
};

/** Plants: how they grow, and the pot they stand in. */
const ALREADY_POTTED = new Set<GardenKind>(["lemonTree", "bayTree", "topiaryCone", "topiarySpiral", "flowerPot", "potGroup"]);
const NEVER_POTTED = new Set<string>(["shade", "climbers", "pots"]);
const potStyle: GardenOption = { id: "potStyle", label: "Pot shape", type: "choice", choices: [["classic", "Classic"], ["cylinder", "Straight round"], ["square", "Square"], ["bowl", "Bowl"]] };
const potFinish: GardenOption = { id: "potFinish", label: "Pot made of", type: "choice", choices: [["clay", "Clay or stone"], ["glazed", "Glazed"], ["metal", "Metal"], ["timber", "Timber"]] };

export function optionsFor(p: Pick<FurniturePlacement, "category" | "params">): GardenOption[] {
  const item = gardenItemOf(p);
  if (!item) return [];
  const own = GARDEN_OPTIONS[item.kind] ?? [];
  if (!item.heading || item.kind === "raisedBed" || item.kind === "planter") return own;
  const density: GardenOption = { id: "density", label: "How leafy", type: "size", usual: 100, min: 30, max: 160, step: 5, unit: "%" };
  if (ALREADY_POTTED.has(item.kind)) return [density, potStyle, potFinish];
  if (NEVER_POTTED.has(item.heading) || item.onWallCm !== undefined) return [density];
  const potted = (l: Record<string, LookValue>) => !!l.potted;
  return [density, { id: "potted", label: "In a pot", type: "switch", usual: false }, { ...potStyle, when: potted }, { ...potFinish, when: potted }, { id: "potColor", label: "Pot colour", type: "color", usual: "#b5653d", when: potted }];
}

const usualOf = (o: GardenOption): LookValue => (o.type === "choice" ? o.choices[0][0] : o.usual);

/** Every choice about an item, with what hasn't been chosen as it usually is. */
export function gardenLook(p: Pick<FurniturePlacement, "category" | "params">): Record<string, LookValue> {
  const chosen = p.params.look ?? {};
  return Object.fromEntries(optionsFor(p).map((o) => {
    const c = chosen[o.id];
    // a choice this version doesn't know, or one of the wrong kind, is as usual
    const known = c !== undefined && typeof c === typeof usualOf(o) && (o.type !== "choice" || o.choices.some(([id]) => id === c));
    return [o.id, known ? c : usualOf(o)];
  }));
}

/** Has anything been changed from how it usually comes? */
export const isUsual = (p: Pick<FurniturePlacement, "category" | "params">, ids: string[]) => {
  const look = gardenLook(p);
  return optionsFor(p).filter((o) => ids.includes(o.id)).every((o) => look[o.id] === usualOf(o));
};

/** The colour each kind of wall or frame is usually had in. */
const USUAL_COLOUR: Record<string, string> = { metal: "#3d4245", render: "#e6e1d6", brick: "#a4553c", stone: "#a39e92", concrete: "#b3b0a9", composite: "#6f675e", wicker: "#3a3532" };

/** What else changes with a choice: a new material comes in a colour of its own, unless one was picked, and a straight sofa isn't as deep as a corner one. */
export function lookPatch(f: Pick<FurniturePlacement, "category" | "params" | "color" | "widthCm" | "depthCm">, id: string, value: LookValue): Partial<FurniturePlacement> {
  const item = gardenItemOf(f)!;
  const patch: Partial<FurniturePlacement> = { params: { ...f.params, look: { ...f.params.look, [id]: value } } };
  if (["frame", "walls", "body"].includes(id)) {
    const usual = String(usualOf(optionsFor(f).find((o) => o.id === id)!));
    const plain = [item.color, ...Object.values(USUAL_COLOUR)].some((c) => c.toLowerCase() === f.color.toLowerCase());
    if (plain) patch.color = value === usual ? item.color : (USUAL_COLOUR[String(value)] ?? (["timber", "upright", "lap"].includes(String(value)) ? (item.kind === "outdoorKitchen" || item.kind === "outdoorSofa" || item.kind === "gardenSofa" ? "#a9825c" : item.color) : f.color));
  }
  if (id === "layout" && item.kind === "outdoorSofa") {
    if (value === "straight" && f.depthCm > 110) patch.depthCm = 82;
    if (value !== "straight" && f.depthCm < 140) patch.depthCm = item.depthCm;
    if (value === "u" && f.widthCm < 270) patch.widthCm = 290;
  }
  return patch;
}
