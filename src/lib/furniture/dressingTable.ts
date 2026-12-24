import type { FurniturePlacement, MirrorLights } from "../types";

/**
 * A dressing table's mirror and the lights on it. A table with a mirror quotes
 * its height to the top of the mirror; without one, the height is the tabletop.
 */

/** Height of the tabletop below a mirror, and of the whole table with its usual mirror, cm. */
const TOP_CM = 76;
const WITH_MIRROR_CM = 140;

export const MIRROR_LIGHTS: Record<MirrorLights, string> = { none: "None", bulbs: "Bulbs", strips: "Light strips" };

type Table = Pick<FurniturePlacement, "category" | "params">;

const hasMirror = (p: Table) => p.category === "dressingTable" && p.params.withMirror !== false;

/** Does this dressing table's mirror have lights on it? */
export const hasMirrorLights = (p: Table) => hasMirror(p) && (p.params.mirrorLights ?? "none") !== "none";

/** Height of the tabletop: things stand on it, not on top of the mirror. */
export const dressingTop = (p: Table & Pick<FurniturePlacement, "heightCm">) => (hasMirror(p) ? Math.min(p.heightCm, TOP_CM) : p.heightCm);

/** The mirror in the table's own frame (cm): its size, frame and where it stands. Null if it has none, or no height left for one. */
export function dressingMirror(p: Table & Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm">) {
  const y = dressingTop(p);
  if (!hasMirror(p) || p.heightCm <= y + 10) return null;
  const w = Math.min(p.widthCm * 0.6, 70);
  // lights sit on the frame, so it is wide enough to hold them
  const band = hasMirrorLights(p) ? Math.min(5.5, w * 0.12) : Math.min(4, w * 0.06);
  return { w, h: p.heightCm - y - 2, d: 2.5, y, z: -p.depthCm / 2 + 4, band };
}

/** What changes when the mirror is put on or taken off: the table itself keeps its height. */
export function setDressingMirror(p: Table & Pick<FurniturePlacement, "heightCm">, withMirror: boolean) {
  const heightCm = withMirror ? Math.max(p.heightCm, WITH_MIRROR_CM) : dressingTop(p);
  return { params: { withMirror }, extra: { heightCm } };
}

/** Bulbs round the frame, up both sides and along the top, from the mirror's bottom middle. */
export function mirrorBulbs(m: { w: number; h: number; band: number }): Array<[number, number]> {
  const x = (m.w - m.band) / 2;
  const y0 = m.band / 2;
  const y1 = m.h - m.band / 2;
  const up = Math.max(2, Math.round((y1 - y0) / 11));
  const across = Math.max(2, Math.round((2 * x) / 12));
  const sides = Array.from({ length: up + 1 }, (_, i) => y0 + ((y1 - y0) * i) / up).flatMap((y): Array<[number, number]> => [[-x, y], [x, y]]);
  return [...sides, ...Array.from({ length: across - 1 }, (_, i): [number, number] => [-x + (2 * x * (i + 1)) / across, y1])];
}
