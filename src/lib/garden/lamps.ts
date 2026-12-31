import type { FurniturePlacement, LightSettings, ProceduralParams, RoomLighting } from "../types";
import type { FurniturePreset } from "../furniture/catalog";
import type { LightSource } from "../furniture/lights";

/**
 * Lights for the garden: what each kind is, where its light comes from, and
 * the timers that switch them. To add one: add it to `lamp` in types.ts and to
 * LAMP_META, describe it here, and draw it in viewport/garden/OutdoorLamp.tsx.
 */

type LampKind = NonNullable<ProceduralParams["lamp"]>;

export interface GardenLamp {
  id: string;
  name: string;
  lamp: LampKind;
  lampStyle?: ProceduralParams["lampStyle"];
  widthCm: number;
  depthCm: number;
  heightCm: number;
  elevationCm?: number;
  color: string;
  accentColor: string;
  /** Stands on the ground, goes on a wall or fence, or hangs in the air or under a roof. */
  goes: "ground" | "wall" | "up";
  /** Throws a beam you can aim: straight up or straight down when its tilt is 0. */
  aims?: "up" | "down";
}

const BLACK = "#2b2c2d";
const WARM = "#fff1d6";

/** The kinds that came with later versions; the first ones (festoon, path light, lantern, wall light, fire pit) are in the catalogue. */
export const GARDEN_LAMPS: GardenLamp[] = [
  { id: "garden-light-fence", name: "Fence light", lamp: "fenceLight", widthCm: 12, depthCm: 8, heightCm: 10, elevationCm: 130, color: BLACK, accentColor: WARM, goes: "wall" },
  { id: "garden-light-updown", name: "Up and down wall light", lamp: "wall", lampStyle: "upDown", widthCm: 10, depthCm: 12, heightCm: 20, elevationCm: 160, color: BLACK, accentColor: BLACK, goes: "wall" },
  { id: "garden-light-mushroom", name: "Mushroom path light", lamp: "pathLight", widthCm: 20, depthCm: 20, heightCm: 45, color: BLACK, accentColor: WARM, goes: "ground" },
  { id: "garden-light-uplight", name: "Tree uplight", lamp: "uplight", widthCm: 10, depthCm: 12, heightCm: 22, color: BLACK, accentColor: WARM, goes: "ground", aims: "up" },
  { id: "garden-light-bed", name: "Planting bed light", lamp: "plantLight", widthCm: 14, depthCm: 14, heightCm: 40, color: BLACK, accentColor: WARM, goes: "ground" },
  { id: "garden-light-pergola", name: "Hanging pergola light", lamp: "pergolaLight", widthCm: 28, depthCm: 28, heightCm: 45, elevationCm: 175, color: "#a9825c", accentColor: WARM, goes: "up" },
  { id: "garden-light-canopy", name: "Outdoor ceiling light", lamp: "canopy", widthCm: 14, depthCm: 14, heightCm: 10, elevationCm: 215, color: BLACK, accentColor: WARM, goes: "up", aims: "down" },
  { id: "garden-light-string", name: "String lights", lamp: "stringLights", widthCm: 400, depthCm: 6, heightCm: 40, elevationCm: 210, color: BLACK, accentColor: "#ffdf9e", goes: "up" },
  { id: "garden-light-strip", name: "Outdoor LED strip", lamp: "strip", widthCm: 150, depthCm: 1.5, heightCm: 1, elevationCm: 40, color: "#d8d8d4", accentColor: "#d8d8d4", goes: "up" },
  { id: "garden-light-flood", name: "Security light with sensor", lamp: "floodlight", widthCm: 18, depthCm: 16, heightCm: 26, elevationCm: 230, color: BLACK, accentColor: "#f4f3ef", goes: "wall", aims: "down" },
  { id: "garden-light-coach", name: "Lantern for the wall", lamp: "coachLight", widthCm: 18, depthCm: 24, heightCm: 38, elevationCm: 160, color: BLACK, accentColor: WARM, goes: "wall" },
  { id: "garden-light-step", name: "Step or brick light", lamp: "stepLight", widthCm: 21, depthCm: 3, heightCm: 7, elevationCm: 25, color: "#b9bcbe", accentColor: WARM, goes: "wall" },
  { id: "garden-light-deck", name: "Deck or driveway light", lamp: "deckLight", widthCm: 9, depthCm: 9, heightCm: 1.5, color: "#b9bcbe", accentColor: WARM, goes: "ground" },
  { id: "garden-light-post", name: "Lamp post", lamp: "lampPost", widthCm: 34, depthCm: 34, heightCm: 230, color: BLACK, accentColor: WARM, goes: "ground" },
];

/** Lamp kinds only found outdoors, old and new. */
export const OUTDOOR_LAMPS: ReadonlySet<string> = new Set(["bollard", "lantern", "festoon", "firePit", ...GARDEN_LAMPS.map((l) => l.lamp).filter((l) => l !== "wall" && l !== "strip")]);
/** The ones that stand on the ground. */
export const GROUND_LAMPS: ReadonlySet<string> = new Set(["bollard", "lantern", "festoon", "firePit", ...GARDEN_LAMPS.filter((l) => l.goes === "ground").map((l) => l.lamp)]);

/** The garden's own kinds that go on a wall or fence. */
export const WALL_LAMPS: ReadonlySet<string> = new Set(GARDEN_LAMPS.filter((l) => l.goes === "wall" && !l.lampStyle).map((l) => l.lamp));

export const gardenLampOf = (p: Pick<FurniturePlacement, "params">): GardenLamp | undefined => GARDEN_LAMPS.find((l) => l.lamp === p.params.lamp && l.lamp !== "strip" && !p.params.lampStyle);

export const gardenLampPresets = (): FurniturePreset[] =>
  GARDEN_LAMPS.map(({ id, name, lamp, lampStyle, widthCm, depthCm, heightCm, elevationCm, color, accentColor }) => ({ id, name, category: "lighting" as const, widthCm, depthCm, heightCm, ...(elevationCm ? { elevationCm } : {}), color, accentColor, params: { lamp, ...(lampStyle ? { lampStyle } : {}) } }));

/** How far string lights hang down in the middle, and their bulbs, from the fitting's bottom left. */
export function stringLayout(p: Pick<FurniturePlacement, "widthCm" | "heightCm">) {
  const n = Math.max(3, Math.round(p.widthCm / 30));
  const drop = Math.max(0, p.heightCm - 12);
  const at = (t: number) => ({ x: -p.widthCm / 2 + p.widthCm * t, y: p.heightCm - 1 - drop * 4 * t * (1 - t) });
  return { at, bulbs: Array.from({ length: n }, (_, i) => at((i + 0.5) / n)) };
}

/** Where a garden light's light comes from, in its own frame; null for kinds that aren't described here. */
export function gardenLampSources(p: Pick<FurniturePlacement, "params" | "light" | "widthCm" | "depthCm" | "heightCm">): LightSource[] | null {
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  const t = ((p.light?.tiltDeg ?? 0) * Math.PI) / 180;
  const beamDeg = p.light?.beamDeg;
  switch (gardenLampOf(p)?.lamp) {
    case "fenceLight":
      // a hood: down the fence and out over the ground in front
      return [{ kind: "spot", at: [0, h * 0.25, d * 0.1], dir: [0, -0.94, 0.34], share: 1, beamDeg: beamDeg ?? 110 }];
    case "pathLight":
      return [{ kind: "spot", at: [0, h - 5, 0], dir: [0, -1, 0], share: 1, beamDeg: beamDeg ?? 140 }];
    case "uplight":
      return [{ kind: "spot", at: [0, h * 0.72 + 5 * Math.cos(t), 5 * Math.sin(t)], dir: [0, Math.cos(t), Math.sin(t)], share: 1, beamDeg: beamDeg ?? 36 }];
    case "plantLight":
      return [{ kind: "point", at: [0, h - w / 2, 0], dir: [0, -1, 0], share: 1 }];
    case "pergolaLight":
      return [{ kind: "point", at: [0, h * 0.3, 0], dir: [0, -1, 0], share: 1 }];
    case "canopy":
      return [{ kind: "spot", at: [0, -0.5, 0], dir: [0, -Math.cos(t), Math.sin(t)], share: 1, beamDeg: beamDeg ?? 80 }];
    case "floodlight":
      return [{ kind: "spot", at: [0, h * 0.66 - 4 * Math.cos(t), d * 0.1 + 4 * Math.sin(t)], dir: [0, -Math.cos(t), Math.sin(t)], share: 1, beamDeg: beamDeg ?? 110 }];
    case "coachLight":
      return [{ kind: "point", at: [0, h * 0.42, d / 2 - w / 2], dir: [0, -1, 0], share: 1 }];
    case "stepLight":
      return [{ kind: "spot", at: [0, h * 0.4, d / 2 + 0.5], dir: [0, -0.9, 0.436], share: 1, beamDeg: beamDeg ?? 110 }];
    case "deckLight":
      return [{ kind: "spot", at: [0, h + 0.3, 0], dir: [0, 1, 0], share: 1, beamDeg: beamDeg ?? 90 }];
    case "lampPost":
      return [{ kind: "point", at: [0, h - w * 0.72, 0], dir: [0, -1, 0], share: 1 }];
    case "stringLights": {
      // one light for every three metres of bulbs: a light for each would slow every pixel of the garden
      const s = stringLayout(p);
      const n = Math.max(1, Math.min(4, Math.round(w / 300)));
      return Array.from({ length: n }, (_, i) => {
        const at = s.at((i + 0.5) / n);
        return { kind: "point" as const, at: [at.x, at.y - 9, 0] as [number, number, number], dir: [0, -1, 0] as [number, number, number], share: 1 / n };
      });
    }
    default:
      return null;
  }
}

/* ----------------------------------- Timers ---------------------------------- */

/** Dark enough for lights on a dusk sensor to come on: the sun is about down. */
export const isDusk = (l: Pick<RoomLighting, "daylight">) => l.daylight < 0.15;

/** Does its timer let a light shine at the time shown? Lights without one always may. */
export function timerAllows(light: Pick<LightSettings, "timer">, room: Pick<RoomLighting, "daylight" | "sunTime">): boolean {
  const t = light.timer;
  if (!t) return true;
  const hour = room.sunTime?.hour;
  if (t.from === "dusk") {
    if (!isDusk(room)) return false;
    // no time of day set: it is dark, and that is all there is to go by
    if (t.to === "dawn" || hour === undefined) return true;
    return hour < t.to || (t.to < 12 && hour >= 12);
  }
  if (hour === undefined) return isDusk(room);
  if (t.to === "dawn") return hour >= t.from || (hour < 12 && isDusk(room));
  return t.from <= t.to ? hour >= t.from && hour < t.to : hour >= t.from || hour < t.to;
}
