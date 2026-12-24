import type { FurniturePlacement } from "../types";

/** What a person looks like, from their piece: which figure, and its colours. */

export type FigureName = "guy" | "girl" | "boy" | "little-girl";

/** Shorter than this (cm, about 4 ft 7) and a person has a child's build. */
export const CHILD_BELOW_CM = 140;

type PersonLike = Pick<FurniturePlacement, "heightCm" | "params">;

export const isChild = (p: Pick<FurniturePlacement, "heightCm">) => p.heightCm < CHILD_BELOW_CM;

export function figureOf(p: PersonLike): FigureName {
  const girl = p.params.figure === "girl";
  return isChild(p) ? (girl ? "little-girl" : "boy") : girl ? "girl" : "guy";
}

export const SKIN_TONES = ["#f0cdb4", "#dcae8a", "#c68f68", "#a87048", "#7d4f33", "#543524"];
export const HAIR_COLOURS = ["#1b1513", "#3a251a", "#6b4429", "#a8743f", "#d5b073", "#8f8a86"];
export const DEFAULT_SKIN = "#c68f68";
export const DEFAULT_HAIR = "#1b1513";

/* ----------------------------- Feet and inches ----------------------------- */

const CM_PER_INCH = 2.54;
/** Shortest and tallest a person can be, in inches: 2 ft to 7 ft 6. */
export const MIN_INCHES = 24;
export const MAX_INCHES = 90;

/** A height as people say it: whole feet, and inches to the nearest half. */
export function toFeetInches(cm: number): { feet: number; inches: number } {
  const total = Math.round((cm / CM_PER_INCH) * 2) / 2;
  const feet = Math.floor(total / 12);
  return { feet, inches: total - feet * 12 };
}

export function fromFeetInches(feet: number, inches: number): number {
  const total = Math.min(MAX_INCHES, Math.max(MIN_INCHES, feet * 12 + inches));
  return Math.round(total * CM_PER_INCH * 10) / 10;
}

export function formatFeetInches(cm: number): string {
  const { feet, inches } = toFeetInches(cm);
  return `${feet} ft ${inches} in`;
}

/** The floor a person of this height takes up, standing. */
export const personSize = (heightCm: number) => ({ heightCm, widthCm: Math.round(heightCm * 0.286), depthCm: Math.round(heightCm * 0.17) });
