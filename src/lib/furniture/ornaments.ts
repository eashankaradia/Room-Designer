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

/** Each kind of candle at the size it is sold in. */
export const CANDLE_KINDS: Array<{ value: CandleKind; label: string; size: Size }> = [
  { value: "pillars", label: "Pillars on a tray", size: size(26, 10, 20) },
  { value: "dinner", label: "Dinner candles in candlesticks", size: size(28, 9, 40) },
  { value: "jars", label: "Scented candles in jars", size: size(28, 9, 11) },
  { value: "tealights", label: "Tealights in glass holders", size: size(26, 8, 8) },
];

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
