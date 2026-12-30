import type { ArchitecturalFeature, Room } from "../types";
import { FEATURE_META } from "../defaults";
import { OPEN_TOP_CM, featureDepth, openingRect, rectsOverlap, wallLength, type Rect } from "./room";

export interface FeatureWarning {
  featureId: string;
  /** What's wrong, to tell one feature's warnings apart. */
  kind: "size" | "wallEnd" | "height" | "bay" | "fireplace" | "alcove" | "overlap";
  /** The other feature of an overlap. */
  otherId?: string;
  severity: "error" | "warning";
  message: string;
}

const footprint = (f: ArchitecturalFeature): Rect => ({
  x0: f.offsetCm,
  x1: f.offsetCm + f.widthCm,
  y0: f.type === "bayWindow" ? 0 : f.elevationCm,
  // nothing can hang where the wall is gone
  y1: f.type === "railing" ? OPEN_TOP_CM : f.elevationCm + f.heightCm,
});

/**
 * Checks features against the room and each other. Results are advisory: the
 * app never moves or resizes anything to "fix" them.
 */
export function validateFeatures(room: Room): FeatureWarning[] {
  const warnings: FeatureWarning[] = [];
  const H = room.ceilingHeightCm;

  for (const f of room.features) {
    const len = wallLength(room, f.wall);
    const name = f.label || FEATURE_META[f.type].label;
    if (f.widthCm <= 0 || f.heightCm <= 0) {
      warnings.push({ featureId: f.id, kind: "size", severity: "error", message: `${name} needs a width and height above 0 cm.` });
      continue;
    }
    if (f.offsetCm < 0 || f.offsetCm + f.widthCm > len + 0.01) {
      warnings.push({
        featureId: f.id, kind: "wallEnd",
        severity: "error",
        message: `${name} runs past the end of the ${f.wall} wall (${len} cm long).`,
      });
    }
    if (f.elevationCm < 0 || f.elevationCm + f.heightCm > H + 0.01) {
      warnings.push({
        featureId: f.id, kind: "height",
        severity: "error",
        message: `${name} extends beyond the floor or the ${H} cm ceiling.`,
      });
    }
    if (f.type === "bayWindow" && f.widthCm - 2 * f.projectionCm < 20) {
      warnings.push({
        featureId: f.id, kind: "bay",
        severity: "error",
        message: `${name}: at 45° sides, the projection must be less than half the width minus 10 cm.`,
      });
    }
    if (f.type === "chimneyBreast" && f.hasFireplace) {
      if (f.fireplaceWidthCm >= f.widthCm || f.fireplaceHeightCm >= f.heightCm) {
        warnings.push({ featureId: f.id, kind: "fireplace", severity: "error", message: `${name}: the fireplace is larger than the breast.` });
      }
    }
    if (f.type === "alcove" && f.depthCm <= 0) {
      warnings.push({ featureId: f.id, kind: "alcove", severity: "error", message: `${name} needs a depth above 0 cm.` });
    }
  }

  // Overlaps between features on the same wall.
  const byWall = new Map<string, ArchitecturalFeature[]>();
  for (const f of room.features) byWall.set(f.wall, [...(byWall.get(f.wall) ?? []), f]);
  for (const list of byWall.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        // a balcony is on the other side of the wall, and its doors belong there
        if (a.type === "balcony" || b.type === "balcony") continue;
        if (!rectsOverlap(footprint(a), footprint(b))) continue;
        const aOpen = openingRect(a) !== null;
        const bOpen = openingRect(b) !== null;
        // A radiator or socket inside a chimney breast/cupboard footprint, etc.
        const bothSurface = !aOpen && !bOpen;
        if (bothSurface && (featureDepth(a) === 0 || featureDepth(b) === 0)) continue;
        const msg = aOpen && bOpen
          ? `${a.label} and ${b.label} overlap on the ${a.wall} wall.`
          : `${a.label} overlaps ${b.label} on the ${a.wall} wall.`;
        warnings.push({ featureId: a.id, otherId: b.id, kind: "overlap", severity: "warning", message: msg });
        warnings.push({ featureId: b.id, otherId: a.id, kind: "overlap", severity: "warning", message: msg });
      }
    }
  }

  return warnings;
}
