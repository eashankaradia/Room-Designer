import type { FurniturePlacement, LightStyle, PictureLightFinish, ProceduralParams } from "../types";
import type { FurniturePreset } from "./catalog";
import type { LampKind } from "../lighting";
import { shadeOf } from "./shades";
import { OUTDOOR_LAMPS, gardenLampSources } from "../garden/lamps";
import { dressingMirror, hasMirrorLights } from "./dressingTable";
import { lightBarLayout } from "./screens";

/**
 * Light fittings beyond the plain ones, and pictures with their own light.
 *
 * `params.lamp` says how a fitting behaves (hangs from the ceiling, goes on a
 * wall, stands on the floor or on a table). `params.lampStyle` says which
 * design it is. To add one: add it to LightStyle in types.ts, to LIGHT_STYLES
 * and to styledSources here, and draw it in viewport/furniture/StyledLamp.tsx.
 */

const BLACK = "#2d2a27";
const BRASS = "#b8934f";
const OPAL = "#f4efe4";

export interface LightStyleDef {
  lamp: LampKind;
  /** Name in the style list and for a new piece. */
  label: string;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  elevationCm?: number;
  color: string;
  accentColor: string;
  lumens: number;
  kelvin?: number;
  beamDeg?: number;
}

export const LIGHT_STYLES: Record<LightStyle, LightStyleDef> = {
  chandelier: { lamp: "pendant", label: "Chandelier", widthCm: 70, depthCm: 70, heightCm: 50, color: OPAL, accentColor: BRASS, lumens: 1800 },
  cluster: { lamp: "pendant", label: "Globe cluster", widthCm: 50, depthCm: 50, heightCm: 60, color: OPAL, accentColor: BRASS, lumens: 1500 },
  row: { lamp: "pendant", label: "Triple pendant", widthCm: 110, depthCm: 24, heightCm: 26, color: "#3c4a42", accentColor: BRASS, lumens: 1800 },
  bar: { lamp: "pendant", label: "Long bar pendant", widthCm: 120, depthCm: 6, heightCm: 6, color: BLACK, accentColor: BLACK, lumens: 2000, kelvin: 3000 },
  flush: { lamp: "ceiling", label: "Flat ceiling light", widthCm: 40, depthCm: 40, heightCm: 8, color: OPAL, accentColor: BLACK, lumens: 1800 },
  track: { lamp: "spot", label: "Spotlight track", widthCm: 100, depthCm: 10, heightCm: 16, color: BLACK, accentColor: BLACK, lumens: 1200, beamDeg: 40 },
  upDown: { lamp: "wall", label: "Up-down wall light", widthCm: 10, depthCm: 12, heightCm: 20, elevationCm: 160, color: BLACK, accentColor: BLACK, lumens: 500 },
  swing: { lamp: "wall", label: "Swing-arm wall light", widthCm: 18, depthCm: 45, heightCm: 30, elevationCm: 125, color: BLACK, accentColor: BRASS, lumens: 350 },
  arc: { lamp: "floor", label: "Arc floor lamp", widthCm: 120, depthCm: 36, heightCm: 200, color: "#d8d4cb", accentColor: "#8d8a84", lumens: 900 },
  tripod: { lamp: "floor", label: "Tripod floor lamp", widthCm: 56, depthCm: 56, heightCm: 150, color: "#f1e7d6", accentColor: "#9b7350", lumens: 800 },
  reading: { lamp: "floor", label: "Reading floor lamp", widthCm: 26, depthCm: 50, heightCm: 140, color: BLACK, accentColor: BRASS, lumens: 450 },
  desk: { lamp: "table", label: "Desk lamp", widthCm: 18, depthCm: 45, heightCm: 45, color: "#3c4a42", accentColor: BRASS, lumens: 450, kelvin: 3000 },
  mushroom: { lamp: "table", label: "Mushroom table lamp", widthCm: 28, depthCm: 28, heightCm: 32, color: OPAL, accentColor: OPAL, lumens: 400 },
  ring: { lamp: "table", label: "Ring lamp", widthCm: 28, depthCm: 20, heightCm: 48, color: "#fbf8f2", accentColor: BLACK, lumens: 600, kelvin: 4000 },
};

export const stylesFor = (lamp: LampKind): LightStyle[] => (Object.keys(LIGHT_STYLES) as LightStyle[]).filter((s) => LIGHT_STYLES[s].lamp === lamp);

/** Hung from the ceiling: these keep their top where it is when their height changes. */
export const hangsFromCeiling = (lamp: LampKind | undefined) => lamp === "pendant" || lamp === "ceiling" || lamp === "spot";

export function lightStylePresets(): FurniturePreset[] {
  return (Object.entries(LIGHT_STYLES) as Array<[LightStyle, LightStyleDef]>).map(([style, d]) => ({
    id: `light-${style}`,
    name: d.label,
    category: "lighting",
    widthCm: d.widthCm,
    depthCm: d.depthCm,
    heightCm: d.heightCm,
    ...(d.elevationCm !== undefined ? { elevationCm: d.elevationCm } : {}),
    color: d.color,
    accentColor: d.accentColor,
    params: { lamp: d.lamp, lampStyle: style, shade: style === "tripod" ? "drum" : "none" },
  }));
}

/* ------------------------------- Picture lights ------------------------------ */

export const PICTURE_LIGHT_FINISHES: Record<PictureLightFinish, { label: string; color: string }> = {
  brass: { label: "Brass", color: BRASS },
  black: { label: "Black", color: "#26241f" },
  chrome: { label: "Chrome", color: "#c9ccce" },
  white: { label: "White", color: "#f4f2ee" },
};

export function litPicturePresets(): FurniturePreset[] {
  const art = { category: "wallArt" as const, accentColor: "#f7f5f0" };
  return [
    { ...art, id: "art-lit-portrait", name: "Picture with light (50 × 70)", widthCm: 52, depthCm: 3, heightCm: 72, elevationCm: 115, color: "#1f1d1b", params: { artDesign: "botanical", artFrame: "thin", artMount: true, pictureLight: true, pictureLightFinish: "brass" } },
    { ...art, id: "art-lit-landscape", name: "Picture with light (100 × 70)", widthCm: 102, depthCm: 3, heightCm: 72, elevationCm: 115, color: BRASS, params: { artDesign: "landscape", artFrame: "thin", artMount: false, pictureLight: true, pictureLightFinish: "brass" } },
    { ...art, id: "art-lit-canvas", name: "Canvas with light (120 × 80)", widthCm: 120, depthCm: 4, heightCm: 80, elevationCm: 110, color: "#f2efe9", params: { artDesign: "coastal", artFrame: "canvas", pictureLight: true, pictureLightFinish: "black" } },
  ];
}

/** The light over a picture: a slim tube held out in front of its top edge. Local cm, as the models. */
export function pictureLightLayout(p: Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm">) {
  const w = p.widthCm;
  return {
    /** Length of the tube: about half the picture, as picture lights are sold. */
    tube: Math.round(Math.min(100, Math.max(16, w * 0.55))),
    /** Height of the tube's middle above the picture's bottom edge, and how far it is in front of the wall side. */
    y: p.heightCm + 6,
    z: -p.depthCm / 2 + Math.min(24, Math.max(15, p.heightCm * 0.22)),
    /** One arm for a small picture, two for a wide one. */
    arms: w > 70 ? 2 : 1,
  };
}

/* ------------------------------- Light sources ------------------------------- */

type Vec3 = [number, number, number];

/** One real source of light in a fitting, in the fitting's own frame: cm, y up from its bottom, front towards +z. */
export interface LightSource {
  kind: "point" | "spot" | "bar";
  at: Vec3;
  /** Spots and bars: the way it shines, a unit vector. */
  dir: Vec3;
  /** Its part of the fitting's lumens; a fitting's sources add up to 1. */
  share: number;
  beamDeg?: number;
  /** Bars: length along the fitting's width. */
  widthCm?: number;
  /** A soft all-round glow, which casts no shadows: the fitting's beam does that. */
  soft?: boolean;
}

const DOWN: Vec3 = [0, -1, 0];
const unit = (x: number, y: number, z: number): Vec3 => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};

/**
 * A pendant throws a good part of its light down, onto the table or worktop it hangs
 * over; the rest glows softly all round, through the shade. An even glow alone
 * left what is below it far dimmer than a spotlight with a smaller bulb does.
 * Bare bulbs and glass globes (`down` smaller) keep more of theirs for the walls.
 * `glowY` is the bulb, `beamY` where the beam starts: clear of any metalwork,
 * which would otherwise shadow it.
 */
const SHADE_DOWN = 0.5;
const OPEN_DOWN = 0.35;
/** A metal shade lets nothing through its sides, but sending much more down leaves the walls dark. */
const METAL_DOWN = 0.62;
const PENDANT_BEAM_DEG = 80;
const pendantSources = (glowY: number, beamY: number, down: number): LightSource[] => [
  { kind: "spot", at: [0, beamY, 0], dir: DOWN, share: down, beamDeg: PENDANT_BEAM_DEG },
  { kind: "point", at: [0, glowY, 0], dir: DOWN, share: 1 - down, soft: true },
];

/** The lights of a fitting that can cast shadows: not light bars, nor a soft glow. */
export const shadowSources = (p: Parameters<typeof styledSources>[0]) => styledSources(p)?.filter((s) => s.kind !== "bar" && !s.soft).length ?? 1;

/** Where a reading, desk, swing-arm or arc lamp's head is, shared by the model and its light. */
export function headLayout(p: Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm" | "params">) {
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  if (p.params.lampStyle === "arc") {
    const r = Math.min(d / 2, w * 0.18);
    return { x: w / 2 - r, y: h * 0.76, z: 0, r, h: r * 0.85 };
  }
  const r = Math.min(w / 2, d * 0.22);
  const hh = Math.min(r * 1.5, h * 0.35);
  return { x: 0, y: p.params.lampStyle === "swing" ? h * 0.3 : h - hh - Math.min(4, h * 0.06), z: d / 2 - r, r, h: hh };
}

/** A ring lamp's ring: its middle, and the radius of the tube's centre line and of the tube. Shared by the model and its light. */
export function ringLayout(p: Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm">) {
  const outer = Math.min(p.widthCm / 2, p.heightCm * 0.4);
  const tube = outer * 0.13;
  return { y: p.heightCm - outer, r: outer - tube, tube };
}

/** The heads of a spotlight track, along its width. */
export const trackHeads = (widthCm: number) => [-1, 0, 1].map((i) => i * widthCm * 0.36);

/**
 * The light sources of a styled fitting, a pendant or a lit picture, or null for
 * the other plain kinds. The 3D view, the light map and mirrors all light the room from this.
 */
export function styledSources(p: Pick<FurniturePlacement, "category" | "params" | "light" | "widthCm" | "depthCm" | "heightCm">): LightSource[] | null {
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  if (p.category === "wallArt") {
    if (!p.params.pictureLight) return null;
    const l = pictureLightLayout(p);
    // down and back at the picture, just below its middle
    return [{ kind: "bar", at: [0, l.y - 1.4, l.z], dir: unit(0, h * 0.4 - l.y, -d / 2 - l.z), share: 1, widthCm: l.tube }];
  }
  if (p.category === "monitor") {
    if (!p.params.lightBar) return null;
    const l = lightBarLayout(p);
    // down onto the desk and a little towards you, none of it back at the screen
    return [{ kind: "bar", at: [0, l.y - l.r - 0.2, l.z], dir: unit(0, -1, 0.35), share: 1, widthCm: l.w }];
  }
  if (p.category === "dressingTable") {
    if (!hasMirrorLights(p)) return null;
    const m = dressingMirror(p);
    // One soft light in front of the glass for all the bulbs: a light for each would slow every pixel of the room.
    return m ? [{ kind: "bar", at: [0, m.y + m.h / 2, m.z + m.d / 2 + 3], dir: unit(0, -0.2, 1), share: 1, widthCm: m.w }] : [];
  }
  const outdoors = gardenLampSources(p);
  if (outdoors) return outdoors;
  if (p.params.lamp === "picture") return [{ kind: "bar", at: [0, h - 3.2, d / 2 - 1.5], dir: unit(0, -40, 1.5 - d), share: 1, widthCm: w }];
  const head = () => {
    const s = headLayout(p);
    return [{ kind: "spot" as const, at: [s.x, s.y + s.h * 0.3, s.z] as Vec3, dir: DOWN, share: 1, beamDeg: 115 }];
  };
  switch (p.params.lampStyle) {
    case "chandelier":
      return pendantSources(h * 0.62, -0.5, OPEN_DOWN);
    case "cluster":
      return pendantSources(h * 0.5, -0.5, OPEN_DOWN);
    case "row":
      return [{ kind: "bar", at: [0, -0.2, 0], dir: DOWN, share: 1, widthCm: w }];
    case "bar":
      return [{ kind: "bar", at: [0, -0.2, 0], dir: DOWN, share: 1, widthCm: w - 2 }];
    case "flush":
      return [{ kind: "point", at: [0, -3, 0], dir: DOWN, share: 1 }];
    case "track": {
      const t = ((p.light?.tiltDeg ?? 0) * Math.PI) / 180;
      return trackHeads(w).map((x) => ({ kind: "spot", at: [x, 1, 0], dir: [0, -Math.cos(t), Math.sin(t)], share: 1 / 3, beamDeg: p.light?.beamDeg ?? 40 }));
    }
    case "upDown":
      return [
        { kind: "spot", at: [0, h + 0.2, 1], dir: [0, 1, 0], share: 0.5, beamDeg: 75 },
        { kind: "spot", at: [0, -0.2, 1], dir: DOWN, share: 0.5, beamDeg: 75 },
      ];
    case "arc":
    case "reading":
    case "desk":
    case "swing":
      return head();
    case "tripod":
      return [{ kind: "point", at: [0, h - Math.min(35, h * 0.24) / 2, 0], dir: DOWN, share: 1 }];
    case "mushroom":
      return [{ kind: "point", at: [0, h * 0.62, 0], dir: DOWN, share: 1 }];
    case "ring": {
      const r = ringLayout(p);
      return [{ kind: "bar", at: [0, r.y, r.tube + 1], dir: unit(0, -0.35, 1), share: 1, widthCm: 2 * r.r }];
    }
    default: {
      const solid = shadeOf(p)?.id === "metalDome";
      if (p.params.lamp === "pendant") return pendantSources(h * 0.35, h * 0.35, solid ? METAL_DOWN : SHADE_DOWN);
      if (!solid) return null;
      // under a metal dome on a lamp: down in a wide pool, and what bounces off its white inside
      const y = { table: h * 0.7, wall: h / 2, ceiling: h * 0.28 }[p.params.lamp as string] ?? h - Math.min(35, h * 0.22) / 2;
      return [
        { kind: "spot", at: [0, y, 0], dir: DOWN, share: METAL_DOWN, beamDeg: 120 },
        { kind: "point", at: [0, y, 0], dir: DOWN, share: 1 - METAL_DOWN, soft: true },
      ];
    }
  }
}

/* ----------------------------------- Menus ----------------------------------- */

const GROUPS: Array<{ label: string; has: (p: FurniturePreset) => boolean }> = [
  { label: "Pictures", has: (p) => !!p.params.pictureLight || p.params.lamp === "picture" },
  { label: "Ceiling", has: (p) => hangsFromCeiling(p.params.lamp) },
  { label: "Walls and shelves", has: (p) => (p.params.lamp === "wall" || p.params.lamp === "strip") && !p.id.startsWith("garden-light") },
  { label: "Floor", has: (p) => p.params.lamp === "floor" },
  { label: "Tables and desks", has: (p) => p.params.lamp === "table" },
  { label: "Garden", has: (p) => OUTDOOR_LAMPS.has(p.params.lamp ?? "") || p.id.startsWith("garden-light") },
];

/** Every light fitting and lit picture, in groups, for the Add menu and the lighting panel. */
export function lightGroups(presets: FurniturePreset[]): Array<{ label: string; items: FurniturePreset[] }> {
  const lights = presets.filter((p) => p.category === "lighting" || p.params.pictureLight);
  return GROUPS.map((g) => ({ label: g.label, items: lights.filter(g.has).sort((a, b) => Number(!!b.params.pictureLight) - Number(!!a.params.pictureLight)) })).filter((g) => g.items.length > 0);
}

/** What a light is called in a list of lights: its design, or its kind. */
export function lightLabel(p: { params: ProceduralParams }, kindLabel: string): string {
  return p.params.lampStyle ? LIGHT_STYLES[p.params.lampStyle].label : kindLabel;
}
