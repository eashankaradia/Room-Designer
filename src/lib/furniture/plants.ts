import type { FurniturePlacement, PlantSize, PlantSpecies, PotStyle, ProceduralParams } from "../types";

/**
 * The plant library: each species in the sizes it is usually sold at in the UK,
 * with its real-world spread and height (pot included) and the pot it comes in.
 * The 3D model for each is generated in lib/furniture/plantModel.ts and always
 * fills exactly these dimensions.
 */

export interface PlantSizeSpec {
  size: PlantSize;
  /** Spread across (and front to back, unless depthCm is given). */
  widthCm: number;
  depthCm?: number;
  /** Floor (or pot bottom) to the top of the foliage; trailing plants include their trails, hanging ones their ropes. */
  heightCm: number;
  potCm: number;
  potStyle: PotStyle;
  potColor: string;
  /** Trailing plants on a shelf start raised; hanging ones hang from the ceiling. */
  elevationCm?: number;
  hanging?: boolean;
  /** Overrides the size word in the name ("large bowl", "on a shelf"). */
  label?: string;
}

export interface PlantSpeciesMeta {
  label: string;
  /** Short note shown in the inspector. */
  note: string;
  foliage: string;
  /** Hangs below its pot (pothos, string of pearls): raise it onto a shelf. */
  trailing?: boolean;
  sizes: PlantSizeSpec[];
}

const WHITE_POT = "#efece6";
const TERRACOTTA = "#b5653d";
const CHARCOAL = "#3a3836";
const BASKET = "#c2a06c";
const CONCRETE = "#a8a49c";
const SAGE_POT = "#a9b39b";
const STONE = "#d8d1c4";

export const PLANT_SPECIES: Record<PlantSpecies, PlantSpeciesMeta> = {
  fiddleLeafFig: {
    label: "Fiddle leaf fig",
    note: "Big violin-shaped glossy leaves. The tall one is grown as a tree with a bare trunk.",
    foliage: "#466a30",
    sizes: [
      { size: "small", widthCm: 45, heightCm: 70, potCm: 19, potStyle: "tapered", potColor: WHITE_POT },
      { size: "medium", widthCm: 60, heightCm: 120, potCm: 24, potStyle: "basket", potColor: BASKET },
      { size: "tall", widthCm: 80, heightCm: 180, potCm: 31, potStyle: "cylinder", potColor: CHARCOAL, label: "tree" },
    ],
  },
  monstera: {
    label: "Monstera",
    note: "Swiss cheese plant: split, heart-shaped leaves on long stems. The tall one climbs a moss pole.",
    foliage: "#2f5a2a",
    sizes: [
      { size: "small", widthCm: 50, heightCm: 55, potCm: 15, potStyle: "cylinder", potColor: WHITE_POT },
      { size: "medium", widthCm: 80, heightCm: 90, potCm: 21, potStyle: "terracotta", potColor: TERRACOTTA },
      { size: "tall", widthCm: 110, heightCm: 150, potCm: 27, potStyle: "basket", potColor: BASKET },
    ],
  },
  snakePlant: {
    label: "Snake plant",
    note: "Upright sword leaves with yellow edges. Narrow, so it suits corners.",
    foliage: "#4a6a38",
    sizes: [
      { size: "small", widthCm: 22, heightCm: 40, potCm: 12, potStyle: "cylinder", potColor: WHITE_POT },
      { size: "medium", widthCm: 32, heightCm: 75, potCm: 17, potStyle: "tapered", potColor: CHARCOAL },
      { size: "tall", widthCm: 42, heightCm: 110, potCm: 24, potStyle: "cylinder", potColor: CONCRETE },
    ],
  },
  peaceLily: {
    label: "Peace lily",
    note: "Dark glossy leaves with white flowers.",
    foliage: "#2c4f29",
    sizes: [
      { size: "small", widthCm: 35, heightCm: 40, potCm: 12, potStyle: "cylinder", potColor: WHITE_POT },
      { size: "medium", widthCm: 55, heightCm: 65, potCm: 17, potStyle: "basket", potColor: BASKET },
      { size: "tall", widthCm: 75, heightCm: 100, potCm: 24, potStyle: "tapered", potColor: WHITE_POT },
    ],
  },
  zzPlant: {
    label: "ZZ plant",
    note: "Upright stems of small waxy leaves.",
    foliage: "#33592a",
    sizes: [
      { size: "small", widthCm: 35, heightCm: 40, potCm: 12, potStyle: "terracotta", potColor: TERRACOTTA },
      { size: "medium", widthCm: 55, heightCm: 70, potCm: 17, potStyle: "cylinder", potColor: WHITE_POT },
      { size: "tall", widthCm: 70, heightCm: 100, potCm: 24, potStyle: "tapered", potColor: CHARCOAL },
    ],
  },
  rubberPlant: {
    label: "Rubber plant",
    note: "Dark, almost burgundy oval leaves with red new shoots.",
    foliage: "#2a3826",
    sizes: [
      { size: "small", widthCm: 40, heightCm: 55, potCm: 15, potStyle: "terracotta", potColor: TERRACOTTA },
      { size: "medium", widthCm: 55, heightCm: 100, potCm: 21, potStyle: "cylinder", potColor: WHITE_POT },
      { size: "tall", widthCm: 70, heightCm: 160, potCm: 27, potStyle: "tapered", potColor: CHARCOAL },
    ],
  },
  birdOfParadise: {
    label: "Bird of paradise",
    note: "Large paddle leaves on upright stems, split by the wind.",
    foliage: "#476b43",
    sizes: [
      { size: "medium", widthCm: 65, heightCm: 100, potCm: 21, potStyle: "cylinder", potColor: WHITE_POT },
      { size: "tall", widthCm: 95, heightCm: 170, potCm: 30, potStyle: "basket", potColor: BASKET },
    ],
  },
  calathea: {
    label: "Calathea",
    note: "Patterned, feathered leaves held upright.",
    foliage: "#3a6642",
    sizes: [
      { size: "small", widthCm: 35, heightCm: 40, potCm: 12, potStyle: "cylinder", potColor: SAGE_POT },
      { size: "medium", widthCm: 55, heightCm: 70, potCm: 17, potStyle: "terracotta", potColor: TERRACOTTA },
    ],
  },
  pothos: {
    label: "Pothos",
    note: "Trailing vines of golden-marbled heart leaves. Raise it onto a shelf so the trails hang down.",
    foliage: "#4c7a30",
    trailing: true,
    sizes: [
      { size: "small", widthCm: 35, heightCm: 45, potCm: 12, potStyle: "cylinder", potColor: WHITE_POT, elevationCm: 110, label: "on a shelf" },
      { size: "medium", widthCm: 45, heightCm: 90, potCm: 15, potStyle: "terracotta", potColor: TERRACOTTA, elevationCm: 100, label: "long trails" },
      { size: "tall", widthCm: 45, heightCm: 120, potCm: 21, potStyle: "basket", potColor: BASKET, hanging: true, label: "hanging" },
    ],
  },
  stringOfPearls: {
    label: "String of pearls",
    note: "Strands of bead-like leaves that hang straight down.",
    foliage: "#6e9a4c",
    trailing: true,
    sizes: [
      { size: "small", widthCm: 25, heightCm: 40, potCm: 12, potStyle: "cylinder", potColor: STONE, elevationCm: 120, label: "on a shelf" },
      { size: "medium", widthCm: 30, heightCm: 100, potCm: 15, potStyle: "bowl", potColor: TERRACOTTA, hanging: true, label: "hanging" },
    ],
  },
  bostonFern: {
    label: "Boston fern",
    note: "Arching feathery fronds that spill over the pot.",
    foliage: "#5a8a36",
    sizes: [
      { size: "small", widthCm: 45, heightCm: 35, potCm: 14, potStyle: "cylinder", potColor: WHITE_POT },
      { size: "medium", widthCm: 75, heightCm: 55, potCm: 21, potStyle: "basket", potColor: BASKET },
    ],
  },
  kentiaPalm: {
    label: "Kentia palm",
    note: "Arching fronds of long, drooping leaflets.",
    foliage: "#416a33",
    sizes: [
      { size: "small", widthCm: 45, heightCm: 60, potCm: 15, potStyle: "cylinder", potColor: WHITE_POT },
      { size: "medium", widthCm: 80, heightCm: 120, potCm: 24, potStyle: "basket", potColor: BASKET },
      { size: "tall", widthCm: 110, heightCm: 180, potCm: 30, potStyle: "tapered", potColor: CHARCOAL },
    ],
  },
  yucca: {
    label: "Yucca",
    note: "Woody canes topped with spiky leaf rosettes.",
    foliage: "#5a7a3a",
    sizes: [
      { size: "medium", widthCm: 50, heightCm: 95, potCm: 21, potStyle: "cylinder", potColor: CONCRETE },
      { size: "tall", widthCm: 65, heightCm: 150, potCm: 27, potStyle: "cylinder", potColor: CHARCOAL },
    ],
  },
  olive: {
    label: "Olive tree",
    note: "Silvery leaves on a slim trunk.",
    foliage: "#7d8c68",
    sizes: [
      { size: "small", widthCm: 40, heightCm: 70, potCm: 19, potStyle: "terracotta", potColor: TERRACOTTA },
      { size: "medium", widthCm: 60, heightCm: 120, potCm: 25, potStyle: "cylinder", potColor: CONCRETE },
      { size: "tall", widthCm: 80, heightCm: 180, potCm: 35, potStyle: "terracotta", potColor: TERRACOTTA },
    ],
  },
  bonsai: {
    label: "Bonsai",
    note: "A miniature tree with foliage pads, in a shallow tray.",
    foliage: "#3d5e2c",
    sizes: [
      { size: "small", widthCm: 32, depthCm: 24, heightCm: 28, potCm: 24, potStyle: "tray", potColor: "#5a4a3e" },
      { size: "medium", widthCm: 45, depthCm: 34, heightCm: 45, potCm: 34, potStyle: "tray", potColor: "#2f3a44" },
    ],
  },
  succulents: {
    label: "Succulents",
    note: "Echeveria rosettes on gravel.",
    foliage: "#8aa58c",
    sizes: [
      { size: "small", widthCm: 12, heightCm: 12, potCm: 10, potStyle: "terracotta", potColor: TERRACOTTA, label: "single" },
      { size: "medium", widthCm: 28, heightCm: 13, potCm: 28, potStyle: "bowl", potColor: CONCRETE, label: "bowl" },
      { size: "tall", widthCm: 40, heightCm: 16, potCm: 40, potStyle: "bowl", potColor: WHITE_POT, label: "large bowl" },
    ],
  },
  cactus: {
    label: "Cactus",
    note: "Small is a flowering barrel cactus, medium and tall branching ones.",
    foliage: "#587a42",
    sizes: [
      { size: "small", widthCm: 18, heightCm: 20, potCm: 13, potStyle: "terracotta", potColor: TERRACOTTA },
      { size: "medium", widthCm: 28, heightCm: 60, potCm: 17, potStyle: "cylinder", potColor: CONCRETE },
      { size: "tall", widthCm: 50, heightCm: 140, potCm: 25, potStyle: "terracotta", potColor: TERRACOTTA },
    ],
  },
};

export const PLANT_ORDER = Object.keys(PLANT_SPECIES) as PlantSpecies[];

export const POT_STYLES: Array<{ value: PotStyle; label: string }> = [
  { value: "cylinder", label: "Straight ceramic" },
  { value: "tapered", label: "Tapered planter" },
  { value: "ribbed", label: "Ribbed ceramic" },
  { value: "rounded", label: "Rounded ceramic" },
  { value: "square", label: "Square planter" },
  { value: "footed", label: "Planter on legs" },
  { value: "terracotta", label: "Terracotta with rim" },
  { value: "basket", label: "Woven basket" },
  { value: "bowl", label: "Low bowl" },
  { value: "tray", label: "Bonsai tray" },
];

const SIZE_WORD: Record<PlantSize, string> = { small: "small", medium: "medium", tall: "tall" };

export function plantSizeLabel(species: PlantSpecies, size: PlantSize): string {
  const s = PLANT_SPECIES[species].sizes.find((x) => x.size === size);
  return s?.label ?? SIZE_WORD[size];
}

export function plantName(species: PlantSpecies, size: PlantSize): string {
  return `${PLANT_SPECIES[species].label}, ${plantSizeLabel(species, size)}`;
}

/** The size spec for a species, or its nearest size when it doesn't come in that one. */
export function plantSizeSpec(species: PlantSpecies, size: PlantSize): PlantSizeSpec {
  const sizes = PLANT_SPECIES[species].sizes;
  const exact = sizes.find((s) => s.size === size);
  if (exact) return exact;
  const rank: Record<PlantSize, number> = { small: 0, medium: 1, tall: 2 };
  return [...sizes].sort((a, b) => Math.abs(rank[a.size] - rank[size]) - Math.abs(rank[b.size] - rank[size]))[0];
}

/** Everything that changes when a plant is switched to a species and size: dimensions, pot, colours, name. */
export function plantPatch(species: PlantSpecies, size: PlantSize) {
  const s = plantSizeSpec(species, size);
  const params: ProceduralParams = {
    plantSpecies: species,
    plantSize: s.size,
    potStyle: s.potStyle,
    potCm: s.potCm,
    ...(s.hanging ? { hanging: true } : {}),
  };
  return {
    name: plantName(species, s.size),
    widthCm: s.widthCm,
    depthCm: s.depthCm ?? s.widthCm,
    heightCm: s.heightCm,
    color: PLANT_SPECIES[species].foliage,
    accentColor: s.potColor,
    params,
    elevationCm: s.elevationCm,
    hanging: !!s.hanging,
  };
}

/** Library presets: every species in every size it comes in. */
export function plantPresets() {
  return PLANT_ORDER.flatMap((species) =>
    PLANT_SPECIES[species].sizes.map((s) => {
      const p = plantPatch(species, s.size);
      return {
        id: `plant-${species}-${s.size}`,
        name: p.name,
        category: "plant" as const,
        widthCm: p.widthCm,
        depthCm: p.depthCm,
        heightCm: p.heightCm,
        ...(s.elevationCm !== undefined ? { elevationCm: s.elevationCm } : {}),
        color: p.color,
        accentColor: p.accentColor,
        params: p.params,
      };
    }),
  );
}

const NAME_HINTS: Array<[RegExp, PlantSpecies]> = [
  [/fiddle|lyrata/i, "fiddleLeafFig"],
  [/monstera|cheese plant/i, "monstera"],
  [/snake plant|sansevieria|dracaena trifasciata|mother.in.law/i, "snakePlant"],
  [/peace lily|spathiphyllum/i, "peaceLily"],
  [/\bzz\b|zamioculcas/i, "zzPlant"],
  [/rubber|ficus elastica/i, "rubberPlant"],
  [/bird of paradise|strelitzia/i, "birdOfParadise"],
  [/calathea|prayer plant|maranta/i, "calathea"],
  [/pothos|epipremnum|devil.s ivy|\bivy\b|philodendron scandens/i, "pothos"],
  [/string of pearls|senecio|curio/i, "stringOfPearls"],
  [/fern/i, "bostonFern"],
  [/palm|howea|areca|kentia/i, "kentiaPalm"],
  [/yucca/i, "yucca"],
  [/olive/i, "olive"],
  [/bonsai/i, "bonsai"],
  [/succulent|echeveria|aloe|jade|haworthia/i, "succulents"],
  [/cact/i, "cactus"],
];

/** Which plant a product name describes, if any ("Faux Fiddle Leaf Fig 150cm" → fiddle leaf fig). */
export function plantSpeciesFromName(name: string | undefined | null): PlantSpecies | null {
  if (!name) return null;
  for (const [re, s] of NAME_HINTS) if (re.test(name)) return s;
  return null;
}

/** The size word nearest a plant's height, for a species. */
export function nearestPlantSize(species: PlantSpecies, heightCm: number): PlantSize {
  const sizes = PLANT_SPECIES[species].sizes;
  return [...sizes].sort((a, b) => Math.abs(a.heightCm - heightCm) - Math.abs(b.heightCm - heightCm))[0].size;
}

/** How much floor a plant's pot takes up. The leaves above it can fold back from a wall; the pot can't. */
export function potSpan({ widthCm: w, depthCm: d, params }: Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm" | "params">): { widthCm: number; depthCm: number } {
  // the original floor plant, from before the library
  if (!params.plantSpecies) return { widthCm: Math.min(w * 0.6, 44), depthCm: Math.min(w * 0.6, 44) };
  const tray = params.potStyle === "tray";
  const across = Math.max(4, Math.min(params.potCm ?? w * 0.45, w, tray ? d / 0.72 : d));
  return { widthCm: across, depthCm: tray ? across * 0.72 : across };
}
