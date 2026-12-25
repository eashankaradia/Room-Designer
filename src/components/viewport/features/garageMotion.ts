import { create } from "zustand";

/**
 * Garage doors take a moment to go up and down. Where each one is right now is
 * kept here by door (its shared id when a driveway is on the other side), so
 * every drawing of the same door, on either side of it, moves together. Only
 * for show: the design already says open or shut.
 */
const SECONDS = 2.6;

interface Motion {
  from: number;
  to: number;
  start: number;
}
const doors = new Map<string, Motion>();
const clock = () => performance.now() / 1000;

/** Doors on their way down, which can still be seen under. */
export const useClosing = create<{ ids: string[] }>(() => ({ ids: [] }));
const setClosing = (key: string, on: boolean) => {
  const { ids } = useClosing.getState();
  if (ids.includes(key) !== on) useClosing.setState({ ids: on ? [...ids, key] : ids.filter((k) => k !== key) });
};

const ease = (t: number) => t * t * (3 - 2 * t);

/** How open the door is now, 0 to 1, and whether it's still moving. */
export function doorNow(key: string, rest: number): { open: number; moving: boolean } {
  const m = doors.get(key);
  if (!m) return { open: rest, moving: false };
  const t = Math.min(1, (clock() - m.start) / Math.max(0.3, SECONDS * Math.abs(m.to - m.from)));
  if (t >= 1) setClosing(key, false);
  return { open: m.from + (m.to - m.from) * ease(t), moving: t < 1 };
}

/** Send a door to `to`. The first time it's seen it is simply there. */
export function sendDoor(key: string, to: number) {
  const m = doors.get(key);
  if (m?.to === to) return;
  const from = m ? doorNow(key, to).open : to;
  doors.set(key, { from, to, start: m ? clock() : -1e6 });
  if (m) setClosing(key, to < 0.01);
}
