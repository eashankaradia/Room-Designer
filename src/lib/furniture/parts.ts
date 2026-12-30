import { garageLayout, garageTop, TOOL_BOARD, type GarageMat } from "./garage";
import type { FurniturePlacement, PartId, PartLook, ProceduralParams, SurfaceFinishId } from "../types";
import { bathLayout } from "./bathroom";
import { walkInParts } from "./walkIn";
import { cabinetLayout } from "./cabinets";
import { mediaWallLayout } from "./mediaWall";
import { hasShelfFronts, shelvingLayout } from "./shelving";
import { isSeating, seatingLook } from "./seating";

/**
 * The parts of a piece that can have a colour and material of their own, on
 * top of its main and second colours. A part nobody has touched isn't stored:
 * it keeps following `follows`, so recolouring the piece still recolours it.
 *
 * To add one: list it here, and draw it with `m.part(id, fallback)` in the model.
 */
export interface PartDef {
  id: PartId;
  label: string;
  /** What it looks like until it is given its own: the main or second colour, or a fixed colour. */
  follows: "main" | "accent" | string;
  /** With a fixed colour: the material it comes in. */
  finish?: SurfaceFinishId;
}

type Input = Pick<FurniturePlacement, "category" | "params" | "widthCm" | "depthCm" | "heightCm">;

const HANDLES: PartDef = { id: "handles", label: "Handles", follows: "accent" };
const LEGS: PartDef = { id: "legs", label: "Legs", follows: "accent" };
const legsOf = (p: ProceduralParams, fallback: string) => ((p.legs ?? fallback) === "none" || (p.legs ?? fallback) === "plinth" ? [] : [LEGS]);
/** Wooden headboards are oak until changed. */
export const HEADBOARD_OAK = "#9b7350";
const WOODEN_HEADBOARDS = new Set(["slatted", "fourPoster"]);
export const LINEN_WHITE = "#f3f0ea";

export function partsOf(f: Input): PartDef[] {
  const p = f.params;
  switch (f.category) {
    case "sofa":
    case "armchair":
      return [
        { id: "cushions", label: "Seat and back", follows: "main" },
        ...(p.scatter ? [{ id: "scatter", label: "Scatter cushions", follows: "accent" } as PartDef] : []),
        ...(p.throwOver ? [{ id: "throw", label: "Throw", follows: LINEN_WHITE } as PartDef] : []),
      ];
    case "tvUnit":
    case "sideboard":
    case "bedsideTable":
    case "chestOfDrawers":
      return [
        ...(p.fronts === "open" ? [] : [{ id: "fronts", label: "Doors and drawers", follows: "main" } as PartDef]),
        { id: "top", label: "Top", follows: "main" },
        ...(p.fronts === "open" || p.handle === "none" ? [] : [HANDLES]),
        ...((p.legs ?? "plinth") === "plinth" ? [{ ...LEGS, label: "Plinth" }] : legsOf(p, "plinth")),
      ];
    case "kitchenBase":
    case "kitchenWall":
    case "kitchenTall":
      return p.fronts === "open" ? [] : [{ id: "fronts", label: "Doors and drawers", follows: "main" }, ...(p.handle === "none" ? [] : [HANDLES])];
    case "shelf":
    case "bookcase": {
      const fronts = hasShelfFronts(f);
      const lay = shelvingLayout(f);
      const legs = p.legs ?? (p.bookcase === "cubes" ? "none" : "plinth");
      return [
        ...(fronts ? [{ id: "fronts", label: "Doors and drawers", follows: "main" } as PartDef] : []),
        ...(lay.panels.some((b) => b.back) ? [{ id: "back", label: "Back", follows: "main" } as PartDef] : []),
        ...(lay.topH ? [{ id: "top", label: "Top", follows: "main" } as PartDef] : []),
        ...(fronts && p.handle !== "none" ? [HANDLES] : []),
        ...(lay.baseH && legs !== "plinth" ? [LEGS] : []),
      ];
    }
    case "mediaWall": {
      const lay = mediaWallLayout(f);
      return [
        ...((p.mediaFace ?? "plain") === "plain" ? [] : [{ id: "feature", label: "Middle", follows: p.mediaFace === "panelled" ? "main" : "accent" } as PartDef]),
        ...(lay.tv || lay.shelves.length ? [{ id: "inside", label: "Inside the recesses", follows: "main" } as PartDef] : []),
        ...(lay.shelves.length ? [{ id: "shelf", label: "Shelves", follows: "accent" } as PartDef] : []),
        ...(lay.fronts.length ? [{ id: "fronts", label: "Doors and drawers", follows: "main" } as PartDef] : []),
        ...(lay.fronts.length && p.handle !== "none" ? [HANDLES] : []),
      ];
    }
    case "coffeeTable":
      return p.lowerShelf === false || (p.shape ?? "rect") !== "rect" || (p.tableBase ?? "legs") !== "legs" ? [] : [{ id: "shelf", label: "Shelf underneath", follows: "main" }];
    case "sideTable":
    case "diningTable":
      return p.lowerShelf && (p.shape ?? "rect") === "rect" && (p.tableBase ?? "legs") === "legs" ? [{ id: "shelf", label: "Shelf underneath", follows: "main" }] : [];
    // what is on the bed has a section of its own (see bedding.ts)
    case "bed":
      return [
        ...(p.headboard === "none" ? [] : [{ id: "headboard", label: "Headboard", follows: WOODEN_HEADBOARDS.has(p.headboard ?? "") ? HEADBOARD_OAK : p.headboard === "metalBars" ? "accent" : "main" } as PartDef]),
        ...((p.bedBase ?? "frame") === "frame" ? legsOf(p, "block") : []),
      ];
    case "desk":
    case "dressingTable":
      if (f.category === "dressingTable" && p.tableDesign === "kidney") return [];
      return f.category === "dressingTable" || (p.pedestal ?? "none") !== "none" ? [{ id: "fronts", label: "Drawers", follows: "main" }, HANDLES] : [];
    case "wardrobe":
      return p.wardrobeDoors === "open" ? [] : [{ ...HANDLES, label: "Handles and rails" }];
    case "cabinet": {
      const lay = cabinetLayout(f);
      return [
        { id: "fronts", label: "Doors and drawers", follows: "main" },
        ...(lay.showInside || lay.bays.length ? [{ id: "inside", label: "Inside", follows: "main" } as PartDef] : []),
        ...(lay.topH ? [{ id: "top", label: "Top", follows: "main" } as PartDef] : []),
        ...(p.handle === "none" ? [] : [{ ...HANDLES, label: p.cabinet === "modular" ? "Frame and handles" : "Handles" }]),
        ...(lay.grid || !lay.baseH ? [] : legsOf(p, "plinth")),
      ];
    }
    case "garageStorage": {
      const lay = garageLayout(f);
      const has = (mat: GarageMat) => lay.blocks.some((b) => b.mat === mat);
      return [
        ...(lay.fronts.length ? [{ id: "fronts", label: "Doors and drawers", follows: "main" } as PartDef] : []),
        ...(lay.fronts.length && p.handle !== "none" ? [HANDLES] : []),
        ...(has("top") ? [{ id: "top", label: lay.worktop ? "Worktop" : lay.kind === "racking" ? "Shelves" : "Frame", follows: garageTop(f) } as PartDef] : []),
        ...(has("board") ? [{ id: "back", label: "Tool board", follows: TOOL_BOARD } as PartDef] : []),
      ];
    }
    case "bench":
      return legsOf(p, "block").map((x) => ({ ...x, follows: "main" }));
    case "diningChair":
    case "barStool": {
      // the main colour is the seat's; a padded back can differ from it (its height plays no part in that)
      const look = isSeating(f) ? seatingLook({ ...f, heightCm: 90 }) : null;
      return look?.padded && look.seat === "fabric" && look.back === "fabric" ? [{ id: "back", label: "Back", follows: "main" }] : [];
    }
    case "officeChair":
      return [{ id: "back", label: "Back", follows: "main" }];
    case "bathroomSink":
      return p.basin === "vanity" || p.basin === "wallVanity" ? [{ id: "basin", label: "Basin", follows: LINEN_WHITE }] : [];
    case "bath":
      return bathLayout(f).shelf ? [{ id: "shelf", label: "End shelf", follows: "main" }] : [];
    case "shower":
      return p.shower === "walkIn" ? walkInParts(f) : [];
    default:
      return [];
  }
}

/** What a part looks like now, set or not. */
export function partLook(f: Pick<FurniturePlacement, "category" | "params" | "color" | "accentColor" | "finish">, def: PartDef): PartLook & { own: boolean } {
  const own = f.params.parts?.[def.id];
  if (own) return { ...own, own: true };
  if (def.follows === "main") return { color: f.color, finish: f.finish?.main, polish: f.finish?.mainPolish, own: false };
  if (def.follows === "accent") return { color: f.accentColor, finish: f.finish?.accent, polish: f.finish?.accentPolish, own: false };
  return { color: def.follows, finish: def.finish, own: false };
}

/** Give a part its own look, or (null) let it follow the piece again. */
export function setPart(p: ProceduralParams, id: PartId, look: PartLook | null): Pick<ProceduralParams, "parts"> {
  const parts = { ...p.parts };
  if (look) parts[id] = look;
  else delete parts[id];
  return { parts: Object.keys(parts).length ? parts : undefined };
}
