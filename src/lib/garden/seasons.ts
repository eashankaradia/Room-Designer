import type { FurniturePlacement, GardenKind, PlantView, Season } from "../types";
import { gardenItemOf } from "./items";

/** How plants look through the year, and how big they are as the years go by. */

const KEEPS_LEAVES = new Set<GardenKind>(["camellia", "rhododendron", "photinia", "ceanothus", "shrub", "ivy", "jasmine", "rosemary", "lavender", "heuchera", "blueFescue", "pampasGrass", "featherGrass", "tallGrass", "lemonTree", "bougainvillea"]);
/** When each plant is in flower or carries its fruit; the rest flower in summer. */
const SHOWS: Partial<Record<GardenKind, Season[]>> = {
  cherryBlossom: ["spring"], magnolia: ["spring"], crabApple: ["spring"], hawthorn: ["spring"], laburnum: ["spring"], forsythia: ["spring"], camellia: ["winter", "spring"],
  lilac: ["spring"], rhododendron: ["spring"], ceanothus: ["spring", "summer"], wisteria: ["spring"], tulips: ["spring"], daffodils: ["spring"], bluebells: ["spring"], irises: ["spring", "summer"],
  alliums: ["spring", "summer"], peonies: ["spring", "summer"], photinia: ["spring"], hollyTree: ["autumn", "winter"], rowan: ["autumn"], appleTree: ["summer", "autumn"], pearTree: ["autumn"], plumTree: ["summer", "autumn"],
  figTree: ["summer", "autumn"], cherryTree: ["summer"], espalierApple: ["autumn"], lemonTree: ["winter", "spring", "summer", "autumn"], grapevine: ["autumn"], pumpkins: ["autumn"], blueberry: ["summer"], raspberries: ["summer", "autumn"],
  sedum: ["summer", "autumn"], dahlias: ["summer", "autumn"], coneflowers: ["summer", "autumn"], hydrangea: ["summer", "autumn"], fuchsia: ["summer", "autumn"], roseBush: ["summer", "autumn"], standardRose: ["summer", "autumn"], climbingRose: ["summer"],
  dogwood: ["winter", "spring", "summer", "autumn"], pampasGrass: ["summer", "autumn", "winter"], tallGrass: ["summer", "autumn", "winter"], featherGrass: ["summer", "autumn"], blueFescue: ["summer"],
  flowerPot: ["spring", "summer", "autumn"], potGroup: ["spring", "summer", "autumn"], hangingBasket: ["spring", "summer", "autumn"], windowBox: ["spring", "summer", "autumn"], barrelPlanter: ["spring", "summer", "autumn"],
};
/** Die down to the ground when their time is over. */
const BULBS = new Set<GardenKind>(["tulips", "daffodils", "bluebells"]);
/** Drawn in their flower's colour, because they flower before their leaves come. */
const BLOSSOM = new Set<GardenKind>(["cherryBlossom", "magnolia"]);
/** Second colour is a part that is always there, not a flower. */
const ALWAYS = ["Bark", "Stems", "Canes", "Trunk", "Pot", "Pots", "Tips", "Stalks", "Leaf edges", "Bracket", "Box", "Barrel", "New leaves"];

export interface SeasonLook {
  /** Colour of its leaves, or null when it has none. */
  leaf: (color: string) => string | null;
  /** Its flowers or fruit are out. */
  bloom: boolean;
  /** Blossom's place is taken by leaves of this colour, or nothing. */
  blossomAs?: string | null;
  /** Died down: only a low tuft is left. */
  down?: boolean;
}

const mix = (a: string, b: string, t: number) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
const AUTUMN = ["#c9762c", "#b8502a", "#d1a035", "#a8602f"];

/** How a plant looks in a season, or null for anything that isn't a plant. */
export function seasonLook(p: Pick<FurniturePlacement, "category" | "params">, season: Season): SeasonLook | null {
  const item = gardenItemOf(p);
  if (!item?.heading) return null;
  const { kind, heading } = item;
  const always = ALWAYS.includes(item.parts?.[1] ?? "");
  const shows = SHOWS[kind] ?? ["summer"];
  const bloom = always || shows.includes(season);
  const evergreen = heading === "evergreen" || heading === "topiary" || heading === "exotic" || KEEPS_LEAVES.has(kind);
  const fall = AUTUMN[[...kind].reduce((n, c) => n + c.charCodeAt(0), 0) % AUTUMN.length];
  const leaf = (c: string) => {
    if (season === "summer") return c;
    if (evergreen) return season === "winter" ? mix(c, "#4a5548", 0.18) : c;
    if (season === "spring") return mix(c, "#a9c95a", 0.35);
    return season === "autumn" ? mix(c, fall, 0.72) : null;
  };
  if (BLOSSOM.has(kind)) return { leaf, bloom: true, ...(season === "spring" ? {} : { blossomAs: season === "winter" ? null : season === "autumn" ? fall : "#648a42" }) };
  const soft = heading === "flowers" || (heading === "leaves" && !evergreen) || (heading === "edible" && kind !== "rosemary" && kind !== "grapevine" && kind !== "blueberry" && kind !== "raisedBed" && kind !== "herbPlanter");
  const down = (BULBS.has(kind) && !bloom) || (soft && !evergreen && season === "winter");
  // what has died down keeps a few leaves at the ground
  return { leaf: down ? (c) => mix(c, "#8a7a4c", season === "winter" ? 0.6 : 0.2) : leaf, bloom, ...(down ? { down } : {}) };
}

/** How much a kind of plant still has to grow, by where it is listed. */
const TO_GROW: Record<string, number> = { shade: 1.7, blossom: 1.5, fruitTrees: 1.4, evergreen: 1.6, exotic: 1.35, shrubs: 1.35, climbers: 1.4, topiary: 1.1, leaves: 1.15, flowers: 1.1, edible: 1.1, pots: 1 };
export const GROWTH = { young: "Just planted", grown: "As drawn", mature: "Fully grown" } as const;
export type GrowthStage = keyof typeof GROWTH;

/** How much bigger or smaller than drawn a plant is at a stage of its life. */
export function growthFactor(p: Pick<FurniturePlacement, "category" | "params">, stage: GrowthStage = "grown"): number {
  const heading = gardenItemOf(p)?.heading;
  if (!heading || stage === "grown") return 1;
  const most = TO_GROW[heading] ?? 1;
  return stage === "mature" ? most : Math.max(0.35, 1 - (most - 0.65) * 0.55);
}

/** A plant's own size at a stage, from the size it's usually sold as, for changing the plant itself. */
export function sizeAt(p: Pick<FurniturePlacement, "category" | "params">, stage: GrowthStage) {
  const item = gardenItemOf(p)!;
  const k = growthFactor(p, stage);
  const r = (n: number) => Math.round(n * k);
  return { widthCm: r(item.widthCm), depthCm: item.onWallCm !== undefined ? item.depthCm : r(item.depthCm), heightCm: r(item.heightCm) };
}

/** What the garden's plant view asks of one plant. */
export const seasonFor = (view: PlantView | undefined, season: Season | undefined): Season | undefined => (view?.seasons ? season ?? "summer" : undefined);

/** The mixed planting that comes with a flower bed, through the year. */
export const BED_SEASON: Record<Season, Pick<SeasonLook, "leaf" | "bloom">> = {
  spring: { leaf: (c) => mix(c, "#a9c95a", 0.35), bloom: true },
  summer: { leaf: (c) => c, bloom: true },
  autumn: { leaf: (c) => mix(c, "#a98a45", 0.45), bloom: true },
  winter: { leaf: (c) => mix(c, "#7d7350", 0.6), bloom: false },
};
