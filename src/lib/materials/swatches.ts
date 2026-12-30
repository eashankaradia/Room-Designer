import type { SurfaceFinishId } from "../types";
import { SURFACE_FINISHES, SURFACE_GROUPS, surfaceFinish } from "./surfaces";

/**
 * The picture of every finish, in one sheet: public/materials/swatches.webp,
 * drawn by scripts/materials/swatches.mjs in this order. Draw it again after adding a finish.
 */
export const SWATCH_COLUMNS = 8;
export const SWATCHES: SurfaceFinishId[] = SURFACE_GROUPS.flatMap((g) => SURFACE_FINISHES.filter((d) => d.group === g).map((d) => d.id));
export const SWATCH_ROWS = Math.ceil(SWATCHES.length / SWATCH_COLUMNS);

/** Finishes without a colour of their own are shown in one that suits them. */
const SHOWN_IN: Partial<Record<SurfaceFinishId, string>> = {
  plain: "#d9d3c7", linen: "#d8cdb8", wool: "#a9a294", boucle: "#ece6da", velvet: "#3f6457", stripe: "#8fa3b3", check: "#a9b49a", herringbone: "#8d8478",
  corduroy: "#b3773f", tweed: "#8a8f8c", suede: "#a4805f", quilted: "#d9c4bb", knit: "#e2d9c8", waffle: "#e9e3d6", chenille: "#7c8797", cotton: "#eee9df",
  lacquer: "#e9e4da", chalkPaint: "#aebbae", tiles: "#8fb0a8", ceramic: "#f1eee8",
};
export const swatchColour = (id: SurfaceFinishId) => surfaceFinish(id).swatch ?? SHOWN_IN[id] ?? "#cfc8bb";

/** Where a finish sits on the sheet, as CSS for a box of any size. */
export function swatchStyle(id: SurfaceFinishId) {
  const i = Math.max(0, SWATCHES.indexOf(id));
  return {
    backgroundImage: "url(/materials/swatches.webp)",
    backgroundSize: `${SWATCH_COLUMNS * 100}% ${SWATCH_ROWS * 100}%`,
    backgroundPosition: `${((i % SWATCH_COLUMNS) / (SWATCH_COLUMNS - 1)) * 100}% ${(Math.floor(i / SWATCH_COLUMNS) / Math.max(1, SWATCH_ROWS - 1)) * 100}%`,
  };
}
