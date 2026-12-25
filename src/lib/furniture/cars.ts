import type { CarKind, FurniturePlacement } from "../types";

/**
 * Cars for the driveway, the garage or the road (category "car", params.car).
 * Sizes are the makers' own, with the mirrors out. The shapes are made by
 * scripts/cars from lines drawn for this app (public/cars). To add a car: its
 * id in CarKind (types.ts), a line here, and its lines in scripts/cars/cars.py.
 */
export interface CarDef {
  kind: CarKind;
  name: string;
  file: string;
  /** Across the mirrors, nose to tail, road to roof. */
  size: [w: number, d: number, h: number];
  /** Across the doors, without the mirrors. */
  bodyCm: number;
  /** Its paint, and other colours the maker offered it in. */
  color: string;
  colors: string[];
  wheels: string;
}

export const CARS: CarDef[] = [
  { kind: "cClass", name: "Mercedes-Benz C-Class C200 (2015)", file: "c-class", size: [202, 468.6, 144.2], bodyCm: 181, color: "#b4b8bc", colors: ["#b4b8bc", "#f1f1ee", "#17181a", "#5d6166", "#1f2b45", "#6e1f26"], wheels: "#b9bdc1" },
  { kind: "golf", name: "Volkswagen Golf (2015)", file: "golf", size: [202.7, 425.5, 145.2], bodyCm: 179.9, color: "#16264d", colors: ["#16264d", "#f1f1ee", "#17181a", "#a9adb1", "#55595e", "#9c1b22"], wheels: "#b4b8bc" },
];

export const CAR_BY_KIND = Object.fromEntries(CARS.map((c) => [c.kind, c])) as Record<CarKind, CarDef>;

/** Which car a piece is. A car from a product page, which could be any, is drawn as the first. */
export const carDef = (p: Pick<FurniturePlacement, "params">): CarDef => CAR_BY_KIND[p.params.car ?? "cClass"] ?? CARS[0];

export const carPresets = () =>
  CARS.map((c) => ({
    id: `car-${c.file}`,
    name: c.name,
    category: "car" as const,
    widthCm: c.size[0],
    depthCm: c.size[1],
    heightCm: c.size[2],
    color: c.color,
    accentColor: c.wheels,
    params: { car: c.kind },
  }));
