import type { ArchitecturalFeature, FurniturePlacement, Room, WindowFeature } from "./types";
import { wallFrame, wallToPlan } from "./geometry/room";
import type { ShapeRoom } from "./geometry/shape";
import { footprintParts } from "./geometry/furniture";
import { shelfUnder } from "./geometry/shelves";
import { moveResting, needsSupport, removeResting } from "./geometry/rest";
import { placeOn } from "./furniture/placeOn";

/**
 * A window pushed back from the room's wall into an alcove, with a windowsill
 * across the front of it. The alcove is as wide and as high as the window. When
 * it goes back further than the wall is thick, the wall is boxed out behind it.
 *
 * The windowsill holds things (plants, lamps, photo frames) the same way a
 * floating shelf does: `sillPieces` gives the sills of a room as shelves, for
 * the code that rests things on furniture. They are never saved or drawn.
 */

/** Depth of a window frame, front to back. */
export const FRAME_CM = 7;
/** From the front of a set-back frame to the outside of the wall behind it, at least. */
const BEHIND_CM = FRAME_CM + 3;
/** How thick the sides of a boxed-out alcove are. */
export const BOX_CM = 8;
/** The sill lies on the bottom of the opening, far enough up that the two don't flicker into each other from across the room. */
export const SILL_PROUD_CM = 1.5;
export const SILL_THICK_CM = 3;
/** What "Alcove" starts at when it is switched on. */
export const ALCOVE_START_CM = 25;
export const ALCOVE_MAX_CM = 120;

/** How far a window is pushed back from the wall's face, or 0 when it sits in the wall as usual. Glass doors and glass walls have none. */
export function alcoveOf(f: ArchitecturalFeature): number {
  return f.type === "window" && (f.style ?? "window") === "window" ? Math.max(0, f.alcoveCm ?? 0) : 0;
}

/** How far the wall reaches back at this window: its own thickness, or more where a deep alcove is boxed out. */
export function wallBackAt(f: ArchitecturalFeature, wallCm: number): number {
  const a = alcoveOf(f);
  return a ? Math.max(wallCm, a + BEHIND_CM) : wallCm;
}

const SILL = "sill:";

/** The windowsill of a window in an alcove, as the floating shelf it amounts to. */
function sillPiece(room: ShapeRoom, f: ArchitecturalFeature): FurniturePlacement | null {
  const a = alcoveOf(f);
  if (!a || f.type !== "window") return null;
  const frame = wallFrame(room, f.wall);
  const at = wallToPlan(frame, f.offsetCm + f.widthCm / 2, (f.sillDepthCm - a) / 2);
  return {
    id: SILL + f.id, name: `${f.label} sill`, category: "shelf", modelKind: "procedural", params: { shelf: "floating" }, color: "#ffffff",
    xCm: at.x, zCm: at.z, rotationDeg: (((Math.atan2(-frame.normalX, frame.normalZ) * 180) / Math.PI) + 360) % 360,
    elevationCm: f.elevationCm + SILL_PROUD_CM - SILL_THICK_CM, widthCm: f.widthCm, depthCm: a + f.sillDepthCm, heightCm: SILL_THICK_CM,
  } as FurniturePlacement;
}

type SillRoom = ShapeRoom & Partial<Pick<Room, "features">>;

export const sillPieces = (room: SillRoom): FurniturePlacement[] => (room.features ?? []).flatMap((f) => sillPiece(room, f) ?? []);

/** A room's furniture and its windowsills: everything things can rest on. */
export function withSills(room: SillRoom & Pick<Room, "furniture">): FurniturePlacement[] {
  const sills = sillPieces(room);
  return sills.length ? [...room.furniture, ...sills] : room.furniture;
}

const withoutSills = (all: FurniturePlacement[]) => all.filter((p) => !p.id.startsWith(SILL));

/** Change furniture with the room's windowsills there to rest on. */
export function onSills(room: SillRoom, furniture: FurniturePlacement[], change: (all: FurniturePlacement[]) => FurniturePlacement[]): FurniturePlacement[] {
  const sills = sillPieces(room);
  return sills.length ? withoutSills(change([...furniture, ...sills])) : change(furniture);
}

/** The window whose sill a piece stands on, if any. */
export function sillUnder(room: SillRoom, p: FurniturePlacement): WindowFeature | null {
  if (p.elevationCm <= 0) return null;
  for (const f of room.features ?? []) {
    const sill = sillPiece(room, f);
    if (sill && shelfUnder(p, sill)) return f as WindowFeature;
  }
  return null;
}

/**
 * After a window is moved, resized or taken away, what stood on its sill stays
 * on it; with no sill left, it comes down to the floor in front of the wall.
 */
export function followSill(before: SillRoom, after: SillRoom, featureId: string, furniture: FurniturePlacement[]): FurniturePlacement[] {
  const find = (r: SillRoom) => {
    const f = r.features?.find((x) => x.id === featureId);
    return f ? sillPiece(r, f) : null;
  };
  const old = find(before);
  const now = find(after);
  if (!old || JSON.stringify({ ...old, name: "" }) === JSON.stringify({ ...now, name: "" })) return furniture;
  const riders = furniture.filter((p) => needsSupport(p) && shelfUnder(p, old)).map((p) => p.id);
  if (!riders.length) return furniture;
  const others = { ...before, features: before.features?.filter((f) => f.id !== featureId) };
  const settle = (all: FurniturePlacement[]) => {
    const id = old.id;
    if (now) {
      let out = moveResting([...all, old], id, now);
      // the sill got smaller: anything now off its edge finds a new spot on it
      for (const r of riders) {
        const p = out.find((x) => x.id === r)!;
        if (!shelfUnder(p, now)) out = moveResting(out, r, placeOn(p, now, { furniture: out }));
      }
      return out;
    }
    let out = removeResting([...all, old], id);
    const a = (old.rotationDeg * Math.PI) / 180;
    const n = { x: -Math.sin(a), z: Math.cos(a) };
    const wall = wallFrame(before, before.features!.find((f) => f.id === featureId)!.wall);
    for (const r of riders) {
      const p = out.find((x) => x.id === r)!;
      const back = Math.min(...footprintParts(p).flat().map((q) => (q.x - wall.originX) * n.x + (q.z - wall.originZ) * n.z));
      if (back < 1) out = moveResting(out, r, { xCm: Math.round((p.xCm + n.x * (1 - back)) * 10) / 10, zCm: Math.round((p.zCm + n.z * (1 - back)) * 10) / 10 });
    }
    return out;
  };
  return withoutSills(settle(withSills({ ...others, furniture })));
}
