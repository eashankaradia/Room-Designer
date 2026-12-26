import type { FurniturePreset } from "./catalog";

/** The picture of a piece in the Add menu and the full-page list, made by scripts/previews/make.mjs. */
export const previewUrl = (p: Pick<FurniturePreset, "id">): string => `/previews/${p.id}.webp`;

/**
 * Changes when a piece's size, colours or design do, so a picture that no longer
 * matches can be told (tests/previews.test.ts) and drawn again.
 */
export function previewStamp(p: FurniturePreset): string {
  const sorted = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sorted);
    if (!v || typeof v !== "object") return v;
    const set = Object.entries(v).filter(([, x]) => x !== undefined);
    return Object.fromEntries(set.sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sorted(x)]));
  };
  const text = JSON.stringify(sorted([p.category, p.widthCm, p.depthCm, p.heightCm, p.color, p.accentColor, p.params, p.finish ?? null]));
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
