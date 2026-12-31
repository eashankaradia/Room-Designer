import type { DecorKind, FurniturePlacement, ProceduralParams } from "../types";
import { CANDLE_KINDS } from "./ornaments";

/**
 * Home items: the small things that make a room lived in (a record player on
 * the sideboard, books, a speaker, a vase of flowers, a throw on the sofa).
 * Each is a "decoration" placement with params.decor saying what it is, at a
 * typical UK retail size. The 3D models live in viewport/furniture/DecorModel
 * and always fill exactly these dimensions, so every size stays editable.
 */

export type DecorGroup = "tech" | "music" | "books" | "candles" | "decor" | "boxes" | "soft" | "kitchen" | "bathroom" | "desk" | "pets" | "games" | "christmas" | "garage" | "dressing" | "smart";

export const DECOR_GROUPS: Record<DecorGroup, string> = {
  tech: "Tech",
  music: "Music",
  books: "Books and photos",
  candles: "Candles",
  decor: "Vases, ornaments and clocks",
  boxes: "Little boxes and trays",
  soft: "Throws and baskets",
  kitchen: "On the kitchen worktop and table",
  bathroom: "Bathroom bits",
  desk: "On the desk",
  pets: "Pets",
  games: "Games",
  christmas: "Christmas",
  garage: "Tools and garage bits",
  smart: "Smart home and plugs",
  dressing: "Clothes, jewellery and make-up",
};

export interface DecorPreset {
  kind: DecorKind;
  name: string;
  group: DecorGroup;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  color: string;
  accentColor: string;
  round?: boolean;
  finish?: FurniturePlacement["finish"];
}

/**
 * In the order the Add menu lists them. To add a home item: add its id to
 * DecorKind in types.ts, one line here, and its model to DecorModel.tsx
 * (TypeScript points at the model if it's missing). An icon and a name hint
 * for imported products are optional.
 */
export const DECOR: DecorPreset[] = [
  { kind: "smartHub", name: "Smart home hub", group: "smart", widthCm: 11, depthCm: 11, heightCm: 3.5, color: "#f4f3ef", accentColor: "#c4c3bd", round: true },
  { kind: "indoorCamera", name: "Indoor camera", group: "smart", widthCm: 6, depthCm: 6, heightCm: 10, color: "#f4f3ef", accentColor: "#1b1c1d" },
  { kind: "energyDisplay", name: "Smart meter display", group: "smart", widthCm: 13, depthCm: 7, heightCm: 9.5, color: "#f4f3ef", accentColor: "#c4c3bd" },
  { kind: "airMonitor", name: "Air quality monitor", group: "smart", widthCm: 8, depthCm: 5, heightCm: 8, color: "#e9e6df", accentColor: "#1b1c1d" },
  { kind: "extensionLead", name: "Extension lead", group: "smart", widthCm: 40, depthCm: 10, heightCm: 4, color: "#f4f3ef", accentColor: "#c0332b" },
  { kind: "gamesConsole", name: "Games console and controller", group: "tech", widthCm: 40, depthCm: 26, heightCm: 10, color: "#eceae6", accentColor: "#1c1c1e" },
  { kind: "soundbar", name: "Soundbar", group: "tech", widthCm: 100, depthCm: 12, heightCm: 7, color: "#232325", accentColor: "#3b3b3d" },
  { kind: "router", name: "Wi-Fi router", group: "tech", widthCm: 24, depthCm: 7, heightCm: 17, color: "#f1f0ec", accentColor: "#2f9e5f" },
  { kind: "smartDisplay", name: "Smart display", group: "tech", widthCm: 21, depthCm: 11, heightCm: 14, color: "#3f4144", accentColor: "#9db8c9" },
  { kind: "projector", name: "Projector", group: "tech", widthCm: 30, depthCm: 24, heightCm: 11, color: "#efeeea", accentColor: "#26272a" },
  { kind: "portableProjector", name: "Portable projector", group: "tech", widthCm: 17, depthCm: 13, heightCm: 19, color: "#f1f0ec", accentColor: "#2b2c2f" },
  { kind: "robotVacuum", name: "Robot vacuum on its dock", group: "tech", widthCm: 38, depthCm: 48, heightCm: 42, color: "#f0efeb", accentColor: "#26272a" },
  { kind: "airPurifier", name: "Air purifier", group: "tech", widthCm: 27, depthCm: 27, heightCm: 54, color: "#f1f0ec", accentColor: "#c7c4bc", round: true },
  { kind: "towerFan", name: "Tower fan", group: "tech", widthCm: 28, depthCm: 28, heightCm: 100, color: "#e9e8e4", accentColor: "#6f7276", round: true },
  // turntable with its dust lid closed (Audio-Technica / Pro-Ject sized)
  { kind: "recordPlayer", name: "Record player", group: "music", widthCm: 42, depthCm: 35, heightCm: 14, color: "#6b4a33", accentColor: "#1d1c1b" },
  // a 12" LP sleeve is 31.4 cm square
  { kind: "records", name: "Record crate", group: "music", widthCm: 36, depthCm: 34, heightCm: 30, color: "#b58d62", accentColor: "#2d2a27" },
  { kind: "speaker", name: "Bookshelf speaker", group: "music", widthCm: 17, depthCm: 24, heightCm: 30, color: "#2d2a27", accentColor: "#4a4744" },
  { kind: "smartSpeaker", name: "Smart speaker", group: "music", widthCm: 10, depthCm: 10, heightCm: 15, color: "#d8d3ca", accentColor: "#3a3836", round: true },
  { kind: "radio", name: "Retro radio", group: "music", widthCm: 28, depthCm: 12, heightCm: 17, color: "#8a6a4c", accentColor: "#e9e2d2" },
  { kind: "booksStack", name: "Stack of books", group: "books", widthCm: 30, depthCm: 23, heightCm: 12, color: "#8c5a4a", accentColor: "#2f4858" },
  { kind: "booksRow", name: "Books with bookends", group: "books", widthCm: 45, depthCm: 20, heightCm: 25, color: "#41584f", accentColor: "#3a3836" },
  { kind: "photoFrame", name: "Photo frame", group: "books", widthCm: 15, depthCm: 8, heightCm: 20, color: "#2d2a27", accentColor: "#f4f1ea" },
  { kind: "vase", name: "Vase", group: "decor", widthCm: 20, depthCm: 20, heightCm: 35, color: "#b49a7d", accentColor: "#b49a7d", round: true },
  { kind: "ornament", name: "Ornament (sculpture)", group: "decor", widthCm: 22, depthCm: 10, heightCm: 21, color: "#e2dacb", accentColor: "#b9a67c" },
  { kind: "flowers", name: "Vase of flowers", group: "decor", widthCm: 30, depthCm: 30, heightCm: 50, color: "#e8e4dc", accentColor: "#e7a3a8", round: true },
  { kind: "candles", name: "Three candles", group: "candles", widthCm: 26, depthCm: 10, heightCm: 20, color: "#f2ede2", accentColor: "#b9a67c" },
  { kind: "bowl", name: "Fruit bowl", group: "decor", widthCm: 30, depthCm: 30, heightCm: 12, color: "#c7b49b", accentColor: "#d4a04a", round: true },
  { kind: "clock", name: "Mantel clock", group: "decor", widthCm: 22, depthCm: 7, heightCm: 22, color: "#2d2a27", accentColor: "#f4f1ea" },
  // little boxes to stand on furniture and shelves (lib/furniture/littleBoxes.ts)
  { kind: "trinketBox", name: "Wooden trinket box", group: "boxes", widthCm: 17, depthCm: 12, heightCm: 9, color: "#6b4a33", accentColor: "#c9a24a", finish: { main: "walnut" } },
  { kind: "leatherBox", name: "Stitched leather box", group: "boxes", widthCm: 22, depthCm: 16, heightCm: 9, color: "#8a5a36", accentColor: "#c9a24a", finish: { main: "leather" } },
  { kind: "inlayBox", name: "Inlaid pattern box", group: "boxes", widthCm: 20, depthCm: 14, heightCm: 9, color: "#2f4858", accentColor: "#f1ebdd" },
  { kind: "glassBox", name: "Glass and brass box", group: "boxes", widthCm: 17, depthCm: 12, heightCm: 10, color: "#c9a24a", accentColor: "#c9a24a" },
  { kind: "ringBox", name: "Velvet ring box", group: "boxes", widthCm: 6, depthCm: 6, heightCm: 5, color: "#41584f", accentColor: "#c9a24a", finish: { main: "velvet" } },
  { kind: "marbleBox", name: "Marble box with a knob", group: "boxes", widthCm: 16, depthCm: 11, heightCm: 9, color: "#efebe5", accentColor: "#c9a24a", finish: { main: "marble" } },
  { kind: "roundBox", name: "Round ribbed china box", group: "boxes", widthCm: 12, depthCm: 12, heightCm: 12, color: "#e9e4da", accentColor: "#c9a24a", round: true },
  { kind: "nestBoxes", name: "Three little boxes in a stack", group: "boxes", widthCm: 20, depthCm: 16, heightCm: 24, color: "#8f9a83", accentColor: "#d9b7ae" },
  { kind: "bookBox", name: "Box that looks like books", group: "boxes", widthCm: 24, depthCm: 17, heightCm: 9, color: "#7d3b32", accentColor: "#c9a24a", finish: { main: "leather" } },
  { kind: "wovenBox", name: "Woven box with a lid", group: "boxes", widthCm: 26, depthCm: 19, heightCm: 13, color: "#c2a06c", accentColor: "#7a5236", finish: { accent: "leather" } },
  { kind: "linenBox", name: "Linen box with a label", group: "boxes", widthCm: 30, depthCm: 22, heightCm: 15, color: "#d8cfbf", accentColor: "#b8934f", finish: { main: "linen" } },
  { kind: "tissueBox", name: "Tissue box", group: "boxes", widthCm: 14, depthCm: 14, heightCm: 18, color: "#b58d62", accentColor: "#b8934f", finish: { main: "oak" } },
  { kind: "valetTray", name: "Valet tray with watch, wallet and keys", group: "boxes", widthCm: 28, depthCm: 20, heightCm: 6, color: "#6b4a33", accentColor: "#c9a24a", finish: { main: "walnut" } },
  { kind: "throw", name: "Folded throw", group: "soft", widthCm: 45, depthCm: 32, heightCm: 8, color: "#b88a6a", accentColor: "#efe6d6" },
  { kind: "basket", name: "Storage basket", group: "soft", widthCm: 40, depthCm: 40, heightCm: 35, color: "#c2a06c", accentColor: "#8b6a43", round: true },
  // the kitchen, the bathroom, the desk, pets, games and Christmas (models: viewport/furniture/household/buildSmall.ts)
  { kind: "standMixer", name: "Stand mixer", group: "kitchen", widthCm: 36, depthCm: 21, heightCm: 36, color: "#b8473f", accentColor: "#c9ccce" },
  { kind: "airFryer", name: "Air fryer", group: "kitchen", widthCm: 28, depthCm: 36, heightCm: 32, color: "#2b2b2d", accentColor: "#8d9094" },
  { kind: "blender", name: "Blender", group: "kitchen", widthCm: 18, depthCm: 20, heightCm: 40, color: "#e9e6df", accentColor: "#8d9094" },
  { kind: "knifeBlock", name: "Knife block", group: "kitchen", widthCm: 13, depthCm: 17, heightCm: 34, color: "#8a6a4c", accentColor: "#2b2826" },
  { kind: "utensils", name: "Pot of cooking utensils", group: "kitchen", widthCm: 16, depthCm: 16, heightCm: 34, color: "#e4dfd4", accentColor: "#b58d62", round: true },
  { kind: "choppingBoards", name: "Chopping boards", group: "kitchen", widthCm: 34, depthCm: 12, heightCm: 42, color: "#b58d62", accentColor: "#6b4a33" },
  { kind: "breadBin", name: "Bread bin", group: "kitchen", widthCm: 38, depthCm: 22, heightCm: 20, color: "#e4dfd4", accentColor: "#b58d62" },
  { kind: "kitchenRoll", name: "Kitchen roll on a holder", group: "kitchen", widthCm: 15, depthCm: 15, heightCm: 33, color: "#b58d62", accentColor: "#8d9094", round: true },
  { kind: "dishRack", name: "Dish rack with plates", group: "kitchen", widthCm: 44, depthCm: 32, heightCm: 30, color: "#d5d7d8", accentColor: "#7f93a0" },
  { kind: "casserole", name: "Casserole pot", group: "kitchen", widthCm: 31, depthCm: 24, heightCm: 17, color: "#2f5d62", accentColor: "#c9a24a" },
  { kind: "teaTray", name: "Teapot and mugs on a tray", group: "kitchen", widthCm: 42, depthCm: 28, heightCm: 17, color: "#8fa39a", accentColor: "#b58d62" },
  { kind: "wineGlasses", name: "Wine bottle and two glasses", group: "kitchen", widthCm: 30, depthCm: 15, heightCm: 32, color: "#2f4632", accentColor: "#7d2f35" },
  { kind: "placeSetting", name: "Place setting", group: "kitchen", widthCm: 45, depthCm: 32, heightCm: 16, color: "#f3f0e9", accentColor: "#8f9a83" },
  { kind: "cakeStand", name: "Cake under a glass dome", group: "kitchen", widthCm: 30, depthCm: 30, heightCm: 28, color: "#efe6da", accentColor: "#c58a92", round: true },
  { kind: "foodProcessor", name: "Food processor", group: "kitchen", widthCm: 26, depthCm: 22, heightCm: 41, color: "#c9ccce", accentColor: "#2b2b2d" },
  { kind: "slowCooker", name: "Slow cooker", group: "kitchen", widthCm: 40, depthCm: 27, heightCm: 26, color: "#c9ccce", accentColor: "#2b2b2d" },
  { kind: "juicer", name: "Citrus press", group: "kitchen", widthCm: 19, depthCm: 22, heightCm: 40, color: "#c9ccce", accentColor: "#d98a2f" },
  { kind: "storageJars", name: "Glass storage jars", group: "kitchen", widthCm: 40, depthCm: 13, heightCm: 26, color: "#b58d62", accentColor: "#e4cf9f" },
  { kind: "spiceRack", name: "Spice rack", group: "kitchen", widthCm: 32, depthCm: 13, heightCm: 27, color: "#b58d62", accentColor: "#2b2b2d" },
  { kind: "saucepans", name: "Set of saucepans", group: "kitchen", widthCm: 42, depthCm: 24, heightCm: 27, color: "#b87346", accentColor: "#c9a24a" },
  { kind: "fryingPan", name: "Frying pan", group: "kitchen", widthCm: 48, depthCm: 28, heightCm: 8, color: "#2b2b2d", accentColor: "#8a6a4c" },
  { kind: "mugTree", name: "Mug tree with mugs", group: "kitchen", widthCm: 26, depthCm: 26, heightCm: 36, color: "#b58d62", accentColor: "#8fa39a", round: true },
  { kind: "platesBowls", name: "Stacks of plates and bowls", group: "kitchen", widthCm: 46, depthCm: 27, heightCm: 16, color: "#f3f0e9", accentColor: "#7f93a0" },
  { kind: "oilBottles", name: "Oil and vinegar on a tray", group: "kitchen", widthCm: 30, depthCm: 14, heightCm: 30, color: "#b58d62", accentColor: "#5f6f3a" },
  { kind: "fruitStand", name: "Two-tier fruit stand", group: "kitchen", widthCm: 30, depthCm: 30, heightCm: 40, color: "#2d2a27", accentColor: "#d9762f", round: true },
  { kind: "herbPots", name: "Herbs in pots", group: "kitchen", widthCm: 42, depthCm: 14, heightCm: 27, color: "#c07a55", accentColor: "#5f7a52" },
  { kind: "kitchenScales", name: "Kitchen scales with a bowl", group: "kitchen", widthCm: 24, depthCm: 24, heightCm: 27, color: "#a9c4bf", accentColor: "#c9ccce" },
  { kind: "cafetiere", name: "Cafetière", group: "kitchen", widthCm: 16, depthCm: 11, heightCm: 24, color: "#c9ccce", accentColor: "#2b2b2d" },
  { kind: "cookbookStand", name: "Cookbook on a stand", group: "kitchen", widthCm: 38, depthCm: 18, heightCm: 28, color: "#b58d62", accentColor: "#c4574c" },
  { kind: "saltPepper", name: "Salt and pepper mills", group: "kitchen", widthCm: 15, depthCm: 7, heightCm: 22, color: "#6b4a33", accentColor: "#e6d3b1" },
  { kind: "towels", name: "Folded towels", group: "bathroom", widthCm: 36, depthCm: 26, heightCm: 24, color: "#e9e4da", accentColor: "#8fa3a6" },
  { kind: "soapSet", name: "Soap and toothbrushes on a tray", group: "bathroom", widthCm: 26, depthCm: 12, heightCm: 21, color: "#d9cfc0", accentColor: "#8d9094" },
  { kind: "bathroomScales", name: "Bathroom scales", group: "bathroom", widthCm: 30, depthCm: 30, heightCm: 3, color: "#f1f0ec", accentColor: "#2b2b2d" },
  { kind: "toiletBrush", name: "Toilet brush", group: "bathroom", widthCm: 11, depthCm: 11, heightCm: 40, color: "#efeeea", accentColor: "#8d9094", round: true },
  { kind: "printer", name: "Printer", group: "desk", widthCm: 44, depthCm: 36, heightCm: 20, color: "#efeeea", accentColor: "#2b2b2d" },
  { kind: "keyboardMouse", name: "Keyboard and mouse", group: "desk", widthCm: 58, depthCm: 15, heightCm: 4, color: "#e9e8e4", accentColor: "#c7c8ca" },
  { kind: "deskTidy", name: "Desk tidy with pens", group: "desk", widthCm: 24, depthCm: 13, heightCm: 18, color: "#b58d62", accentColor: "#2f4858" },
  { kind: "globe", name: "Globe", group: "desk", widthCm: 27, depthCm: 25, heightCm: 36, color: "#7fa3b3", accentColor: "#6b4a33" },
  { kind: "sewingMachine", name: "Sewing machine", group: "desk", widthCm: 42, depthCm: 20, heightCm: 31, color: "#f1f0ec", accentColor: "#8fb0a8" },
  { kind: "fishTank", name: "Fish tank", group: "pets", widthCm: 70, depthCm: 32, heightCm: 42, color: "#2b2b2d", accentColor: "#e08a3c" },
  { kind: "petBowls", name: "Pet bowls on a mat", group: "pets", widthCm: 48, depthCm: 28, heightCm: 7, color: "#c9ccce", accentColor: "#6f7f78" },
  { kind: "chessSet", name: "Chess set", group: "games", widthCm: 40, depthCm: 40, heightCm: 10, color: "#6b4a33", accentColor: "#e6d3b1" },
  { kind: "presents", name: "Pile of presents", group: "christmas", widthCm: 62, depthCm: 48, heightCm: 40, color: "#a8323a", accentColor: "#d8b45a" },
  // the garage: tools and bits to stand on a shelf or a workbench
  { kind: "toolBox", name: "Toolbox", group: "garage", widthCm: 48, depthCm: 24, heightCm: 26, color: "#c0392b", accentColor: "#26282a" },
  { kind: "cordlessDrill", name: "Cordless drill", group: "garage", widthCm: 8, depthCm: 21, heightCm: 23, color: "#2f7f86", accentColor: "#26282a" },
  { kind: "benchVice", name: "Bench vice", group: "garage", widthCm: 20, depthCm: 34, heightCm: 20, color: "#2f5a86", accentColor: "#b9bcbe" },
  { kind: "benchGrinder", name: "Bench grinder", group: "garage", widthCm: 40, depthCm: 22, heightCm: 25, color: "#3f6b4c", accentColor: "#8f8a82" },
  { kind: "screwOrganiser", name: "Screw and nail organiser", group: "garage", widthCm: 38, depthCm: 16, heightCm: 30, color: "#26282a", accentColor: "#d9742b" },
  { kind: "paintTins", name: "Paint tins and a brush", group: "garage", widthCm: 40, depthCm: 24, heightCm: 34, color: "#e9e6df", accentColor: "#5f7f8c" },
  { kind: "sprayCans", name: "Spray cans", group: "garage", widthCm: 24, depthCm: 14, heightCm: 21, color: "#c0392b", accentColor: "#2f5a86" },
  { kind: "motorOil", name: "Oil and screenwash", group: "garage", widthCm: 40, depthCm: 14, heightCm: 30, color: "#2f5a86", accentColor: "#d9a02b" },
  { kind: "petrolCan", name: "Petrol can", group: "garage", widthCm: 28, depthCm: 16, heightCm: 32, color: "#4b7a4f", accentColor: "#26282a" },
  { kind: "carBattery", name: "Car battery and charger", group: "garage", widthCm: 48, depthCm: 19, heightCm: 20, color: "#2b2d2f", accentColor: "#c0392b" },
  { kind: "extensionReel", name: "Extension reel", group: "garage", widthCm: 28, depthCm: 20, heightCm: 34, color: "#d9742b", accentColor: "#26282a" },
  { kind: "workRadio", name: "Workshop radio", group: "garage", widthCm: 32, depthCm: 22, heightCm: 27, color: "#26282a", accentColor: "#d9a02b" },
  { kind: "storageBox", name: "Plastic storage box", group: "garage", widthCm: 60, depthCm: 40, heightCm: 34, color: "#2b2d2f", accentColor: "#e0a92e" },
  { kind: "washBucket", name: "Car wash bucket and sponge", group: "garage", widthCm: 34, depthCm: 34, heightCm: 36, color: "#3f6f9c", accentColor: "#e0b45c" },
  { kind: "bikeHelmet", name: "Bike helmet", group: "garage", widthCm: 21, depthCm: 28, heightCm: 17, color: "#f1efea", accentColor: "#26282a" },
  { kind: "football", name: "Football", group: "garage", widthCm: 22, depthCm: 22, heightCm: 22, color: "#f4f2ec", accentColor: "#26282a", round: true },
  { kind: "skateboard", name: "Skateboard", group: "garage", widthCm: 80, depthCm: 21, heightCm: 12, color: "#c58b57", accentColor: "#d9574a" },
  { kind: "trafficCone", name: "Traffic cone", group: "garage", widthCm: 28, depthCm: 28, heightCm: 46, color: "#e2622b", accentColor: "#f4f2ec" },
  { kind: "wateringCan", name: "Watering can", group: "garage", widthCm: 48, depthCm: 19, heightCm: 34, color: "#8d9a94", accentColor: "#8d9a94" },
  // clothes and accessories: listed under Dressing room in the Add menu (lib/furniture/dressing.ts)
  { kind: "heels", name: "High-heeled shoes", group: "dressing", widthCm: 19, depthCm: 23, heightCm: 14, color: "#8e2f36", accentColor: "#d9b98a" },
  { kind: "trainers", name: "Trainers (shoes)", group: "dressing", widthCm: 23, depthCm: 30, heightCm: 12, color: "#f1efea", accentColor: "#5d7f6d" },
  { kind: "ankleBoots", name: "Ankle boots (shoes)", group: "dressing", widthCm: 22, depthCm: 28, heightCm: 22, color: "#7a4a2c", accentColor: "#2d2a27" },
  { kind: "handbag", name: "Handbag", group: "dressing", widthCm: 32, depthCm: 14, heightCm: 34, color: "#a8683f", accentColor: "#c9a24a" },
  { kind: "hat", name: "Wide-brimmed hat", group: "dressing", widthCm: 38, depthCm: 36, heightCm: 13, color: "#c9b190", accentColor: "#2d2a27" },
  { kind: "hatBoxes", name: "Hat boxes", group: "dressing", widthCm: 38, depthCm: 38, heightCm: 42, color: "#d9b7ae", accentColor: "#2d2a27", round: true },
  { kind: "shoeBoxes", name: "Stack of shoe boxes", group: "dressing", widthCm: 34, depthCm: 22, heightCm: 39, color: "#e4ddd0", accentColor: "#2f4858" },
  { kind: "suitcases", name: "Stack of suitcases", group: "dressing", widthCm: 66, depthCm: 42, heightCm: 50, color: "#8a5a3a", accentColor: "#c9a24a" },
  { kind: "foldedClothes", name: "Folded jumpers", group: "dressing", widthCm: 34, depthCm: 28, heightCm: 24, color: "#cbbba3", accentColor: "#5d6f86" },
  { kind: "jewelleryBox", name: "Jewellery box", group: "dressing", widthCm: 25, depthCm: 19, heightCm: 20, color: "#e6cfc8", accentColor: "#c9a24a" },
  { kind: "necklaceStand", name: "Necklace stand", group: "dressing", widthCm: 21, depthCm: 13, heightCm: 30, color: "#efe9dc", accentColor: "#c9a24a" },
  { kind: "watchBox", name: "Watch box", group: "dressing", widthCm: 30, depthCm: 20, heightCm: 9, color: "#3b2a20", accentColor: "#c9a24a" },
  { kind: "perfume", name: "Perfume bottles on a tray", group: "dressing", widthCm: 28, depthCm: 18, heightCm: 16, color: "#e3b8a4", accentColor: "#c9a24a" },
  { kind: "makeupBrushes", name: "Make-up brushes in a pot", group: "dressing", widthCm: 11, depthCm: 11, heightCm: 22, color: "#f1ece4", accentColor: "#c9a24a", round: true },
  { kind: "makeupOrganiser", name: "Make-up organiser", group: "dressing", widthCm: 27, depthCm: 17, heightCm: 24, color: "#b5524f", accentColor: "#c9a24a" },
  { kind: "vanityMirror", name: "Table mirror with bulbs", group: "dressing", widthCm: 50, depthCm: 14, heightCm: 54, color: "#f4f2ee", accentColor: "#c9a24a" },
  { kind: "hairDryer", name: "Hair dryer on its stand", group: "dressing", widthCm: 18, depthCm: 24, heightCm: 28, color: "#d9a7a0", accentColor: "#2d2a27" },
];

export const DECOR_BY_KIND = Object.fromEntries(DECOR.map((d) => [d.kind, d])) as Record<DecorKind, DecorPreset>;

/** Presets for the catalogue. The plain vase keeps its old id so saved designs and tests still find it. */
export function decorPresets() {
  const items = DECOR.map((d) => {
    const params: ProceduralParams = { decor: d.kind, ...(d.round ? { shape: "round" as const } : {}), ...(d.kind === "portableProjector" ? { on: true } : {}) };
    return {
      id: d.kind === "vase" ? "vase" : `decor-${d.kind}`,
      name: d.name,
      category: "decoration" as const,
      widthCm: d.widthCm,
      depthCm: d.depthCm,
      heightCm: d.heightCm,
      elevationCm: 0,
      color: d.color,
      accentColor: d.accentColor,
      params,
      ...(d.finish ? { finish: d.finish } : {}),
    };
  });
  // every other design of candle, listed by itself beside the three pillars
  const candles = CANDLE_KINDS.filter((c) => c.value !== "pillars").map((c) => ({
    id: `candles-${c.value}`,
    name: c.label,
    category: "decoration" as const,
    ...c.size,
    elevationCm: 0,
    color: c.color,
    accentColor: c.accentColor,
    params: { decor: "candles", candleKind: c.value, ...(c.round ? { shape: "round" } : {}) } as ProceduralParams,
  }));
  return [...items, ...candles];
}

const NAME_HINTS: Array<[RegExp, DecorKind]> = [
  [/valet tray|catch-?all|key tray/i, "valetTray"],
  [/tissue box/i, "tissueBox"],
  [/ring box/i, "ringBox"],
  [/book box/i, "bookBox"],
  [/(leather) (trinket |keepsake |storage )?box/i, "leatherBox"],
  [/(glass) (trinket |keepsake |display )?box/i, "glassBox"],
  [/(marble) (trinket |keepsake )?box/i, "marbleBox"],
  [/(inlay|inlaid) (trinket |keepsake )?box/i, "inlayBox"],
  [/(trinket|keepsake|memory) box/i, "trinketBox"],
  [/tool ?box/i, "toolBox"],
  [/(cordless|combi) drill|drill driver|impact driver/i, "cordlessDrill"],
  [/bench vice/i, "benchVice"],
  [/bench grinder/i, "benchGrinder"],
  [/(screw|nail|small parts) organi[sz]er/i, "screwOrganiser"],
  [/petrol can|jerry ?can|fuel can/i, "petrolCan"],
  [/car battery|battery charger/i, "carBattery"],
  [/extension lead|power strip/i, "extensionLead"],
  [/smart (home )?hub/i, "smartHub"],
  [/(indoor|security|wi-?fi|baby) camera/i, "indoorCamera"],
  [/smart meter|energy monitor/i, "energyDisplay"],
  [/air quality/i, "airMonitor"],
  [/extension reel|cable reel/i, "extensionReel"],
  [/(site|workshop|jobsite) radio/i, "workRadio"],
  [/(bike|cycle|cycling) helmet/i, "bikeHelmet"],
  [/skateboard/i, "skateboard"],
  [/traffic cone/i, "trafficCone"],
  [/watering can/i, "wateringCan"],
  [/food processor/i, "foodProcessor"],
  [/slow cooker/i, "slowCooker"],
  [/juicer|citrus press/i, "juicer"],
  [/(storage|kilner|glass) jars?/i, "storageJars"],
  [/spice rack/i, "spiceRack"],
  [/saucepans?|pan set/i, "saucepans"],
  [/frying pan|skillet/i, "fryingPan"],
  [/mug (tree|stand|holder)/i, "mugTree"],
  [/oil (bottle|dispenser)|olive oil/i, "oilBottles"],
  [/fruit (stand|basket)/i, "fruitStand"],
  [/herb (pots?|planter)/i, "herbPots"],
  [/kitchen scales?/i, "kitchenScales"],
  [/cafeti[eè]re|french press/i, "cafetiere"],
  [/(cook|recipe) ?book stand/i, "cookbookStand"],
  [/(salt|pepper) (and pepper )?mills?|(salt|pepper) grinder/i, "saltPepper"],
  [/stand mixer|kitchen ?aid/i, "standMixer"],
  [/air ?fryer/i, "airFryer"],
  [/blender|smoothie maker/i, "blender"],
  [/knife (block|set)/i, "knifeBlock"],
  [/utensil/i, "utensils"],
  [/chopping board/i, "choppingBoards"],
  [/bread bin/i, "breadBin"],
  [/kitchen roll/i, "kitchenRoll"],
  [/dish (rack|drainer)|draining rack/i, "dishRack"],
  [/casserole|dutch oven/i, "casserole"],
  [/tea ?pot/i, "teaTray"],
  [/wine glass/i, "wineGlasses"],
  [/dinner set|place setting/i, "placeSetting"],
  [/cake stand/i, "cakeStand"],
  [/bathroom scales?/i, "bathroomScales"],
  [/toilet brush/i, "toiletBrush"],
  [/soap (dispenser|dish)|toothbrush holder/i, "soapSet"],
  [/towels?\b/i, "towels"],
  [/printer/i, "printer"],
  [/keyboard/i, "keyboardMouse"],
  [/desk (tidy|organi[sz]er)|pen pot/i, "deskTidy"],
  [/\bglobe\b/i, "globe"],
  [/sewing machine/i, "sewingMachine"],
  [/fish tank|aquarium/i, "fishTank"],
  [/(pet|dog|cat) bowls?/i, "petBowls"],
  [/chess/i, "chessSet"],
  [/hat ?box/i, "hatBoxes"],
  [/shoe ?box/i, "shoeBoxes"],
  [/suitcase|cabin case|luggage/i, "suitcases"],
  [/handbag|tote bag|shoulder bag/i, "handbag"],
  [/trainers|sneakers/i, "trainers"],
  [/ankle boots?|chelsea boots?/i, "ankleBoots"],
  [/high heels|stilettos?|court shoes?/i, "heels"],
  [/watch (box|case)/i, "watchBox"],
  [/necklace (stand|holder)|jewell?e?ry stand/i, "necklaceStand"],
  [/jewell?e?ry (box|case)/i, "jewelleryBox"],
  [/make-?up brush/i, "makeupBrushes"],
  [/(make-?up|cosmetics?) (organiser|organizer|storage)/i, "makeupOrganiser"],
  [/perfume|eau de (parfum|toilette)/i, "perfume"],
  [/hollywood mirror|(make-?up|vanity) mirror/i, "vanityMirror"],
  [/hair ?dryer/i, "hairDryer"],
  [/playstation|\bps5\b|xbox|nintendo|games? console/i, "gamesConsole"],
  [/sound ?bar/i, "soundbar"],
  [/router|mesh wi-?fi/i, "router"],
  [/echo show|nest hub|smart display/i, "smartDisplay"],
  [/(portable|mini|pocket) projector|freestyle|nebula capsule/i, "portableProjector"],
  [/projector/i, "projector"],
  [/robot vac|roomba|robot hoover/i, "robotVacuum"],
  [/air purifier/i, "airPurifier"],
  [/tower fan|\bfan\b/i, "towerFan"],
  [/record player|turntable|vinyl player/i, "recordPlayer"],
  [/vinyl|records?\b|\blp\b/i, "records"],
  [/smart speaker|echo|homepod|nest (audio|mini)|sonos (one|era)/i, "smartSpeaker"],
  [/speaker/i, "speaker"],
  [/radio|dab\b/i, "radio"],
  [/bookends?/i, "booksRow"],
  [/books?\b/i, "booksStack"],
  [/photo frame|picture frame|\bframe\b/i, "photoFrame"],
  [/flowers?|bouquet|stems|pampas/i, "flowers"],
  [/candles?|candlestick/i, "candles"],
  [/bowl/i, "bowl"],
  [/clock/i, "clock"],
  [/throw|blanket/i, "throw"],
  [/basket/i, "basket"],
  [/vase/i, "vase"],
  [/ornament|sculpture|figurine|statue/i, "ornament"],
];

/** Best guess at what an imported decoration is, from its name. */
export function guessDecor(name: string): DecorKind | undefined {
  return NAME_HINTS.find(([re]) => re.test(name))?.[1];
}
