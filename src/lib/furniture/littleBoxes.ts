import type { DecorKind, FurniturePlacement, ProceduralParams } from "../types";

/**
 * Little boxes that stand on furniture and shelves, and the valet tray. They
 * are home items: names, sizes and colours are in decor.ts (group "boxes"),
 * the models in viewport/furniture/littleBoxes. To add one: its id in DecorKind,
 * a line in each of decor.ts and here, and its recipe.
 */
export const LITTLE_BOXES = [
  "trinketBox", "leatherBox", "inlayBox", "glassBox", "ringBox", "marbleBox", "roundBox", "nestBoxes", "bookBox", "wovenBox", "linenBox", "tissueBox", "valetTray",
] as const satisfies readonly DecorKind[];
export type LittleBoxKind = (typeof LITTLE_BOXES)[number];

const ALL: ReadonlySet<string> = new Set(LITTLE_BOXES);
export const isLittleBox = (kind: DecorKind | undefined): kind is LittleBoxKind => !!kind && ALL.has(kind);

/** The ones whose lid is on a hinge, so it can stand open. */
const HINGED: ReadonlySet<string> = new Set<LittleBoxKind>(["trinketBox", "leatherBox", "inlayBox", "glassBox", "ringBox"]);
export const hasHingedLid = (p: Pick<FurniturePlacement, "category" | "params">) => p.category === "decoration" && HINGED.has(p.params.decor ?? "");

/** Things are kept in all of them but the tissue box, so they can be labelled. */
export const KEEPING_BOXES: readonly DecorKind[] = LITTLE_BOXES.filter((k) => k !== "tissueBox");

type Preset = { name: string; widthCm: number; depthCm: number; heightCm: number; color: string; accentColor: string; round?: boolean; finish?: FurniturePlacement["finish"] };
type Piece = Partial<Pick<FurniturePlacement, "color" | "accentColor" | "name">>;

/** Changing one box for another: the new one at its usual size, keeping a name or colours the person chose. */
export function swapBox(f: Piece, from: Preset, to: Preset & { kind: LittleBoxKind }): { params: Partial<ProceduralParams>; rest: Partial<FurniturePlacement> } {
  const usual = f.color === from.color && f.accentColor === from.accentColor;
  return {
    params: { decor: to.kind, lidOpen: undefined, shape: to.round ? "round" : undefined },
    rest: {
      widthCm: to.widthCm,
      depthCm: to.depthCm,
      heightCm: to.heightCm,
      ...(f.name === from.name ? { name: to.name } : {}),
      ...(usual ? { color: to.color, accentColor: to.accentColor, finish: to.finish } : {}),
    },
  };
}
