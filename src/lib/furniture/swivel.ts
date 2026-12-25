import type { FurniturePlacement } from "../types";
import { moveResting } from "../geometry/rest";
import { householdDef } from "./household";
import { seatsIn } from "./people";
import { isSeating, seatingLook } from "./seating";

/** Seats that turn on their base: they get a ring to turn them by, and turn with whoever sits in them. */
export function swivels(p: FurniturePlacement): boolean {
  return p.category === "officeChair" || (isSeating(p) && seatingLook(p).legs === "swivel") || !!householdDef(p)?.swivel;
}

const norm = (d: number) => Math.round((((d % 360) + 360) % 360) * 10) / 10;

/** The angle a piece at `p` would have if its front pointed at this spot on the plan. */
export function bearingTo(p: Pick<FurniturePlacement, "xCm" | "zCm">, x: number, z: number): number {
  return norm((Math.atan2(-(x - p.xCm), z - p.zCm) * 180) / Math.PI);
}

/** A free angle as the angle to use: to the nearest 5° when snapping, else to the degree. */
export function turnTo(deg: number, snapping: boolean): number {
  const step = snapping ? 5 : 1;
  return norm(Math.round(deg / step) * step);
}

/** The ring drawn on the floor round it, just clear of its corners' reach. */
export function ringRadius(p: Pick<FurniturePlacement, "widthCm" | "depthCm">): number {
  return Math.max(p.widthCm, p.depthCm) / 2 + 14;
}

/** After a swivel seat was turned on the spot: whoever sat in it turns with it. `before` is the furniture as it was. */
export function turnSitters(before: FurniturePlacement[], after: FurniturePlacement[], id: string): FurniturePlacement[] {
  const old = before.find((f) => f.id === id);
  const now = after.find((f) => f.id === id);
  if (!old || !now || !swivels(old)) return after;
  const by = now.rotationDeg - old.rotationDeg;
  if (!by || old.xCm !== now.xCm || old.zCm !== now.zCm) return after;
  const seats = seatsIn({ furniture: [old] });
  const a = (by * Math.PI) / 180;
  return after.map((f) => {
    if (f.category !== "person" || f.params.pose !== "sit" || !seats.some((s) => Math.hypot(s.xCm - f.xCm, s.zCm - f.zCm) < 15)) return f;
    const [dx, dz] = [f.xCm - old.xCm, f.zCm - old.zCm];
    return {
      ...f,
      xCm: Math.round((old.xCm + dx * Math.cos(a) - dz * Math.sin(a)) * 10) / 10,
      zCm: Math.round((old.zCm + dx * Math.sin(a) + dz * Math.cos(a)) * 10) / 10,
      rotationDeg: norm(f.rotationDeg + by),
    };
  });
}

/** Turned on the spot to an angle, with the cushions, throws and people on it. */
export function turnOnBase(furniture: FurniturePlacement[], id: string, rotationDeg: number): FurniturePlacement[] {
  return turnSitters(furniture, moveResting(furniture, id, { rotationDeg }), id);
}
