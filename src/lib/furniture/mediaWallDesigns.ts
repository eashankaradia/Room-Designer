import type { FurniturePlacement, ProceduralParams } from "../types";
import type { FurniturePreset } from "./catalog";
import { tvSize } from "./tvSize";

/** The media walls offered in the Add menu, which are also the designs one in the room can change to. */

interface Design extends FurniturePreset {
  /** Said about it before it is added. */
  note: string;
  /** Its name in the list of designs, where "media wall" goes without saying. */
  label: string;
}

const WARM = "#ffd9a0";
const SOFT = "#fff1dc";
const BRASS = "#b8934f";

const wall = (id: string, label: string, name: string, [widthCm, depthCm]: [number, number], color: string, accentColor: string, finish: FurniturePlacement["finish"], note: string, params: ProceduralParams): Design => ({
  id: `media-wall-${id}`, name, category: "mediaWall", widthCm, depthCm, heightCm: 240, color, accentColor, ...(finish ? { finish } : {}), params, note, label,
});

const DESIGNS: Design[] = [
  wall("fire", "Plain with a fire", "Media wall with fire and TV recess", [300, 35], "#ece8e1", "#26221f", undefined, "A plain plastered wall with the TV set into it and an electric fire below.", { recessInches: 65, fire: true, sideShelves: false, led: true }),
  wall("shelves", "Side shelves", "Media wall with side shelves", [320, 35], "#ece8e1", "#8a6a4d", undefined, "The TV set into the middle, with open shelves at each side.", { recessInches: 65, fire: false, sideShelves: true, led: true }),
  wall("full", "Fire and shelves", "Media wall with fire and shelves", [360, 40], "#3b3936", "#8a6a4d", undefined, "Dark plaster with a fire under the TV and shelves at each side.", { recessInches: 75, fire: true, sideShelves: true, led: true }),
  wall("arched", "Arches and cupboards", "Media wall with arches and cupboards", [380, 38], "#e6dfd3", "#b58d62", { accent: "oak" }, "Arched shelves over cupboards at each side, and drawers under the TV.", { recessInches: 65, sideShelves: true, mediaLeft: "cupboard", mediaRight: "cupboard", mediaSideCm: 85, sideArch: true, shelves: 3, lowUnit: "drawers", doorStyle: "slimShaker", handle: "knob", led: true, ledColor: WARM }),
  wall("slatted", "Oak slats and log fire", "Slatted media wall with a log fire", [340, 38], "#3b3936", "#c19a6b", { accent: "oak" }, "Oak slats round the TV, a wide log fire, and shelves at one side.", { recessInches: 65, fire: true, fireWide: true, fireBed: "logs", sideShelves: false, mediaLeft: "plain", mediaRight: "shelves", mediaFace: "slats", led: true, ledColor: WARM }),
  wall("marble", "Marble, wide fire", "Marble media wall with a wide fire", [340, 36], "#efebe5", BRASS, { accent: "brass" }, "Large marble slabs, with a wide crystal fire framed in brass.", { recessInches: 75, fire: true, fireWide: true, fireBed: "crystals", sideShelves: false, mediaFace: "slabs", parts: { feature: { color: "#efebe5", finish: "marble" }, inside: { color: "#2a2725" } }, led: true, ledColor: SOFT }),
  wall("wrap-fire", "Three-sided fire", "Media wall with a three-sided fire", [320, 42], "#d9d2c7", "#26221f", { accent: "blackMetal" }, "The fire runs right through, open at the front and at both ends. Leave room to see it at each side.", { recessInches: 75, fire: true, fireWrap: true, fireBed: "logs", sideShelves: false, led: true, ledColor: WARM }),
  wall("floating", "Floating walnut", "Floating walnut media wall", [340, 34], "#e9e5dd", "#6b4630", { accent: "walnut" }, "Held off the floor with a glow underneath, walnut boards behind the TV and shelves at one side.", { recessInches: 65, sideShelves: false, mediaLeft: "plain", mediaRight: "shelves", mediaSideCm: 70, shelves: 4, mediaFace: "boards", mediaFloat: true, lowUnit: "drawers", handle: "none", parts: { fronts: { color: "#6b4630", finish: "walnut" } }, led: true, ledColor: WARM }),
  wall("curved", "Curved and fluted", "Curved media wall with fluting", [320, 40], "#e4d9ca", "#d8c9b4", undefined, "Rounded ends and soft fluting that carries on round them.", { recessInches: 65, sideShelves: false, mediaFace: "fluted", mediaShape: "curved", led: true, ledColor: SOFT }),
  wall("library", "Library", "Library media wall", [480, 38], "#2f4640", BRASS, undefined, "Two columns of shelves over cupboards at each side, finished with a cornice.", { recessInches: 65, sideShelves: true, mediaLeft: "cupboard", mediaRight: "cupboard", mediaSideCm: 140, mediaColumns: 2, shelves: 4, cupboardCm: 75, lowUnit: "drawers", doorStyle: "shaker", handle: "cup", topStyle: "cornice", parts: { shelf: { color: "#2f4640" } }, led: true, ledColor: WARM }),
  wall("panelled", "Classic panelled", "Classic panelled media wall", [360, 38], "#a3b1b3", "#8f6b4a", { accent: "oak" }, "Framed panels, a log fire with an oak beam over it, and a cornice along the top.", { recessInches: 55, recessBottomCm: 118, fire: true, fireBed: "logs", mantel: true, sideShelves: false, mediaFace: "panelled", topStyle: "cornice", led: true }),
  wall("brick", "Brick and logs", "Brick media wall with log stores", [340, 42], "#cfc6ba", "#7a5a3c", { accent: "reclaimed" }, "Brick from floor to ceiling, stacked logs at each side and a timber beam over the fire.", { recessInches: 55, recessBottomCm: 120, fire: true, fireBed: "logs", mantel: true, sideShelves: false, mediaLeft: "logs", mediaRight: "logs", mediaSideCm: 50, mediaFace: "brick", parts: { feature: { color: "#a5573f", finish: "concrete" } }, led: false }),
  wall("chimney", "Chimney breast", "Chimney breast with alcove shelves", [380, 46], "#c9cfc4", "#b58d62", { accent: "oak" }, "The middle stands forward like a chimney breast, with oak shelves and cupboards set back at each side.", { recessInches: 55, recessBottomCm: 112, fire: true, fireBed: "logs", sideShelves: true, mediaLeft: "cupboard", mediaRight: "cupboard", mediaSideCm: 100, mediaShape: "chimney", shelves: 4, cupboardCm: 80, doorStyle: "shaker", handle: "knob", led: true, ledColor: WARM }),
  wall("light-lines", "Lines of light", "Media wall with lines of light", [340, 34], "#4a4b4d", "#1f1e1d", undefined, "Dark plaster with a line of light up each side of the TV and a glowing fire below.", { recessInches: 75, fire: true, sideShelves: false, mediaLines: true, led: true, ledColor: SOFT }),
  wall("stone", "Stacked stone", "Stacked stone media wall", [340, 40], "#b9b2a6", "#3a332d", { accent: "darkOak" }, "Rough stacked stone round the TV and a wide log fire, with dark oak shelves at one side.", { recessInches: 65, fire: true, fireWide: true, fireBed: "logs", sideShelves: false, mediaLeft: "shelves", mediaRight: "plain", mediaSideCm: 65, shelves: 4, mediaFace: "stone", parts: { feature: { color: "#b5aa9a", finish: "slate" } }, led: true, ledColor: WARM }),
  wall("slim", "Slim", "Slim media wall for a small room", [220, 25], "#ece8e1", "#c19a6b", { accent: "oak" }, "Narrow and shallow, with oak slats round the TV and cupboards along the bottom.", { recessInches: 50, sideShelves: false, mediaFace: "slats", lowUnit: "doors", handle: "none", parts: { fronts: { color: "#c19a6b", finish: "oak" } }, led: true, ledColor: WARM }),
];

export const mediaWallPresets = (): FurniturePreset[] => DESIGNS.map((d) => {
  const preset: FurniturePreset & Partial<Pick<Design, "note" | "label">> = { ...d };
  delete preset.note;
  delete preset.label;
  return preset;
});
export const mediaWallNote = (p: Pick<FurniturePreset, "id">) => DESIGNS.find((d) => d.id === p.id)?.note ?? "";
export const MEDIA_WALL_DESIGNS = DESIGNS.map(({ id, name, label }) => ({ id, name, label }));

type Styled = Pick<FurniturePlacement, "widthCm" | "color" | "accentColor" | "finish" | "params">;

/** A media wall in the room changed to another design: its size, the TV it is cut for and what is in it stay. */
export function asDesign(f: Styled, id: string): Omit<Styled, "widthCm"> | null {
  const d = DESIGNS.find((x) => x.id === id);
  if (!d) return null;
  const { recessInches, contents, on } = f.params;
  const params: ProceduralParams = { ...d.params };
  if (recessInches !== undefined) params.recessInches = recessInches;
  // sides keep their share of a wider or narrower wall, but leave room for the TV
  if (params.mediaSideCm) {
    const sides = [params.mediaLeft, params.mediaRight].filter((s) => s !== "plain").length;
    const middle = params.recessInches ? tvSize(params.recessInches, "wall").widthCm + 36 : 80;
    params.mediaSideCm = Math.max(25, Math.round(Math.min((params.mediaSideCm * f.widthCm) / d.widthCm, (f.widthCm - middle) / sides)));
  }
  if (contents) params.contents = contents;
  if (on !== undefined) params.on = on;
  return { color: d.color, accentColor: d.accentColor, finish: d.finish, params };
}

const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
};

/** The design it still is, if nothing about it has been changed. */
export const designNow = (f: Styled): string | undefined => DESIGNS.find((d) => same(asDesign(f, d.id), { color: f.color, accentColor: f.accentColor, finish: f.finish, params: f.params }))?.id;
