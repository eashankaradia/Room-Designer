import type { GardenPlantKind } from "../types";
import type { GardenItem } from "./items";

/**
 * The garden's trees and plants, at the size they are a few years after planting
 * (trees are kept to garden size). To add one:
 *  1. add its id to GardenPlantKind in types.ts,
 *  2. add one line here, under the heading it belongs to,
 *  3. add its shape to PLANT_RECIPES in viewport/garden/buildPlant.ts.
 */

/** The headings trees and plants are listed under in the Add menu, in order. */
export const PLANT_HEADINGS = {
  shade: { title: "Garden trees", group: "trees" },
  blossom: { title: "Blossom trees", group: "trees" },
  fruitTrees: { title: "Fruit trees", group: "trees" },
  evergreen: { title: "Evergreen trees", group: "trees" },
  exotic: { title: "Exotic and tropical", group: "trees" },
  shrubs: { title: "Shrubs and roses", group: "plants" },
  topiary: { title: "Topiary and low hedges", group: "plants" },
  flowers: { title: "Flowers", group: "plants" },
  leaves: { title: "Grasses, ferns and leaves", group: "plants" },
  climbers: { title: "Climbers for walls and fences", group: "plants" },
  edible: { title: "Fruit, vegetables and herbs", group: "plants" },
  pots: { title: "Pots and baskets", group: "plants" },
} as const;
export type PlantHeading = keyof typeof PLANT_HEADINGS;

/** A colour it is really sold in, and what that one is called. */
export type ColourPick = readonly [name: string, hex: string];

const BARK = "#6b5442";
const GREY_BARK = "#8a8176";
const TERRACOTTA = "#b5653d";

const ROSES: ColourPick[] = [["Red", "#b3202e"], ["Pink", "#e58fa8"], ["White", "#f5f1e8"], ["Yellow", "#f0c850"], ["Apricot", "#eda676"]];
const TIMBER: ColourPick[] = [["Cedar", "#a87d52"], ["Oak", "#8a6a4a"], ["Sage", "#8d9b86"], ["Charcoal", "#3a3d3f"]];
const POTS: ColourPick[] = [["Terracotta", TERRACOTTA], ["Stone", "#cfc7b8"], ["White", "#ece9e2"], ["Charcoal", "#3b3d3f"], ["Blue glaze", "#2f5673"]];

type Size = [widthCm: number, depthCm: number, heightCm: number];
interface More {
  /** What its two colours are of. */
  parts: [main: string, second: string];
  /** Colours it's sold in: of its main part, or its second. */
  mainPicks?: ColourPick[];
  picks?: ColourPick[];
  overhead?: boolean;
  /** Wide and deep rather than round. */
  square?: boolean;
  onWallCm?: number;
}

const plant = (kind: GardenPlantKind, name: string, heading: PlantHeading, [widthCm, depthCm, heightCm]: Size, color: string, accentColor: string, { square, ...more }: More): GardenItem & { kind: GardenPlantKind } => ({
  kind,
  name,
  group: PLANT_HEADINGS[heading].group,
  heading,
  widthCm,
  depthCm,
  heightCm,
  color,
  accentColor,
  ...(square || more.onWallCm !== undefined ? {} : { round: true }),
  ...more,
});

const tree = { parts: ["Leaves", "Bark"], overhead: true } satisfies More;
const flowering = (picks: ColourPick[], more: Partial<More> = {}): More => ({ parts: ["Leaves", "Flowers"], picks, ...more });
const onWall = (picks: ColourPick[]): More => flowering(picks, { onWallCm: 0 });

export const GARDEN_PLANTS = [
  // trees for shade and autumn colour
  plant("oak", "Oak", "shade", [450, 450, 480], "#567a34", BARK, tree),
  plant("copperBeech", "Copper beech", "shade", [380, 380, 480], "#5b3530", GREY_BARK, { ...tree, mainPicks: [["Copper", "#5b3530"], ["Green", "#5f8a3a"], ["Autumn", "#b8702c"]] }),
  plant("weepingWillow", "Weeping willow", "shade", [440, 440, 460], "#9bab4e", BARK, tree),
  plant("sweetgum", "Sweet gum", "shade", [280, 280, 480], "#b84e28", BARK, { ...tree, mainPicks: [["Red", "#b84e28"], ["Orange", "#d17a2a"], ["Plum", "#6d2c3f"], ["Summer green", "#5d8a3e"]] }),
  plant("rowan", "Rowan", "shade", [260, 260, 420], "#618a40", "#d2451f", { parts: ["Leaves", "Berries"], picks: [["Red", "#d2451f"], ["Orange", "#e0702a"], ["Yellow", "#e6b43c"], ["White", "#f1ece2"]], overhead: true }),
  plant("pleachedTree", "Pleached screening tree", "shade", [180, 45, 330], "#5f8a3a", BARK, { ...tree, square: true }),

  // blossom
  plant("cherryBlossom", "Cherry blossom", "blossom", [360, 360, 400], "#f2b8c8", "#5a4038", { parts: ["Blossom", "Bark"], mainPicks: [["Pale pink", "#f2b8c8"], ["Deep pink", "#e27f9f"], ["White", "#f8f1f0"]], overhead: true }),
  plant("magnolia", "Magnolia", "blossom", [300, 300, 340], "#f0d3da", "#8a8078", { parts: ["Blossom", "Bark"], mainPicks: [["Blush", "#f0d3da"], ["White", "#f8f4ea"], ["Purple", "#b0628c"], ["Yellow", "#efe19c"]], overhead: true }),
  plant("crabApple", "Crab apple in blossom", "blossom", [280, 280, 360], "#6d9147", "#f3c9d3", { ...flowering([["Pink", "#f3c9d3"], ["White", "#f8f3ec"], ["Crimson", "#c04a68"]]), overhead: true }),
  plant("hawthorn", "Hawthorn", "blossom", [300, 300, 380], "#55793a", "#f7f3ea", { ...flowering([["White", "#f7f3ea"], ["Scarlet", "#c43a55"]]), overhead: true }),
  plant("laburnum", "Laburnum", "blossom", [280, 280, 400], "#7a9d4b", "#efc62f", { ...flowering([["Golden", "#efc62f"]]), overhead: true }),

  // fruit
  plant("pearTree", "Pear tree", "fruitTrees", [240, 240, 380], "#5f8a3c", "#b9b04a", { parts: ["Leaves", "Pears"], overhead: true }),
  plant("plumTree", "Plum tree", "fruitTrees", [280, 280, 340], "#5c823c", "#5b3363", { parts: ["Leaves", "Plums"], picks: [["Purple", "#5b3363"], ["Greengage", "#a9b04c"], ["Victoria", "#b0506a"]], overhead: true }),
  plant("cherryTree", "Cherry tree with fruit", "fruitTrees", [280, 280, 350], "#55803a", "#a8172a", { parts: ["Leaves", "Cherries"], overhead: true }),
  plant("figTree", "Fig tree", "fruitTrees", [260, 260, 280], "#4f7f3c", "#5c3b52", { parts: ["Leaves", "Figs"], overhead: true }),
  plant("lemonTree", "Lemon tree in a pot", "fruitTrees", [90, 90, 170], "#3f7434", "#f2cf3a", { parts: ["Leaves", "Fruit"], picks: [["Lemon", "#f2cf3a"], ["Orange", "#ee8a28"], ["Lime", "#8fb43c"]] }),
  plant("espalierApple", "Apple trained on a wall", "fruitTrees", [260, 30, 190], "#5f8a3c", "#b8372c", { parts: ["Leaves", "Apples"], picks: [["Red", "#b8372c"], ["Green", "#93b548"], ["Russet", "#b07a40"]], onWallCm: 0 }),

  // evergreen
  plant("scotsPine", "Scots pine", "evergreen", [320, 320, 500], "#4d6f52", "#a4683f", tree),
  plant("blueSpruce", "Blue spruce", "evergreen", [220, 220, 380], "#6f8f92", "#5d4a3a", { parts: ["Needles", "Bark"], mainPicks: [["Blue", "#6f8f92"], ["Green", "#3f6440"]] }),
  plant("italianCypress", "Italian cypress", "evergreen", [70, 70, 420], "#3c5a37", BARK, { parts: ["Leaves", "Bark"] }),
  plant("hollyTree", "Holly", "evergreen", [170, 170, 320], "#2f5532", "#c3261f", { parts: ["Leaves", "Berries"] }),
  plant("oliveTree", "Olive tree", "evergreen", [220, 220, 280], "#8c9a74", "#857a6b", tree),
  plant("eucalyptus", "Eucalyptus", "evergreen", [240, 240, 480], "#8fa79b", "#c9bba6", tree),
  plant("bayTree", "Bay tree in a pot", "evergreen", [60, 60, 160], "#41683a", TERRACOTTA, { parts: ["Leaves", "Pot"], picks: POTS }),

  // exotic
  plant("fanPalm", "Fan palm", "exotic", [220, 220, 340], "#4f7f42", "#6b5038", tree),
  plant("datePalm", "Date palm", "exotic", [380, 380, 420], "#66895a", "#7b6248", tree),
  plant("treeFern", "Tree fern", "exotic", [280, 280, 240], "#5d9040", "#4a3527", tree),
  plant("bananaPlant", "Banana plant", "exotic", [240, 240, 300], "#74a344", "#8a8f4e", { parts: ["Leaves", "Stems"], overhead: true }),
  plant("bamboo", "Bamboo", "exotic", [150, 150, 380], "#7fa04a", "#c9a93f", { parts: ["Leaves", "Canes"], picks: [["Golden", "#c9a93f"], ["Green", "#7c9a48"], ["Black", "#2f2b2a"]] }),
  plant("monkeyPuzzle", "Monkey puzzle", "exotic", [260, 260, 460], "#3d6340", GREY_BARK, tree),
  plant("cordyline", "Cordyline", "exotic", [130, 130, 200], "#6f8a4a", "#7d6a54", { parts: ["Leaves", "Trunk"], mainPicks: [["Green", "#6f8a4a"], ["Red", "#7a2f3d"], ["Pink", "#b8577a"]] }),
  plant("yucca", "Yucca in flower", "exotic", [120, 120, 180], "#6d8b63", "#f3eedd", flowering([["Cream", "#f3eedd"]])),
  plant("agave", "Agave", "exotic", [100, 100, 80], "#84a39a", "#6b4a35", { parts: ["Leaves", "Tips"], mainPicks: [["Blue", "#84a39a"], ["Green", "#6b8f56"]] }),

  // shrubs
  plant("roseBush", "Rose bush", "shrubs", [90, 90, 110], "#4d7436", "#e58fa8", flowering(ROSES)),
  plant("standardRose", "Standard rose", "shrubs", [60, 60, 150], "#4d7436", "#b3202e", flowering(ROSES)),
  plant("rhododendron", "Rhododendron", "shrubs", [170, 170, 160], "#3d6335", "#c05a9a", flowering([["Pink", "#c05a9a"], ["Purple", "#8a5cb0"], ["Red", "#c0303c"], ["White", "#f5f1ec"]])),
  plant("camellia", "Camellia", "shrubs", [130, 130, 180], "#2f5a30", "#c0273c", flowering([["Red", "#c0273c"], ["Pink", "#e78aa4"], ["White", "#f6f2ea"]])),
  plant("buddleia", "Butterfly bush", "shrubs", [200, 200, 220], "#728c5e", "#7a4fa8", flowering([["Purple", "#7a4fa8"], ["Magenta", "#b03f88"], ["White", "#f3f0ea"], ["Blue", "#6c7fc4"]])),
  plant("lilac", "Lilac", "shrubs", [200, 200, 260], "#5f8a46", "#a487cc", flowering([["Lilac", "#a487cc"], ["White", "#f5f2ec"], ["Purple", "#7a4390"]])),
  plant("ceanothus", "Californian lilac", "shrubs", [180, 180, 170], "#42683a", "#4763b8", flowering([["Blue", "#4763b8"], ["Pale blue", "#8fa8dc"]])),
  plant("forsythia", "Forsythia", "shrubs", [170, 170, 190], "#8ba04a", "#f3cc22", flowering([["Yellow", "#f3cc22"]])),
  plant("photinia", "Photinia Red Robin", "shrubs", [150, 150, 200], "#4b7237", "#b13a30", { parts: ["Leaves", "New leaves"] }),
  plant("fuchsia", "Fuchsia", "shrubs", [90, 90, 100], "#4f7a3c", "#cf2f63", flowering([["Red and purple", "#cf2f63"], ["Pale pink", "#eeb3c4"], ["White", "#f6f1ee"]])),
  plant("dogwood", "Dogwood", "shrubs", [150, 150, 170], "#7d9a50", "#b8302a", { parts: ["Leaves", "Stems"], picks: [["Red", "#b8302a"], ["Orange", "#dd7430"], ["Lime", "#a8b43e"]] }),

  // clipped
  plant("topiaryCone", "Box cone", "topiary", [60, 60, 120], "#456b31", TERRACOTTA, { parts: ["Leaves", "Pot"], picks: POTS }),
  plant("topiarySpiral", "Spiral topiary", "topiary", [60, 60, 160], "#3f6a34", TERRACOTTA, { parts: ["Leaves", "Pot"], picks: POTS }),
  plant("cloudTree", "Cloud-pruned tree", "topiary", [150, 150, 190], "#426a38", BARK, { parts: ["Leaves", "Bark"] }),
  plant("lowHedge", "Low hedge", "topiary", [150, 35, 45], "#456b31", BARK, { parts: ["Leaves", "Stems"], mainPicks: [["Box", "#456b31"], ["Yew", "#2f4c2c"], ["Beech", "#6b9040"], ["Copper beech", "#6a363a"]], square: true }),

  // flowers
  plant("tulips", "Tulips", "flowers", [70, 70, 48], "#6d9460", "#d8344a", flowering([["Red", "#d8344a"], ["Yellow", "#f2c431"], ["Pink", "#ec8fb0"], ["White", "#f6f2e6"], ["Dark purple", "#4b2340"], ["Orange", "#ea7a2e"]])),
  plant("daffodils", "Daffodils", "flowers", [70, 70, 40], "#5f9150", "#f5cf2c", flowering([["Yellow", "#f5cf2c"], ["White", "#f7f2df"]])),
  plant("bluebells", "Bluebells", "flowers", [90, 90, 38], "#5a8a45", "#5b63c0", flowering([["Blue", "#5b63c0"], ["Pink", "#d99bc0"], ["White", "#f0eef0"]])),
  plant("irises", "Irises", "flowers", [60, 60, 85], "#7f9f74", "#5746a0", flowering([["Purple", "#5746a0"], ["Blue", "#6f8fd6"], ["Yellow", "#f0c93a"], ["White", "#f2f0ea"]])),
  plant("alliums", "Alliums", "flowers", [70, 70, 100], "#7b9a5c", "#8d5bb5", flowering([["Purple", "#8d5bb5"], ["White", "#f1efe8"]])),
  plant("peonies", "Peonies", "flowers", [90, 90, 85], "#4b7a3c", "#ec9db5", flowering([["Pink", "#ec9db5"], ["White", "#f7f1ec"], ["Crimson", "#a01f3c"], ["Coral", "#f08a72"]])),
  plant("foxgloves", "Foxgloves", "flowers", [70, 70, 140], "#5f8a48", "#c26aa8", flowering([["Pink", "#c26aa8"], ["White", "#f4f0ea"], ["Apricot", "#efb48e"]])),
  plant("delphiniums", "Delphiniums", "flowers", [80, 80, 165], "#57843f", "#3f56b8", flowering([["Blue", "#3f56b8"], ["Sky blue", "#8fb2e4"], ["Purple", "#6a419c"], ["White", "#f3f1ee"]])),
  plant("lupins", "Lupins", "flowers", [80, 80, 100], "#5e8d4a", "#d2557a", flowering([["Pink", "#d2557a"], ["Purple", "#6d4aa6"], ["Yellow", "#eec64a"], ["Red", "#b92a34"]])),
  plant("hollyhocks", "Hollyhocks", "flowers", [70, 70, 210], "#65904a", "#d1527e", flowering([["Pink", "#d1527e"], ["Dark red", "#5e1828"], ["Lemon", "#f1e08a"], ["White", "#f5f1ea"]])),
  plant("agapanthus", "Agapanthus", "flowers", [65, 65, 95], "#5d8c48", "#5470c8", flowering([["Blue", "#5470c8"], ["White", "#f2f1ee"], ["Deep blue", "#333f93"]])),
  plant("daisies", "Ox-eye daisies", "flowers", [80, 80, 60], "#5d8c42", "#f8f6ee", flowering([["White", "#f8f6ee"], ["Pink", "#eba3c0"]])),
  plant("coneflowers", "Coneflowers", "flowers", [75, 75, 95], "#55803c", "#cf6fa0", flowering([["Pink", "#cf6fa0"], ["White", "#f2efe2"], ["Orange", "#ea8038"], ["Yellow", "#f1c93c"]])),
  plant("dahlias", "Dahlias", "flowers", [85, 85, 110], "#4a7438", "#c2264a", flowering([["Crimson", "#c2264a"], ["Orange", "#ee7d35"], ["Cafe au lait", "#eccdb6"], ["Purple", "#7d2a68"], ["Yellow", "#f1c63d"]])),
  plant("sunflowers", "Sunflowers", "flowers", [110, 60, 220], "#64943f", "#f4bd1e", { ...flowering([["Yellow", "#f4bd1e"], ["Rust", "#a8481f"], ["Lemon", "#f3e07a"]]), square: true }),
  plant("poppies", "Poppies", "flowers", [80, 80, 70], "#769a5c", "#d6331f", flowering([["Red", "#d6331f"], ["Orange", "#ef7f2d"], ["Pink", "#eda4a6"], ["Yellow", "#f3cf48"]])),
  plant("sedum", "Sedum", "flowers", [55, 55, 50], "#86a77c", "#b8567a", flowering([["Pink", "#b8567a"], ["Rust", "#9c4a3a"], ["White", "#efece2"]])),
  plant("wildflowers", "Patch of wildflowers", "flowers", [200, 150, 65], "#7f9c50", "#d6402c", { ...flowering([["Poppy red", "#d6402c"], ["Cornflower", "#4d68c8"], ["Pink", "#e08bb0"]]), square: true }),

  // foliage
  plant("pampasGrass", "Pampas grass", "leaves", [180, 180, 240], "#8fa262", "#efe4cb", { parts: ["Leaves", "Plumes"], picks: [["Cream", "#efe4cb"], ["Pink", "#dbb1a8"]] }),
  plant("featherGrass", "Feather grass", "leaves", [55, 55, 60], "#a3b066", "#e0d0a0", { parts: ["Leaves", "Plumes"] }),
  plant("blueFescue", "Blue fescue", "leaves", [35, 35, 28], "#8fa9ac", "#c9bd94", { parts: ["Leaves", "Seed heads"] }),
  plant("fern", "Fern", "leaves", [100, 100, 75], "#558a3a", "#6a5a34", { parts: ["Leaves", "Stalks"] }),
  plant("hosta", "Hosta", "leaves", [80, 80, 50], "#6f9a5c", "#cdb7dc", flowering([["Lilac", "#cdb7dc"], ["White", "#f2f0ec"]], { mainPicks: [["Green", "#6f9a5c"], ["Blue", "#77958c"], ["Lime", "#b3c354"]] })),
  plant("heuchera", "Heuchera", "leaves", [45, 45, 45], "#643540", "#f0d5d6", flowering([["Blush", "#f0d5d6"], ["Coral", "#e0665f"]], { mainPicks: [["Plum", "#643540"], ["Caramel", "#c4813f"], ["Lime", "#b4c24a"], ["Silver", "#8e9a94"]] })),
  plant("gunnera", "Giant rhubarb", "leaves", [260, 260, 190], "#5c8640", "#8f6a4c", { parts: ["Leaves", "Stalks"], overhead: true }),

  // climbers
  plant("climbingRose", "Climbing rose", "climbers", [200, 28, 220], "#4d7436", "#f0b3bf", onWall([["Blush", "#f0b3bf"], ...ROSES.filter(([n]) => n !== "Pink")])),
  plant("wisteria", "Wisteria", "climbers", [320, 40, 250], "#86a552", "#9a86cf", onWall([["Lilac", "#9a86cf"], ["White", "#f3f0ee"], ["Pink", "#e2b3cd"]])),
  plant("clematis", "Clematis", "climbers", [120, 24, 200], "#55803c", "#6a4bb0", onWall([["Purple", "#6a4bb0"], ["Pink", "#e39ac0"], ["White", "#f4f1ee"], ["Red", "#a8274a"]])),
  plant("jasmine", "Jasmine", "climbers", [160, 24, 210], "#3f6d36", "#f8f5ea", onWall([["White", "#f8f5ea"], ["Winter yellow", "#f2d23e"]])),
  plant("honeysuckle", "Honeysuckle", "climbers", [170, 32, 200], "#5f8a48", "#efb27a", onWall([["Peach", "#efb27a"], ["Pink", "#d8658a"], ["Cream", "#f3e6b8"]])),
  plant("bougainvillea", "Bougainvillea", "climbers", [200, 40, 230], "#4d7c38", "#cf2f8a", onWall([["Magenta", "#cf2f8a"], ["Orange", "#ec8240"], ["White", "#f6f2ee"], ["Purple", "#8b3fa4"]])),
  plant("ivy", "Ivy", "climbers", [220, 18, 220], "#3b6233", "#e5e3cd", { parts: ["Leaves", "Leaf edges"], onWallCm: 0 }),
  plant("virginiaCreeper", "Virginia creeper", "climbers", [260, 20, 240], "#a8322a", BARK, { parts: ["Leaves", "Stems"], mainPicks: [["Autumn red", "#a8322a"], ["Summer green", "#5c8a3c"]], onWallCm: 0 }),

  // to eat
  plant("tomatoes", "Tomatoes on canes", "edible", [120, 40, 160], "#55803a", "#d2331f", { parts: ["Leaves", "Tomatoes"], picks: [["Red", "#d2331f"], ["Yellow", "#f2bf2e"], ["Black", "#54242a"]], square: true }),
  plant("runnerBeans", "Runner bean wigwam", "edible", [110, 110, 220], "#5a8c3c", "#d8402c", flowering([["Scarlet", "#d8402c"], ["White", "#f3f0e8"]])),
  plant("strawberries", "Strawberries", "edible", [120, 60, 28], "#4d8338", "#cf2230", { parts: ["Leaves", "Berries"], square: true }),
  plant("raspberries", "Raspberry canes", "edible", [180, 45, 160], "#6d9850", "#c02a4c", { parts: ["Leaves", "Berries"], square: true }),
  plant("blueberry", "Blueberry bush", "edible", [90, 90, 110], "#5d8a48", "#3f4f86", { parts: ["Leaves", "Berries"] }),
  plant("pumpkins", "Pumpkins", "edible", [180, 130, 45], "#5a8a3e", "#e07b24", { parts: ["Leaves", "Pumpkins"], picks: [["Orange", "#e07b24"], ["Blue-grey", "#8d9f9b"], ["Cream", "#ebe0c4"]], square: true }),
  plant("sweetcorn", "Sweetcorn", "edible", [140, 100, 190], "#6d9c44", "#dcc27a", { parts: ["Leaves", "Tassels"], square: true }),
  plant("grapevine", "Grapevine on wires", "edible", [240, 28, 190], "#6f9a42", "#4a2c58", { parts: ["Leaves", "Grapes"], picks: [["Black", "#4a2c58"], ["White", "#b5bf5c"]], onWallCm: 0 }),
  plant("rosemary", "Rosemary", "edible", [70, 70, 75], "#5f7a60", "#8a94d0", flowering([["Blue", "#8a94d0"], ["White", "#f0f0ec"]])),
  plant("herbPlanter", "Tiered herb planter", "edible", [100, 60, 95], "#a87d52", "#5f8f3c", { parts: ["Timber", "Herbs"], mainPicks: TIMBER, square: true }),

  // containers
  plant("flowerPot", "Pot of flowers", "pots", [50, 50, 65], TERRACOTTA, "#e2587c", { parts: ["Pot", "Flowers"], mainPicks: POTS, picks: [["Pink", "#e2587c"], ["Red", "#cf2b2b"], ["Purple", "#7d56b4"], ["White", "#f5f2ea"], ["Orange", "#f08a35"]] }),
  plant("barrelPlanter", "Half-barrel planter", "pots", [75, 75, 90], "#8a6644", "#8a6cc4", { parts: ["Barrel", "Flowers"], picks: [["Lavender", "#8a6cc4"], ["Pink", "#e58ba6"], ["Yellow", "#f0c544"], ["White", "#f5f2ea"]] }),
  plant("potGroup", "Group of planted pots", "pots", [120, 90, 110], TERRACOTTA, "#ec9db5", { parts: ["Pots", "Flowers"], mainPicks: POTS, square: true }),
  plant("hangingBasket", "Hanging basket", "pots", [45, 45, 75], "#33363a", "#e0567e", { parts: ["Bracket", "Flowers"], picks: [["Pink", "#e0567e"], ["Red", "#cf2b2b"], ["Purple", "#7d56b4"], ["White", "#f5f2ea"]], onWallCm: 135 }),
  plant("windowBox", "Window box", "pots", [100, 24, 42], "#4b4e50", "#cf2b2b", { parts: ["Box", "Flowers"], mainPicks: [["Charcoal", "#4b4e50"], ["White", "#efece5"], ["Terracotta", TERRACOTTA], ["Oak", "#8a6a4a"]], picks: [["Geranium red", "#cf2b2b"], ["Pink", "#ea8fae"], ["White", "#f5f2ea"], ["Purple", "#7d56b4"]], onWallCm: 70 }),
];
