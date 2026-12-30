"use client";

import { create } from "zustand";
import type { Pt } from "../geometry/shape";
import type { Target } from "../interactions";

/** What the walking buttons can hold down. The keyboard adds to the same set. */
export type WalkMove = "forward" | "back" | "left" | "right" | "turnLeft" | "turnRight" | "lookUp" | "lookDown" | "fast";

/** How big the picture of all you can see is, over the walk. */
export type SideVision = "small" | "big" | "folded";

/** What picks out the thing you mean: the mouse, or the middle of the view (by touch, and while the mouse turns your head). */
export type Pointing = "mouse" | "middle";

interface WalkState {
  /** The piece you are sitting on. */
  sittingOn: string | null;
  sideVision: SideVision;
  pointing: Pointing;
  /** The mouse turns your head without a button held, until Esc. */
  mouseLook: boolean;
  /** What you are pointing at that does something. */
  aimed: Target | null;
  /** What the panel is open for. */
  picked: Target | null;
  setSittingOn: (id: string | null) => void;
  setSideVision: (v: SideVision) => void;
  setPointing: (p: Pointing) => void;
  setMouseLook: (v: boolean) => void;
  setAimed: (t: Target | null) => void;
  setPicked: (t: Target | null) => void;
}

export const useWalkStore = create<WalkState>()((set) => ({
  sittingOn: null,
  sideVision: "small",
  pointing: "mouse",
  mouseLook: false,
  aimed: null,
  picked: null,
  setSittingOn: (sittingOn) => set({ sittingOn }),
  setSideVision: (sideVision) => set({ sideVision }),
  setPointing: (pointing) => set({ pointing }),
  setMouseLook: (mouseLook) => set({ mouseLook }),
  setAimed: (aimed) => set({ aimed }),
  setPicked: (picked) => set({ picked }),
}));

/** The chair you are sitting on, pulled out or drawn up (plan cm). Only shown: where it was put isn't changed. */
export const myChair = new Map<string, Pt>();

/** Every press counts for at least this long (seconds), so a tap takes you a useful step or turn, however slow the device. */
const TAP = 0.2;

/** The walk's own controls, filled in by the 3D view while you walk. */
export const walker = {
  held: new Set<WalkMove>(),
  /** Ask the 3D view for another picture. */
  wake: () => {},
  /** Sit on the nearest seat, or the nearest on one piece. */
  sit: (() => {}) as (pieceId?: string) => void,
  stand: () => {},
  /** Look straight ahead again. */
  level: () => {},
  /** Let the mouse turn your head, or stop it. */
  lookByMouse: (() => {}) as (on: boolean) => void,
  /** On the way to a seat, or getting up: not the moment to work a switch. */
  busy: false,
  /** The last press on the view turned into a look round, so letting go is no tap. */
  dragged: false,
  /** Works whatever a tap on the view landed on; false when that is nothing of the walk's. Null when not walking. */
  tap: null as ((e: { clientX: number; clientY: number }) => boolean) | null,
  /** Work the thing pointed at. */
  use: () => {},
  /** Seconds each press is still good for. */
  owed: new Map<WalkMove, number>(),
  /** The box on the page the side vision is drawn in. */
  sideBox: null as HTMLElement | null,
};

export function press(m: WalkMove) {
  if (walker.held.has(m)) return;
  walker.held.add(m);
  walker.owed.set(m, TAP);
  walker.wake();
}

export const release = (m: WalkMove) => void walker.held.delete(m);

export function releaseAll() {
  walker.held.clear();
  walker.owed.clear();
}

/** How long a move goes on for in a frame of `seconds`. */
export function spend(m: WalkMove, seconds: number): number {
  const owed = walker.owed.get(m) ?? 0;
  if (owed > seconds) walker.owed.set(m, owed - seconds);
  else walker.owed.delete(m);
  return walker.held.has(m) ? seconds : Math.min(seconds, owed);
}
