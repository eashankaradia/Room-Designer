/**
 * Units
 * -----
 * Every dimension in the data model is stored in CENTIMETRES (integers or decimals).
 * The 3D scene uses METRES (1 Three.js unit = 1 m = 100 cm), which keeps lighting,
 * shadow-camera ranges and camera near/far planes in sensible numeric ranges.
 *
 * Conversion only ever happens at render time through these helpers, so stored
 * dimensions are independent of visual scaling.
 */
export const CM_PER_UNIT = 100;

/** Centimetres -> scene units (metres). */
export const cm = (valueCm: number): number => valueCm / CM_PER_UNIT;

/** Scene units (metres) -> centimetres. */
export const toCm = (units: number): number => units * CM_PER_UNIT;

export function formatCm(valueCm: number, decimals = 1): string {
  const rounded = Number(valueCm.toFixed(decimals));
  return `${rounded.toLocaleString("en-GB")} cm`;
}

export function formatArea(m2: number): string {
  return `${m2.toFixed(2)} m²`;
}

export const degToRad = (deg: number) => (deg * Math.PI) / 180;
