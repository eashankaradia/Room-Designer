/**
 * Pure pattern maths (no DOM), shared by the texture generator and unit tests.
 */

export interface PlankRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Herringbone planks of length L and width w (L must be an integer multiple of w),
 * in "staircase" orientation, for one seamless square period of side 2L.
 * Lattice vectors: (w, w) and (L, -L). Rects may extend past the period edge and
 * must be drawn wrapped.
 */
export function herringbonePlanks(L: number, w: number): PlankRect[] {
  const period = 2 * L;
  const n = Math.round(L / w);
  const planks: PlankRect[] = [];
  const mod = (v: number) => ((v % period) + period) % period;
  const seen = new Set<string>();
  const range = 2 * n + 2;
  for (let a = -range; a <= range; a++) {
    for (let b = -range; b <= range; b++) {
      const ox = mod(a * w + b * L);
      const oy = mod(a * w - b * L);
      const key = `${ox.toFixed(3)},${oy.toFixed(3)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      planks.push({ x: ox, y: oy, w: L, h: w }); // horizontal plank
      planks.push({ x: ox, y: oy + w, w: w, h: L }); // vertical plank
    }
  }
  return planks;
}

/** Deterministic PRNG so textures look identical on every load. */
export function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
