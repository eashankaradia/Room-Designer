import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { MediaWallLayout } from "@/lib/furniture/mediaWall";
import { mulberry32 } from "@/lib/materials/patterns";

/**
 * What the middle of a media wall is faced with, as one mesh in real
 * centimetres however many bricks or ribs it has (so stone veins run on from
 * slab to slab). Slats and boards are drawn by Battens in StorageParts.
 */

export type MergedFace = "fluted" | "slabs" | "panelled" | "brick" | "stone";
export const isMergedFace = (face: string): face is MergedFace => ["fluted", "slabs", "panelled", "brick", "stone"].includes(face);
/** Brick and stone: every one is a slightly different shade. */
export const isShaded = (face: string) => face === "brick" || face === "stone";
/** How far each stands off the plaster. */
export const FACE_OUT: Record<string, number> = { plain: 0, slats: 1.6, fluted: 2, boards: 0.8, slabs: 0.8, panelled: 1.4, brick: 1.2, stone: 2.6 };

/** What of the layout the facing goes by. */
type FacedLayout = Pick<MediaWallLayout, "face" | "lines" | "tv" | "fire" | "fronts" | "round" | "middle" | "base">;
type Rect = { x0: number; x1: number; y0: number; y1: number };

/** `z` is the plaster's face, `h` the height the facing goes up to. */
export function facingGeometry(face: MergedFace, L: FacedLayout, w: number, h: number, z: number): THREE.BufferGeometry | null {
  const made: THREE.BufferGeometry[] = [];
  const rand = mulberry32(17);
  const box = (r: Rect, out: number, shade?: number) => {
    if (r.x1 - r.x0 < 0.4 || r.y1 - r.y0 < 0.4) return;
    const g = new THREE.BoxGeometry(r.x1 - r.x0, r.y1 - r.y0, out).translate((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, z + out / 2);
    if (shade !== undefined) g.setAttribute("color", new THREE.Float32BufferAttribute(new Array(g.attributes.position.count * 3).fill(shade), 3));
    made.push(g);
  };
  const cut = (r: Rect, a: Rect): Rect => ({ x0: Math.max(r.x0, a.x0), x1: Math.min(r.x1, a.x1), y0: Math.max(r.y0, a.y0), y1: Math.min(r.y1, a.y1) });
  const areas = L.face.map((a) => ({ ...a, y1: Math.min(a.y1, h) }));
  const out = FACE_OUT[face];

  if (face === "fluted") {
    const pitch = 5;
    const rib = (x: number, zc: number, wide: number, y0: number, y1: number, turn: number) =>
      made.push(new THREE.CylinderGeometry(1, 1, y1 - y0, 12, 1).scale(wide / 2, 1, out).rotateY(turn).translate(x, (y0 + y1) / 2, zc));
    for (const a of areas) {
      if (a.y1 - a.y0 < 0.4) continue;
      const n = Math.max(1, Math.round((a.x1 - a.x0) / pitch));
      const wide = (a.x1 - a.x0) / n;
      if (wide > 0.6) for (let i = 0; i < n; i++) rib(a.x0 + (i + 0.5) * wide, z, wide, a.y0, a.y1, 0);
    }
    // on round the ends
    for (const [r, sign, plain] of [[L.round.left, -1, L.middle.x0 <= -w / 2 + 0.1], [L.round.right, 1, L.middle.x1 >= w / 2 - 0.1]] as const) {
      if (!plain || r < 3) continue;
      const n = Math.max(2, Math.round((r * Math.PI) / 2 / pitch));
      for (let i = 0; i < n; i++) {
        const t = ((i + 0.5) / n) * (Math.PI / 2) * sign;
        rib(sign * (w / 2 - r) + Math.sin(t) * r, z - r + Math.cos(t) * r, (r * Math.PI) / 2 / n, L.base, h, t);
      }
    }
  } else if (face === "slabs") {
    for (const a of areas)
      for (let i = Math.floor(a.x0 / 80); i * 80 < a.x1; i++)
        for (let j = 0; j * 120 < a.y1; j++) box(cut({ x0: i * 80 + 0.15, x1: (i + 1) * 80 - 0.15, y0: j * 120 + 0.15, y1: (j + 1) * 120 - 0.15 }, a), out);
  } else if (face === "brick") {
    const [long, high, joint] = [22.5, 7.5, 1];
    const x0 = Math.min(...areas.map((a) => a.x0));
    for (let j = 0; j * high < h; j++)
      for (let i = -1; x0 + i * long < -x0 + long; i++) {
        const x = x0 + (i + (j % 2) / 2) * long;
        const shade = 0.72 + rand() * 0.38;
        const lift = out * (0.8 + rand() * 0.2);
        for (const a of areas) box(cut({ x0: x, x1: x + long - joint, y0: j * high, y1: (j + 1) * high - joint }, a), lift, shade);
      }
  } else if (face === "stone") {
    const x0 = Math.min(...areas.map((a) => a.x0));
    const x1 = Math.max(...areas.map((a) => a.x1));
    for (let y = 0; y < h; ) {
      const high = 6 + rand() * 8;
      for (let x = x0 - rand() * 20; x < x1; ) {
        const long = 16 + rand() * 34;
        const shade = 0.68 + rand() * 0.4;
        const lift = out * (0.45 + rand() * 0.55);
        for (const a of areas) box(cut({ x0: x, x1: x + long - 0.4, y0: y, y1: y + high - 0.4 }, a), lift, shade);
        x += long;
      }
      y += high;
    }
  } else {
    for (const r of panels(L, h)) {
      const t = 3.2;
      box({ ...r, y1: r.y0 + t }, out);
      box({ ...r, y0: r.y1 - t }, out);
      box({ ...r, x1: r.x0 + t, y0: r.y0 + t, y1: r.y1 - t }, out);
      box({ ...r, x0: r.x1 - t, y0: r.y0 + t, y1: r.y1 - t }, out);
    }
  }
  if (!made.length) return null;
  const merged = mergeGeometries(made)!;
  made.forEach((g) => g.dispose());
  return merged;
}

/** Framed panels: beside the openings, and above, between and below them. */
function panels(L: FacedLayout, h: number): Rect[] {
  const x0 = Math.min(...L.face.map((a) => a.x0));
  const x1 = Math.max(...L.face.map((a) => a.x1));
  const holes = [L.tv, L.fire, ...L.fronts.filter((f) => f.key.startsWith("low"))].filter((o) => o !== null);
  const c0 = holes.length ? Math.min(...holes.map((o) => o.x0)) : x1;
  const c1 = holes.length ? Math.max(...holes.map((o) => o.x1)) : x1;
  const rows: Array<[number, number]> = [];
  let y = L.base;
  for (const o of [...holes].sort((a, b) => a.y0 - b.y0)) {
    rows.push([y, o.y0]);
    y = Math.max(y, o.y1);
  }
  rows.push([y, h]);
  // a line of light runs between two panels, not across one
  const stops = [...new Set(L.lines.map((l) => (l.x0 + l.x1) / 2))];
  const beside = (a: number, b: number) => [a, ...stops.filter((s) => s > a && s < b).sort((p, q) => p - q), b];
  const cells: Rect[] = rows.map(([y0, y1]) => ({ x0: c0, x1: c1, y0, y1 }));
  for (const edges of [beside(x0, c0), beside(c1, x1)])
    for (let i = 0; i + 1 < edges.length; i++) {
      const rail = L.base + (h - L.base) * 0.36;
      cells.push({ x0: edges[i], x1: edges[i + 1], y0: L.base, y1: rail }, { x0: edges[i], x1: edges[i + 1], y0: rail, y1: h });
    }
  const margin = 5;
  return cells.flatMap((c) => {
    const n = Math.max(1, Math.round((c.x1 - c.x0) / 90));
    const wide = (c.x1 - c.x0) / n;
    if (wide < 22 || c.y1 - c.y0 < 22) return [];
    return Array.from({ length: n }, (_, i) => ({ x0: c.x0 + i * wide + margin, x1: c.x0 + (i + 1) * wide - margin, y0: c.y0 + margin, y1: c.y1 - margin }));
  });
}
