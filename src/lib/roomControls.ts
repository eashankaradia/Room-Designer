import { OPEN_VALUE, doorsOf, isOpen } from "./doorways";
import { isOn, switched } from "./furniture/switches";
import { isProjector } from "./furniture/projection";
import { isLight, lightOf } from "./lighting";
import type { ArchitecturalFeature, FurniturePlacement, Room, WindowDressing } from "./types";

/*
 * Working a room like you would at home: its lights, screens, curtains and
 * doors, all of a kind at once. What the buttons show while the others are hidden.
 */

type Glazed = Extract<ArchitecturalFeature, { type: "window" | "bayWindow" }>;
type Dressed = Glazed & { dressing: WindowDressing };

/** Windows with curtains, a blind or shutters. */
export const dressedOf = (room: Pick<Room, "features">) =>
  room.features.filter((f): f is Dressed => (f.type === "window" || f.type === "bayWindow") && !!f.dressing && f.dressing.kind !== "none");

/** Curtains drawn (or a blind down) by this much, with the blind behind them. */
export const drawnTo = (d: WindowDressing, closedPct: number): WindowDressing => ({ ...d, closedPct, ...(d.blind ? { blind: { ...d.blind, closedPct } } : {}) });

/** Are these covering at least half the window? */
export const isDrawn = (d: WindowDressing) => d.closedPct >= 50 || (!!d.blind && d.blind.kind !== "none" && d.blind.closedPct >= 50);

const SCREENS = new Set<FurniturePlacement["category"]>(["tv", "monitor", "laptop"]);
export const isScreen = (p: Pick<FurniturePlacement, "category" | "params" | "modelKind">) => SCREENS.has(p.category) || isProjector(p);

export interface ControlState {
  count: number;
  /** How many are on, or open. */
  on: number;
}
export type ControlKind = "lights" | "screens" | "curtains" | "doors";

const tally = (all: boolean[]): ControlState => ({ count: all.length, on: all.filter(Boolean).length });

export function roomControls(room: Pick<Room, "features" | "furniture">): Record<ControlKind, ControlState> {
  return {
    lights: tally(room.furniture.filter(isLight).map((f) => lightOf(f).on)),
    screens: tally(room.furniture.filter(isScreen).map(isOn)),
    // a pair of curtains can also be a piece of furniture
    curtains: tally([...dressedOf(room).map((f) => !isDrawn(f.dressing)), ...room.furniture.filter((f) => f.category === "curtains").map((f) => f.params.drawn !== "closed")]),
    doors: tally(doorsOf(room).map(isOpen)),
  };
}

export interface RoomChange {
  curtainsOpen?: boolean;
  doorsOpen?: boolean;
  screensOn?: boolean;
}

/** The room with that done. Anything already so is left as the same object. */
export function changeRoom(room: Room, { curtainsOpen, doorsOpen, screensOn }: RoomChange): Room {
  const doors = new Set<ArchitecturalFeature>(doorsOf(room));
  const windows = new Set<ArchitecturalFeature>(dressedOf(room));
  const features = room.features.map((f): ArchitecturalFeature => {
    let to = f;
    if (curtainsOpen !== undefined && windows.has(f)) {
      const d = (f as Dressed).dressing;
      const pct = curtainsOpen ? 0 : 100;
      if (d.closedPct !== pct || (d.blind && d.blind.closedPct !== pct)) to = { ...to, dressing: drawnTo(d, pct) } as ArchitecturalFeature;
    }
    if (doorsOpen !== undefined && doors.has(f)) {
      const door = f as ReturnType<typeof doorsOf>[number];
      if (isOpen(door) !== doorsOpen) to = { ...to, openAngleDeg: doorsOpen ? OPEN_VALUE(door) : 0 } as ArchitecturalFeature;
    }
    return to;
  });
  const furniture = room.furniture.map((f) => {
    if (screensOn !== undefined && isScreen(f) && isOn(f) !== screensOn) return { ...f, params: switched(f, screensOn) };
    const drawn = curtainsOpen ? "open" : "closed";
    if (curtainsOpen !== undefined && f.category === "curtains" && (f.params.drawn ?? "open") !== drawn) return { ...f, params: { ...f.params, drawn } as FurniturePlacement["params"] };
    return f;
  });
  return { ...room, features, furniture };
}
