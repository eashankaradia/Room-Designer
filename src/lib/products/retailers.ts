import type { FurnitureCategory } from "../types";

/** Known retailers by domain. Anything else falls back to the page's site name or host. */
const RETAILERS: Array<[RegExp, string]> = [
  [/(^|\.)johnlewis\.com$/, "John Lewis"],
  [/(^|\.)ikea\.com$/, "IKEA"],
  [/(^|\.)dunelm\.com$/, "Dunelm"],
  [/(^|\.)dfs\.co\.uk$/, "DFS"],
  [/(^|\.)sofology\.co\.uk$/, "Sofology"],
  [/(^|\.)next\.co\.uk$/, "Next"],
  [/(^|\.)wayfair\.(co\.uk|com|de|ca)$/, "Wayfair"],
  [/(^|\.)furniturevillage\.co\.uk$/, "Furniture Village"],
  [/(^|\.)laredoute\.(co\.uk|com|fr)$/, "La Redoute"],
  [/(^|\.)westwing\.(co\.uk|com|de)$/, "Westwing"],
  [/(^|\.)habitat\.co\.uk$/, "Habitat"],
  [/(^|\.)amazon\.(co\.uk|com|de|fr)$/, "Amazon"],
  [/(^|\.)argos\.co\.uk$/, "Argos"],
  [/(^|\.)made\.com$/, "MADE"],
  [/(^|\.)loaf\.com$/, "Loaf"],
  [/(^|\.)oakfurnitureland\.co\.uk$/, "Oak Furnitureland"],
  [/(^|\.)marksandspencer\.com$/, "M&S"],
  [/(^|\.)heals\.com$/, "Heal's"],
  [/(^|\.)cultfurniture\.com$/, "Cult Furniture"],
  [/(^|\.)swooneditions\.com$/, "Swoon"],
  [/(^|\.)houseoffraser\.co\.uk$/, "House of Fraser"],
  [/(^|\.)thewhitecompany\.com$/, "The White Company"],
];

export function retailerFromUrl(url: string): string | null {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    return RETAILERS.find(([re]) => re.test(host))?.[1] ?? null;
  } catch {
    return null;
  }
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Keyword rules, checked in order, so more specific phrases come first. */
const CATEGORY_RULES: Array<[RegExp, FurnitureCategory]> = [
  [/\b(tv (unit|stand|cabinet|bench)|media (unit|console)|entertainment unit)\b/i, "tvUnit"],
  [/\b(mirror(ed)? (bathroom )?cabinet|bathroom cabinet with mirror|medicine cabinet)s?\b/i, "mirrorCabinet"],
  [/\b(smart tv|oled|qled|television|\d{2}["”]? ?(inch|in)? (4k|uhd|hd) tv|\btv\b)/i, "tv"],
  [/\b(bar stool|counter stool|kitchen stool|breakfast stool)s?\b/i, "barStool"],
  [/\b(side table|end table|lamp table|accent table)s?\b/i, "sideTable"],
  [/\b(coffee table|cocktail table)\b/i, "coffeeTable"],
  [/\b(bedside|nightstand|night stand)\b/i, "bedsideTable"],
  [/\b(dining table|kitchen table|extending table)\b/i, "diningTable"],
  [/\b(dining chair|kitchen chair|side chair|stool)s?\b/i, "diningChair"],
  [/\b(chest of drawers|tallboy|dresser)\b/i, "chestOfDrawers"],
  [/\b(sideboard|buffet|credenza|cabinet|bookcase|shelving unit|display unit)\b/i, "sideboard"],
  [/\b(wardrobe|armoire|closet)s?\b/i, "wardrobe"],
  [/\b(armchair|accent chair|lounge chair|wingback|recliner chair|swivel chair|cuddle chair|snuggler)s?\b/i, "armchair"],
  [/\b(sofa|settee|couch|chaise|corner group|loveseat|sofabed|sofa bed)s?\b/i, "sofa"],
  [/\b(bed frame|ottoman bed|divan|bedstead|double bed|king size bed|single bed|super king)\b/i, "bed"],
  [/\b(rug|runner|carpet)s?\b/i, "rug"],
  [/\b(lamp|pendant|ceiling light|wall light|chandelier|lighting|spotlight|lantern)s?\b/i, "lighting"],
  [/\b(mirror)s?\b/i, "mirror"],
  [/\b(curtain|curtains|drape|blind|blinds)\b/i, "curtains"],
  [/\b(plant|planter|faux tree|artificial tree)s?\b/i, "plant"],
  [/\b(vase|cushion|throw|print|wall art|ornament|candle|frame|clock|bowl|sculpture)s?\b/i, "decoration"],
  [/\b(console table|table)s?\b/i, "coffeeTable"],
  [/\b(chair)s?\b/i, "armchair"],
  [/\bbed\b/i, "bed"],
];

export function guessCategory(...texts: Array<string | undefined | null>): FurnitureCategory | null {
  // name first: breadcrumbs often hold broad trails like "Home > Furniture > Living room"
  for (const t of texts) {
    if (!t) continue;
    const hit = CATEGORY_RULES.find(([re]) => re.test(t));
    if (hit) return hit[1];
  }
  return null;
}
