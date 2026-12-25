import type { FurniturePlacement, HouseholdKind, ProceduralParams } from "../types";
import type { DecorGroup } from "./decor";
import { DECOR_BY_KIND } from "./decor";
import { dressingDef } from "./dressing";

/**
 * Things for every room of the house (category "household", params.household):
 * a stove, a piano, a cot, a treadmill, a clothes airer, a Christmas tree.
 * The small things that go with them (a stand mixer, a fish tank) are home
 * items: see decor.ts. Models: viewport/furniture/household. Same local frame
 * as every piece: cm, front facing +Z, Y up from the base.
 */

export type HouseholdGroup = "living" | "games" | "children" | "fitness" | "pets" | "kitchen" | "bathroom" | "laundry" | "office" | "hallway" | "christmas";

export interface HouseholdDef {
  kind: HouseholdKind;
  name: string;
  group: HouseholdGroup;
  size: [w: number, d: number, h: number];
  color: string;
  accentColor: string;
  /** What the piece is, and which colour is which part. */
  note: string;
  finish?: FurniturePlacement["finish"];
  /** Hangs on the wall, with its base this high. */
  wallAtCm?: number;
  round?: boolean;
  /** Big enough to need walking space in front of it. */
  big?: boolean;
  /** Drawn with things on or in it, which can be turned off: the words for the switch. */
  fills?: string;
  /** Height of the seat, for something people sit on. */
  seatCm?: number;
  /** Nothing can stand on it. */
  noTop?: boolean;
}

const OAK = "#b58d62";
const WALNUT = "#6b4a33";
const BLACK = "#2d2a27";
const WHITE = "#efece6";
const BRASS = "#b8934f";
const STEEL = "#b9bcbe";
const SAGE = "#8f9a83";

/** To add a piece: its id in HouseholdKind (types.ts), a line here, and its recipe in viewport/furniture/household. */
export const HOUSEHOLD: HouseholdDef[] = [
  { kind: "woodStove", name: "Wood-burning stove", group: "living", size: [52, 42, 225], color: "#2f2e2d", accentColor: STEEL, noTop: true, note: "Set the height to your ceiling and the flue pipe follows. Main colour is the stove, accent the handle." },
  { kind: "fireSurround", name: "Fireplace with surround", group: "living", size: [137, 34, 112], color: WHITE, accentColor: "#35322f", big: true, note: "The mantelpiece holds things. Main colour is the surround, accent the hearth and lining." },
  { kind: "drinksTrolley", name: "Drinks trolley", group: "living", size: [74, 42, 84], color: "#dfe6e6", accentColor: BRASS, fills: "Show bottles and glasses", note: "Main colour is the trays, accent the frame." },
  { kind: "consoleTable", name: "Console table", group: "living", size: [110, 32, 78], color: OAK, accentColor: BLACK, note: "Slim, for a hallway or behind a sofa. Main colour is the top and shelf, accent the frame." },
  { kind: "nestTables", name: "Nest of two tables", group: "living", size: [55, 50, 50], color: OAK, accentColor: BLACK, note: "Main colour is the tops, accent the legs." },
  { kind: "rockingChair", name: "Rocking chair", group: "living", size: [66, 86, 100], color: WALNUT, accentColor: "#d9cdb8", seatCm: 44, note: "Main colour is the wood, accent the cushions." },
  { kind: "beanbag", name: "Beanbag", group: "living", size: [85, 90, 75], color: "#7d8f94", accentColor: "#6d7d82", finish: { main: "linen" }, seatCm: 40, note: "Main colour is the fabric, accent the piping." },
  { kind: "roomDivider", name: "Folding screen", group: "living", size: [168, 32, 170], color: WALNUT, accentColor: "#e6dccb", noTop: true, note: "Main colour is the frame, accent the panels." },

  { kind: "piano", name: "Upright piano", group: "games", size: [148, 60, 122], color: "#1d1b1a", accentColor: BRASS, big: true, note: "Leave about 70 cm in front for a stool. Main colour is the case, accent the pedals and hinges." },
  { kind: "guitar", name: "Guitar on a stand", group: "games", size: [39, 34, 104], color: "#c98d4f", accentColor: "#3a2a20", noTop: true, note: "Main colour is the front of the guitar, accent its sides and neck." },
  { kind: "poolTable", name: "Pool table (7 ft)", group: "games", size: [214, 122, 81], color: WALNUT, accentColor: "#2f6b4f", big: true, note: "Leave about 150 cm all round to play a full-length cue. Main colour is the table, accent the cloth." },
  { kind: "dartboard", name: "Dartboard", group: "games", size: [46, 7, 46], color: "#1f1e1d", accentColor: "#c9c9c6", wallAtCm: 150, noTop: true, note: "The bullseye goes 173 cm from the floor, and you throw from 237 cm away." },

  { kind: "cot", name: "Cot", group: "children", size: [126, 68, 92], color: WHITE, accentColor: "#c9d6d3", noTop: true, big: true, note: "Main colour is the cot, accent the blanket." },
  { kind: "changingUnit", name: "Changing table with drawers", group: "children", size: [82, 52, 98], color: WHITE, accentColor: "#a9bdb6", big: true, note: "Main colour is the unit, accent the mat and handles." },
  { kind: "highChair", name: "High chair", group: "children", size: [54, 60, 100], color: OAK, accentColor: "#e3ded3", noTop: true, note: "Main colour is the frame, accent the seat and tray." },
  { kind: "pram", name: "Pram", group: "children", size: [58, 98, 106], color: "#5a6b66", accentColor: BLACK, noTop: true, note: "Main colour is the fabric, accent the frame." },
  { kind: "bunkBed", name: "Bunk bed", group: "children", size: [100, 206, 165], color: WHITE, accentColor: "#8aa0b4", big: true, noTop: true, note: "Two 90 × 190 mattresses. Main colour is the frame, accent the bedding." },
  { kind: "toyStorage", name: "Toy storage with boxes", group: "children", size: [100, 42, 92], color: OAK, accentColor: "#e0b45c", fills: "Show toys in the boxes", note: "Main colour is the frame, accent some of the boxes." },
  { kind: "kidsTable", name: "Children's table and two chairs", group: "children", size: [120, 60, 56], color: WHITE, accentColor: OAK, noTop: true, note: "Main colour is the tops, accent the legs." },
  { kind: "teepee", name: "Play tent", group: "children", size: [115, 115, 155], color: "#efe6d6", accentColor: "#d98f7a", round: true, noTop: true, note: "Main colour is the canvas, accent the cushion and bunting." },
  { kind: "rockingHorse", name: "Rocking horse", group: "children", size: [30, 88, 72], color: "#c9a27a", accentColor: "#7a4a2c", noTop: true, note: "Main colour is the horse, accent the mane, saddle and rockers." },
  { kind: "dollsHouse", name: "Doll's house", group: "children", size: [62, 32, 74], color: "#e8c9c1", accentColor: "#6f7f86", noTop: true, note: "Main colour is the walls, accent the roof." },

  { kind: "treadmill", name: "Treadmill", group: "fitness", size: [80, 175, 140], color: "#2f3133", accentColor: STEEL, big: true, noTop: true, note: "The screen end is the back. Leave about 200 cm clear at the other end. Main colour is the machine, accent the rails." },
  { kind: "exerciseBike", name: "Exercise bike", group: "fitness", size: [55, 118, 135], color: "#2f3133", accentColor: "#c2473d", noTop: true, note: "Main colour is the frame, accent the flywheel." },
  { kind: "dumbbellRack", name: "Dumbbells on a rack", group: "fitness", size: [92, 44, 72], color: "#2f3133", accentColor: STEEL, noTop: true, note: "Main colour is the rack and weights, accent the grips." },
  { kind: "gymBall", name: "Exercise ball", group: "fitness", size: [65, 65, 62], color: "#7f9fb0", accentColor: "#7f9fb0", round: true, noTop: true, note: "Main colour is the ball." },

  { kind: "dogBed", name: "Dog bed", group: "pets", size: [92, 72, 24], color: "#8a7f73", accentColor: "#e3d9c8", finish: { main: "linen" }, note: "Main colour is the bed, accent the cushion." },
  { kind: "catTree", name: "Cat tree", group: "pets", size: [58, 50, 140], color: "#cfc4b2", accentColor: "#b79b6c", noTop: true, note: "Main colour is the platforms, accent the scratching posts." },

  { kind: "kitchenTrolley", name: "Kitchen trolley with worktop", group: "kitchen", size: [100, 50, 90], color: WHITE, accentColor: OAK, big: true, fills: "Show pans and baskets", note: "Main colour is the frame, accent the worktop." },
  { kind: "wineRack", name: "Wine rack", group: "kitchen", size: [44, 30, 62], color: OAK, accentColor: BLACK, fills: "Show bottles", note: "Main colour is the rack." },
  { kind: "islandShaker", name: "Kitchen island with breakfast bar", group: "kitchen", size: [180, 100, 91], color: "#2f3b4d", accentColor: "#ece9e3", big: true, note: "Drawers and cupboards on one side, room for stools on the other. Main colour is the units, accent the worktop." },
  { kind: "islandWaterfall", name: "Waterfall kitchen island", group: "kitchen", size: [240, 100, 91], color: "#4a4744", accentColor: "#efebe5", big: true, finish: { accent: "marble" }, note: "The worktop runs down both ends to the floor, with no handles. Main colour is the fronts, accent the stone." },
  { kind: "islandFarmhouse", name: "Farmhouse kitchen island", group: "kitchen", size: [150, 80, 91], color: SAGE, accentColor: OAK, big: true, finish: { accent: "oak" }, fills: "Show baskets and pans", note: "On turned legs, with drawers over an open shelf. Main colour is the frame, accent the wooden top." },
  { kind: "islandCurved", name: "Curved kitchen island", group: "kitchen", size: [220, 95, 91], color: "#cbb89b", accentColor: "#efebe5", big: true, note: "Rounded ends and a fluted front. Main colour is the fluting, accent the worktop." },
  { kind: "butcherBlock", name: "Butcher's block", group: "kitchen", size: [65, 55, 88], color: WHITE, accentColor: OAK, finish: { accent: "oak" }, fills: "Show a board and knives", note: "Main colour is the frame, accent the block." },
  { kind: "potRail", name: "Hanging rail with pans", group: "kitchen", size: [100, 24, 52], color: BLACK, accentColor: "#b87346", wallAtCm: 145, noTop: true, fills: "Show pans and utensils", note: "Main colour is the rail and shelf, accent the pans." },
  { kind: "plateRack", name: "Wall plate rack", group: "kitchen", size: [70, 28, 62], color: WHITE, accentColor: "#7f93a0", wallAtCm: 145, noTop: true, fills: "Show plates and mugs", note: "Main colour is the rack, accent some of the plates." },
  { kind: "splashMetro", name: "Splashback, brick tiles", group: "kitchen", size: [180, 1.5, 54], color: "#f3f1ec", accentColor: "#c9c5bc", wallAtCm: 91, noTop: true, finish: { main: "lacquer" }, note: "Goes behind a hob or along the worktop. Set any width, and the tiles stay the same size. Main colour is the tiles, accent the grout." },
  { kind: "splashHerringbone", name: "Splashback, herringbone tiles", group: "kitchen", size: [180, 1.5, 54], color: "#8fa39a", accentColor: "#e6e1d6", wallAtCm: 91, noTop: true, finish: { main: "lacquer" }, note: "Goes behind a hob or along the worktop. Set any width, and the tiles stay the same size. Main colour is the tiles, accent the grout." },
  { kind: "splashSlab", name: "Splashback, one marble slab", group: "kitchen", size: [180, 1.5, 54], color: "#efebe5", accentColor: "#efebe5", wallAtCm: 91, noTop: true, finish: { main: "marble" }, note: "Goes behind a hob or along the worktop, with a slim ledge on top. Pick another finish for steel or plain glass." },
  { kind: "towelRail", name: "Heated towel rail", group: "bathroom", size: [50, 13, 110], color: "#d5d8da", accentColor: "#e6dfd2", wallAtCm: 70, noTop: true, fills: "Show towels", note: "Main colour is the rail, accent the towels." },
  { kind: "toiletRollStand", name: "Toilet roll stand", group: "bathroom", size: [18, 18, 62], color: BLACK, accentColor: BLACK, round: true, noTop: true, note: "Main colour is the stand." },

  { kind: "clothesAirer", name: "Clothes airer", group: "laundry", size: [145, 56, 96], color: "#eceae5", accentColor: "#8fa3b0", noTop: true, fills: "Show washing", note: "Main colour is the frame, accent some of the washing." },
  { kind: "stickVacuum", name: "Cordless vacuum on a stand", group: "laundry", size: [28, 30, 118], color: "#7a5c8a", accentColor: "#c2473d", noTop: true, note: "Main colour is the dust cup and wand, accent the button and brush." },
  { kind: "mopBucket", name: "Mop and bucket", group: "laundry", size: [42, 34, 128], color: "#8fb0b8", accentColor: "#e9e6df", noTop: true, note: "Main colour is the bucket, accent the handle." },
  { kind: "stepladder", name: "Stepladder", group: "laundry", size: [48, 82, 142], color: STEEL, accentColor: BLACK, noTop: true, note: "Main colour is the frame, accent the treads." },

  { kind: "filingCabinet", name: "Filing cabinet, three drawers", group: "office", size: [42, 52, 102], color: SAGE, accentColor: BLACK, note: "Main colour is the cabinet, accent the handles." },

  { kind: "umbrellaStand", name: "Umbrella stand", group: "hallway", size: [28, 28, 88], color: "#3a3836", accentColor: "#7d2f35", round: true, noTop: true, note: "Main colour is the stand, accent an umbrella." },
  { kind: "keyHooks", name: "Key hooks with a shelf", group: "hallway", size: [36, 10, 24], color: OAK, accentColor: BRASS, wallAtCm: 140, noTop: true, fills: "Show keys", note: "Main colour is the shelf, accent the hooks." },
  { kind: "wallClock", name: "Wall clock", group: "hallway", size: [40, 5, 40], color: BLACK, accentColor: "#f7f4ec", wallAtCm: 165, noTop: true, note: "Main colour is the rim and hands, accent the face." },
  { kind: "noticeboard", name: "Noticeboard", group: "hallway", size: [80, 4, 60], color: OAK, accentColor: "#c9a77c", wallAtCm: 125, noTop: true, fills: "Show notes and photos", note: "Main colour is the frame, accent the board." },

  { kind: "christmasTree", name: "Christmas tree", group: "christmas", size: [115, 115, 205], color: "#3f6146", accentColor: "#b23a3f", round: true, noTop: true, fills: "Show baubles and lights", note: "Main colour is the tree, accent the baubles." },
  { kind: "wreath", name: "Christmas wreath", group: "christmas", size: [48, 9, 50], color: "#3f6146", accentColor: "#b23a3f", wallAtCm: 145, noTop: true, note: "Main colour is the leaves, accent the ribbon." },
];

export const HOUSEHOLD_BY_KIND = Object.fromEntries(HOUSEHOLD.map((d) => [d.kind, d])) as Record<HouseholdKind, HouseholdDef>;

export const householdPresets = () =>
  HOUSEHOLD.map((d) => {
    const params: ProceduralParams = { household: d.kind, ...(d.wallAtCm ? { mount: "wall" as const } : {}), ...(d.round ? { shape: "round" as const } : {}) };
    return {
      id: `household-${d.kind}`,
      name: d.name,
      category: "household" as const,
      widthCm: d.size[0],
      depthCm: d.size[1],
      heightCm: d.size[2],
      elevationCm: d.wallAtCm ?? 0,
      color: d.color,
      accentColor: d.accentColor,
      params,
      ...(d.finish ? { finish: d.finish } : {}),
    };
  });

type Piece = Pick<FurniturePlacement, "category" | "params">;

/** What a household piece is; null for everything else. */
export const householdDef = (p: Piece): HouseholdDef | null => (p.category === "household" ? HOUSEHOLD_BY_KIND[p.params.household ?? "consoleTable"] ?? null : null);

/** How a dressing room or household piece behaves in a room; null for everything else. */
export function pieceTraits(p: Piece): { big?: boolean; seatCm?: number; noTop?: boolean; wallAtCm?: number; sitOn?: boolean } | null {
  const house = householdDef(p);
  if (house) return { ...house, sitOn: !!house.seatCm };
  const dressing = dressingDef(p);
  return dressing && { ...dressing, sitOn: dressing.group === "seating" };
}

/* -------------------------------- The Add menu ------------------------------ */

const GROUPS: Array<{ id: HouseholdGroup; label: string; decor?: DecorGroup; also?: readonly string[] }> = [
  { id: "living", label: "Living room" },
  { id: "games", label: "Music and games", decor: "games" },
  { id: "children", label: "Children's room" },
  { id: "fitness", label: "Home gym", also: ["yoga-mat"] },
  { id: "pets", label: "Pets", decor: "pets" },
  { id: "kitchen", label: "Kitchen", decor: "kitchen" },
  { id: "bathroom", label: "Bathroom", decor: "bathroom", also: ["bath-mat"] },
  { id: "laundry", label: "Laundry and cleaning" },
  { id: "office", label: "Home office", decor: "desk" },
  { id: "hallway", label: "Hallway and walls", also: ["rug-runner"] },
  { id: "christmas", label: "Christmas", decor: "christmas" },
];

/** Household pieces and the small things that go with them, by room. */
export function householdGroups<T extends { id: string; category: string; params: ProceduralParams }>(presets: T[]): Array<{ id: HouseholdGroup; label: string; items: T[] }> {
  return GROUPS.map((g) => ({
    id: g.id,
    label: g.label,
    items: [
      ...presets.filter((p) => p.category === "household" && HOUSEHOLD_BY_KIND[p.params.household!]?.group === g.id),
      ...presets.filter((p) => !!g.decor && p.category === "decoration" && !!p.params.decor && DECOR_BY_KIND[p.params.decor].group === g.decor),
      ...(g.also ?? []).flatMap((id) => presets.find((p) => p.id === id) ?? []),
    ],
  })).filter((g) => g.items.length > 0);
}

const NAME_HINTS: Array<[RegExp, HouseholdKind]> = [
  [/wood.?burn|log burner|multi.?fuel stove/i, "woodStove"],
  [/fire ?(place|surround)|mantel ?piece/i, "fireSurround"],
  [/drinks trolley|bar cart/i, "drinksTrolley"],
  [/console table/i, "consoleTable"],
  [/nest of|nesting tables?/i, "nestTables"],
  [/rocking horse/i, "rockingHorse"],
  [/rocking chair/i, "rockingChair"],
  [/bean ?bag/i, "beanbag"],
  [/room divider|folding screen/i, "roomDivider"],
  [/piano/i, "piano"],
  [/guitar/i, "guitar"],
  [/pool table|snooker table/i, "poolTable"],
  [/dart ?board/i, "dartboard"],
  [/changing (table|unit)/i, "changingUnit"],
  [/high ?chair/i, "highChair"],
  [/pram|pushchair|stroller/i, "pram"],
  [/bunk bed/i, "bunkBed"],
  [/toy (storage|box|chest)/i, "toyStorage"],
  [/(kid'?s|child(ren)?'?s) table/i, "kidsTable"],
  [/teepee|tipi|play tent/i, "teepee"],
  [/doll'?s'? ?house/i, "dollsHouse"],
  [/\bcot(bed)?\b/i, "cot"],
  [/treadmill|running machine/i, "treadmill"],
  [/exercise bike|spin bike/i, "exerciseBike"],
  [/dumbbell/i, "dumbbellRack"],
  [/(gym|exercise|yoga) ball/i, "gymBall"],
  [/(dog|pet) bed/i, "dogBed"],
  [/cat (tree|tower)|scratching post/i, "catTree"],
  [/(marble|slab|glass).*splash ?back/i, "splashSlab"],
  [/herringbone.*splash ?back/i, "splashHerringbone"],
  [/splash ?back/i, "splashMetro"],
  [/butcher['’]?s block/i, "butcherBlock"],
  [/waterfall.*island/i, "islandWaterfall"],
  [/farmhouse.*island/i, "islandFarmhouse"],
  [/kitchen island/i, "islandShaker"],
  [/(pan|pot|utensil) (rail|rack)/i, "potRail"],
  [/plate rack/i, "plateRack"],
  [/(kitchen|butcher'?s) trolley/i, "kitchenTrolley"],
  [/wine rack/i, "wineRack"],
  [/towel (rail|radiator)/i, "towelRail"],
  [/toilet roll (stand|holder)/i, "toiletRollStand"],
  [/airer|clothes horse/i, "clothesAirer"],
  [/vacuum|hoover/i, "stickVacuum"],
  [/\bmop\b/i, "mopBucket"],
  [/step ?ladder/i, "stepladder"],
  [/filing cabinet/i, "filingCabinet"],
  [/umbrella stand/i, "umbrellaStand"],
  [/key (hooks?|holder|rack)/i, "keyHooks"],
  [/wall clock/i, "wallClock"],
  [/notice ?board|cork ?board|pin ?board/i, "noticeboard"],
  [/christmas tree/i, "christmasTree"],
  [/wreath/i, "wreath"],
];

/** Best guess at which household piece an imported product is, from its name. */
export const guessHousehold = (name: string): HouseholdKind | undefined => NAME_HINTS.find(([re]) => re.test(name))?.[1];
