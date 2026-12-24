import type { DecorKind, ProceduralParams } from "../types";

/**
 * Home items: the small things that make a room lived in (a record player on
 * the sideboard, books, a speaker, a vase of flowers, a throw on the sofa).
 * Each is a "decoration" placement with params.decor saying what it is, at a
 * typical UK retail size. The 3D models live in viewport/furniture/DecorModel
 * and always fill exactly these dimensions, so every size stays editable.
 */

export type DecorGroup = "tech" | "music" | "books" | "decor" | "soft" | "dressing";

export const DECOR_GROUPS: Record<DecorGroup, string> = {
  tech: "Tech",
  music: "Music",
  books: "Books and photos",
  decor: "Vases, candles and clocks",
  soft: "Throws and baskets",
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
}

/**
 * In the order the Add menu lists them. To add a home item: add its id to
 * DecorKind in types.ts, one line here, and its model to DecorModel.tsx
 * (TypeScript points at the model if it's missing). An icon and a name hint
 * for imported products are optional.
 */
export const DECOR: DecorPreset[] = [
  { kind: "gamesConsole", name: "Games console and controller", group: "tech", widthCm: 40, depthCm: 26, heightCm: 10, color: "#eceae6", accentColor: "#1c1c1e" },
  { kind: "soundbar", name: "Soundbar", group: "tech", widthCm: 100, depthCm: 12, heightCm: 7, color: "#232325", accentColor: "#3b3b3d" },
  { kind: "router", name: "Wi-Fi router", group: "tech", widthCm: 24, depthCm: 7, heightCm: 17, color: "#f1f0ec", accentColor: "#2f9e5f" },
  { kind: "smartDisplay", name: "Smart display", group: "tech", widthCm: 21, depthCm: 11, heightCm: 14, color: "#3f4144", accentColor: "#9db8c9" },
  { kind: "projector", name: "Projector", group: "tech", widthCm: 30, depthCm: 24, heightCm: 11, color: "#efeeea", accentColor: "#26272a" },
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
  { kind: "flowers", name: "Vase of flowers", group: "decor", widthCm: 30, depthCm: 30, heightCm: 50, color: "#e8e4dc", accentColor: "#e7a3a8", round: true },
  { kind: "candles", name: "Three candles", group: "decor", widthCm: 26, depthCm: 10, heightCm: 20, color: "#f2ede2", accentColor: "#b9a67c" },
  { kind: "bowl", name: "Fruit bowl", group: "decor", widthCm: 30, depthCm: 30, heightCm: 12, color: "#c7b49b", accentColor: "#d4a04a", round: true },
  { kind: "clock", name: "Mantel clock", group: "decor", widthCm: 22, depthCm: 7, heightCm: 22, color: "#2d2a27", accentColor: "#f4f1ea" },
  { kind: "throw", name: "Folded throw", group: "soft", widthCm: 45, depthCm: 32, heightCm: 8, color: "#b88a6a", accentColor: "#efe6d6" },
  { kind: "basket", name: "Storage basket", group: "soft", widthCm: 40, depthCm: 40, heightCm: 35, color: "#c2a06c", accentColor: "#8b6a43", round: true },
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
  return DECOR.map((d) => {
    const params: ProceduralParams = { decor: d.kind, ...(d.round ? { shape: "round" as const } : {}) };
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
    };
  });
}

const NAME_HINTS: Array<[RegExp, DecorKind]> = [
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
];

/** Best guess at what an imported decoration is, from its name. */
export function guessDecor(name: string): DecorKind | undefined {
  return NAME_HINTS.find(([re]) => re.test(name))?.[1];
}
