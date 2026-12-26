import type { DoorHandle, DoorStyle, FurniturePlacement, ProceduralParams } from "../types";
import { cabinetLayout, hasCabinetDoors } from "./cabinets";
import { hasGarageFronts, isGarage } from "./garage";
import { mediaWallLayout } from "./mediaWall";
import { hasShelfFronts } from "./shelving";
import { partLook, partsOf } from "./parts";
import { seesThrough, wardrobeLayout } from "./wardrobe";

/**
 * The doors, drawers and handles of any storage piece, whatever kind it is, so
 * a design made on one can be put on all the others in the room.
 */
type Input = FurniturePlacement;

const PLAIN_UNITS: ReadonlySet<FurniturePlacement["category"]> = new Set<FurniturePlacement["category"]>(["tvUnit", "sideboard", "bedsideTable", "chestOfDrawers", "kitchenBase", "kitchenWall", "kitchenTall"]);

export function hasFronts(f: Input): boolean {
  if (f.modelKind === "manufacturer") return false;
  if (PLAIN_UNITS.has(f.category)) return f.params.fronts !== "open" && !f.params.appliance;
  if (f.category === "wardrobe") return f.params.wardrobeDoors !== "open";
  if (f.category === "bookcase" || f.category === "shelf") return hasShelfFronts(f);
  if (f.category === "mediaWall") return mediaWallLayout(f).fronts.length > 0;
  if (isGarage(f)) return hasGarageFronts(f);
  return f.category === "cabinet";
}

/** The other storage in the room that this one's doors and handles can go on. */
export const otherStorage = (f: Input, all: FurniturePlacement[]) => (hasFronts(f) ? all.filter((o) => o.id !== f.id && !o.locked && hasFronts(o)) : []);

/** The door style and handle a piece shows now, chosen or not. */
export function frontDesign(f: Input): { doorStyle: DoorStyle; handle: DoorHandle } {
  if (f.category === "wardrobe") return { doorStyle: f.params.doorStyle ?? "flat", handle: wardrobeLayout(f).handle };
  if (f.category === "cabinet") {
    const lay = cabinetLayout(f);
    return { doorStyle: lay.doorStyle, handle: lay.handle };
  }
  return { doorStyle: f.params.doorStyle ?? "flat", handle: f.params.handle ?? (f.category === "bookcase" || f.category === "shelf" ? "knob" : "bar") };
}

/** Which door styles a piece can wear: only wardrobes and cabinets have mirrored doors, for instance. */
function takes(f: Input, style: DoorStyle): boolean {
  if (style === "mirror") return f.category === "wardrobe" || (f.category === "cabinet" && f.params.cabinet !== "arched");
  if (seesThrough(style)) return f.category !== "bookcase" && f.category !== "shelf" && f.category !== "mediaWall" && f.params.garage !== "toolChest" && f.params.fronts !== "drawers";
  if (f.category === "cabinet" && f.params.cabinet === "arched") return style === "flat" || style === "rattan";
  return true;
}

/** `to`'s params wearing `from`'s doors and handles. A door style it can't have is left as it was. */
export function copyFronts(from: Input, to: Input): ProceduralParams {
  const d = frontDesign(from);
  const params: ProceduralParams = { ...to.params, handle: d.handle };
  if (takes(to, d.doorStyle) && (to.category !== "cabinet" || hasCabinetDoors(to))) params.doorStyle = d.doorStyle;
  const parts = { ...to.params.parts };
  for (const id of ["handles", "fronts"] as const) {
    // a steel-framed cabinet's handles are part of its frame
    if (id === "handles" && to.params.cabinet === "modular") continue;
    if (!partsOf({ ...to, params }).some((p) => p.id === id)) continue;
    const def = partsOf(from).find((p) => p.id === id);
    if (!def) continue;
    // handles always match; doors keep the piece's own colour unless these were given one
    const { own, ...look } = partLook(from, def);
    if (own || id === "handles") parts[id] = look;
  }
  params.parts = Object.keys(parts).length ? parts : undefined;
  return params;
}
