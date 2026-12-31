import { OPEN_VALUE, doorsOf, isOpen } from "./doorways";
import { isOn, powerOf, switched } from "./furniture/switches";
import { lightLabel } from "./furniture/lights";
import { LAMP_META, chooseLights, isLight, isOverheadLight, isShining, lampOf, type LightChoice } from "./lighting";
import { isProjector } from "./furniture/projection";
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
export type ControlKind = "lights" | "candles" | "screens" | "curtains" | "doors";

const tally = (all: boolean[]): ControlState => ({ count: all.length, on: all.filter(Boolean).length });

export const isCandle = (p: Pick<FurniturePlacement, "category" | "params" | "modelKind">) => p.params.decor === "candles" && !!powerOf(p);

export function roomControls(room: Pick<Room, "features" | "furniture" | "lighting">): Record<ControlKind, ControlState> {
  return {
    lights: tally(room.furniture.filter(isLight).map((f) => isShining(f, room.lighting))),
    candles: tally(room.furniture.filter(isCandle).map(isOn)),
    screens: tally(room.furniture.filter(isScreen).map(isOn)),
    // a pair of curtains can also be a piece of furniture
    curtains: tally([...dressedOf(room).map((f) => !isDrawn(f.dressing)), ...room.furniture.filter((f) => f.category === "curtains").map((f) => f.params.drawn !== "closed")]),
    doors: tally(doorsOf(room).map(isOpen)),
  };
}

/** The ways to light this room, and which of them it is lit in now (null for a mix of its own). */
export function lightChoices(room: Pick<Room, "furniture" | "lighting">): { choices: LightChoice[]; now: LightChoice | null } {
  const lights = room.furniture.filter(isLight);
  if (!lights.length) return { choices: [], now: null };
  const lamps = lights.filter((f) => !isOverheadLight(f));
  const mixed = lamps.length > 0 && lamps.length < lights.length;
  const lit = lights.filter((f) => isShining(f, room.lighting));
  const now = !lit.length ? "none" : lit.length === lights.length ? "all" : mixed && lit.length === lamps.length && !lit.some(isOverheadLight) ? "lamps" : null;
  return { choices: mixed ? ["all", "lamps", "none"] : ["all", "none"], now };
}

export interface NamedLight {
  id: string;
  /** What it is, numbered when the room has several alike: "Table lamp 2". */
  name: string;
  overhead: boolean;
  on: boolean;
}

/** Every light in the room by name, to switch one by one. */
export function namedLights(room: Pick<Room, "furniture" | "lighting">): NamedLight[] {
  const lights = room.furniture.filter(isLight).map((f) => ({ f, label: lightLabel(f, LAMP_META[lampOf(f)].label) }));
  return lights.map(({ f, label }, i) => {
    const alike = lights.filter((x) => x.label === label).length;
    const nth = lights.slice(0, i + 1).filter((x) => x.label === label).length;
    return { id: f.id, name: alike > 1 ? `${label} ${nth}` : label, overhead: isOverheadLight(f), on: isShining(f, room.lighting) };
  });
}

export interface RoomChange {
  lights?: LightChoice;
  candlesOn?: boolean;
  curtainsOpen?: boolean;
  doorsOpen?: boolean;
  screensOn?: boolean;
}

/** The room with that done. Anything already so is left as the same object. */
export function changeRoom(room: Room, { lights, candlesOn, curtainsOpen, doorsOpen, screensOn }: RoomChange): Room {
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
    if (candlesOn !== undefined && isCandle(f) && isOn(f) !== candlesOn) return { ...f, params: switched(f, candlesOn) };
    const drawn = curtainsOpen ? "open" : "closed";
    if (curtainsOpen !== undefined && f.category === "curtains" && (f.params.drawn ?? "open") !== drawn) return { ...f, params: { ...f.params, drawn } as FurniturePlacement["params"] };
    return f;
  });
  return { ...room, features, furniture, ...(lights ? chooseLights(furniture, room.lighting, lights) : {}) };
}
