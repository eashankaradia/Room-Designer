import type { FurniturePlacement, LampShadeStyle, ProceduralParams, SurfaceFinishId } from "../types";
import type { FurniturePreset } from "./catalog";

/**
 * The shades a floor, table, wall, ceiling or hanging lamp can have. To add one:
 * add it to LampShadeStyle in types.ts and here, draw it in
 * viewport/furniture/shades.tsx, then run scripts/previews/shades.mjs for its picture.
 */
export type ShadeGroup = "Fabric" | "Paper and woven" | "Metal and wood" | "Glass" | "No shade";

export interface ShadeDef {
  id: LampShadeStyle;
  label: string;
  group: ShadeGroup;
  /** What it is made of until another finish is picked. */
  finish?: SurfaceFinishId;
  /** The colour it comes in when it takes the place of a shade made of something else. */
  color: string;
  /** Lets nothing through: metal. */
  solid?: boolean;
  /** Leaves, cane or slats round the bulb: lit from behind and between, rather than all over. */
  open?: boolean;
}

const CREAM = "#f1e7d6";
const fabric = (id: LampShadeStyle, label: string): ShadeDef => ({ id, label, group: "Fabric", finish: "linen", color: CREAM });

export const SHADES: ShadeDef[] = [
  fabric("drum", "Drum"),
  fabric("cone", "Empire (cone)"),
  fabric("coolie", "Wide cone"),
  fabric("pleated", "Pleated"),
  fabric("bell", "Bell"),
  fabric("scalloped", "Scalloped"),
  fabric("square", "Square"),
  fabric("tiered", "Two tiers"),
  fabric("fringed", "Fringed"),
  { id: "paper", label: "Paper lantern", group: "Paper and woven", color: "#f7f2e6" },
  { id: "origami", label: "Folded paper", group: "Paper and woven", color: "#f7f2e6" },
  { id: "rattan", label: "Woven rattan", group: "Paper and woven", finish: "bamboo", color: "#c79a62", open: true },
  { id: "metalDome", label: "Metal dome", group: "Metal and wood", finish: "lacquer", color: "#3c4a42", solid: true },
  { id: "petals", label: "Layered petals", group: "Metal and wood", finish: "lacquer", color: "#f2ede3", open: true },
  { id: "slatted", label: "Wooden slats", group: "Metal and wood", finish: "oak", color: "#c9a274", open: true },
  { id: "cage", label: "Wire cage", group: "Metal and wood", finish: "blackMetal", color: "#2d2a27", solid: true },
  { id: "globe", label: "Globe", group: "Glass", color: "#f4efe4" },
  { id: "dome", label: "Dome", group: "Glass", color: "#f4efe4" },
  { id: "ribbed", label: "Ribbed glass", group: "Glass", finish: "frostedGlass", color: "#eef1f0" },
  { id: "tulip", label: "Tulip", group: "Glass", finish: "frostedGlass", color: "#f3ece2" },
  { id: "glassBell", label: "Clear bell", group: "Glass", finish: "clearGlass", color: "#d5e2e0" },
  { id: "none", label: "Bare bulb", group: "No shade", color: CREAM },
];

export const SHADE_GROUPS: ShadeGroup[] = ["Fabric", "Paper and woven", "Metal and wood", "Glass", "No shade"];

export const shadeDef = (id: LampShadeStyle | undefined): ShadeDef => SHADES.find((s) => s.id === id) ?? SHADES[0];

/** The picture of a shade in the piece panel, made by scripts/previews/shades.mjs. */
export const shadePicture = (id: LampShadeStyle): string => `/shades/${id}.webp`;

type Input = Pick<FurniturePlacement, "category" | "params">;

/** Whether its shade can be changed: not on spotlights, strips, picture lights, outdoor lamps or designs with a shade of their own. */
export const takesShade = ({ category, params: p }: Input): boolean =>
  category === "lighting" && ["floor", "table", "wall", "ceiling", "pendant"].includes(p.lamp ?? "floor") && (!p.lampStyle || p.lampStyle === "tripod");

/** The shade a lamp has, if it is one that can be changed. */
export const shadeOf = (f: Input): ShadeDef | undefined => (takesShade(f) ? shadeDef(f.params.shade) : undefined);

/** What a shade is made of when nothing was picked. The plain kinds have always been drawn as linen or plain glass without saying so. */
export const shadeFinish = (f: Input): SurfaceFinishId | undefined => {
  const def = shadeOf(f);
  return def && def.group !== "Fabric" ? def.finish : undefined;
};

/**
 * What changes when a lamp is given another shade. One of the same stuff keeps
 * the colour and finish; one made of something else comes as it is sold.
 */
export function chooseShade(f: Input & Partial<Pick<FurniturePlacement, "finish">>, to: LampShadeStyle): { params: Partial<ProceduralParams>; extra: Partial<FurniturePlacement> } {
  const next = shadeDef(to);
  const same = next.finish === shadeDef(f.params.shade).finish && next.group === shadeDef(f.params.shade).group;
  if (same || to === "none") return { params: { shade: to }, extra: {} };
  return { params: { shade: to }, extra: { color: next.color, ...(f.finish ? { finish: { ...f.finish, main: undefined, mainPolish: undefined } } : {}) } };
}

const BLACK = "#2d2a27";
const BRASS = "#b8934f";

/** Lamps sold with these shades, for the Add menu. */
export function shadePresets(): FurniturePreset[] {
  const lamp = (id: string, name: string, kind: "pendant" | "ceiling" | "wall" | "floor" | "table", shade: LampShadeStyle, [widthCm, depthCm, heightCm]: [number, number, number], accentColor: string, more: Partial<FurniturePreset> = {}): FurniturePreset => ({
    id: `lamp-${id}`,
    name,
    category: "lighting",
    widthCm,
    depthCm,
    heightCm,
    ...({ pendant: { elevationCm: -1 }, ceiling: { elevationCm: -1 }, wall: { elevationCm: 170 }, table: { elevationCm: 55 }, floor: {} }[kind]),
    color: shadeDef(shade).color,
    accentColor,
    ...more,
    params: { lamp: kind, shade, ...more.params },
  });
  return [
    lamp("pendant-rattan", "Rattan pendant", "pendant", "rattan", [50, 50, 36], BLACK),
    lamp("pendant-paper", "Paper lantern pendant", "pendant", "paper", [50, 50, 46], BLACK),
    lamp("pendant-origami", "Folded paper pendant", "pendant", "origami", [46, 46, 36], BLACK),
    lamp("pendant-metal", "Metal dome pendant", "pendant", "metalDome", [42, 42, 28], BRASS),
    lamp("pendant-petals", "Layered petal pendant", "pendant", "petals", [50, 50, 42], BRASS),
    lamp("pendant-slatted", "Wooden slat pendant", "pendant", "slatted", [46, 46, 38], BLACK),
    lamp("pendant-cage", "Wire cage pendant", "pendant", "cage", [26, 26, 32], BLACK),
    lamp("pendant-ribbed", "Ribbed glass pendant", "pendant", "ribbed", [26, 26, 26], BRASS),
    lamp("pendant-bell", "Clear glass bell pendant", "pendant", "glassBell", [28, 28, 34], BRASS),
    lamp("pendant-fringed", "Fringed pendant", "pendant", "fringed", [50, 50, 36], BRASS, { color: "#b9705a" }),
    lamp("ceiling-pleated", "Pleated ceiling light", "ceiling", "pleated", [45, 45, 24], BRASS),
    lamp("wall-tulip", "Tulip glass wall light", "wall", "tulip", [17, 19, 25], BRASS),
    lamp("wall-pleated", "Pleated wall light", "wall", "pleated", [22, 20, 25], BRASS),
    lamp("floor-coolie", "Wide cone floor lamp", "floor", "coolie", [52, 52, 160], BRASS),
    lamp("floor-tiered", "Two-tier floor lamp", "floor", "tiered", [44, 44, 160], BLACK),
    lamp("table-pleated", "Pleated table lamp", "table", "pleated", [34, 34, 50], "#7f9a8c"),
    lamp("table-scalloped", "Scalloped table lamp", "table", "scalloped", [34, 34, 50], "#c98f7a", { params: { lampBase: "bottle" } }),
    lamp("table-bell", "Bell-shaded table lamp", "table", "bell", [34, 34, 52], BRASS, { params: { lampBase: "column" } }),
    lamp("table-square", "Square table lamp", "table", "square", [28, 28, 50], "#4b4a47", { params: { lampBase: "block" } }),
  ];
}
