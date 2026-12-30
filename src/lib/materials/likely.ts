import * as THREE from "three";
import type { FurnitureCategory } from "../types";

/** What a piece with no finish chosen is most likely made of: nothing in a real room is a flat colour. */
export function likelyFinish(color: THREE.Color, roughness: number, metalness: number): "linen" | "brushmarks" | "oak" | "walnut" | "darkOak" | null {
  if (metalness > 0.5) return null;
  if (roughness >= 0.88) return "linen";
  const c = { h: 0, s: 0, l: 0 };
  color.getHSL(c, THREE.SRGBColorSpace);
  const wooden = c.h > 0.03 && c.h < 0.13 && c.s > 0.16 && c.l > 0.1 && c.l < 0.72;
  if (!wooden) return "brushmarks";
  return c.l > 0.5 ? "oak" : c.l > 0.3 ? "walnut" : "darkOak";
}

const SHOWN = new Set<FurnitureCategory>([
  "sofa", "armchair", "diningChair", "barStool", "officeChair", "footstool", "bench", "cushion", "rug", "doormat",
  "tvUnit", "sideboard", "bedsideTable", "chestOfDrawers", "cabinet", "bookcase", "shelf", "wardrobe",
]);
/** Seats and storage show what they are likely made of while editing too, until a finish is chosen for them. */
export const showsLikely = (category: FurnitureCategory) => SHOWN.has(category);
