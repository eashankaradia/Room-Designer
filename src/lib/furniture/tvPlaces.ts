import type { FurnitureCategory, FurniturePlacement } from "../types";
import { holdsThings } from "../geometry/furniture";
import { fitsShelf, standingIn } from "../geometry/shelves";
import { insideShelves, thingsIn } from "./storage";
import { tvSize } from "./tvSize";

/**
 * Standing a TV somewhere other than a TV unit: on a chair, on the fridge, on a
 * floating unit, or behind a cupboard's doors. In a cupboard it keeps its size if
 * it can, with the shelves of that part taken out when they are in its way
 * (params.noShelves; settleTvShelves puts them back once the TV has gone), and
 * otherwise it becomes the biggest TV that fits.
 */

/** Sizes sold, smallest first. */
export const TV_SIZES = [19, 22, 24, 28, 32, 40, 43, 48, 50, 55, 65, 75, 77, 83, 85, 98];
/** Smaller than this isn't worth calling a TV. */
const LEAST_INCHES = TV_SIZES[0];

const SEATS = new Set<FurnitureCategory>(["diningChair", "barStool", "officeChair"]);
/** Appliances with no top to speak of, or in the worktop. */
const NO_TOP = new Set(["extractor", "kettle", "toaster", "coffeeMachine", "sink", "hob"]);
/** A TV on top of something hung higher than this would be against the ceiling. */
const HIGHEST_UNIT_CM = 150;

/** Would a TV stand on this, though nothing else is offered it: a chair, a fridge, a unit fixed to the wall? */
export function takesTv(o: FurniturePlacement): boolean {
  if (!holdsThings(o)) return false;
  if (SEATS.has(o.category)) return true;
  if (o.category === "appliance") return o.params.mount !== "wall" && !NO_TOP.has(o.params.appliance ?? "");
  return o.category === "cabinet" && o.params.mount === "wall" && o.elevationCm + o.heightCm <= HIGHEST_UNIT_CM;
}

/** The TV standing on its feet, at a screen size (its own when left out). */
export function onItsStand(tv: FurniturePlacement, inches = tv.params.screenInches ?? 55): FurniturePlacement {
  if (tv.params.tvMount !== "wall" && inches === (tv.params.screenInches ?? 55)) return tv;
  return { ...tv, ...tvSize(inches, "stand"), params: { ...tv.params, screenInches: inches, tvMount: "stand", tvArm: false, tvPulled: false } };
}

/** The part of a cupboard a shelf is in: one wardrobe bay, one unit door, or all of a cabinet. */
export const partOf = (o: Pick<FurniturePlacement, "category">, key: string): string => (o.category === "cabinet" ? "all" : key.replace(/(s\d+|floor|top)$/, ""));

const without = (o: FurniturePlacement, part: string): FurniturePlacement => ({ ...o, params: { ...o.params, noShelves: [...(o.params.noShelves ?? []), part] } });

export interface TvFit {
  /** The TV as it goes in: on its stand, smaller if it has to be. */
  tv: FurniturePlacement;
  /** The cupboard, without the shelves that were in the way. */
  cupboard: FurniturePlacement;
  /** It had to be a smaller one. */
  smaller: boolean;
}

/** How a TV goes behind the doors of a cupboard or wardrobe. Null when even a small one won't. */
export function tvInside(tv: FurniturePlacement, t: FurniturePlacement, furniture: FurniturePlacement[]): TvFit | null {
  const spaces = insideShelves(t);
  if (!spaces.length || t.id === tv.id || /fridge/i.test(t.params.builtIn ?? "")) return null;
  const own = tv.params.screenInches ?? 55;
  // shelves with things of theirs on them stay
  const busy = new Set([...Object.keys(JSON.parse(standingIn(t, furniture.filter((f) => f.id !== tv.id)) || "{}")), ...spaces.filter((s) => thingsIn(t, s.key).length > 0).map((s) => s.key)].map((k) => partOf(t, k)));
  const parts = [...new Set(spaces.map((s) => partOf(t, s.key)))].filter((part) => !busy.has(part) && !t.params.noShelves?.includes(part));
  // each cupboard as it is, then with one part's shelves out: the part nearest eye level first
  const floorOf = (part: string) => t.elevationCm + Math.min(...spaces.filter((s) => partOf(t, s.key) === part).map((s) => s.y));
  const ways = [t, ...(t.locked ? [] : parts.sort((a, b) => Math.abs(floorOf(a) - 80) - Math.abs(floorOf(b) - 80)).map((part) => without(t, part)))].map((o) => ({ o, spaces: insideShelves(o) }));
  for (const inches of [own, ...TV_SIZES.filter((n) => n < own && n >= LEAST_INCHES).reverse()]) {
    const it = onItsStand(tv, inches);
    const way = ways.find((w) => w.spaces.some((s) => it.depthCm <= s.z1 - s.z0 + 2 && fitsShelf(it, s)));
    if (way) return { tv: it, cupboard: way.o, smaller: inches < own };
  }
  return null;
}

/** Puts back the shelves that were taken out for a TV that isn't there any more. */
export function settleTvShelves(furniture: FurniturePlacement[]): FurniturePlacement[] {
  if (!furniture.some((o) => o.params.noShelves?.length)) return furniture;
  const tvs = furniture.filter((f) => f.category === "tv");
  return furniture.map((o) => {
    const out = o.params.noShelves;
    if (!out?.length) return o;
    const used = new Set(tvs.flatMap((tv) => Object.keys(JSON.parse(standingIn(o, [tv]) || "{}")).map((k) => partOf(o, k))));
    const keep = out.filter((part) => used.has(part));
    if (keep.length === out.length) return o;
    const { noShelves: _gone, ...params } = o.params;
    void _gone;
    return { ...o, params: keep.length ? { ...params, noShelves: keep } : params };
  });
}
