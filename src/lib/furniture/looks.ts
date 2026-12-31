import { VALET_KINDS } from "./dressing";
import { OUTDOOR_LAMPS } from "../garden/lamps";
import { seesThrough } from "./wardrobe";
import { shadeOf } from "./shades";
import type { DoorHandle, DoorStyle, FurnitureCategory, FurniturePlacement, LegStyle, PartLook, ProceduralParams, SurfaceFinishId, LampShadeStyle } from "../types";

/**
 * Ready-made looks: one tap dresses any piece in a style. A look says what its
 * fabric, wood, metal and so on are; each kind of piece says which of those its
 * main and second colours are made of. Sizes and layout never change.
 */
type Stuff = "fabric" | "fabric2" | "wood" | "paint" | "metal" | "stone" | "shade" | "rug" | "rug2";
export type LookId = "scandi" | "modern" | "midCentury" | "industrial" | "classic" | "luxe" | "boho" | "coastal" | "moody" | "cottage";

export interface Look {
  id: LookId;
  label: string;
  stuff: Record<Stuff, PartLook>;
  legs: LegStyle;
  handle: DoorHandle;
  door: DoorStyle;
}

const of = (color: string, finish?: SurfaceFinishId): PartLook => ({ color, finish });

const look = (id: LookId, label: string, [fabric, fabric2, wood, paint, metal, stone, shade, rug, rug2]: PartLook[], legs: LegStyle, handle: DoorHandle, door: DoorStyle): Look => ({ id, label, stuff: { fabric, fabric2, wood, paint, metal, stone, shade, rug, rug2 }, legs, handle, door });

export const LOOKS: Look[] = [
  look("scandi", "Scandi", [of("#d8d3c8", "wool"), of("#a9b5a0", "linen"), of("#dcc7a6", "ash"), of("#f1eee7"), of("#2d2a27", "blackMetal"), of("#efebe5", "marble"), of("#f2ece0", "linen"), of("#e9e3d6"), of("#8f958c")], "splayed", "knob", "flat"),
  look("modern", "Modern", [of("#8d8f90", "tweed"), of("#dedbd5", "boucle"), of("#5d3d29", "walnut"), of("#e9e7e3", "lacquer"), of("#262422", "blackMetal"), of("#b4b0a8", "concrete"), of("#f5f3ef"), of("#bdbab4"), of("#55534f")], "sled", "edge", "flat"),
  look("midCentury", "Mid-century", [of("#b8703a", "tweed"), of("#2f5b5a", "wool"), of("#a8713f", "teak"), of("#d9b25f"), of("#b8934f", "brass"), of("#d8c7a8", "travertine"), of("#efe3c8", "linen"), of("#d9a55b"), of("#2f5b5a")], "tapered", "knob", "flat"),
  look("industrial", "Industrial", [of("#7a4b2e", "leather"), of("#5a5a58", "tweed"), of("#94714f", "reclaimed"), of("#4c4e50"), of("#262422", "blackMetal"), of("#b4b0a8", "concrete"), of("#2b2a29", "blackMetal"), of("#6d6660"), of("#2c2a28")], "hairpin", "bar", "flat"),
  look("classic", "Classic", [of("#3f4f66", "velvet"), of("#d9ceb8", "herringbone"), of("#8f4a2c", "cherry"), of("#ece5d6"), of("#b8934f", "brass"), of("#efebe5", "marble"), of("#efe6d2", "linen"), of("#7a2f2c"), of("#e2c891")], "turned", "cup", "shaker"),
  look("luxe", "Luxe", [of("#2f5a4c", "velvet"), of("#d9c4bb", "velvet"), of("#5d3d29", "walnut"), of("#24343a", "lacquer"), of("#d9b25a", "gold"), of("#7fa58f", "greenMarble"), of("#f3ead9"), of("#e7dfd1"), of("#b99a55")], "metal", "long", "fluted"),
  look("boho", "Boho", [of("#c8764f", "linen"), of("#d9a441", "tweed"), of("#d9bd84", "bamboo"), of("#e8dcc6", "chalkPaint"), of("#b8714c", "copper"), of("#d8c7a8", "travertine"), of("#c8a878", "rattan"), of("#e9dfcb"), of("#a5532f")], "splayed", "ring", "rattan"),
  look("coastal", "Coastal", [of("#7f9db0", "stripe"), of("#f1ede4", "linen"), of("#e6e0d5", "whitewashed"), of("#f5f3ee"), of("#dcdcdc", "chrome"), of("#eee9e0", "terrazzo"), of("#f4f0e6", "linen"), of("#edf0ef"), of("#6f93a8")], "block", "cup", "louvred"),
  look("moody", "Dark", [of("#3a3b3d", "velvet"), of("#6b2f36", "velvet"), of("#4a3527", "darkOak"), of("#2b2d30"), of("#5b4632", "bronze"), of("#a8a4a0", "blackMarble"), of("#3a3633"), of("#33302e"), of("#8a6a45")], "block", "long", "shaker"),
  look("cottage", "Cottage", [of("#a9b49a", "check"), of("#e8d3c8", "linen"), of("#dcb27a", "pine"), of("#c9d1bd", "chalkPaint"), of("#b9bcbd", "steel"), of("#5c6266", "slate"), of("#e9e2d2", "check"), of("#d9cfbb"), of("#93a184")], "turned", "knob", "shaker"),
];

/** What a kind of piece is made of: its main colour, then its second. */
const MADE_OF: Partial<Record<FurnitureCategory, [Stuff, Stuff]>> = {
  sofa: ["fabric", "wood"],
  armchair: ["fabric2", "wood"],
  coffeeTable: ["wood", "wood"],
  sideTable: ["stone", "metal"],
  diningTable: ["wood", "wood"],
  tvUnit: ["wood", "metal"],
  sideboard: ["wood", "metal"],
  bedsideTable: ["wood", "metal"],
  chestOfDrawers: ["paint", "metal"],
  wardrobe: ["paint", "metal"],
  cabinet: ["paint", "metal"],
  bookcase: ["wood", "metal"],
  shelf: ["wood", "metal"],
  bed: ["fabric", "fabric2"],
  diningChair: ["fabric", "wood"],
  barStool: ["fabric", "metal"],
  officeChair: ["fabric", "metal"],
  footstool: ["fabric2", "wood"],
  bench: ["wood", "fabric"],
  desk: ["wood", "metal"],
  dressingTable: ["paint", "metal"],
  kitchenBase: ["paint", "metal"],
  kitchenWall: ["paint", "metal"],
  kitchenTall: ["paint", "metal"],
  worktop: ["stone", "stone"],
  rug: ["rug", "rug2"],
  doormat: ["rug", "rug2"],
  lighting: ["shade", "metal"],
  mirror: ["metal", "metal"],
  mirrorCabinet: ["wood", "metal"],
  curtains: ["fabric2", "metal"],
  cushion: ["fabric2", "fabric"],
  decoration: ["paint", "metal"],
  dressingRoom: ["paint", "metal"],
  garageStorage: ["paint", "metal"],
  bin: ["paint", "metal"],
  mediaWall: ["paint", "wood"],
  tvPanel: ["wood", "metal"],
  staircase: ["wood", "paint"],
};

/** Dressing room seating is upholstered rather than painted. */
const PADDED = new Set(["chaise", "ottoman", "vanityChair"]);

/** Valet tables are wood unless they are painted. */
const WOODEN = new Set<string>(VALET_KINDS);

const HANDLED: ReadonlySet<FurnitureCategory> = new Set<FurnitureCategory>(["tvUnit", "sideboard", "bedsideTable", "chestOfDrawers", "wardrobe", "cabinet", "kitchenBase", "kitchenWall", "kitchenTall", "garageStorage"]);
const EVERY_LEG: ReadonlySet<FurnitureCategory> = new Set<FurnitureCategory>(["sofa", "armchair", "coffeeTable", "sideTable", "diningTable", "tvUnit", "sideboard", "bedsideTable", "chestOfDrawers", "bed", "desk", "dressingTable", "footstool", "bench"]);

type Input = Pick<FurniturePlacement, "category" | "params">;

/** Metal and wooden lamp shades take the look's metal or wood. */
const SHADE_STUFF: Partial<Record<LampShadeStyle, Stuff>> = { metalDome: "metal", petals: "paint", slatted: "wood", rattan: "wood", cage: "metal" };

const madeOf = (f: Input) => (f.category === "lighting" ? ([SHADE_STUFF[shadeOf(f)?.id ?? "drum"] ?? "shade", "metal"] as [Stuff, Stuff]) : f.category === "dressingTable" && f.params.tableDesign === "kidney" ? (["fabric2", "metal"] as [Stuff, Stuff]) : f.category === "dressingRoom" && PADDED.has(f.params.dressing ?? "") ? (["fabric2", "metal"] as [Stuff, Stuff]) : f.category === "dressingRoom" && WOODEN.has(f.params.dressing ?? "") ? (["wood", "metal"] as [Stuff, Stuff]) : MADE_OF[f.category]);

/** Whether a piece's main or second colour is on cloth, which has no shine to choose until it is made of something else. */
export const isCloth = (f: Input, which: "main" | "accent") => /^(fabric|rug|shade)/.test(madeOf(f)?.[which === "main" ? 0 : 1] ?? (["cushion", "curtains"].includes(f.category) ? "fabric" : ""));

/** Looks don't fit people, plants, pictures, screens, machines, bathroom china or anything outdoors. */
export const hasLooks = (f: Input): boolean => !!madeOf(f) && !(f.category === "lighting" && OUTDOOR_LAMPS.has(f.params.lamp ?? ""));

/** The two colours a look would give this piece, to show on its button. */
export function lookColours(f: Input, l: Look): [string, string] {
  const [a, b] = madeOf(f)!;
  return [l.stuff[a].color, l.stuff[b].color];
}

/** What changes when a piece is given a look. Parts with colours of their own go back to matching, so the look is whole. */
export function applyLook(f: Input, l: Look): Pick<FurniturePlacement, "color" | "accentColor" | "finish" | "params"> {
  const [a, b] = madeOf(f)!;
  // glass and paper shades take the colour, and stay glass or paper
  const shade = shadeOf(f);
  const main = shade && ["Glass", "Paper and woven"].includes(shade.group) && a === "shade" ? { color: l.stuff[a].color, finish: shade.finish } : l.stuff[a];
  const accent = l.stuff[b];
  const params: ProceduralParams = { ...f.params, parts: undefined };
  // brick, stone and slabs stay stone whatever the rest is made of
  if (f.category === "mediaWall" && ["brick", "stone", "slabs"].includes(f.params.mediaFace ?? "")) params.parts = { feature: l.stuff.stone };
  const p = f.params;
  // legs change shape only on pieces that already stand on legs
  if (EVERY_LEG.has(f.category) && p.legs !== "none" && p.legs !== "plinth") {
    params.legs = l.legs;
    // legs, not bedding, on a bed; and metal-looking legs where the second colour is a wood
    if (f.category === "bed") params.parts = { legs: l.stuff.wood };
    else if (["metal", "hairpin", "sled"].includes(l.legs) && b === "wood") return done({ ...params }, main, l.stuff.metal);
  }
  if (HANDLED.has(f.category) && p.handle !== "none") {
    params.handle = l.handle;
    if (p.doorStyle !== "mirror" && !seesThrough(p.doorStyle) && !p.mirrorDoors?.length) params.doorStyle = l.door;
  }
  return done(params, main, accent);
}

function done(params: ProceduralParams, main: PartLook, accent: PartLook) {
  return { color: main.color, accentColor: accent.color, finish: { main: main.finish ?? ("plain" as const), accent: accent.finish ?? ("plain" as const) }, params };
}

/** The look a piece has now, if it still has one untouched. */
export function currentLook(f: Input & Pick<FurniturePlacement, "color" | "accentColor" | "finish">): LookId | undefined {
  if (!hasLooks(f)) return undefined;
  return LOOKS.find((l) => {
    const n = applyLook(f, l);
    if (f.finish?.mainPolish || f.finish?.accentPolish) return false;
    return n.color === f.color && n.accentColor === f.accentColor && n.finish?.main === (f.finish?.main ?? "plain") && n.finish?.accent === (f.finish?.accent ?? "plain");
  })?.id;
}

/** Everything about how a piece looks except its size, name, light and what it is, to copy to others of its kind. */
export function copyLook(from: FurniturePlacement, to: FurniturePlacement): Partial<FurniturePlacement> {
  const keep: Partial<ProceduralParams> = {};
  // left and right, what is inside, how open it is and what it holds stay each piece's own
  for (const k of OWN_KEYS) if (to.params[k] !== undefined) Object.assign(keep, { [k]: to.params[k] });
  // a walk-in shower keeps its own make-up when the other shower is of another type
  if (to.params.walkIn && from.params.shower !== to.params.shower) keep.walkIn = to.params.walkIn;
  const params: ProceduralParams = { ...from.params };
  for (const k of OWN_KEYS) delete params[k];
  return { color: from.color, accentColor: from.accentColor, finish: from.finish ? { ...from.finish } : undefined, params: { ...params, ...keep } };
}
const OWN_KEYS = [
  "contents", "arms", "chaise", "chaiseWidthCm", "corner", "returnEnd", "seatDepthCm", "cushionDepthCm", "recliners", "reclined", "openDepthCm", "pedestal", "fittingSide", "endShelf", "endShelfCm",
  "sections", "drawers", "shelves", "fronts", "builtIn", "mirrorDoors", "doorsOpen", "armDepthCm", "wardrobeDoors", "shape", "mount", "drawn", "modelYawDeg",
  "lamp", "lampStyle", "decor", "lidOpen", "candleKind", "candleCount", "dressing", "household", "shelf", "bookcase", "cabinet", "appliance", "kitchenDesign", "tap", "car", "bowls", "screenInches", "tvMount", "tvOn", "on", "screenWide", "lightBar", "noShelves", "tvArm", "tvPulled", "tvOutCm", "tvTurnDeg", "artDesign", "artImageKey", "gallery",
  "plantSpecies", "plantSize", "potCm", "hanging", "basin", "toilet", "bath", "shower", "withMirror", "mirrorLights", "tableDesign", "tableMirror", "seatHeightCm",
  "cells", "shelfSpacing", "shelfGaps", "cupboardCm", "drawersAt", "upperDoors", "mediaLeft", "mediaRight", "mediaSideCm", "mediaColumns", "mediaShape", "mediaFloat", "fireWrap", "sideShelves", "recessInches", "recessBottomCm", "lowUnit", "fire",
  "garage", "bays", "toolSet", "benchUnder", "benchBack", "vice", "castors", "filled",
] as const satisfies ReadonlyArray<keyof ProceduralParams>;

/** Pieces a look can be copied to: the same kind of thing in the same room. */
export const alike = (f: FurniturePlacement, others: FurniturePlacement[]) =>
  others.filter((o) => o.id !== f.id && o.category === f.category && !o.locked && o.modelKind !== "manufacturer" && (["decor", "dressing", "household", "lamp", "appliance", "car", "garage"] as const).every((k) => o.params[k] === f.params[k]));

/** A piece made bigger or smaller all round. */
export function scaled(f: Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm">, by: number) {
  const at = (v: number) => Math.max(1, Math.round(v * by * 10) / 10);
  return { widthCm: at(f.widthCm), depthCm: at(f.depthCm), heightCm: at(f.heightCm) };
}
