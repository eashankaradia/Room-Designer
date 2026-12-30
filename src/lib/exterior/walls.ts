import type { ExteriorMaterialId, ExteriorPattern, ExteriorSheen, ExteriorWall, WallFinish } from "../types";

/**
 * What the outside walls of a house can be faced with. To add one: its id in
 * types.ts, an entry here, and how it is drawn in lib/exterior/surface.ts.
 */

export type ExteriorGroup = "Brick" | "Render" | "Stone" | "Boards" | "Tiles and panels";
export const EXTERIOR_GROUPS: ExteriorGroup[] = ["Brick", "Render", "Stone", "Boards", "Tiles and panels"];

export interface ExteriorMaterialDef {
  id: ExteriorMaterialId;
  name: string;
  group: ExteriorGroup;
  color: string;
  /** Colours it commonly comes in, offered as quick picks. */
  colors: { name: string; hex: string }[];
  /** Ways it can be laid, the usual one first. */
  patterns?: ExteriorPattern[];
  mortar?: string;
  sheen: ExteriorSheen;
}

/** What the second colour of a finish is for. */
export const secondColour = (id: ExteriorMaterialId) => (id === "tudorFrame" ? "Timbers" : "Mortar");

export const PATTERN_NAMES: Record<ExteriorPattern, string> = {
  stretcher: "Stretcher",
  thirdBond: "Third",
  flemish: "Flemish",
  english: "English",
  stack: "Stacked",
  horizontal: "Across",
  vertical: "Upright",
};

export const SHEEN_NAMES: Record<ExteriorSheen, string> = { matt: "Matt", satin: "Satin", gloss: "Gloss" };

const BONDS: ExteriorPattern[] = ["stretcher", "thirdBond", "flemish", "english", "stack"];
const c = (name: string, hex: string) => ({ name, hex });
const PAINTS = [c("White", "#eeebe3"), c("Cream", "#e8ddc4"), c("Pale grey", "#c9cac7"), c("Sage", "#a9b39a"), c("Pale blue", "#b9c8cf"), c("Charcoal", "#45484a")];
const RENDERS = [c("White", "#eceae3"), c("Ivory", "#e9e0cb"), c("Warm stone", "#d6c8ae"), c("Light grey", "#c8c8c4"), c("Greige", "#b8ac9a"), c("Slate grey", "#7b7f80")];

export const EXTERIOR_MATERIALS: ExteriorMaterialDef[] = [
  { id: "redBrick", name: "Traditional red brick", group: "Brick", color: "#a4553c", colors: [c("Classic red", "#a4553c"), c("Orange red", "#b5633f"), c("Deep red", "#8a4032"), c("Russet", "#95503a"), c("Plum red", "#7a4038")], patterns: BONDS, mortar: "#c9bfae", sheen: "matt" },
  { id: "multiBrick", name: "Multi-tone brick", group: "Brick", color: "#9a5b45", colors: [c("Red multi", "#9a5b45"), c("Brown multi", "#80604c"), c("Autumn multi", "#a96f4c"), c("Weathered multi", "#8c6d5c")], patterns: BONDS, mortar: "#bdb3a2", sheen: "matt" },
  { id: "buffBrick", name: "Buff brick", group: "Brick", color: "#c9a878", colors: [c("Buff", "#c9a878"), c("London stock", "#b89a68"), c("Cream", "#d8c6a0"), c("Honey", "#c39a5f")], patterns: BONDS, mortar: "#cfc5b2", sheen: "matt" },
  { id: "greyBrick", name: "Grey brick", group: "Brick", color: "#8b8a86", colors: [c("Mid grey", "#8b8a86"), c("Light grey", "#b3b1ab"), c("Dark grey", "#5a5a5a"), c("Warm grey", "#96897c")], patterns: BONDS, mortar: "#a9a6a0", sheen: "matt" },
  { id: "blueBrick", name: "Blue engineering brick", group: "Brick", color: "#4d5058", colors: [c("Blue", "#4d5058"), c("Black", "#343539"), c("Purple blue", "#574d59")], patterns: BONDS, mortar: "#8f8d89", sheen: "satin" },
  { id: "paintedBrick", name: "Painted brick", group: "Brick", color: "#eeebe3", colors: PAINTS, patterns: BONDS, sheen: "satin" },
  { id: "smoothRender", name: "Smooth render", group: "Render", color: "#eceae3", colors: RENDERS, sheen: "matt" },
  { id: "texturedRender", name: "Textured render", group: "Render", color: "#e9e0cb", colors: RENDERS, sheen: "matt" },
  { id: "roughcast", name: "Pebbledash", group: "Render", color: "#cfc4ae", colors: RENDERS, sheen: "matt" },
  { id: "rubbleStone", name: "Natural stone", group: "Stone", color: "#b9a988", colors: [c("Cotswold", "#c2ab7c"), c("Sandstone", "#b9a988"), c("Yorkstone", "#a3957c"), c("Limestone", "#c9c2b2"), c("Granite", "#8b8a88")], mortar: "#b8ad99", sheen: "matt" },
  { id: "ashlarStone", name: "Cut stone blocks", group: "Stone", color: "#d2c3a2", colors: [c("Bath stone", "#d2c3a2"), c("Portland", "#d9d5ca"), c("Sandstone", "#bfa783"), c("Grey", "#a8a7a2")], patterns: ["stretcher", "stack"], mortar: "#c6baa0", sheen: "matt" },
  { id: "splitSlate", name: "Split slate cladding", group: "Stone", color: "#6b6f72", colors: [c("Grey", "#6b6f72"), c("Charcoal", "#47494c"), c("Rust", "#80695a"), c("Green grey", "#6f7669")], sheen: "matt" },
  { id: "flint", name: "Knapped flint", group: "Stone", color: "#7d7f80", colors: [c("Grey", "#7d7f80"), c("Dark", "#55585a"), c("Pale", "#a5a49d")], mortar: "#cfc7b6", sheen: "satin" },
  { id: "tudorFrame", name: "Tudor timber frame", group: "Boards", color: "#ece5d3", colors: [c("Cream", "#ece5d3"), c("White", "#f0eee7"), c("Ochre", "#dcc394"), c("Pale pink", "#dfc0ae")], mortar: "#33291f", sheen: "matt" },
  { id: "timberSlats", name: "Timber slats", group: "Boards", color: "#a8744a", colors: [c("Cedar", "#a8744a"), c("Larch", "#c0925c"), c("Weathered silver", "#9a958b"), c("Dark", "#4a372b")], patterns: ["vertical", "horizontal"], sheen: "matt" },
  { id: "timberBoards", name: "Timber cladding", group: "Boards", color: "#a8744a", colors: [c("Cedar", "#a8744a"), c("Larch", "#c0925c"), c("Oak", "#b08a5f"), c("Weathered silver", "#9a958b"), c("Walnut", "#6d4c37")], patterns: ["horizontal", "vertical"], sheen: "matt" },
  { id: "featherBoards", name: "Painted weatherboard", group: "Boards", color: "#e9e6dd", colors: [...PAINTS, c("Black", "#26282a")], patterns: ["horizontal"], sheen: "satin" },
  { id: "charredTimber", name: "Charred timber", group: "Boards", color: "#2e2c2b", colors: [c("Black", "#2e2c2b"), c("Brown black", "#3d332d"), c("Silver black", "#4c4b4a")], patterns: ["vertical", "horizontal"], sheen: "satin" },
  { id: "tileHanging", name: "Hung clay tiles", group: "Tiles and panels", color: "#9c523a", colors: [c("Red", "#9c523a"), c("Brown", "#74503f"), c("Orange", "#b0653f")], sheen: "matt" },
  { id: "cementPanels", name: "Cement panels", group: "Tiles and panels", color: "#8f9190", colors: [c("Grey", "#8f9190"), c("Anthracite", "#4a4d50"), c("White", "#dcdad4"), c("Sand", "#c4b69d")], sheen: "matt" },
  { id: "standingSeam", name: "Standing seam metal", group: "Tiles and panels", color: "#565b5f", colors: [c("Anthracite", "#565b5f"), c("Zinc", "#8e9496"), c("Black", "#2f3133"), c("Copper", "#a0684a"), c("Verdigris", "#7fa392")], patterns: ["vertical", "horizontal"], sheen: "satin" },
];

const BY_ID = new Map(EXTERIOR_MATERIALS.map((m) => [m.id, m]));
export const exteriorMaterialDef = (id: ExteriorMaterialId): ExteriorMaterialDef => BY_ID.get(id) ?? EXTERIOR_MATERIALS[0];

export const DEFAULT_WEATHERING = 0.35;

/** A wall with everything it leaves out filled in. */
export function completeWall(w: ExteriorWall): Required<ExteriorWall> {
  const def = exteriorMaterialDef(w.material);
  const pattern = w.pattern && def.patterns?.includes(w.pattern) ? w.pattern : (def.patterns?.[0] ?? "stretcher");
  return { material: def.id, color: w.color, pattern, mortarColor: w.mortarColor ?? def.mortar ?? w.color, sheen: w.sheen ?? def.sheen, weathering: w.weathering ?? DEFAULT_WEATHERING, texture: w.texture ?? 1 };
}

/** A change of material: in its own usual colour, keeping what still means something (how weathered it is). */
export const inMaterial = (id: ExteriorMaterialId, was?: ExteriorWall): ExteriorWall => ({
  material: id,
  color: exteriorMaterialDef(id).color,
  ...(was?.weathering !== undefined && { weathering: was.weathering }),
});

/** The nearest outside finish to one chosen for a garden's house wall. */
export function fromWallFinish(f: WallFinish): ExteriorWall {
  return f.kind === "decorative" && f.decorative === "brick" ? { material: "redBrick", color: f.color, ...(f.patternColor && { mortarColor: f.patternColor }) } : { material: "smoothRender", color: f.color };
}
