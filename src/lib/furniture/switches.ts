import type { DecorKind, FurniturePlacement, HouseholdKind, KitchenDesign, ProceduralParams, Room } from "../types";
import { candleLightAt, flamesOf } from "./ornaments";
import { mediaWallLayout } from "./mediaWall";
import { lensOf, onWall, projectionOf } from "./projection";
import { laptopLayout, monitorLayout } from "./screens";

/**
 * Everything with a screen or a light in it that isn't a light fitting: what it
 * is, whether it is switched on, and the light it gives the room. Light
 * fittings (and lights fixed to a picture, mirror or monitor) are in
 * lib/lighting.ts; a TV keeps its own `tvOn`.
 *
 * To add one: a line in the tables below. Its model draws the lit parts with the
 * "glow", "ember" or "display" materials (see dressing/DressingModel.tsx), which go dark by themselves.
 */
type Vec3 = [number, number, number];

/** The light one gives out, in its own frame (cm, y up, front +z). */
export interface GlowSource {
  /** A flat panel (a screen, a fire behind glass), an even glow all round, or a beam. */
  kind: "panel" | "point" | "spot";
  at: Vec3;
  /** Panels and beams: the way it shines, a unit vector. */
  dir: Vec3;
  widthCm: number;
  heightCm: number;
  lumens: number;
  kelvin: number;
  beamDeg?: number;
}

type Piece = Pick<FurniturePlacement, "category" | "params"> & Partial<Pick<FurniturePlacement, "modelKind">>;

export interface Power {
  /** What the switch is for: "monitor", "fire". */
  noun: string;
  /** On until someone switches it off. */
  usually: boolean;
}

const on = (noun: string): Power => ({ noun, usually: true });
const off = (noun: string): Power => ({ noun, usually: false });

const DECOR: Partial<Record<DecorKind, Power>> = {
  candles: off("candles"),
  projector: off("projector"),
  portableProjector: off("projector"),
  smartDisplay: on("screen"),
  gamesConsole: on("console"),
  router: on("router"),
  smartHub: on("hub"),
  indoorCamera: on("camera"),
  energyDisplay: on("display"),
  airMonitor: on("monitor"),
  robotVacuum: on("dock light"),
  airPurifier: on("air purifier"),
  towerFan: on("fan"),
  fishTank: on("tank light"),
  vanityMirror: on("mirror lights"),
  airFryer: on("air fryer"),
  carBattery: on("charger"),
  workRadio: on("radio"),
};
const HOUSEHOLD: Partial<Record<HouseholdKind, Power>> = {
  woodStove: on("fire"),
  fireSurround: on("fire"),
  christmasTree: on("tree lights"),
  treadmill: off("treadmill"),
  exerciseBike: off("bike's screen"),
  airBike: off("bike's screen"),
  rowingMachine: off("rowing machine's screen"),
  crossTrainer: off("cross trainer's screen"),
  walkingPad: off("walking pad"),
  boiler: on("boiler"),
  thermostat: on("thermostat"),
  heatingTimer: on("timer"),
  waterHeater: on("water heater"),
  instantHeater: on("water heater"),
  panelHeater: on("heater"),
  waterSoftener: on("water softener"),
  airCon: off("air conditioner"),
  portableAirCon: off("air conditioner"),
  dehumidifier: off("dehumidifier"),
  smartPanel: on("touch panel"),
  videoIntercom: on("screen"),
  alarmPanel: on("keypad"),
  coAlarm: on("alarm"),
  wallCharger: on("charger"),
  homeBattery: on("battery"),
};
const KITCHEN: Partial<Record<KitchenDesign, Power>> = {
  wineCooler: on("cooler light"),
  wineTower: on("cooler light"),
  rangeSteel: on("oven clock"),
  americanFridge: on("fridge's display"),
  filterMachine: on("coffee maker"),
};

/** What can be switched on this piece, if anything. */
export function powerOf(p: Piece): Power | null {
  const q = p.params;
  if (p.category === "tv") return off("TV");
  // a maker's own model file has nothing here to light up
  if (p.modelKind === "manufacturer") return null;
  switch (p.category) {
    case "monitor":
      return off("monitor");
    case "laptop":
      return off("laptop");
    case "decoration":
      return (q.decor && DECOR[q.decor]) || null;
    case "household":
      return q.clock === "digital" ? on("clock") : (q.household && HOUSEHOLD[q.household]) || null;
    case "appliance":
      return q.appliance === "extractor" ? off("hood light") : (q.kitchenDesign && KITCHEN[q.kitchenDesign]) || null;
    case "mediaWall": {
      const lit = q.led !== false;
      return q.fire && lit ? on("fire and lights") : q.fire ? on("fire") : lit ? on("shelf lights") : null;
    }
    case "shelf":
    case "bookcase":
    case "cabinet":
      return q.led ? on("shelf lights") : null;
    default:
      return null;
  }
}

export const isOn = (p: Piece): boolean => {
  if (p.category === "tv") return !!p.params.tvOn;
  const power = powerOf(p);
  return !!power && (p.params.on ?? power.usually);
};

/** The piece's options with it switched on or off. */
export const switched = (p: Pick<FurniturePlacement, "category" | "params">, to: boolean): ProceduralParams => ({ ...p.params, ...(p.category === "tv" ? { tvOn: to } : { on: to }) });

const DOWN: Vec3 = [0, -1, 0];
const FRONT: Vec3 = [0, 0, 1];
/** Lumens from a screen of this many nits. */
const screenLumens = (nits: number, wCm: number, hCm: number) => (Math.PI * nits * wCm * hCm) / 10000;

/** What a projector's picture sends back into the room: a portable one's light, less what the film leaves dark and the wall soaks up. */
const PICTURE_LUMENS = 180;

type Sized = Piece & Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm">;

/**
 * The light it gives out when it is on (whether or not it is now), or null for a
 * mere indicator or a painted glow. Typical real figures: an office monitor shows
 * about 160 nits, a candle gives 12 lumens, a cooker hood about 400.
 * With its room, a projector's light comes from the picture on the wall.
 */
export function glowOf(p: Sized, room?: Partial<Room>): GlowSource | null {
  if (p.category === "tv" || !powerOf(p)) return null;
  const { widthCm: w, depthCm: d, heightCm: h, params: q } = p;
  if (p.category === "monitor") {
    const { glass, z } = monitorLayout(p);
    return { kind: "panel", at: [0, glass.y, z + 1], dir: FRONT, widthCm: glass.w, heightCm: glass.h, lumens: screenLumens(160, glass.w, glass.h), kelvin: 6800 };
  }
  if (p.category === "laptop") {
    const { glass, at, dir } = laptopLayout(p);
    return { kind: "panel", at: [at[0], at[1] + dir[1], at[2] + dir[2]], dir, widthCm: glass.w, heightCm: glass.h, lumens: screenLumens(140, glass.w, glass.h), kelvin: 6500 };
  }
  if (p.category === "mediaWall") {
    const fire = q.fire ? mediaWallLayout(p as FurniturePlacement).fire : null;
    return fire && { kind: "panel", at: [(fire.x0 + fire.x1) / 2, (fire.y0 + fire.y1) / 2, d / 2 + 1], dir: FRONT, widthCm: fire.x1 - fire.x0, heightCm: fire.y1 - fire.y0, lumens: 260, kelvin: q.flame === "blue" || q.flame === "violet" ? 6500 : 1900 };
  }
  if (q.appliance === "extractor") return { kind: "panel", at: [0, -1, d * 0.2], dir: DOWN, widthCm: w * 0.6, heightCm: 5, lumens: 420, kelvin: 3000 };
  switch (q.decor) {
    case "candles":
      return { kind: "point", at: candleLightAt(q.candleKind, w, h, flamesOf(q.candleKind, q.candleCount)), dir: DOWN, widthCm: 0, heightCm: 0, lumens: 12 * flamesOf(q.candleKind, q.candleCount), kelvin: 2400 };
    case "projector":
    case "portableProjector": {
      const t = room?.lengthCm && "xCm" in p ? projectionOf(room as Room, p as FurniturePlacement) : null;
      if (t) {
        // from the room into the projector's own frame
        const f = p as FurniturePlacement;
        const r = (f.rotationDeg * Math.PI) / 180;
        const own = (x: number, y: number, z: number): Vec3 => [x * Math.cos(r) + z * Math.sin(r), y, z * Math.cos(r) - x * Math.sin(r)];
        const [x, y, z] = onWall(t.wall, (t.rect.x0 + t.rect.x1) / 2, t.midCm, 2);
        return { kind: "panel", at: own(x - f.xCm, y - f.elevationCm, z - f.zCm), dir: own(t.wall.normal.x, 0, t.wall.normal.z), widthCm: t.rect.x1 - t.rect.x0, heightCm: t.rect.y1 - t.rect.y0, lumens: PICTURE_LUMENS, kelvin: 6500 };
      }
      const [x, y, z] = lensOf(p);
      return { kind: "spot", at: [x, y, z + 0.5], dir: [0, 0.17, 0.985], widthCm: 0, heightCm: 0, lumens: 700, kelvin: 6500, beamDeg: 34 };
    }
    case "smartDisplay":
      return { kind: "panel", at: [0, h * 0.54 + 0.6, d * 0.18 + 2], dir: [0, 0.2955, 0.9553], widthCm: w - 2, heightCm: h * 0.88 - 2, lumens: screenLumens(120, w - 2, h * 0.88 - 2), kelvin: 6500 };
    case "fishTank":
      return { kind: "point", at: [0, h * 0.62, 0], dir: DOWN, widthCm: 0, heightCm: 0, lumens: 120, kelvin: 7000 };
    case "vanityMirror":
      return { kind: "panel", at: [0, h * 0.55, d / 2 + 1], dir: FRONT, widthCm: w, heightCm: h * 0.85, lumens: 450, kelvin: 3000 };
  }
  switch (q.household) {
    case "woodStove":
      return { kind: "panel", at: [0, 38, d / 2 + 1], dir: FRONT, widthCm: w * 0.7, heightCm: 28, lumens: 220, kelvin: 1900 };
    case "fireSurround":
      return { kind: "panel", at: [0, h * 0.28, d / 2 + 1], dir: FRONT, widthCm: w * 0.36, heightCm: h * 0.4, lumens: 300, kelvin: 1900 };
    case "christmasTree":
      return { kind: "point", at: [0, h * 0.4, 0], dir: DOWN, widthCm: 0, heightCm: 0, lumens: 140, kelvin: 2500 };
  }
  return null;
}

/** Does it light the room when it is on? A TV does; a router's little light doesn't. */
export const lightsRoom = (p: Sized): boolean => p.category === "tv" || !!glowOf(p);

/** The most of these that light a room for real: each light slows every pixel of it. The rest still look lit. */
const MOST_GLOWS = 6;
/** Places kept for candles, the faintest of all: by themselves in the dark, their light is the whole point. */
const CANDLE_GLOWS = 2;

/**
 * The pieces whose light is really cast in 3D, brightest first. Which they are
 * never depends on what is switched on: a change in the number of lights
 * rebuilds every shader in the room.
 */
export function glowIds(furniture: FurniturePlacement[]): Set<string> {
  const all = furniture
    .map((p) => ({ id: p.id, lumens: glowOf(p)?.lumens ?? 0, candle: p.params.decor === "candles" }))
    .filter((g) => g.lumens > 0)
    .sort((a, b) => b.lumens - a.lumens || (a.id < b.id ? -1 : 1));
  const candles = all.filter((g) => g.candle).slice(0, CANDLE_GLOWS);
  return new Set([...candles, ...all.filter((g) => !candles.includes(g))].slice(0, MOST_GLOWS).map((g) => g.id));
}
