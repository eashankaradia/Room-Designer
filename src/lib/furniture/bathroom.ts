import type { BasinKind, BathKind, FurnitureCategory, ProceduralParams, ShowerKind, ToiletKind } from "../types";

/**
 * Bathroom pieces: sinks, toilets, baths and showers, at typical UK sizes.
 * Each kind is a category (so the panels say "Toilet", not "Bathroom item")
 * with a param saying which version it is. Models live in
 * viewport/furniture/BathroomModel and fill exactly width × depth × height, so
 * every size stays editable; the back (-Z) goes against the wall.
 */

export type BathroomCategory = "bathroomSink" | "toilet" | "bath" | "shower";

export const BATHROOM_CATEGORIES: BathroomCategory[] = ["bathroomSink", "toilet", "bath", "shower"];

export const isBathroom = (c: FurnitureCategory): c is BathroomCategory => (BATHROOM_CATEGORIES as FurnitureCategory[]).includes(c);

const CERAMIC = "#f6f5f1";
const CHROME = "#cfd2d4";

export interface BathroomType {
  label: string;
  /** Name for a new piece. */
  name: string;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  color: string;
  accentColor: string;
  params: ProceduralParams;
  note: string;
}

export const BASINS: Record<BasinKind, BathroomType> = {
  pedestal: { label: "Pedestal", name: "Pedestal sink", widthCm: 55, depthCm: 44, heightCm: 85, color: CERAMIC, accentColor: CHROME, params: { basin: "pedestal" }, note: "Basin rim at 85 cm, the usual UK height." },
  vanity: { label: "Vanity unit", name: "Vanity unit with sink", widthCm: 60, depthCm: 46, heightCm: 85, color: "#b58d62", accentColor: CHROME, params: { basin: "vanity" }, note: "Floor-standing cupboard under the basin. Main finish is the unit." },
  wallVanity: { label: "Wall-hung unit", name: "Wall-hung vanity unit", widthCm: 60, depthCm: 46, heightCm: 85, color: "#7f8c7a", accentColor: CHROME, params: { basin: "wallVanity" }, note: "Drawer unit fixed to the wall, floor clear underneath. Main finish is the unit." },
  cloakroom: { label: "Cloakroom", name: "Cloakroom sink", widthCm: 45, depthCm: 30, heightCm: 85, color: CERAMIC, accentColor: CHROME, params: { basin: "cloakroom" }, note: "A small wall-hung basin for a downstairs toilet." },
};

export const TOILETS: Record<ToiletKind, BathroomType> = {
  closeCoupled: { label: "Close-coupled", name: "Toilet", widthCm: 37, depthCm: 65, heightCm: 80, color: CERAMIC, accentColor: CHROME, params: { toilet: "closeCoupled" }, note: "Cistern sits on the pan. Leave about 60 cm clear in front." },
  backToWall: { label: "Back to wall", name: "Back-to-wall toilet with unit", widthCm: 50, depthCm: 72, heightCm: 85, color: "#f1eee8", accentColor: CHROME, params: { toilet: "backToWall" }, note: "Cistern hidden in a unit behind the pan. Main finish is the unit; leave about 60 cm clear in front." },
  wallHung: { label: "Wall-hung", name: "Wall-hung toilet", widthCm: 50, depthCm: 74, heightCm: 100, color: "#e9e6df", accentColor: CHROME, params: { toilet: "wallHung" }, note: "Pan fixed to a boxed-in frame, floor clear underneath. Main finish is the boxing." },
};

export const BATHS: Record<BathKind, BathroomType> = {
  builtIn: { label: "Built in", name: "Bath", widthCm: 170, depthCm: 70, heightCm: 55, color: "#f3f1ec", accentColor: CHROME, params: { bath: "builtIn", showerScreen: false, fittingSide: "left" }, note: "Fits between walls with a front panel. Main finish is the panel." },
  freestanding: { label: "Freestanding", name: "Freestanding bath", widthCm: 170, depthCm: 75, heightCm: 60, color: CERAMIC, accentColor: CHROME, params: { bath: "freestanding", fittingSide: "left" }, note: "A roll-top bath that stands on its own. Main finish is the outside." },
};

export const SHOWERS: Record<ShowerKind, BathroomType> = {
  enclosure: { label: "Square", name: "Shower enclosure", widthCm: 90, depthCm: 90, heightCm: 195, color: CERAMIC, accentColor: CHROME, params: { shower: "enclosure", fittingSide: "right" }, note: "Goes in a corner: glass on the front and one side." },
  quadrant: { label: "Quadrant", name: "Quadrant shower", widthCm: 90, depthCm: 90, heightCm: 195, color: CERAMIC, accentColor: CHROME, params: { shower: "quadrant", fittingSide: "right" }, note: "Goes in a corner, with a curved glass front." },
  walkIn: { label: "Walk-in", name: "Walk-in shower", widthCm: 140, depthCm: 90, heightCm: 200, color: "#e4e1da", accentColor: CHROME, params: { shower: "walkIn", fittingSide: "left" }, note: "Open at one end to walk in. Glass, tiles, seat and shower are under Shower design." },
};

/** The kinds for a bathroom category, in menu order. */
export function bathroomTypes(c: BathroomCategory): Array<[string, BathroomType]> {
  const table: Record<string, BathroomType> = c === "bathroomSink" ? BASINS : c === "toilet" ? TOILETS : c === "bath" ? BATHS : SHOWERS;
  return Object.entries(table);
}

/** Which kind a piece is, with the default for pieces that don't say. */
export function bathroomKind(c: BathroomCategory, p: ProceduralParams): string {
  if (c === "bathroomSink") return p.basin ?? "pedestal";
  if (c === "toilet") return p.toilet ?? "closeCoupled";
  if (c === "bath") return p.bath ?? "builtIn";
  return p.shower ?? "enclosure";
}

export function bathroomType(c: BathroomCategory, p: ProceduralParams): BathroomType {
  const kind = bathroomKind(c, p);
  return bathroomTypes(c).find(([k]) => k === kind)?.[1] ?? bathroomTypes(c)[0][1];
}

/** Presets for the catalogue, plus a bath with a shower screen. */
export function bathroomPresets() {
  const out = BATHROOM_CATEGORIES.flatMap((category) =>
    bathroomTypes(category).map(([kind, t]) => ({
      id: `bath-${category}-${kind}`,
      name: t.name,
      category,
      widthCm: t.widthCm,
      depthCm: t.depthCm,
      heightCm: t.heightCm,
      elevationCm: 0,
      color: t.color,
      accentColor: t.accentColor,
      params: { ...t.params },
    })),
  );
  const bath = out.findIndex((p) => p.id === "bath-bath-builtIn");
  out.splice(bath + 1, 0, { ...out[bath], id: "bath-bath-shower", name: "Bath with shower screen", params: { ...out[bath].params, showerScreen: true } });
  return out;
}
