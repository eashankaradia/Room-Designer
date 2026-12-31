import type { BowlFill, CandleKind, FlowerKind, FurniturePlacement, OrnamentKind, VaseShape } from "../types";

/** The choices for vases, flowers, candles, ornaments and books, for the piece panel. The shapes are in viewport/furniture/ornaments.tsx. */

type Size = Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm">;
const size = (widthCm: number, depthCm: number, heightCm: number): Size => ({ widthCm, depthCm, heightCm });

/** Vase shapes, each at a usual size for one standing by itself. */
export const VASE_SHAPES: Array<{ value: VaseShape; label: string; size: Size }> = [
  { value: "classic", label: "Classic", size: size(20, 20, 35) },
  { value: "bottle", label: "Tall neck", size: size(17, 17, 36) },
  { value: "cylinder", label: "Straight cylinder", size: size(14, 14, 28) },
  { value: "globe", label: "Round", size: size(24, 24, 22) },
  { value: "urn", label: "Urn with handles", size: size(26, 20, 36) },
  { value: "ribbed", label: "Ribbed", size: size(19, 19, 27) },
];

/** Each kind of flower comes in its own usual colour. */
export const FLOWER_KINDS: Array<{ value: FlowerKind; label: string; color: string }> = [
  { value: "roses", label: "Roses", color: "#e7a3a8" },
  { value: "tulips", label: "Tulips", color: "#e8b04a" },
  { value: "daisies", label: "Daisies", color: "#f7f4ec" },
  { value: "eucalyptus", label: "Eucalyptus", color: "#8fa595" },
  { value: "pampas", label: "Pampas grass", color: "#dcc9a8" },
];

export interface CandleDesign {
  value: CandleKind;
  label: string;
  size: Size;
  /** What the candle stands on or in, in its usual colour. */
  accentColor: string;
  color: string;
  /** How many flames it has. */
  flames: number;
  /** They stand in a row, which can be longer or shorter. */
  row?: boolean;
  round?: boolean;
}
const IVORY = "#f2ede2";
const BRASS = "#b9a67c";
const candle = (value: CandleKind, label: string, s: Size, flames: number, o: Partial<CandleDesign> = {}): CandleDesign => ({ value, label, size: s, flames, color: IVORY, accentColor: BRASS, ...o });

/**
 * Each kind of candle at the size it is sold in. To add one: its id in
 * CandleKind (types.ts), a line here, and its shape in viewport/furniture/candles.tsx.
 */
export const CANDLE_KINDS: CandleDesign[] = [
  candle("pillars", "Pillars on a tray", size(26, 10, 20), 3),
  candle("single", "One big candle on a plate", size(15, 15, 17), 1, { round: true }),
  candle("cluster", "Eight pillars together on a tray", size(40, 22, 25), 8, { accentColor: "#6b4a33" }),
  candle("dinner", "Dinner candles in candlesticks", size(28, 9, 40), 3, { row: true }),
  candle("twisted", "Twisted candles in glass holders", size(26, 7, 30), 3, { row: true, color: "#c98f7a" }),
  candle("candelabra", "Candelabra with five candles", size(36, 13, 44), 5, { accentColor: "#2d2a27" }),
  candle("chamberstick", "Candlestick with a finger ring", size(17, 13, 18), 1),
  candle("jars", "Scented candles in jars", size(28, 9, 11), 3, { row: true }),
  candle("threeWick", "Three-wick candle in a bowl", size(17, 17, 9), 3, { round: true, accentColor: "#8f9a83" }),
  candle("tins", "Scented candles in tins", size(27, 8, 6), 3, { row: true }),
  candle("bubble", "Bubble candles", size(24, 6.5, 8), 3, { row: true, color: "#e8cfc6" }),
  candle("tealights", "Tealights in glass holders", size(26, 8, 8), 3, { row: true }),
  candle("tealightBlock", "Tealights in a wooden block", size(36, 9, 7), 3, { row: true, accentColor: "#8a6a4c" }),
  candle("hurricane", "Candle in a tall glass", size(16, 16, 30), 1, { round: true, accentColor: "#6b4a33" }),
  candle("lantern", "Lantern", size(18, 18, 38), 1, { accentColor: "#2d2a27" }),
  candle("floorLanterns", "Two floor lanterns", size(50, 25, 65), 2, { accentColor: "#2d2a27" }),
  candle("floating", "Floating candles in a bowl of water", size(28, 28, 11), 5, { round: true, accentColor: "#d98f8a" }),
  candle("wreath", "Wreath with four candles", size(38, 38, 16), 4, { round: true, accentColor: "#a8323a" }),
];
export const candleDesign = (kind: CandleKind = "pillars") => CANDLE_KINDS.find((c) => c.value === kind)!;
/** Three stand in a row, when nobody has said how many. */
export const candlesInRow = (count?: number) => Math.max(1, Math.min(5, Math.round(count ?? 3)));
export const flamesOf = (kind?: CandleKind, count?: number) => (candleDesign(kind).row ? candlesInRow(count) : candleDesign(kind).flames);

/** The two floor lanterns, as shares of the whole: the tall one, and a smaller one beside it. */
export const FLOOR_LANTERNS = [
  { x: -0.25, wide: 0.5, high: 1 },
  { x: 0.31, wide: 0.38, high: 0.7 },
];
/** How far up its lantern a candle's wax ends. */
export const LANTERN_WAX = 0.34;

/** Where the light of a piece's candles comes from: above them, or beside the flame when there is a roof or a tall glass over it. */
export function candleLightAt(kind: CandleKind | undefined, w: number, h: number, flames = 3): [number, number, number] {
  if (kind === "floorLanterns") return [w * FLOOR_LANTERNS[0].x, h * LANTERN_WAX + 8, 0];
  if (kind === "lantern") return [0, h * LANTERN_WAX + 8, 0];
  if (kind === "hurricane") return [0, h * 0.85, 0];
  // wide bowls hold everything right under the light
  if (kind === "floating" || kind === "threeWick") return [0, h + 18, 0];
  // one light stands for all the flames: the more there are the higher it is, so what is right below isn't too bright
  return [0, h + 8 * Math.sqrt(Math.max(1, flames / 3)), 0];
}

export const ORNAMENTS: Array<{ value: OrnamentKind; label: string; size: Size }> = [
  { value: "knot", label: "Knot", size: size(22, 10, 21) },
  { value: "arches", label: "Arches", size: size(24, 5, 20) },
  { value: "stones", label: "Balanced stones", size: size(15, 13, 25) },
  { value: "birds", label: "Pair of birds", size: size(30, 9, 14) },
  { value: "ball", label: "Ribbed ball on a stand", size: size(18, 18, 24) },
];

/** Fruit in its usual colour. */
export const BOWL_FILLS: Array<{ value: BowlFill; label: string; color: string }> = [
  { value: "mixed", label: "Oranges and an apple", color: "#d4a04a" },
  { value: "apples", label: "Apples", color: "#b23a30" },
  { value: "lemons", label: "Lemons", color: "#e8c53c" },
  { value: "empty", label: "Nothing", color: "#d4a04a" },
];

/** Books in a stack this high, when nobody has said how many. */
export const booksInStack = (heightCm: number, count?: number) => count ?? Math.max(2, Math.min(5, Math.round(heightCm / 3)));
