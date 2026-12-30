import type { FurniturePlacement, RoomLighting } from "../types";
import { CANDELA_TO_SCENE, effectiveLevel, isLight, lightOf } from "../lighting";
import { SKY_LUX, sunNormalLux, type SkyKind } from "../realisticLight";

/**
 * Daylight out of doors, in the same units as the light fittings and the
 * daylight that comes in through windows (lux, scaled by CANDELA_TO_SCENE).
 * The sun is a single distant light with real shadows; the sky lights
 * everything from all round, bluer and dimmer than the sun, which is what
 * fills those shadows. Pure numbers and colours, no three.js.
 */

export type Rgb = [number, number, number];

export interface OutdoorLight {
  /** Sun on a surface facing it, lux. 0 when it's cloudy or the sun is down. */
  sunLux: number;
  /** Light from the whole sky on open ground, lux. */
  skyLux: number;
  /** 0 = night, 1 = full day. */
  day: number;
  sunElevationDeg: number;
  overcast: boolean;
}

/** Moonlight and the glow of the town, so a garden at night is dark but not black. */
export const NIGHT_LUX = 2.5;

/** The daylight level at the moment the sun sets (see seasonalSun). */
const SUNSET = 0.04;

/** Light from the whole sky, lux. Once the sun is down it falls away by the same share every minute, not by the same amount. */
function skyOver(daylight: number, overcast: boolean): number {
  const by = (d: number) => SKY_LUX * Math.min(1.5, d) * (overcast ? 1 : 1.25);
  return daylight >= SUNSET ? by(daylight) : NIGHT_LUX * Math.pow(by(SUNSET) / NIGHT_LUX, daylight / SUNSET);
}

export function outdoorLight(lighting: RoomLighting, sky: SkyKind): OutdoorLight {
  const daylight = Math.max(0, lighting.daylight);
  const overcast = sky === "overcast";
  return {
    sunLux: overcast ? 0 : sunNormalLux(lighting.sunElevationDeg, daylight),
    skyLux: skyOver(daylight, overcast),
    day: Math.min(1, daylight),
    sunElevationDeg: lighting.sunElevationDeg,
    overcast,
  };
}

/** Light on level open ground, lux. */
export const groundLux = (o: OutdoorLight) => o.skyLux + o.sunLux * Math.max(0, Math.sin((o.sunElevationDeg * Math.PI) / 180));

/** Average light from the garden's own lamps over its ground, lux. */
export function lampLux(furniture: FurniturePlacement[], lighting: RoomLighting, areaM2: number): number {
  let lm = 0;
  for (const p of furniture) if (isLight(p)) lm += lightOf(p).lumens * effectiveLevel(p, lighting);
  return (lm * 0.45) / Math.max(4, areaM2);
}

/**
 * Camera exposure outdoors. The eye adapts almost fully by day, so noon and a
 * cloudy morning both look bright; it adapts less as it gets dark, so dusk
 * looks dim and night looks like night, lit by whatever lamps are on.
 */
export function outdoorExposure(lux: number): number {
  const e = Math.max(10, lux);
  // how bright white paper on the ground is drawn: 1.5 in full sun, about a third at night
  const t = Math.min(1, Math.max(0, Math.log10(e / 10) / Math.log10(9000)));
  const white = 0.34 + 1.16 * Math.pow(t, 0.8);
  return (white * Math.PI) / (e * CANDELA_TO_SCENE);
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface SkyColours {
  /** Straight up, at the horizon, and round the sun (linear, brightness 1 = the sky's average). */
  zenith: Rgb;
  horizon: Rgb;
  glow: Rgb;
}

/** The sky's colours: blue by day, warm at the horizon when the sun is low, deep blue at night, grey when it's cloudy. */
export function skyColours(o: OutdoorLight): SkyColours {
  if (o.overcast) {
    const night = 1 - smooth(0, 0.25, o.day);
    return {
      zenith: mix([1.02, 1.06, 1.12], [0.45, 0.6, 1.0], night),
      horizon: mix([0.86, 0.9, 0.95], [0.6, 0.7, 0.95], night),
      glow: [0, 0, 0],
    };
  }
  const low = 1 - smooth(4, 24, o.sunElevationDeg);
  const night = 1 - smooth(0, 0.16, o.day);
  let zenith = mix([0.3, 0.62, 1.45], [0.34, 0.5, 1.05], low);
  let horizon = mix([1.0, 1.32, 1.75], [2.1, 1.25, 0.72], low);
  zenith = mix(zenith, [0.25, 0.38, 0.95], night);
  // the last warmth stays along the horizon after the rest of the sky has gone blue
  horizon = mix(horizon, [0.6, 0.72, 1.25], 1 - smooth(0, 0.05, o.day));
  return { zenith, horizon, glow: mix(mix([2.4, 2.2, 1.9], [5.5, 2.4, 0.8], low), [0, 0, 0], night) };
}
