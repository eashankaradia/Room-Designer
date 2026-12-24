import * as React from "react";
import { useFrame } from "@react-three/fiber";

/**
 * Doors that someone in the room is opening just now: how far, 0 to 1, by door
 * (or by wardrobe and door number, "piece:2"). Only for show: the design keeps
 * its doors as they were left, so nothing is saved or shared.
 */
const live = new Map<string, number>();

export function setLiveOpen(id: string, open: number | null) {
  if (open === null) live.delete(id);
  else live.set(id, open);
}

/** Calls `swing` when a door is moved by someone, and with null when it goes back to how it was left. */
export function useLiveOpen(id: string, swing: (open: number | null) => void) {
  const last = React.useRef<number | null>(null);
  useFrame(() => {
    const now = live.get(id) ?? null;
    if (now === last.current) return;
    last.current = now;
    swing(now);
  });
}
