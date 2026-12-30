import type { Corner } from "../drawRoom";
import { areaPolygonInPlan } from "../geometry/areaShape";
import { shapeFromCorners, type Pt } from "../geometry/shape";
import { withShape } from "../geometry/shapeEdit";
import { roomToHouse } from "../house";
import type { Room } from "../types";

/** The driveways laid in a front garden, as outlines in the house. */
export const drivesIn = (r: Room): Pt[][] =>
  r.kind === "garden" ? r.furniture.filter((f) => f.category === "gardenArea" && f.params.drive).map((f) => areaPolygonInPlan(f).map((p) => roomToHouse(r, p.x, p.z))) : [];

/** Is this place a driveway, or a front garden with one in it? */
export const hasDrive = (r: Room): boolean => r.outside === "driveway" || (r.kind === "garden" && r.furniture.some((f) => f.category === "gardenArea" && f.params.drive));

/** Every driveway of a home as a place of its own, whether it is one or part of the front garden: for finding what's beside it. */
export const driveways = (rooms: Room[]): Room[] =>
  rooms.flatMap((r) =>
    r.outside === "driveway"
      ? [r]
      : drivesIn(r).map((poly): Room => {
          const corners: Corner[] = poly.map((p) => ({ xCm: p.x, zCm: p.z }));
          const { street: _, ...rest } = r;
          void _;
          return {
            ...withShape({ ...rest, features: [], furniture: [], designs: [] }, shapeFromCorners(corners)),
            outside: "driveway",
            house: { xCm: Math.min(...poly.map((p) => p.x)), zCm: Math.min(...poly.map((p) => p.z)), rotationDeg: 0, level: r.house.level },
          };
        }),
  );
