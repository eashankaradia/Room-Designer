import { timerAllows } from "./garden/lamps";
import type { FurniturePlacement, LightingPresetId, LightSettings, ProceduralParams, RoomLighting } from "./types";
import { hasMirrorLights } from "./furniture/dressingTable";

/**
 * Lighting maths with no three.js dependency, so it can be unit-tested.
 *
 * Fittings are described in real units (lumens, kelvin, beam angle). The scene is
 * rendered with physically based falloff (inverse square, metres), and one
 * constant converts candela to renderer intensity so that a 100 W-equivalent
 * bulb (about 800 lm) lights a living room about as brightly as an overcast day
 * through the windows does.
 */

export const LIGHTING_PRESETS: Record<LightingPresetId, { label: string; description: string; values: Omit<RoomLighting, "preset"> }> = {
  daylight: {
    label: "Daylight",
    description: "Soft daylight through the windows, lights off",
    values: { daylight: 1, sunAzimuthDeg: 150, sunElevationDeg: 32, sunKelvin: 5500, ambient: 0.55, fixtures: 0, overhead: true, exposure: 1 },
  },
  brightDay: {
    label: "Bright daytime",
    description: "High summer sun with strong shadows",
    values: { daylight: 1.4, sunAzimuthDeg: 180, sunElevationDeg: 55, sunKelvin: 6000, ambient: 0.75, fixtures: 0, overhead: true, exposure: 1.05 },
  },
  warmEvening: {
    label: "Warm evening",
    description: "Dusk outside, every light on",
    values: { daylight: 0.12, sunAzimuthDeg: 250, sunElevationDeg: 4, sunKelvin: 2400, ambient: 0.12, fixtures: 1, overhead: true, exposure: 1.1 },
  },
  ambientEvening: {
    label: "Ambient evening",
    description: "Dark outside, lamps only, dimmed",
    values: { daylight: 0, sunAzimuthDeg: 250, sunElevationDeg: 4, sunKelvin: 2400, ambient: 0.05, fixtures: 0.7, overhead: false, exposure: 1.25 },
  },
};

export const PRESET_ORDER: LightingPresetId[] = ["daylight", "brightDay", "warmEvening", "ambientEvening"];

export const defaultRoomLighting = (): RoomLighting => ({ preset: "daylight", ...LIGHTING_PRESETS.daylight.values });

export function applyPreset(id: LightingPresetId): RoomLighting {
  return { preset: id, ...LIGHTING_PRESETS[id].values };
}

/** Any manual change turns the preset into "custom", so the UI never claims a preset that no longer applies. */
export function editLighting(current: RoomLighting, patch: Partial<Omit<RoomLighting, "preset">>): RoomLighting {
  return { ...current, ...patch, preset: "custom" };
}

/**
 * Black-body colour for a colour temperature, as linear-ish sRGB 0..1
 * (Tanner Helland's fit, good to a few percent between 1000 K and 40000 K).
 */
export function kelvinToRgb(kelvin: number): [number, number, number] {
  const t = Math.min(40000, Math.max(1000, kelvin)) / 100;
  let r: number, g: number, b: number;
  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
    b = 255;
  }
  const c = (v: number) => Math.min(255, Math.max(0, v)) / 255;
  return [c(r), c(g), c(b)];
}

export function kelvinToHex(kelvin: number): string {
  return (
    "#" +
    kelvinToRgb(kelvin)
      .map((v) => Math.round(v * 255).toString(16).padStart(2, "0"))
      .join("")
  );
}

export function describeKelvin(k: number) {
  if (k < 2500) return "Very warm";
  if (k < 3200) return "Warm white";
  if (k < 4200) return "Neutral white";
  if (k < 5500) return "Cool white";
  return "Daylight";
}

/** Renderer intensity per candela (see module comment). */
export const CANDELA_TO_SCENE = 0.035;

/** A TV showing a typical picture: average screen brightness in nits (cd/m²). */
export const TV_NITS = 220;

/** A TV's white: what the brightest parts of the picture reach, in nits (SDR, normal picture mode). */
export const TV_PEAK_NITS = 450;

/**
 * How bright a lit screen is drawn (emissive intensity for a white pixel). With
 * realistic lighting it is in the same units as the lights, so in a dim room it
 * glows like a real screen and in daylight it still reads clearly. The plain
 * view has no real units, so the picture is just shown bright and clear.
 */
export function tvScreenIntensity(realistic: boolean) {
  return realistic ? TV_PEAK_NITS * CANDELA_TO_SCENE : 1.8;
}

/** An isotropic bulb: lumens spread over the full sphere. */
export const pointCandela = (lumens: number) => lumens / (4 * Math.PI);

/** A spotlight: lumens spread over the beam's solid angle. */
export function spotCandela(lumens: number, beamDeg: number) {
  const half = (Math.min(170, Math.max(5, beamDeg)) * Math.PI) / 360;
  return lumens / (2 * Math.PI * (1 - Math.cos(half)));
}

/** Area light luminance (nits) for an emitter of `areaM2` square metres emitting from one face. */
export const areaLuminance = (lumens: number, areaM2: number) => lumens / (Math.PI * Math.max(areaM2, 1e-4));

export type LampKind = NonNullable<ProceduralParams["lamp"]>;

export const LAMP_META: Record<LampKind, { label: string; overhead: boolean; lumens: number; kelvin: number; beamDeg?: number; tiltDeg?: number }> = {
  ceiling: { label: "Ceiling light", overhead: true, lumens: 1600, kelvin: 3000 },
  pendant: { label: "Pendant", overhead: true, lumens: 800, kelvin: 2700 },
  spot: { label: "Spotlight", overhead: true, lumens: 450, kelvin: 3000, beamDeg: 40, tiltDeg: 0 },
  wall: { label: "Wall light", overhead: false, lumens: 400, kelvin: 2700 },
  table: { label: "Table lamp", overhead: false, lumens: 450, kelvin: 2700 },
  floor: { label: "Floor lamp", overhead: false, lumens: 800, kelvin: 2700 },
  strip: { label: "LED strip", overhead: false, lumens: 600, kelvin: 3000, tiltDeg: 0 },
  picture: { label: "Picture light", overhead: false, lumens: 250, kelvin: 2700 },
  mirror: { label: "Mirror lights", overhead: false, lumens: 700, kelvin: 3000 },
  screenBar: { label: "Monitor light bar", overhead: false, lumens: 500, kelvin: 4000 },
  bollard: { label: "Path light", overhead: false, lumens: 350, kelvin: 2900 },
  lantern: { label: "Lantern", overhead: false, lumens: 160, kelvin: 2200 },
  festoon: { label: "Festoon lights", overhead: false, lumens: 700, kelvin: 2300 },
  fenceLight: { label: "Fence light", overhead: false, lumens: 120, kelvin: 2700, beamDeg: 110 },
  pathLight: { label: "Mushroom path light", overhead: false, lumens: 220, kelvin: 2700, beamDeg: 140 },
  uplight: { label: "Uplight", overhead: false, lumens: 500, kelvin: 2700, beamDeg: 36, tiltDeg: 0 },
  plantLight: { label: "Planting light", overhead: false, lumens: 120, kelvin: 2700 },
  pergolaLight: { label: "Pergola light", overhead: false, lumens: 400, kelvin: 2400 },
  canopy: { label: "Outdoor ceiling light", overhead: false, lumens: 500, kelvin: 2700, beamDeg: 80, tiltDeg: 0 },
  stringLights: { label: "String lights", overhead: false, lumens: 450, kelvin: 2300 },
  floodlight: { label: "Security light", overhead: false, lumens: 2000, kelvin: 4000, beamDeg: 110, tiltDeg: 50 },
  coachLight: { label: "Lantern on the wall", overhead: false, lumens: 450, kelvin: 2700 },
  stepLight: { label: "Step light", overhead: false, lumens: 90, kelvin: 2700, beamDeg: 110 },
  deckLight: { label: "Ground light", overhead: false, lumens: 80, kelvin: 2700, beamDeg: 90 },
  lampPost: { label: "Lamp post", overhead: false, lumens: 900, kelvin: 2700 },
  firePit: { label: "Fire pit", overhead: false, lumens: 900, kelvin: 1900 },
};

export function defaultLight(lamp: LampKind | undefined): LightSettings {
  const m = LAMP_META[lamp ?? "floor"];
  return { on: true, lumens: m.lumens, kelvin: m.kelvin, ...(m.beamDeg !== undefined ? { beamDeg: m.beamDeg } : {}), ...(m.tiltDeg !== undefined ? { tiltDeg: m.tiltDeg } : {}) };
}

/** Does this piece give light: a light fitting, a picture with its own light above it, a monitor with a light bar, or a dressing table with lights on its mirror? */
export const isLight = (p: Pick<FurniturePlacement, "category" | "params">): boolean => p.category === "lighting" || (p.category === "wallArt" && !!p.params.pictureLight) || (p.category === "monitor" && !!p.params.lightBar) || hasMirrorLights(p);

/** The kind of light a piece is or carries. */
export const lampOf = (p: Pick<FurniturePlacement, "params">): LampKind => p.params.lamp ?? (p.params.pictureLight ? "picture" : p.params.lightBar ? "screenBar" : p.params.mirrorLights ? "mirror" : "floor");

export const lightOf = (p: Pick<FurniturePlacement, "light" | "params">): LightSettings => p.light ?? defaultLight(lampOf(p));

/**
 * How bright a fitting is right now, 0..1.5 of its rated output, after the bulb
 * switch, the room's master dimmer and the overhead switch.
 */
export function effectiveLevel(p: Pick<FurniturePlacement, "light" | "params">, room: RoomLighting): number {
  const l = lightOf(p);
  if (!l.on || !timerAllows(l, room)) return 0;
  const meta = LAMP_META[lampOf(p)];
  if (meta.overhead && !room.overhead) return 0;
  return Math.max(0, room.fixtures);
}

/** Is it giving light right now? Its own switch may be on while the room's dimmer is down. */
export const isShining = (p: Pick<FurniturePlacement, "light" | "params">, room: RoomLighting): boolean => effectiveLevel(p, room) > 0;

/** A light up on the ceiling, rather than a lamp. */
export const isOverheadLight = (p: Pick<FurniturePlacement, "params">): boolean => LAMP_META[lampOf(p)].overhead;

export const LIGHT_LIMITS = { lumens: { min: 0, max: 10000 }, kelvin: { min: 1800, max: 6500 }, beamDeg: { min: 10, max: 120 }, tiltDeg: { min: -180, max: 180 } } as const;

/**
 * Switch one light (or, with id null, every light) on or off. Switching a light
 * on also makes sure it can actually shine: if the room's dimmer is at 0 or the
 * overhead lights are off, they're turned up so you see what you switched on.
 * `alone`: other lights that were dark because of that stay dark.
 */
export function switchLights(
  furniture: FurniturePlacement[],
  lighting: RoomLighting,
  id: string | null,
  on: boolean,
  alone = false,
): { furniture: FurniturePlacement[]; lighting: RoomLighting } {
  const target = (f: FurniturePlacement) => isLight(f) && (id === null || f.id === id);
  const next = furniture.map((f) => (target(f) ? { ...f, light: { ...lightOf(f), on } } : f));
  if (!on) return { furniture: next, lighting };
  const switched = next.filter(target);
  const needsOverhead = switched.some((f) => LAMP_META[lampOf(f)].overhead) && !lighting.overhead;
  const needsLevel = lighting.fixtures <= 0;
  if (!needsOverhead && !needsLevel) return { furniture: next, lighting };
  return {
    furniture: alone ? next.map((f) => (!target(f) && isLight(f) && lightOf(f).on && !isShining(f, lighting) ? { ...f, light: { ...lightOf(f), on: false } } : f)) : next,
    lighting: editLighting(lighting, { ...(needsOverhead ? { overhead: true } : {}), ...(needsLevel ? { fixtures: 1 } : {}) }),
  };
}

export type LightChoice = "all" | "lamps" | "none";

/** Every light on, only the lamps (everything but the ceiling lights), or none. */
export function chooseLights(furniture: FurniturePlacement[], lighting: RoomLighting, choice: LightChoice): { furniture: FurniturePlacement[]; lighting: RoomLighting } {
  if (choice !== "lamps") return switchLights(furniture, lighting, null, choice === "all");
  return {
    furniture: furniture.map((f) => (isLight(f) ? { ...f, light: { ...lightOf(f), on: !isOverheadLight(f) } } : f)),
    lighting: lighting.fixtures <= 0 ? editLighting(lighting, { fixtures: 1 }) : lighting,
  };
}
