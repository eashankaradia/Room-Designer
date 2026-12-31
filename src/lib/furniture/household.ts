import type { FurniturePlacement, HouseholdKind, ProceduralParams } from "../types";
import type { DecorGroup } from "./decor";
import { DECOR_BY_KIND } from "./decor";
import { dressingDef } from "./dressing";
import { garageTraits } from "./garage";
import { clockPresets } from "./clocks";
import { HOME_SYSTEMS } from "./homeSystems";

/**
 * Things for every room of the house (category "household", params.household):
 * a stove, a piano, a cot, a treadmill, a clothes airer, a Christmas tree.
 * The small things that go with them (a stand mixer, a fish tank) are home
 * items: see decor.ts. Models: viewport/furniture/household. Same local frame
 * as every piece: cm, front facing +Z, Y up from the base.
 */

export type HouseholdGroup = "living" | "games" | "children" | "fitness" | "pets" | "kitchen" | "bathroom" | "laundry" | "office" | "hallway" | "garage" | "clocks" | "christmas" | "designer" | "electrics" | "heating" | "air" | "smart" | "loft" | "power";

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
  /** Fixed to the ceiling, its top against it. */
  onCeiling?: boolean;
  /** Reaches from the floor to the ceiling, whatever the room's height. */
  toCeiling?: boolean;
  /** So small and flat on its wall or ceiling that doors, radiators and furniture go past or in front of it. */
  fitting?: boolean;
  /** Offered in gardens as well, for the outside of the house. */
  outdoors?: boolean;
  round?: boolean;
  /** Big enough to need walking space in front of it. */
  big?: boolean;
  /** Drawn with things on or in it, which can be turned off: the words for the switch. */
  fills?: string;
  /** Height of the seat, for something people sit on. */
  seatCm?: number;
  /** Where people sit on it, when that isn't one person in the middle: across and back to front as shares of its size, and how far each is turned. */
  seats?: Array<[x: number, z: number, turnDeg: number]>;
  /** Turns on its base: see swivel.ts. */
  swivel?: boolean;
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
  { kind: "rowingMachine", name: "Rowing machine", group: "fitness", size: [61, 244, 110], color: "#2f3133", accentColor: "#3a3d40", big: true, noTop: true, note: "The screen end is the back. Leave about 60 cm behind the seat. Main colour is the machine, accent the seat and straps." },
  { kind: "crossTrainer", name: "Cross trainer", group: "fitness", size: [65, 165, 165], color: "#2f3133", accentColor: STEEL, big: true, noTop: true, note: "The screen end is the back. You stand about 30 cm off the floor on it, so check the ceiling. Main colour is the machine, accent the trim." },
  { kind: "airBike", name: "Air bike with moving arms", group: "fitness", size: [60, 130, 130], color: "#2f3133", accentColor: "#c2473d", noTop: true, note: "The screen end is the back. Main colour is the frame, accent the rim of the fan." },
  { kind: "walkingPad", name: "Walking pad", group: "fitness", size: [58, 145, 13], color: "#3a3c3e", accentColor: STEEL, noTop: true, note: "Flat enough to go under a standing desk or slide under a bed. Main colour is the machine, accent the side rails." },
  { kind: "miniTrampoline", name: "Mini trampoline with a handle", group: "fitness", size: [102, 102, 118], color: "#2f3133", accentColor: "#5f7f8f", round: true, noTop: true, note: "Accent colour is the padded edge." },
  { kind: "powerRack", name: "Power rack with barbell", group: "fitness", size: [220, 150, 215], color: "#2f3133", accentColor: "#b23a34", big: true, noTop: true, fills: "Show weights on the bar and pegs", note: "The width is the bar's. Leave about 60 cm at each end to change the weights. Main colour is the frame, accent the hooks and safety bars." },
  { kind: "weightBench", name: "Weights bench, adjustable", group: "fitness", size: [60, 130, 112], color: "#2f3133", accentColor: "#26282a", finish: { accent: "leather" }, noTop: true, seatCm: 46, seats: [[0, 0.2, 0]], note: "Shown with its back raised. Main colour is the frame, accent the padding." },
  { kind: "benchPress", name: "Bench press with barbell", group: "fitness", size: [200, 140, 125], color: "#2f3133", accentColor: "#26282a", finish: { accent: "leather" }, big: true, noTop: true, fills: "Show weights on the bar", note: "The width is the bar's. Leave about 60 cm at each end to change the weights. Main colour is the frame, accent the padding." },
  { kind: "cableMachine", name: "Cable machine", group: "fitness", size: [165, 90, 212], color: "#2f3133", accentColor: "#b23a34", big: true, noTop: true, note: "Two weight stacks, with handles that slide up and down. Leave about 150 cm in front. Main colour is the frame, accent the sliders." },
  { kind: "multiGym", name: "Multi-gym", group: "fitness", size: [110, 175, 208], color: "#e4e3df", accentColor: "#26282a", finish: { accent: "leather" }, big: true, noTop: true, note: "Pull-down bar, chest press and leg rollers in one. Main colour is the frame, accent the padding." },
  { kind: "pullUpTower", name: "Pull-up and dip tower", group: "fitness", size: [105, 108, 220], color: "#2f3133", accentColor: "#26282a", finish: { accent: "leather" }, big: true, noTop: true, note: "Main colour is the frame, accent the padding." },
  { kind: "barbell", name: "Barbell with weights", group: "fitness", size: [220, 45, 45], color: "#2f3234", accentColor: "#a8332f", noTop: true, note: "Main colour is most of the weights, accent the middle ones." },
  { kind: "plateTree", name: "Weight plates on a stand", group: "fitness", size: [66, 58, 108], color: "#2f3133", accentColor: "#2f3133", noTop: true, fills: "Show weights", note: "Main colour is the stand." },
  { kind: "kettlebells", name: "Kettlebells on a rack", group: "fitness", size: [100, 48, 72], color: "#2f3133", accentColor: "#b9bcbe", noTop: true, note: "Main colour is the rack, accent the handles." },
  { kind: "adjustableDumbbells", name: "Adjustable dumbbells on a stand", group: "fitness", size: [66, 50, 82], color: "#2f3133", accentColor: "#b23a34", noTop: true, note: "One pair in place of a whole rack. Main colour is the stand, accent the dials." },
  { kind: "medicineBalls", name: "Medicine balls on a stand", group: "fitness", size: [42, 42, 150], color: "#2f3133", accentColor: "#5f7f8f", noTop: true, note: "Main colour is the stand, accent some of the balls." },
  { kind: "reformer", name: "Pilates reformer", group: "fitness", size: [68, 240, 62], color: OAK, accentColor: "#e4dfd5", finish: { main: "oak", accent: "leather" }, big: true, noTop: true, note: "Leave about 60 cm down one side to get on. Main colour is the frame, accent the padding." },
  { kind: "plyoBox", name: "Jump box", group: "fitness", size: [51, 61, 76], color: "#cfa877", accentColor: "#a87f50", finish: { main: "oak" }, note: "Turn it over for a lower jump by swapping its sizes. Main colour is the wood, accent the corner joints." },
  { kind: "aerobicStep", name: "Exercise step", group: "fitness", size: [100, 40, 15], color: "#4a4e51", accentColor: "#5f9aa8", noTop: true, note: "Main colour is the step, accent the risers." },
  { kind: "foamRollers", name: "Foam rollers and yoga blocks", group: "fitness", size: [70, 42, 28], color: "#5f7f8f", accentColor: "#b98ab0", noTop: true, note: "Main and accent colours are the rollers and blocks." },
  { kind: "wallBars", name: "Wall bars", group: "fitness", size: [90, 20, 222], color: OAK, accentColor: "#c9a679", finish: { main: "oak", accent: "oak" }, wallAtCm: 8, noTop: true, note: "For stretching and hanging. Main colour is the uprights, accent the bars." },
  { kind: "pullUpBar", name: "Pull-up bar on the wall", group: "fitness", size: [110, 60, 36], color: "#2f3133", accentColor: "#26282a", wallAtCm: 192, noTop: true, note: "Needs a solid wall. Main colour is the brackets, accent the grips." },
  { kind: "resistanceBands", name: "Resistance bands on wall hooks", group: "fitness", size: [66, 10, 105], color: OAK, accentColor: "#b98ab0", finish: { main: "oak" }, wallAtCm: 75, noTop: true, fills: "Show bands and a skipping rope", note: "Main colour is the rail, accent some of the bands." },
  { kind: "wallPunchBag", name: "Punch bag on a wall bracket", group: "fitness", size: [60, 80, 165], color: "#26282a", accentColor: "#2f3133", finish: { main: "leather" }, wallAtCm: 60, noTop: true, note: "Needs a solid wall, and about 100 cm clear in front and to the sides. Main colour is the bag, accent the bracket." },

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
  { kind: "wallClock", name: "Wall clock", group: "clocks", size: [40, 5, 40], color: BLACK, accentColor: "#f7f4ec", wallAtCm: 165, noTop: true, note: "Main colour is the rim and hands, accent the face." },
  { kind: "noticeboard", name: "Noticeboard", group: "hallway", size: [80, 4, 60], color: OAK, accentColor: "#c9a77c", wallAtCm: 125, noTop: true, fills: "Show notes and photos", note: "Main colour is the frame, accent the board." },

  { kind: "bicycle", name: "Bicycle on its stand", group: "garage", size: [172, 58, 104], color: "#2f6f8f", accentColor: BLACK, noTop: true, note: "Main colour is the frame, accent the saddle and grips." },
  { kind: "kidsBike", name: "Child's bicycle", group: "garage", size: [112, 46, 74], color: "#d9574a", accentColor: "#f1efea", noTop: true, note: "Main colour is the frame, accent the saddle and grips." },
  { kind: "scooter", name: "Scooter", group: "garage", size: [84, 40, 88], color: "#3f8f86", accentColor: BLACK, noTop: true, note: "Main colour is the deck, accent the grips." },
  { kind: "lawnmower", name: "Lawnmower", group: "garage", size: [50, 140, 102], color: "#c0392b", accentColor: BLACK, noTop: true, note: "Main colour is the body, accent the grass box." },
  { kind: "wheelbarrow", name: "Wheelbarrow", group: "garage", size: [66, 145, 64], color: "#3f6b4c", accentColor: STEEL, noTop: true, note: "Main colour is the tray, accent the frame." },
  { kind: "extensionLadder", name: "Ladder leaning on the wall", group: "garage", size: [44, 62, 230], color: "#c7cacc", accentColor: BLACK, noTop: true, note: "Stand its back against a wall. Main colour is the ladder, accent the feet." },
  { kind: "trestles", name: "Trestles with a board", group: "garage", size: [180, 62, 80], color: OAK, accentColor: "#d9a02b", big: true, note: "Main colour is the board, accent the trestles." },
  { kind: "tableSaw", name: "Table saw", group: "garage", size: [76, 72, 96], color: "#33526e", accentColor: "#d9742b", big: true, noTop: true, note: "Leave room in front and behind to feed wood through. Main colour is the saw, accent the guard and dial." },
  { kind: "pillarDrill", name: "Pillar drill", group: "garage", size: [36, 60, 160], color: "#3f6b4c", accentColor: STEEL, noTop: true, note: "Main colour is the drill, accent the handles." },
  { kind: "airCompressor", name: "Air compressor", group: "garage", size: [66, 32, 62], color: "#c0392b", accentColor: BLACK, noTop: true, note: "Main colour is the tank, accent the motor." },
  { kind: "generator", name: "Generator", group: "garage", size: [58, 44, 46], color: "#d9a02b", accentColor: BLACK, noTop: true, note: "Main colour is the tank, accent the frame. Never run one indoors." },
  { kind: "shopVac", name: "Workshop vacuum", group: "garage", size: [42, 40, 62], color: "#2d2f31", accentColor: "#d9a02b", noTop: true, note: "Main colour is the head, accent the drum." },
  { kind: "pressureWasher", name: "Pressure washer", group: "garage", size: [38, 40, 88], color: "#e0b02c", accentColor: BLACK, noTop: true, note: "Main colour is the body, accent the hose and lance." },
  { kind: "sackTruck", name: "Sack truck", group: "garage", size: [50, 46, 116], color: "#c0392b", accentColor: BLACK, noTop: true, note: "Main colour is the frame, accent the grips." },
  { kind: "tyreStack", name: "Four tyres in a pile", group: "garage", size: [64, 64, 88], color: "#232425", accentColor: STEEL, round: true, note: "Main colour is the tyres, accent the wheels." },
  { kind: "trolleyJack", name: "Trolley jack", group: "garage", size: [34, 118, 88], color: "#c0392b", accentColor: STEEL, noTop: true, note: "Main colour is the jack, accent the handle." },
  { kind: "carRamps", name: "Pair of car ramps", group: "garage", size: [84, 92, 24], color: "#2d2f31", accentColor: "#d9a02b", noTop: true, note: "Main colour is the ramps, accent the edges." },
  { kind: "chestFreezer", name: "Chest freezer", group: "garage", size: [95, 60, 85], color: WHITE, accentColor: STEEL, big: true, note: "Main colour is the freezer, accent the handle." },
  { kind: "recyclingBoxes", name: "Recycling boxes in a stack", group: "garage", size: [46, 38, 98], color: "#3f6f9c", accentColor: "#4b8a57", note: "Main colour is some boxes, accent the others." },
  { kind: "campingGear", name: "Camping gear", group: "garage", size: [96, 52, 56], color: "#4b6652", accentColor: "#d9742b", noTop: true, note: "Tent, sleeping bags and a cool box. Main colour is the tent, accent the cool box." },
  { kind: "golfBag", name: "Golf bag", group: "garage", size: [36, 42, 122], color: "#24384f", accentColor: "#f1efea", noTop: true, note: "Main colour is the bag, accent its trim." },
  { kind: "surfboard", name: "Surfboard leaning on the wall", group: "garage", size: [54, 34, 205], color: "#f0e9d8", accentColor: "#3f8f9c", noTop: true, note: "Stand its back against a wall. Main colour is the board, accent its stripes." },
  { kind: "skis", name: "Skis and poles", group: "garage", size: [40, 26, 172], color: "#c0392b", accentColor: "#26282a", noTop: true, note: "Stand its back against a wall. Main colour is the skis, accent the poles." },
  { kind: "roofBox", name: "Car roof box", group: "garage", size: [200, 80, 42], color: "#26282a", accentColor: STEEL, note: "Main colour is the box, accent the trim." },
  { kind: "punchBag", name: "Punch bag on a stand", group: "garage", size: [80, 110, 205], color: "#8c2b26", accentColor: BLACK, noTop: true, note: "Main colour is the bag, accent the stand." },
  { kind: "tableTennis", name: "Table tennis table", group: "garage", size: [274, 153, 91], color: "#2b5f7f", accentColor: BLACK, big: true, noTop: true, note: "Leave about 200 cm at each end and 100 cm at the sides. Main colour is the top, accent the legs and net." },
  { kind: "hoseReel", name: "Hose reel on the wall", group: "garage", size: [46, 28, 44], color: "#4b6652", accentColor: "#5f9e4a", wallAtCm: 80, noTop: true, note: "Main colour is the reel, accent the hose." },
  { kind: "fireExtinguisher", name: "Fire extinguisher on the wall", group: "garage", size: [18, 19, 50], color: "#c0231d", accentColor: BLACK, wallAtCm: 85, noTop: true, note: "Main colour is the cylinder, accent the handle and hose." },
  { kind: "boiler", name: "Boiler", group: "garage", size: [42, 33, 100], color: "#f3f2ee", accentColor: "#b87b4b", wallAtCm: 120, noTop: true, note: "Main colour is the casing, accent the pipes." },
  { kind: "fuseBox", name: "Fuse box", group: "garage", size: [38, 11, 26], color: "#f3f2ee", accentColor: BLACK, wallAtCm: 160, noTop: true, note: "Main colour is the case, accent the switches." },

  { kind: "christmasTree", name: "Christmas tree", group: "christmas", size: [115, 115, 205], color: "#3f6146", accentColor: "#b23a3f", round: true, noTop: true, fills: "Show baubles and lights", note: "Main colour is the tree, accent the baubles." },
  { kind: "wreath", name: "Christmas wreath", group: "christmas", size: [48, 9, 50], color: "#3f6146", accentColor: "#b23a3f", wallAtCm: 145, noTop: true, note: "Main colour is the leaves, accent the ribbon." },

  { kind: "swivelTub", name: "Swivel tub armchair", group: "designer", size: [80, 80, 76], color: "#e6ded0", accentColor: BRASS, finish: { main: "boucle" }, swivel: true, seatCm: 43, note: "Turns on its base: drag the ring round it. Main colour is the fabric, accent the base." },
  { kind: "swivelWing", name: "High-back swivel armchair", group: "designer", size: [80, 84, 108], color: "#5f6f5c", accentColor: "#2d2a27", finish: { main: "velvet" }, swivel: true, seatCm: 44, note: "Turns on its base: drag the ring round it. Main colour is the fabric, accent the base." },
  { kind: "swivelCocoon", name: "Cocoon swivel armchair", group: "designer", size: [90, 82, 118], color: "#b5583a", accentColor: "#f1eee8", finish: { main: "wool", accent: "lacquer" }, swivel: true, seatCm: 43, note: "Turns on its base: drag the ring round it. Main colour is the inside, accent the shell." },
  { kind: "loungeChair", name: "Leather lounge armchair, swivel", group: "designer", size: [84, 88, 88], color: "#2b2724", accentColor: "#6b4630", finish: { main: "leather", accent: "walnut" }, swivel: true, seatCm: 40, note: "Turns on its base: drag the ring round it. Main colour is the leather, accent the wooden shells." },
  { kind: "loungeStool", name: "Leather lounge footstool", group: "designer", size: [64, 54, 42], color: "#2b2724", accentColor: "#6b4630", finish: { main: "leather", accent: "walnut" }, swivel: true, seatCm: 42, note: "Goes with the leather lounge armchair. Main colour is the leather, accent the wooden shell." },
  { kind: "steelChair", name: "Leather and steel armchair", group: "designer", size: [78, 74, 76], color: "#8a5a36", accentColor: "#dcdcdc", finish: { main: "leather", accent: "chrome" }, seatCm: 42, note: "Main colour is the leather, accent the steel tube." },
  { kind: "curvedSofa", name: "Curved sofa", group: "designer", size: [240, 118, 74], color: "#e6ded0", accentColor: "#c08a5a", finish: { main: "boucle" }, big: true, seatCm: 42, seats: [[-0.28, 0.06, 20], [0, -0.06, 0], [0.28, 0.06, -20]], note: "Looks best away from the walls. Main colour is the fabric, accent the cushions." },
  { kind: "daybed", name: "Daybed with bolster", group: "designer", size: [200, 86, 60], color: "#a8683f", accentColor: OAK, finish: { main: "leather", accent: "oak" }, big: true, seatCm: 42, seats: [[-0.2, 0.05, 0], [0.2, 0.05, 0]], note: "Main colour is the cushions, accent the frame." },
  { kind: "pebbleTables", name: "Pebble coffee tables", group: "designer", size: [130, 84, 40], color: "#d8c8b0", accentColor: "#6b4630", finish: { main: "travertine", accent: "walnut" }, note: "Two tables, one tucked under the other. Main colour is the big one, accent the small one." },
  { kind: "sculptedTable", name: "Sculpted glass coffee table", group: "designer", size: [126, 90, 40], color: "#5d3d29", accentColor: "#5d3d29", finish: { main: "walnut", accent: "walnut" }, note: "A thick glass top on two curved pieces of wood, one in each colour." },
  { kind: "archConsole", name: "Arched console table", group: "designer", size: [130, 36, 80], color: "#d8c8b0", accentColor: "#d8c8b0", finish: { main: "travertine", accent: "travertine" }, note: "Main colour is the arches, accent the top." },
  { kind: "stackedTable", name: "Stacked disc side table", group: "designer", size: [42, 42, 50], color: "#efece6", accentColor: "#2d2a27", finish: { main: "marble" }, round: true, note: "Discs in the two colours by turns." },
  { kind: "ribbonTable", name: "Sculptural dining table (8 seats)", group: "designer", size: [230, 108, 75], color: "#efece6", accentColor: "#efece6", finish: { main: "marble", accent: "marble" }, round: true, big: true, note: "Main colour is the top, accent the two curved bases." },
  ...HOME_SYSTEMS,
];

export const HOUSEHOLD_BY_KIND = Object.fromEntries(HOUSEHOLD.map((d) => [d.kind, d])) as Record<HouseholdKind, HouseholdDef>;

export const householdPresets = () =>
  HOUSEHOLD.flatMap((d) => {
    const params: ProceduralParams = { household: d.kind, ...(d.wallAtCm ? { mount: "wall" as const } : {}), ...(d.onCeiling ? { hanging: true } : {}), ...(d.round ? { shape: "round" as const } : {}) };
    const preset = {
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
    return d.kind === "wallClock" ? [preset, ...clockPresets()] : [preset];
  });

type Piece = Pick<FurniturePlacement, "category" | "params">;

/** What a household piece is; null for everything else. */
export const householdDef = (p: Piece): HouseholdDef | null => (p.category === "household" ? HOUSEHOLD_BY_KIND[p.params.household ?? "consoleTable"] ?? null : null);

/** How a dressing room, garage or household piece behaves in a room; null for everything else. */
export function pieceTraits(p: Piece): { big?: boolean; seatCm?: number; seats?: HouseholdDef["seats"]; noTop?: boolean; wallAtCm?: number; sitOn?: boolean; topShare?: number; fitting?: boolean } | null {
  const house = householdDef(p);
  if (house) return { ...house, sitOn: !!house.seatCm };
  const garage = garageTraits(p);
  if (garage) return garage;
  const dressing = dressingDef(p);
  return dressing && { ...dressing, sitOn: dressing.group === "seating" };
}

/* -------------------------------- The Add menu ------------------------------ */

const GROUPS: Array<{ id: HouseholdGroup; label: string; decor?: DecorGroup; also?: readonly string[] }> = [
  { id: "living", label: "Living room" },
  { id: "games", label: "Music and games", decor: "games" },
  { id: "children", label: "Children's room" },
  { id: "fitness", label: "Home gym", also: ["gym-floor", "yoga-mat"] },
  { id: "pets", label: "Pets", decor: "pets" },
  { id: "kitchen", label: "Kitchen", decor: "kitchen" },
  { id: "bathroom", label: "Bathroom", decor: "bathroom", also: ["bath-mat"] },
  { id: "laundry", label: "Laundry and cleaning" },
  { id: "office", label: "Home office", decor: "desk" },
  { id: "clocks", label: "Wall clocks" },
  { id: "designer", label: "Designer pieces" },
  { id: "hallway", label: "Hallway and walls", also: ["rug-runner"] },
  { id: "garage", label: "Garage", decor: "garage" },
  { id: "electrics", label: "Switches and plugs" },
  { id: "heating", label: "Heating and hot water" },
  { id: "air", label: "Fans, air and water" },
  { id: "smart", label: "Smart home and alarms", decor: "smart" },
  { id: "loft", label: "Loft hatches" },
  { id: "power", label: "Power and outside the house" },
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
  [/dimmer/i, "dimmerSwitch"],
  [/toggle (light )?switch/i, "toggleSwitch"],
  [/(smart|touch) (light |wall )?switch/i, "smartSwitch"],
  [/light pull|pull cord/i, "pullCord"],
  [/(cooker|oven) switch/i, "cookerSwitch"],
  [/(2|two|double)[ -]?(gang)?.*(light|rocker) switch|(light|rocker) switch.*(2|two|double)[ -]?gang/i, "lightSwitchDouble"],
  [/light switch/i, "lightSwitch"],
  [/smart plug/i, "smartPlug"],
  [/shaver socket/i, "shaverSocket"],
  [/(outdoor|weatherproof) (plug |double |twin )?socket/i, "outdoorSocket"],
  [/usb (plug |wall |double )?socket|socket.*usb/i, "plugSocketUsb"],
  [/(1|one|single)[ -]?(gang)?.*(plug|wall|switched) socket/i, "plugSocket"],
  [/(plug|wall|switched) socket/i, "plugSocketDouble"],
  [/thermostat/i, "thermostat"],
  [/(heating|central heating) (timer|programmer)/i, "heatingTimer"],
  [/(hot water|unvented|immersion) (cylinder|tank)/i, "waterCylinder"],
  [/(over|under).?sink water heater|instant(aneous)? water heater/i, "instantHeater"],
  [/water heater/i, "waterHeater"],
  [/panel heater|convector heater/i, "panelHeater"],
  [/storage heater/i, "storageHeater"],
  [/cold water tank/i, "loftTank"],
  [/water softener/i, "waterSoftener"],
  [/portable air ?con/i, "portableAirCon"],
  [/air ?con(ditioner|ditioning)/i, "airCon"],
  [/ceiling fan/i, "ceilingFan"],
  [/extractor fan/i, "extractorFan"],
  [/dehumidifier/i, "dehumidifier"],
  [/water (cooler|dispenser)/i, "waterCooler"],
  [/video (intercom|entry)/i, "videoIntercom"],
  [/door ?(bell )?chime/i, "doorChime"],
  [/smoke (alarm|detector)|heat alarm/i, "smokeAlarm"],
  [/carbon monoxide|\bco (alarm|detector)/i, "coAlarm"],
  [/alarm (keypad|panel)/i, "alarmPanel"],
  [/motion sensor|\bpir\b/i, "motionSensor"],
  [/dome camera/i, "domeCamera"],
  [/loft ladder/i, "loftLadder"],
  [/loft (hatch|access|door)/i, "loftHatch"],
  [/\bev charger|car charger|charging point/i, "wallCharger"],
  [/home battery|powerwall/i, "homeBattery"],
  [/meter box/i, "meterBox"],
  [/(outdoor|garden|outside) tap/i, "outdoorTap"],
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
  [/row(ing|er)? machine|\brower\b/i, "rowingMachine"],
  [/cross ?trainer|elliptical/i, "crossTrainer"],
  [/(air|assault|fan) bike/i, "airBike"],
  [/walking pad|under.?desk treadmill/i, "walkingPad"],
  [/(mini|fitness) trampoline|rebounder/i, "miniTrampoline"],
  [/(power|squat) (rack|cage)|half rack/i, "powerRack"],
  [/bench press/i, "benchPress"],
  [/(weights?|workout|gym|incline) bench/i, "weightBench"],
  [/cable (machine|crossover)|functional trainer/i, "cableMachine"],
  [/multi.?gym|home gym/i, "multiGym"],
  [/power tower|(pull.?up|dip) (tower|station)/i, "pullUpTower"],
  [/pull.?up bar/i, "pullUpBar"],
  [/(plate|weight) (tree|rack|stand)/i, "plateTree"],
  [/barbell/i, "barbell"],
  [/kettle ?bell/i, "kettlebells"],
  [/adjustable dumbbell/i, "adjustableDumbbells"],
  [/medicine ball|slam ball/i, "medicineBalls"],
  [/reformer/i, "reformer"],
  [/(plyo|jump)(metric)? box/i, "plyoBox"],
  [/(aerobic|exercise) step/i, "aerobicStep"],
  [/foam roller|yoga block/i, "foamRollers"],
  [/wall bars|swedish ladder/i, "wallBars"],
  [/resistance band/i, "resistanceBands"],
  [/punch ?bag.*(wall|bracket)|wall.*punch ?bag/i, "wallPunchBag"],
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
  [/(wet and dry|workshop|shop) vac/i, "shopVac"],
  [/vacuum|hoover/i, "stickVacuum"],
  [/\bmop\b/i, "mopBucket"],
  [/step ?ladder/i, "stepladder"],
  [/filing cabinet/i, "filingCabinet"],
  [/umbrella stand/i, "umbrellaStand"],
  [/key (hooks?|holder|rack)/i, "keyHooks"],
  [/wall clock/i, "wallClock"],
  [/swivel (tub |lounge |accent |barrel )?(arm)?chair/i, "swivelTub"],
  [/curved sofa/i, "curvedSofa"],
  [/day ?bed/i, "daybed"],
  [/notice ?board|cork ?board|pin ?board/i, "noticeboard"],
  [/(kid'?s|child(ren)?'?s) (bike|bicycle)|balance bike/i, "kidsBike"],
  [/\bscooter\b/i, "scooter"],
  [/(bike|bicycle)\b/i, "bicycle"],
  [/\bladder\b/i, "extensionLadder"],
  [/lawn ?mower/i, "lawnmower"],
  [/wheelbarrow/i, "wheelbarrow"],
  [/pressure washer|jet wash/i, "pressureWasher"],
  [/air compressor/i, "airCompressor"],
  [/table saw|mitre saw/i, "tableSaw"],
  [/pillar drill|bench drill/i, "pillarDrill"],
  [/trestles?|saw ?horses?/i, "trestles"],
  [/generator/i, "generator"],
  [/sack truck|hand truck/i, "sackTruck"],
  [/tyres?\b/i, "tyreStack"],
  [/(trolley|car) jack/i, "trolleyJack"],
  [/car ramps?/i, "carRamps"],
  [/chest freezer/i, "chestFreezer"],
  [/golf (bag|clubs)/i, "golfBag"],
  [/surf ?board|paddle ?board/i, "surfboard"],
  [/\bskis\b/i, "skis"],
  [/roof box/i, "roofBox"],
  [/punch ?bag/i, "punchBag"],
  [/table tennis|ping pong/i, "tableTennis"],
  [/hose reel/i, "hoseReel"],
  [/fire extinguisher/i, "fireExtinguisher"],
  [/\bboiler\b/i, "boiler"],
  [/christmas tree/i, "christmasTree"],
  [/wreath/i, "wreath"],
];

/** Best guess at which household piece an imported product is, from its name. */
export const guessHousehold = (name: string): HouseholdKind | undefined => NAME_HINTS.find(([re]) => re.test(name))?.[1];
