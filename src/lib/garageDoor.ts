/**
 * How garage doors move, in centimetres: `y` up from the floor, `z` into the
 * garage from the back of the opening, `lean` the angle from upright (90° is
 * lying flat overhead). `open` runs from 0 (shut) to 1 (fully up).
 */

export interface DoorPart {
  y: number;
  z: number;
  lean: number;
}

/** The bend of a sectional door's track, as big as the space over the door allows. */
export const trackRadius = (headroomCm: number) => Math.min(30, Math.max(5, headroomCm - 6));

/** A point on the track, `s` cm along it from the floor: up, round the bend, then back under the ceiling. */
function onTrack(h: number, r: number, s: number): { y: number; z: number } {
  if (s <= h) return { y: s, z: 0 };
  const a = (s - h) / r;
  if (a < Math.PI / 2) return { y: h + r * Math.sin(a), z: r * (1 - Math.cos(a)) };
  return { y: h + r, z: r + (s - h - (r * Math.PI) / 2) };
}

/** The middle and lean of each section, from the bottom one up. */
export function sectionPlaces(h: number, sections: number, r: number, open: number): DoorPart[] {
  const each = h / sections;
  return Array.from({ length: sections }, (_, i) => {
    const a = onTrack(h, r, i * each + open * h);
    const b = onTrack(h, r, (i + 1) * each + open * h);
    return { y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, lean: Math.atan2(b.z - a.z, b.y - a.y) };
  });
}

/** The bottom edge and lean of a one-piece door: its top runs back under the ceiling as its bottom comes up. */
export function upAndOverPlace(h: number, open: number): DoorPart {
  const lean = (open * Math.PI) / 2;
  return { y: h - h * Math.cos(lean), z: 0, lean };
}

/** How many slats of a roller door still hang in the opening. */
export const rollerSlats = (h: number, open: number) => Math.max(0, Math.ceil(Math.round(h / 7.7) * (1 - open) - 1e-6));
