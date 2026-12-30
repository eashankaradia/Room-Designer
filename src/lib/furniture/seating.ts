import type { BackCover, Footrest, FurniturePlacement, ProceduralParams, SeatCover, SeatDetail, SeatingKind, SeatLegs, SurfaceFinishId } from "../types";

/**
 * Dining chairs and stools. A design is a shape of back (or none) that takes
 * any legs, seat, covering, arms and stitching that suit it, for a chair or
 * for a stool. The piece's main colour is the seat and back covering, its
 * accent colour the legs and frame. Chairs and stools placed before these
 * designs have no `seating` and keep their plain model.
 *
 * Same local frame as every piece: cm, front facing +Z, Y up from the floor.
 * The 3D shapes are in viewport/furniture/seating.
 */

export type SeatingCategory = "diningChair" | "barStool";
type Piece = Pick<FurniturePlacement, "category" | "params">;

export interface SeatingType {
  label: string;
  for: SeatingCategory[];
  /** Coverings that suit it, the usual one first. One entry: nothing to choose. */
  seat: SeatCover[];
  /** Left out: the back is the shape it is, in the frame's colour, or there is none. */
  back?: BackCover[];
  arms?: boolean;
}

const BOTH: SeatingCategory[] = ["diningChair", "barStool"];
const SEATS: SeatCover[] = ["fabric", "wood", "woven"];

export const SEATING_KINDS: Record<SeatingKind, SeatingType> = {
  panel: { label: "Straight back", for: BOTH, seat: SEATS, back: ["fabric", "wood", "cane"], arms: true },
  curved: { label: "Curved back", for: BOTH, seat: SEATS, back: ["fabric", "wood"], arms: true },
  tall: { label: "Fully padded", for: BOTH, seat: ["fabric"], back: ["fabric"], arms: true },
  wing: { label: "Wingback", for: ["diningChair"], seat: ["fabric"], back: ["fabric"] },
  tub: { label: "Tub", for: BOTH, seat: ["fabric"], back: ["fabric"] },
  shell: { label: "Moulded shell", for: BOTH, seat: ["fabric"], back: ["fabric"] },
  wishbone: { label: "Wishbone", for: ["diningChair"], seat: ["woven", "fabric", "wood"] },
  spindle: { label: "Spindle back", for: BOTH, seat: ["wood", "fabric", "woven"], arms: true },
  ladder: { label: "Ladder back", for: BOTH, seat: ["woven", "fabric", "wood"], arms: true },
  cross: { label: "Cross back", for: BOTH, seat: ["woven", "fabric", "wood"], arms: true },
  cafe: { label: "Metal café", for: BOTH, seat: ["wood", "fabric"] },
  round: { label: "Round, no back", for: ["barStool"], seat: SEATS },
  square: { label: "Square, no back", for: ["barStool"], seat: SEATS },
  saddle: { label: "Saddle seat", for: ["barStool"], seat: ["wood", "fabric"] },
};

export const SEAT_COVERS: Record<SeatCover, string> = { fabric: "Fabric", wood: "Wood", woven: "Woven" };
export const BACK_COVERS: Record<BackCover, string> = { fabric: "Fabric", wood: "Wood", cane: "Cane" };
export const SEAT_LEGS: Record<SeatLegs, string> = {
  tapered: "Tapered wood",
  square: "Square wood",
  turned: "Turned wood",
  slim: "Slim metal",
  hairpin: "Hairpin",
  sled: "Metal sled",
  cantilever: "Cantilever",
  swivel: "Swivel base",
};
export const SEAT_DETAILS: Record<SeatDetail, string> = { plain: "Plain", piped: "Piped edge", buttoned: "Buttoned", channels: "Channels" };
export const FOOTRESTS: Record<Footrest, string> = { bars: "Bars", ring: "Ring", none: "None" };
const METAL_LEGS: ReadonlySet<SeatLegs> = new Set(["slim", "hairpin", "sled", "cantilever", "swivel"]);

/** Usual heights of a stool's seat. */
export const STOOL_HEIGHTS = [
  { value: 45, label: "Table" },
  { value: 65, label: "Worktop" },
  { value: 75, label: "Bar" },
];
/** Lower than this, feet reach the floor. */
export const FOOTREST_FROM = 55;

export const isSeating = (p: Piece) => (p.category === "diningChair" || p.category === "barStool") && !!p.params.seating;
/** Whether there is anything above the seat. True of every chair, and of stools whose design has a back. */
export const hasBack = (p: Piece) => p.category !== "barStool" || !["round", "square", "saddle", undefined].includes(p.params.seating);

/** Height of the top of the seat, where someone sits. A stool with no back is all seat, whatever its height. */
export function seatTop(p: Piece & Pick<FurniturePlacement, "heightCm">): number {
  if (!hasBack(p)) return p.heightCm;
  return Math.max(10, Math.min(p.params.seatHeightCm ?? (p.category === "barStool" ? 65 : 46), p.heightCm - 12));
}

export interface SeatingLook {
  kind: SeatingKind;
  seat: SeatCover;
  back: BackCover | null;
  legs: SeatLegs;
  metalLegs: boolean;
  arms: boolean;
  detail: SeatDetail;
  footrest: Footrest;
  /** Any of it is padded fabric. */
  padded: boolean;
}

/** What a chair or stool looks like, with anything that doesn't suit its design put right. */
export function seatingLook(p: Piece & Pick<FurniturePlacement, "heightCm">): SeatingLook {
  const q = p.params;
  const kind = q.seating ?? (p.category === "barStool" ? "round" : "panel");
  const t = SEATING_KINDS[kind];
  const seat = q.seatCover && t.seat.includes(q.seatCover) ? q.seatCover : t.seat[0];
  const back = t.back ? (q.backCover && t.back.includes(q.backCover) ? q.backCover : t.back[0]) : null;
  const legs = legChoices(p).includes(q.seatLegs ?? "tapered") ? (q.seatLegs ?? "tapered") : "tapered";
  // nothing to fix bars to on a swivel base
  const rest = legs === "swivel" && (q.footrest ?? "bars") === "bars" ? "ring" : (q.footrest ?? "bars");
  const padded = kind !== "shell" && (seat === "fabric" || back === "fabric");
  return {
    kind,
    seat,
    back,
    legs,
    metalLegs: METAL_LEGS.has(legs) || kind === "cafe",
    arms: !!t.arms && !!q.seatArms,
    detail: padded ? (q.seatDetail ?? "plain") : "plain",
    footrest: p.category === "barStool" && seatTop(p) >= FOOTREST_FROM ? rest : "none",
    padded,
  };
}

/** Legs that go with a design: a stool has nothing to lean back on, so it can't be a cantilever. */
export function legChoices(p: Piece): SeatLegs[] {
  const all = Object.keys(SEAT_LEGS) as SeatLegs[];
  return p.category === "barStool" ? all.filter((l) => l !== "cantilever") : all;
}

/** What the two colours are called on this piece. */
export function seatingLabels(p: Piece & Pick<FurniturePlacement, "heightCm">): { main: string; accent: string } {
  const look = seatingLook(p);
  const both = look.back === "fabric";
  const main = look.kind === "shell" ? "Shell" : look.seat === "fabric" ? (both ? "Seat & back fabric" : "Seat fabric") : both ? "Back fabric" : look.seat === "woven" ? "Woven seat" : "Seat";
  return { main, accent: "Legs & frame" };
}

const FABRIC = { color: "#d6cbb8", finish: "linen" as SurfaceFinishId };

/**
 * Change what the seat or back is made of. The main colour is the covering's:
 * when the last fabric goes, a wooden seat starts in the wood of the legs, and
 * when fabric comes back it doesn't start as wood.
 */
export function coverPatch(p: Pick<FurniturePlacement, "category" | "params" | "heightCm" | "color" | "accentColor" | "finish">, to: { seatCover?: SeatCover; backCover?: BackCover }): Partial<FurniturePlacement> {
  const params: ProceduralParams = { ...p.params, ...to };
  const was = seatingLook(p);
  const now = seatingLook({ ...p, params });
  const plainWood = (l: SeatingLook) => l.seat === "wood" && l.back !== "fabric";
  if (plainWood(now) && !plainWood(was)) return { params, color: p.accentColor, finish: { ...p.finish, main: p.finish?.accent, mainPolish: p.finish?.accentPolish } };
  if (!plainWood(now) && plainWood(was)) return { params, color: now.seat === "woven" && !now.padded ? CORD : FABRIC.color, finish: { ...p.finish, main: now.padded ? FABRIC.finish : undefined } };
  return { params };
}

/** A stool raised or lowered: its back goes up and down with the seat. */
export function stoolHeight(p: Piece & Pick<FurniturePlacement, "heightCm">, seatHeightCm: number): Partial<FurniturePlacement> {
  return { heightCm: Math.round((p.heightCm - seatTop(p) + seatHeightCm) * 10) / 10, params: { ...p.params, seatHeightCm } };
}

/* ---------------------------------- Presets --------------------------------- */

const OAK = "#c19a6b";
const WALNUT = "#5d3d29";
const ASH = "#dcc7a6";
const SMOKED = "#4a3527";
const BLACK = "#262422";
const BRASS = "#b8934f";
const CORD = "#d3b98c";

export interface SeatingPreset {
  id: string;
  name: string;
  category: SeatingCategory;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  color: string;
  accentColor: string;
  params: ProceduralParams;
  finish: NonNullable<FurniturePlacement["finish"]>;
}

type Finishes = [main: SurfaceFinishId | undefined, accent: SurfaceFinishId | undefined];

/** Left out of `params`, the seat is this high. */
const make =
  (category: SeatingCategory, seat: number) =>
  (id: string, name: string, [w, d, h]: [number, number, number], color: string, accentColor: string, [main, accent]: Finishes, params: ProceduralParams): SeatingPreset => ({
    id: `${category === "diningChair" ? "chair" : "stool"}-${id}`,
    name,
    category,
    widthCm: w,
    depthCm: d,
    heightCm: h,
    color,
    accentColor,
    params: { seatHeightCm: seat, ...params },
    finish: { ...(main ? { main } : {}), ...(accent ? { accent } : {}) },
  });
const chair = make("diningChair", 47);
const stool = make("barStool", 65);

const SEATING: SeatingPreset[] = [
  chair("fabric-oak", "Fabric chair, oak legs", [47, 56, 86], "#d6cbb8", OAK, ["linen", "oak"], { seating: "panel", seatCover: "fabric", backCover: "fabric", seatLegs: "tapered" }),
  chair("fabric-walnut", "Curved fabric chair, walnut legs", [52, 54, 79], "#7d8a72", WALNUT, ["wool", "walnut"], { seating: "curved", seatCover: "fabric", backCover: "fabric", seatLegs: "tapered" }),
  chair("carver", "Fabric chair with arms", [58, 58, 88], "#8b98a3", OAK, ["linen", "oak"], { seating: "panel", seatCover: "fabric", backCover: "fabric", seatLegs: "square", seatArms: true, seatDetail: "piped" }),
  chair("high-back", "High-back buttoned chair", [48, 62, 104], "#a49a8c", SMOKED, ["linen", "darkOak"], { seating: "tall", seatLegs: "square", seatDetail: "buttoned" }),
  chair("channel", "Velvet channel-back chair", [50, 58, 88], "#3f5a50", BLACK, ["velvet", "blackMetal"], { seating: "tall", seatLegs: "slim", seatDetail: "channels" }),
  chair("wingback", "Wingback dining chair", [62, 66, 106], "#6f7d86", WALNUT, ["wool", "walnut"], { seating: "wing", seatLegs: "turned", seatDetail: "piped" }),
  chair("tub", "Bouclé tub chair", [60, 58, 78], "#ece5d8", OAK, ["boucle", "oak"], { seating: "tub", seatLegs: "tapered" }),
  chair("wishbone", "Wishbone chair, woven seat", [55, 52, 76], CORD, OAK, [undefined, "oak"], { seating: "wishbone", seatCover: "woven", seatLegs: "tapered" }),
  chair("cane", "Cane-back chair, fabric seat", [48, 54, 84], "#e0d6c4", WALNUT, ["linen", "walnut"], { seating: "panel", seatCover: "fabric", backCover: "cane", seatLegs: "tapered" }),
  chair("spindle", "Spindle-back wooden chair", [48, 52, 88], ASH, ASH, ["ash", "ash"], { seating: "spindle", seatCover: "wood", seatLegs: "turned" }),
  chair("ladder", "Ladder-back chair, woven seat", [46, 50, 98], CORD, SMOKED, [undefined, "darkOak"], { seating: "ladder", seatCover: "woven", seatLegs: "turned" }),
  chair("cross", "Cross-back bistro chair", [46, 52, 89], CORD, WALNUT, [undefined, "walnut"], { seating: "cross", seatCover: "woven", seatLegs: "tapered" }),
  chair("ply", "Curved wooden chair, fabric seat", [52, 53, 77], "#c78c5b", OAK, ["wool", "oak"], { seating: "curved", seatCover: "fabric", backCover: "wood", seatLegs: "tapered" }),
  chair("shell", "Moulded shell chair, wooden legs", [48, 54, 82], "#efece6", ASH, [undefined, "ash"], { seating: "shell", seatLegs: "tapered" }),
  chair("cantilever", "Cantilever chair, cane back", [48, 58, 82], "#2f2c29", "#dcdcdc", ["leather", "chrome"], { seating: "panel", seatCover: "fabric", backCover: "cane", seatLegs: "cantilever" }),
  chair("leather", "Leather chair, metal legs", [48, 57, 85], "#8a5a38", BLACK, ["leather", "blackMetal"], { seating: "curved", seatCover: "fabric", backCover: "fabric", seatLegs: "sled" }),
  chair("cafe", "Metal café chair", [45, 50, 85], "#4d5a58", "#4d5a58", [undefined, undefined], { seating: "cafe", seatCover: "wood", seatLegs: "square" }),

  stool("fabric-oak", "Fabric stool, oak legs", [44, 48, 92], "#d6cbb8", OAK, ["linen", "oak"], { seating: "panel", seatCover: "fabric", backCover: "fabric", seatLegs: "tapered" }),
  stool("curved", "Curved-back stool, walnut legs", [48, 48, 88], "#7d8a72", WALNUT, ["wool", "walnut"], { seating: "curved", seatCover: "fabric", backCover: "fabric", seatLegs: "tapered" }),
  stool("tub", "Bouclé tub stool", [50, 50, 90], "#ece5d8", SMOKED, ["boucle", "darkOak"], { seating: "tub", seatLegs: "tapered" }),
  stool("channel", "Velvet channel-back bar stool", [46, 50, 104], "#3f5a50", BRASS, ["velvet", "brass"], { seating: "tall", seatLegs: "slim", seatDetail: "channels", seatHeightCm: 75 }),
  stool("round", "Round padded stool, wooden legs", [40, 40, 65], "#b98a6e", OAK, ["wool", "oak"], { seating: "round", seatCover: "fabric", seatLegs: "tapered", footrest: "ring" }),
  stool("saddle", "Wooden saddle stool", [44, 36, 65], WALNUT, WALNUT, ["walnut", "walnut"], { seating: "saddle", seatCover: "wood", seatLegs: "square" }),
  stool("woven", "Woven-seat stool", [42, 40, 65], CORD, OAK, [undefined, "oak"], { seating: "square", seatCover: "woven", seatLegs: "square" }),
  stool("spindle", "Spindle-back stool", [44, 46, 94], ASH, ASH, ["ash", "ash"], { seating: "spindle", seatCover: "wood", seatLegs: "turned" }),
  stool("cross", "Cross-back bar stool", [44, 48, 108], CORD, SMOKED, [undefined, "darkOak"], { seating: "cross", seatCover: "woven", seatLegs: "tapered", seatHeightCm: 75 }),
  stool("swivel", "Swivel bar stool with back", [46, 48, 98], "#8a5a38", BLACK, ["leather", "blackMetal"], { seating: "curved", seatCover: "fabric", backCover: "fabric", seatLegs: "swivel", footrest: "ring", seatHeightCm: 75 }),
  stool("cafe", "Metal café stool", [42, 42, 65], "#4d5a58", "#4d5a58", [undefined, undefined], { seating: "square", seatCover: "wood", seatLegs: "slim" }),
  stool("low", "Low wooden stool", [36, 36, 45], OAK, OAK, ["oak", "oak"], { seating: "round", seatCover: "wood", seatLegs: "tapered" }),
  stool("low-fabric", "Low padded stool", [42, 42, 45], "#c9a9a0", OAK, ["boucle", "oak"], { seating: "round", seatCover: "fabric", seatLegs: "tapered" }),
].map((p) => (p.category === "barStool" && !hasBack(p) ? { ...p, params: { ...p.params, seatHeightCm: p.heightCm } } : p));

export const seatingPresets = (category: SeatingCategory) => SEATING.filter((p) => p.category === category);

/** What a changed piece is called, when it still had the name it came with: its old one may name legs or fabric it no longer has. */
const plainName = (category: FurniturePlacement["category"], kind: SeatingKind) => `${SEATING_KINDS[kind].label.split(",")[0]} ${category === "barStool" ? "stool" : "chair"}`;

/** Switch to another design, keeping its legs, colours and the height of its seat where it has them already. */
export function seatingPatch(p: FurniturePlacement, kind: SeatingKind): Partial<FurniturePlacement> {
  const to = SEATING.find((x) => x.category === p.category && x.params.seating === kind) ?? SEATING.find((x) => x.category === p.category)!;
  const styled = isSeating(p);
  const seat = seatTop(p);
  const back = hasBack({ category: p.category, params: { seating: kind } }) ? to.heightCm - seatTop(to) : 0;
  const stock = SEATING.some((x) => x.name === p.name) || ["Dining chair", "Bar stool"].includes(p.name) || (!!p.params.seating && p.name === plainName(p.category, p.params.seating));
  const base = {
    widthCm: to.widthCm,
    depthCm: to.depthCm,
    heightCm: Math.round((seat + back) * 10) / 10,
    ...(stock ? { name: !styled && to.params.seating === kind ? to.name : plainName(p.category, kind) } : {}),
  };
  if (!styled) return { ...base, params: { ...to.params, seating: kind, seatHeightCm: seat }, color: to.color, accentColor: to.accentColor, finish: { ...to.finish } };
  const params: ProceduralParams = { ...p.params, seating: kind, seatHeightCm: seat };
  const was = seatingLook(p);
  const now = seatingLook({ ...p, params });
  // from bare wood or woven to something padded (or back again), its usual covering suits better than the colour it had
  const recolour = was.padded !== now.padded || (was.kind === "shell") !== (now.kind === "shell") || was.seat !== now.seat;
  const bare = now.seat === "wood" && !now.padded;
  return { ...base, params, ...(recolour ? { color: bare ? p.accentColor : to.color, finish: { ...p.finish, main: bare ? p.finish?.accent : to.finish.main } } : {}) };
}
