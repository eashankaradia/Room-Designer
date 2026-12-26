/**
 * The things that can be put away in storage: clothes on a rail, plates on a
 * shelf, socks in a drawer. Each is drawn from its `look` by
 * viewport/furniture/storage/buildStuff.ts; to add one, add a line here.
 */

export type StuffPlace = "rail" | "shelf" | "drawer";

/** How a thing is drawn. Sizes in cm; pairs are smallest and largest. */
export type Look =
  | { as: "hang"; garment: "shirt" | "dress" | "coat" | "trousers" }
  /** Folded, one on another. */
  | { as: "fold"; w: number; d: number; h: number }
  /** Rolled up, lying front to back. */
  | { as: "roll"; r: number; len: number }
  /** Standing side by side, spines out: books, files, records. */
  | { as: "spines"; t: [number, number]; h: [number, number]; d: number; label?: boolean }
  /** Boxes, stacked as high as fits (or up to `high`). */
  | { as: "box"; w: number; h: number; d: number; high?: number; lid?: boolean; label?: boolean; handle?: boolean }
  | { as: "basket"; w: number; h: number; d: number }
  /** Round things: tins, jars, mugs, bottles. `r` and `h` for one. */
  | { as: "round"; r: number; h: number; cap?: string; neck?: number; high?: number; glass?: boolean; ear?: boolean; flare?: number; spray?: boolean }
  | { as: "plates"; r: number; t: number; high: number; bowl?: boolean }
  | { as: "pans" }
  | { as: "cutlery" }
  | { as: "shoes"; kind: "heels" | "trainers" | "ankleBoots" | "flats" }
  | { as: "bags" }
  | { as: "hats" }
  | { as: "suitcase" }
  | { as: "toys" }
  | { as: "jewellery" }
  | { as: "cushions" }
  | { as: "tools" }
  | { as: "pencils" }
  /** Things to look at: only one or two in a stretch of shelf, with space around them. */
  | { as: "plant" }
  | { as: "frames" }
  | { as: "ornaments" };

export interface Stuff {
  kind: string;
  label: string;
  group: string;
  places: StuffPlace[];
  look: Look;
  colors: string[];
}

const S: StuffPlace[] = ["shelf"];
const D: StuffPlace[] = ["drawer"];
const SD: StuffPlace[] = ["shelf", "drawer"];
const R: StuffPlace[] = ["rail"];

const CLOTH = ["#3d4a5c", "#d8d0c2", "#7d2f35", "#efeae0", "#39463d", "#b08c63", "#6d8096", "#d6b0a2"];
const WHITES = ["#f4f1ea", "#e4e9ea", "#dfd6c6"];
const LINEN = ["#e9e3d8", "#c9d2d3", "#d8c3b4", "#aebba8"];
const CHINA = ["#f3f0e9", "#dfe5e4", "#cdd9d7"];
const PRINT = ["#7d3b32", "#2f4858", "#d9cfbd", "#41584f", "#b98a4a", "#3a3836", "#8c9aa5", "#5b4a63"];
const BRIGHT = ["#c8553d", "#3f7cac", "#e0a93b", "#5f9e6e", "#8a5a9e", "#e6e1d6"];
const CARD = ["#c9a77c", "#bf9c70", "#d3b48c"];
const LEATHER = ["#2a2422", "#8b5a35", "#7a2b32", "#c4a27c", "#3b4a5a"];

const list = (group: string, rows: Array<[kind: string, label: string, places: StuffPlace[], look: Look, colors: string[]]>): Stuff[] => rows.map(([kind, label, places, look, colors]) => ({ kind, label, group, places, look, colors }));

export const STUFF: Stuff[] = [
  ...list("Clothes", [
    ["shirts", "Shirts and tops", R, { as: "hang", garment: "shirt" }, ["#efeae0", "#6d8096", "#d6b0a2", "#3d4a5c", "#c9d2d3"]],
    ["dresses", "Dresses", R, { as: "hang", garment: "dress" }, ["#7d2f35", "#39463d", "#d6b0a2", "#2b2a2c", "#c7a35a"]],
    ["coats", "Coats and jackets", R, { as: "hang", garment: "coat" }, ["#2b2a2c", "#b08c63", "#3d4a5c", "#4f5a4a"]],
    ["suits", "Suits", R, { as: "hang", garment: "coat" }, ["#2c3340", "#3a3a3d", "#54565c"]],
    ["hungTrousers", "Trousers and skirts", R, { as: "hang", garment: "trousers" }, ["#2b2a2c", "#8b7f6c", "#3d4a5c", "#a9a4a0"]],
    ["jumpers", "Jumpers", SD, { as: "fold", w: 31, d: 32, h: 5 }, CLOTH],
    ["tshirts", "T-shirts", SD, { as: "fold", w: 24, d: 28, h: 2.6 }, ["#efeae0", "#2b2a2c", "#6d8096", "#8a9a7b", "#c7a35a"]],
    ["jeans", "Jeans", SD, { as: "fold", w: 27, d: 32, h: 4 }, ["#3c5370", "#2b3a50", "#5f7b99", "#26282d"]],
    ["pyjamas", "Pyjamas", SD, { as: "fold", w: 25, d: 28, h: 3.4 }, ["#c9d2d3", "#d8b9b6", "#e9e3d8", "#7f93a8"]],
    ["gymKit", "Gym kit", SD, { as: "fold", w: 24, d: 26, h: 2.8 }, ["#26282d", "#5b6470", "#c8553d", "#3f7cac"]],
    ["babyClothes", "Baby clothes", SD, { as: "fold", w: 17, d: 19, h: 2.4 }, ["#f3e3d6", "#cfe0e4", "#f1d7dc", "#e7e6c8"]],
    ["underwear", "Underwear", SD, { as: "roll", r: 3, len: 11 }, ["#efeae0", "#2b2a2c", "#d6b0a2", "#a9a4a0"]],
    ["socks", "Socks", SD, { as: "roll", r: 3.4, len: 8 }, ["#3d4a5c", "#d8d0c2", "#7d2f35", "#2b2a2c", "#8a9a7b"]],
    ["scarves", "Scarves", SD, { as: "roll", r: 4.4, len: 22 }, ["#7d2f35", "#c9b190", "#5f6f62", "#3d4a5c"]],
    ["belts", "Belts and ties", SD, { as: "round", r: 4, h: 4, high: 1 }, ["#3a2a20", "#8b5a35", "#23262b", "#7d2f35"]],
  ]),
  ...list("Shoes and accessories", [
    ["trainers", "Trainers", S, { as: "shoes", kind: "trainers" }, ["#f1efea", "#3b4a5a", "#c9c2b5"]],
    ["heels", "Heels", S, { as: "shoes", kind: "heels" }, LEATHER],
    ["boots", "Boots", S, { as: "shoes", kind: "ankleBoots" }, LEATHER],
    ["flats", "Flat shoes", SD, { as: "shoes", kind: "flats" }, LEATHER],
    ["shoeBoxes", "Shoe boxes", S, { as: "box", w: 20, h: 12, d: 32, lid: true, label: true }, ["#e4ded3", "#b98f86", "#4f5a63"]],
    ["handbags", "Handbags", S, { as: "bags" }, ["#a8683f", "#2b2725", "#8e3038", "#c9b190"]],
    ["hats", "Hats", S, { as: "hats" }, ["#d3bc97", "#3a3836", "#8b6f55"]],
    ["jewellery", "Jewellery", SD, { as: "jewellery" }, ["#5d3f3a", "#e5d3c2"]],
    ["suitcases", "Suitcases", S, { as: "suitcase" }, ["#5b3a24", "#4d5f58", "#3b4a5a"]],
  ]),
  ...list("Bedding and bathroom", [
    ["bedding", "Bed linen", SD, { as: "fold", w: 36, d: 34, h: 5 }, LINEN],
    ["duvets", "Duvets and blankets", SD, { as: "fold", w: 46, d: 40, h: 11 }, ["#f1ede4", "#c9d2d3", "#b9a58a"]],
    ["pillows", "Pillows and cushions", S, { as: "cushions" }, ["#f1ede4", "#b9a58a", "#8f9a83"]],
    ["towels", "Towels", SD, { as: "fold", w: 30, d: 32, h: 5.4 }, ["#f4f1ea", "#9db1b5", "#c9b190", "#6f7f78"]],
    ["rolledTowels", "Rolled towels", SD, { as: "roll", r: 6, len: 28 }, ["#f4f1ea", "#9db1b5", "#c9b190"]],
    ["toiletRolls", "Toilet rolls", SD, { as: "round", r: 5.4, h: 10 }, ["#fbfaf6"]],
    ["toiletries", "Toiletries", SD, { as: "round", r: 3, h: 17, cap: "#f4f1ea", high: 1 }, ["#8fb0ad", "#e5c3b4", "#d8d0c2", "#5f7b84"]],
    ["makeup", "Make-up", SD, { as: "round", r: 1.8, h: 8, cap: "#c9a24a", high: 1 }, ["#d9a08c", "#2b2523", "#b5655a"]],
    ["firstAid", "Medicines and first aid", SD, { as: "box", w: 26, h: 15, d: 18, high: 1, handle: true, label: true }, ["#f2efe9", "#3f8a63"]],
  ]),
  ...list("Kitchen", [
    ["plates", "Plates", SD, { as: "plates", r: 13, t: 1.3, high: 9 }, CHINA],
    ["bowls", "Bowls", SD, { as: "plates", r: 8, t: 2, high: 5, bowl: true }, CHINA],
    ["mugs", "Mugs", SD, { as: "round", r: 4.2, h: 9.5, high: 1, ear: true }, ["#f3f0e9", "#6f8c94", "#c78c5b", "#39463d", "#d9b7a6"]],
    ["glasses", "Glasses", S, { as: "round", r: 3.8, h: 13, high: 1, glass: true, flare: 1.12 }, ["#dfeaec"]],
    ["pans", "Pots and pans", SD, { as: "pans" }, ["#3a3a3c", "#b6b9bb", "#8d3a30"]],
    ["cutlery", "Cutlery", D, { as: "cutlery" }, ["#b98f62"]],
    ["foodTubs", "Food tubs", SD, { as: "box", w: 17, h: 7.5, d: 13, lid: true, high: 4 }, ["#dfe8ea", "#cfdde2"]],
    ["teaTowels", "Tea towels", SD, { as: "fold", w: 20, d: 24, h: 1.6 }, ["#efeae0", "#6d8096", "#c78c5b", "#8a9a7b"]],
    ["wine", "Wine and spirits", S, { as: "round", r: 3.8, h: 30, neck: 1.4, high: 1 }, ["#2f4a35", "#5a3420", "#23282c", "#b9c4bd"]],
    ["appliances", "Small appliances", S, { as: "box", w: 26, h: 22, d: 22, high: 1, lid: true }, ["#d9d6cf", "#3a3a3c", "#a34a3c"]],
  ]),
  ...list("Food", [
    ["tins", "Tins", SD, { as: "round", r: 3.7, h: 10.5, cap: "#c9ccce" }, ["#b8432f", "#3f7c56", "#d99a2b", "#efe7d6", "#355f8a"]],
    ["jars", "Jars", SD, { as: "round", r: 4.4, h: 14, cap: "#b58d62", high: 2 }, ["#d9b27a", "#a5603a", "#efe3c8", "#7a8a4f"]],
    ["cereal", "Cereal and packets", S, { as: "spines", t: [6, 8], h: [26, 32], d: 19 }, BRIGHT],
    ["pasta", "Pasta and rice", S, { as: "round", r: 5, h: 26, cap: "#c9ccce", high: 1 }, ["#e8c987", "#efe7d6", "#c99b5a"]],
    ["spices", "Herbs and spices", SD, { as: "round", r: 2.3, h: 9, cap: "#2b2725", high: 2 }, ["#a5502c", "#7a8a4f", "#d9a02b", "#5a3420"]],
    ["snacks", "Snacks", SD, { as: "box", w: 15, h: 7, d: 12, high: 3 }, BRIGHT],
    ["bottles", "Oils and sauces", S, { as: "round", r: 3.2, h: 25, neck: 1.3, cap: "#2b2725", high: 1 }, ["#c9a13a", "#5a3420", "#a5342a", "#7a8a4f"]],
    ["milk", "Milk and juice", S, { as: "box", w: 8, h: 23, d: 8, high: 1, lid: true }, ["#f4f6f6", "#e59a2f", "#4f86b5"]],
    ["fruit", "Fruit and vegetables", SD, { as: "round", r: 3.8, h: 7.4, high: 1, flare: 0 }, ["#b8432f", "#d99a2b", "#6f9a45", "#8fae4d"]],
  ]),
  ...list("Living and work", [
    ["books", "Books", SD, { as: "spines", t: [2, 4.4], h: [18, 27], d: 16 }, PRINT],
    ["cookbooks", "Cookbooks", S, { as: "spines", t: [2.4, 4.6], h: [24, 29], d: 20 }, ["#c8553d", "#f1ebe0", "#5f9e6e", "#3a3836", "#d9a02b"]],
    ["magazines", "Magazines", SD, { as: "fold", w: 22, d: 29, h: 0.9 }, BRIGHT],
    ["files", "Files and paperwork", SD, { as: "spines", t: [6, 7.6], h: [31, 31.8], d: 26, label: true }, ["#2f4858", "#3a3836", "#8c9aa5", "#7d3b32"]],
    ["photoAlbums", "Photo albums", SD, { as: "spines", t: [4, 6], h: [27, 30], d: 25, label: true }, ["#5b3a24", "#39463d", "#7a2b32", "#d8c9b4"]],
    ["records", "Records", S, { as: "spines", t: [0.5, 0.9], h: [31, 31.4], d: 31 }, PRINT],
    ["films", "Films and games discs", SD, { as: "spines", t: [1.3, 1.6], h: [18.6, 19], d: 13.5 }, ["#26282d", "#2f5d8a", "#3f7c56", "#8e3038"]],
    ["boardGames", "Board games", SD, { as: "box", w: 30, h: 6, d: 28, high: 5, label: true }, BRIGHT],
    ["toys", "Toys", SD, { as: "toys" }, BRIGHT],
    ["artSupplies", "Pens and art supplies", SD, { as: "pencils" }, BRIGHT],
    ["gadgets", "Chargers and gadgets", SD, { as: "round", r: 5, h: 2.4, high: 1 }, ["#26282d", "#f1efea", "#8d9094"]],
    ["candles", "Candles", SD, { as: "round", r: 3.8, h: 8.5, high: 1 }, ["#f1e6d2", "#d8b9b6", "#aebba8"]],
    ["vases", "Vases", S, { as: "round", r: 6, h: 24, neck: 3, high: 1 }, ["#b49a7d", "#e9e3d8", "#3a3836", "#8f9a83"]],
  ]),
  ...list("To look at", [
    ["plants", "Small plants", S, { as: "plant" }, ["#e9e3d8", "#b5653a", "#3a3836", "#8f9a83"]],
    ["photoFrames", "Photos in frames", S, { as: "frames" }, ["#2b2725", "#b58d62", "#f1efea", "#c9a24a"]],
    ["ornaments", "Ornaments", S, { as: "ornaments" }, ["#e9e3d8", "#b49a7d", "#3a3836", "#a5603a", "#8f9a83"]],
  ]),
  ...list("Garage and shed", [
    ["paint", "Paint tins", SD, { as: "round", r: 8, h: 17, cap: "#c3c6c8", high: 2 }, ["#e9e6df", "#3f6f8c", "#b8432f", "#5f7a52", "#d9a02b"]],
    ["powerTools", "Power tools", SD, { as: "box", w: 34, h: 14, d: 28, high: 2, handle: true, label: true }, ["#26282a", "#2f5a86", "#d9a02b", "#3f6f5a"]],
    ["screws", "Screws and fixings", SD, { as: "round", r: 3.6, h: 9, cap: "#26282a", high: 2, glass: true }, ["#c9ced0", "#b8a888", "#d3d6d8"]],
    ["sprayPaint", "Spray cans", SD, { as: "round", r: 3.3, h: 20, neck: 1.5, cap: "#f4f3ef", high: 1 }, ["#b8432f", "#2f5a86", "#26282a", "#d9a02b", "#3f7c56"]],
    ["carCare", "Oil and car cleaning", SD, { as: "round", r: 5.2, h: 25, neck: 2, cap: "#26282a", high: 1 }, ["#2f5a86", "#b8432f", "#d9a02b", "#3a3d40", "#3f7c56"]],
    ["sportsBalls", "Balls", SD, { as: "round", r: 11, h: 22, high: 1, flare: 0 }, ["#f1efea", "#d9742b", "#3f7cac", "#cbd84a"]],
    ["camping", "Tents and sleeping bags", SD, { as: "roll", r: 9, len: 42 }, ["#4b6652", "#2f5a86", "#d9742b", "#6b4a63"]],
    ["gardenBits", "Garden bits and pots", SD, { as: "round", r: 7, h: 13, high: 2, flare: 1.35 }, ["#b5653a", "#a85a33", "#c07a50"]],
  ]),
  ...list("Around the house", [
    ["cleaning", "Cleaning products", SD, { as: "round", r: 3.8, h: 26, neck: 1.6, spray: true, high: 1 }, ["#4f9bb5", "#8cbf5a", "#e0a93b", "#e8e4dc"]],
    ["laundry", "Washing powder", S, { as: "box", w: 20, h: 25, d: 13, high: 1, label: true }, ["#3f7cac", "#f1efea", "#5f9e6e"]],
    ["tools", "Tools", SD, { as: "tools" }, ["#c8412f", "#2f4858"]],
    ["lightBulbs", "Light bulbs and batteries", SD, { as: "box", w: 7, h: 11, d: 7, high: 2 }, ["#f4efe2", "#e0a93b", "#3f7cac"]],
    ["decorations", "Christmas decorations", SD, { as: "round", r: 4, h: 7.8, high: 1, flare: 0 }, ["#a5282f", "#2f6b45", "#c9a24a", "#d5d7d8"]],
    ["storageBoxes", "Storage boxes", SD, { as: "box", w: 32, h: 18, d: 30, lid: true, label: true, high: 3 }, [...CARD, ...WHITES]],
    ["baskets", "Baskets", S, { as: "basket", w: 31, h: 20, d: 28 }, ["#c2a06c", "#a98453", "#d3bc97"]],
  ]),
];

export const STUFF_BY_KIND: Record<string, Stuff> = Object.fromEntries(STUFF.map((s) => [s.kind, s]));

/** What can go in a place, under its headings. */
export function stuffFor(place: StuffPlace, search = ""): Array<{ group: string; items: Stuff[] }> {
  const q = search.trim().toLowerCase();
  const fits = STUFF.filter((s) => s.places.includes(place) && (!q || s.label.toLowerCase().includes(q) || s.group.toLowerCase().includes(q)));
  return [...new Set(fits.map((s) => s.group))].map((group) => ({ group, items: fits.filter((s) => s.group === group) }));
}
