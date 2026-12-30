import * as React from "react";
import { useFrame } from "@react-three/fiber";
import { create } from "zustand";
import { useLiveOpen } from "../people/liveOpen";
import { ease, easeLights, lessMotion, pictureHeld } from "../motion";
import { touchShadows } from "../redraw";
import { stirAir } from "@/lib/furniture/air";

/**
 * Doors take a moment to open and shut. Where each one is right now is kept
 * here by door (its shared id when another room is on the other side), so
 * every drawing of the same door, on either side of it, moves together. Only
 * for show: the design already says open or shut.
 */
const GARAGE_SECONDS = 2.6;
const DOOR_SECONDS = 1.1;

interface Motion {
  from: number;
  to: number;
  /** How long it has been moving (s), and when that was last counted; null before the first picture that shows it. */
  gone: number;
  counted: number | null;
  seconds: number;
}
const doors = new Map<string, Motion>();
const clock = () => performance.now() / 1000;

/** Doors on their way shut, which can still be seen through. */
export const useClosing = create<{ ids: string[] }>(() => ({ ids: [] }));
const setClosing = (key: string, on: boolean) => {
  const { ids } = useClosing.getState();
  if (ids.includes(key) !== on) useClosing.setState({ ids: on ? [...ids, key] : ids.filter((k) => k !== key) });
};

const done = (m: Motion) => Math.min(1, m.gone / Math.max(0.3, m.seconds * Math.abs(m.to - m.from)));
const openness = (m: Motion) => m.from + (m.to - m.from) * ease(done(m));

/** How open the door is now, 0 to 1, and whether it's still moving. */
export function doorNow(key: string, rest: number): { open: number; moving: boolean } {
  const m = doors.get(key);
  if (!m) return { open: rest, moving: false };
  const now = clock();
  // it waits while the room beyond it gets ready to be drawn
  if (m.counted !== null && !pictureHeld()) m.gone += Math.min(0.1, now - m.counted);
  m.counted = now;
  const moving = done(m) < 1;
  if (!moving) setClosing(key, false);
  return { open: openness(m), moving };
}

/** Send a door to `to`. The first time it's seen it is simply there. */
export function sendDoor(key: string, to: number, seconds = GARAGE_SECONDS) {
  const m = doors.get(key);
  if (m?.to === to) return;
  if (!m || lessMotion()) return void doors.set(key, { from: to, to, gone: Infinity, counted: null, seconds });
  doors.set(key, { from: doorNow(key, to).open, to, gone: 0, counted: null, seconds });
  easeLights();
  stirAir(0.9);
  setClosing(key, to < 0.01);
}

/**
 * Doors that can still be seen through though the design may already say they
 * are shut. Known before they set off, so what is beyond them stays put
 * instead of being taken away and built again as the door starts to move.
 */
export function useStillOpen(features: { id: string; sharedId?: string }[]): string[] {
  const closing = useClosing((s) => s.ids);
  return React.useMemo(() => {
    const keys = features.map((f) => f.sharedId ?? f.id);
    return keys.filter((k) => closing.includes(k) || (doors.has(k) && openness(doors.get(k)!) > 0.01));
  }, [features, closing]);
}

/**
 * Moves a hinged or sliding door: calls `put` with how far open it is (0 to 1)
 * whenever that changes, whether the design was changed or someone in the room
 * is going through it (`someone`).
 */
export function useDoorMotion(f: { id: string; sharedId?: string }, rest: number, put: (open: number, someone: boolean) => void) {
  const key = f.sharedId ?? f.id;
  const last = React.useRef<number | null>(null);
  const someone = React.useRef<number | null>(null);
  useLiveOpen(f.id, (open) => void (someone.current = open));
  React.useLayoutEffect(() => {
    sendDoor(key, rest, DOOR_SECONDS);
    // it was just drawn where it is going to: put it back where it is
    last.current = null;
  }, [key, rest]);
  useFrame(({ invalidate }) => {
    const { open, moving } = doorNow(key, rest);
    if (moving) invalidate();
    const now = someone.current ?? open;
    if (now === last.current) return;
    if (last.current !== null) touchShadows();
    last.current = now;
    put(now, someone.current !== null);
  });
}
