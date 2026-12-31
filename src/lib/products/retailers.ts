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
  [/\b(garage (storage|cabinet|cupboard|shelving|shelves|racking|units?)|(boltless|steel|heavy.duty) (racking|shelving)|racking|work ?bench(es)?|tool (chest|cabinet|trolley)|roller cab(inet)?|peg ?board|slat ?wall|(bike|bicycle|cycle) (rack|hook|hanger|stand)|(ceiling|overhead) (rack|storage)|tote rack|parts bins?|(steel|metal|cube) lockers?)s?\b/i, "garageStorage"],
  [/\b((kid|child(ren)?)['’]?s (bike|bicycle)|balance bike|(mountain|road|hybrid|electric|folding) bike|bicycle|(kick|electric) scooter|extension ladder|lawn ?mower|wheelbarrow|pressure washer|jet wash|air compressor|table saw|pillar drill|trestle|petrol generator|sack truck|trolley jack|car ramp|chest freezer|golf bag|surf ?board|roof box|punch ?bag|table tennis table|hose reel|fire extinguisher|(wet and dry|workshop) vac(uum)?)s?\b/i, "household"],
  [/\b(tool ?box|(cordless|combi) drill|impact driver|bench (vice|grinder)|(screw|small parts) organi[sz]er|jerry ?can|petrol can|cable reel|(bike|cycle) helmet|skateboard|traffic cone|watering can)(es|s)?\b/i, "decoration"],
  [/\b(wood ?burner|wood.?burning stove|log burner|fire surround|drinks trolley|bar cart|console table|nest of (two |three |2 |3 )?tables|rocking (chair|horse)|bean ?bag|room divider|folding screen|upright piano|digital piano|(acoustic|electric|classical) guitar|pool table|dart ?board|cot(bed)?|changing (table|unit)|high ?chair|pram|pushchair|stroller|bunk bed|toy (storage|box|chest)|(kid|child(ren)?)['’]?s table|teepee|tipi|play tent|doll['’]?s['’]? ?house|treadmill|exercise bike|spin bike|(air|assault|fan) bike|row(ing|er) machine|cross ?trainer|elliptical( trainer)?|walking pad|(mini|fitness) trampoline|rebounder|(power|squat) (rack|cage)|bench press|(weights?|workout|gym|incline) bench|cable (machine|crossover)|functional trainer|multi.?gym|power tower|(pull.?up|dip) (bar|tower|station)|(plate|weight) (tree|rack)|barbell|kettle ?bell|medicine ball|slam ball|(pilates )?reformer|(plyo(metric)?|jump) box|(aerobic|exercise) step|foam roller|yoga block|wall bars|swedish ladder|resistance band|dumbbell|(gym|exercise|yoga) ball|(dog|pet) bed|cat (tree|tower)|(kitchen|butcher['’]?s) trolley|wine rack|butcher['’]?s block|(kitchen|breakfast) island|(pan|pot|utensil) (rail|rack)|plate rack|(kitchen |tile[d]? |glass )?splash ?back|heated towel rail|towel (rail|radiator)|toilet roll (stand|holder)|clothes (airer|horse)|(cordless|stick|upright) vacuum( cleaner)?|step ?ladder|filing cabinet|umbrella stand|key (hooks?|holder|rack)|wall clock|swivel (tub |lounge |accent |barrel )?armchair|swivel (tub|lounge|accent|barrel) chair|curved sofa|day ?bed|notice ?board|cork ?board|christmas tree|wreath)s?\b/i, "household"],
  [/\b(food processor|slow cooker|juicer|citrus press|(storage|kilner|glass) jar|spice rack|saucepan|pan set|frying pan|skillet|mug tree|fruit stand|herb pot|kitchen scale|cafeti[eè]re|french press|(cook|recipe) ?book stand|(salt|pepper) mill|stand mixer|air ?fryer|blender|knife block|utensil (pot|holder)|chopping board|bread bin|kitchen roll holder|dish (rack|drainer)|casserole( dish| pot)?|tea ?pot|wine glass(es)?|dinner set|cake stand|(bath|hand) towel|bathroom scale|toilet brush|soap dispenser|toothbrush holder|(inkjet|laser|photo|wireless) printer|(wireless|mechanical|computer) keyboard|desk (tidy|organi[sz]er)|(world|desk|antique) globe|sewing machine|fish tank|aquarium|(pet|dog|cat) bowl|chess set)s?\b/i, "decoration"],
  [/\b(bath mat|yoga mat|(gym|exercise|rubber) (mat|floor(ing)?))s?\b/i, "rug"],
  [/\b(worktop|work surface|breakfast bar top)s?\b/i, "worktop"],
  [/\b(base unit|base cabinet|sink unit|drawer line unit)s?\b/i, "kitchenBase"],
  [/\b(wall unit|wall cabinet)s?\b/i, "kitchenWall"],
  [/\b(larder unit|tall unit|oven housing|tall housing)s?\b/i, "kitchenTall"],
  [/\b((belfast|butler|ceramic|granite|undermount(ed)?) (kitchen )?sink|range cooker|(gas|electric|dual fuel|freestanding) cooker|wine (cooler|fridge)|moka pot|washing machine|washer dryer|tumble dryer|dishwasher|fridge ?freezer|american fridge|microwave|coffee machine|espresso machine|bean to cup|kettle|toaster|induction hob|gas hob|hob|cooker hood|extractor hood|kitchen sink)s?\b/i, "appliance"],
  [/\b(toilet|wc|close coupled|back to wall pan|wall hung pan|toilet pan)s?\b/i, "toilet"],
  [/\b(shower enclosure|shower cubicle|walk.?in shower|shower tray|quadrant shower|wet ?room panel|shower screen panel)s?\b/i, "shower"],
  [/\b(vanity unit|basin|washbasin|wash basin|pedestal sink|bathroom sink|cloakroom sink)s?\b/i, "bathroomSink"],
  [/\b(bath|bathtub|roll top bath|freestanding bath|shower bath)s?\b/i, "bath"],
  [/\b(office chair|desk chair|gaming chair|task chair|ergonomic chair)s?\b/i, "officeChair"],
  [/\b(dressing table|vanity table|makeup table)s?\b/i, "dressingTable"],
  [/\b(dressing (room )?island|wardrobe island|closet island|shoe rack|shoe stand|peg rail|coat rack|hook rail|wall.?mounted (clothes|hanging|garment) rail|jewell?e?ry (cabinet|armoire)|(coat|hat) stand|valet (stand|table|chest)|dress form|tailor.?s dummy|mannequin|laundry (basket|hamper|bin)|linen basket|(clothes|garment) steamer|ironing board)s?\b/i, "dressingRoom"],
  [/\b((trinket|keepsake|memory|tissue|ring|inlaid|inlay) box|valet tray|catch-?all tray|key tray)(e?s)?\b/i, "decoration"],
  [/\b(hat ?box|shoe ?box|suitcase|cabin case|handbag|watch (box|case)|(necklace|jewell?e?ry) (stand|holder|box|case)|make-?up (brush|organiser|organizer|storage|mirror)|cosmetics organiser|hollywood mirror|vanity mirror|perfume|hair ?dryer)(e?s)?\b/i, "decoration"],
  [/\b(clothes|garment|hanging) rails?\b/i, "wardrobe"],
  [/\b(desk|writing table|computer table|workstation)s?\b/i, "desk"],
  [/\b(monitor|computer screen|display screen)s?\b/i, "monitor"],
  [/\b(laptop|notebook computer|macbook|chromebook)s?\b/i, "laptop"],
  [/\b(footstool|pouffe|pouf|ottoman footstool|foot stool)s?\b/i, "footstool"],
  [/\b(bench|hallway bench|dining bench|storage bench)(es)?\b/i, "bench"],
  [/\b(bin|pedal bin|waste ?paper basket|rubbish bin|recycling bin|dustbin)s?\b/i, "bin"],
  [/\b(door ?mat|coir mat|entrance mat)s?\b/i, "doormat"],
  [/\b(cushion|scatter cushion|throw pillow)s?\b/i, "cushion"],
  [/\b(record player|turntable|vinyl records?|bookshelf speaker|smart speaker|bluetooth speaker|dab radio|bookends?|photo frame|picture frame|storage basket|throw blanket)s?\b/i, "decoration"],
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
  [/\b(floating shel(f|ves)|wall shel(f|ves)|picture ledge|wall.?mounted shel(f|ves))\b/i, "shelf"],
  [/\b(bookcase|book ?shel(f|ves)|shelving unit|shelf unit|ladder shelf|cube storage|cube unit|shelving)s?\b/i, "bookcase"],
  [/\b(sideboard|buffet|credenza)s?\b/i, "sideboard"],
  [/\b(cabinet|display unit|cupboard|highboard)s?\b/i, "cabinet"],
  [/\b(wardrobe|armoire|closet)s?\b/i, "wardrobe"],
  [/\b(armchair|accent chair|lounge chair|wingback|recliner chair|swivel chair|cuddle chair|snuggler)s?\b/i, "armchair"],
  [/\b(sofa|settee|couch|chaise|corner group|loveseat|sofabed|sofa bed)s?\b/i, "sofa"],
  [/\b(bed frame|ottoman bed|divan|bedstead|double bed|king size bed|single bed|super king)\b/i, "bed"],
  [/\b(rug|runner|carpet)s?\b/i, "rug"],
  [/\b(lamp|pendant|ceiling light|wall light|ring light|chandelier|lighting|spotlight|lantern)s?\b/i, "lighting"],
  [/\b(mirror)s?\b/i, "mirror"],
  [/\b(curtain|curtains|drape|blind|blinds)\b/i, "curtains"],
  [/\b(plant|planter|faux tree|artificial tree)s?\b/i, "plant"],
  [/\b(vase|throw|print|wall art|ornament|candle|frame|clock|bowl|sculpture)s?\b/i, "decoration"],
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
