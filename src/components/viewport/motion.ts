"use client";

import * as React from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { touchShadows } from "./redraw";
import { useViewProgress } from "./progress";

/* Things in the room that take a moment to move: curtains, blinds and doors. */

export const ease = (t: number) => t * t * (3 - 2 * t);

/** The picture is held while shaders are built: nothing should move behind it, or the end of the movement is all that's seen. */
export const pictureHeld = () => useViewProgress.getState().shaders !== null;

/** The person has asked their device for less movement. */
export const lessMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/* ------------------------------- The light ------------------------------- */

/** How long after something starts to move the light that changes with it is looked out for (ms). */
const LOOK_OUT_MS = 1000;
/** How long light takes to change with a curtain or a door (s). */
const WITH_CURTAINS = 1.4;
/** A lamp coming on or going out (s). */
export const LAMP_SECONDS = 0.55;
let until = 0;
let taking = WITH_CURTAINS;
/** Something is about to let in more or less light: let the light change gradually with it (see EaseLights), in this many seconds. */
export const easeLights = (seconds = WITH_CURTAINS) => {
  until = performance.now() + LOOK_OUT_MS;
  taking = seconds;
};
export const easingLights = () => performance.now() < until;
export const easingSeconds = () => taking;

/** Numbers on their way somewhere else, by what they belong to: how brightly a bulb is drawn, the size of a flame. */
const fades = new Map<object, { from: number; to: number; t: number; seconds: number; put: (v: number) => void }>();
/** Take a number from `from` to `to` with the light, or straight there when nothing else is changing gradually. `of` can only be on one way at a time. */
export function fade(of: object, from: number, to: number, put: (v: number) => void) {
  if (!easingLights() || lessMotion() || Math.abs(to - from) < 1e-4) {
    fades.delete(of);
    return put(to);
  }
  put(from);
  fades.set(of, { from, to, t: 0, seconds: taking, put });
}
/** Leave it where it is: it has gone. */
export const endFade = (of: object) => void fades.delete(of);
/** Once a frame. True while anything is still on its way. */
export function stepFades(seconds: number): boolean {
  for (const [of, f] of fades) {
    f.t = Math.min(1, f.t + seconds / f.seconds);
    f.put(f.t === 1 ? f.to : f.from + (f.to - f.from) * ease(f.t));
    if (f.t === 1) fades.delete(of);
  }
  return fades.size > 0;
}

/* ------------------------------- One number ------------------------------- */

/**
 * `to`, but taking a while to get there after it changes: `seconds` for the
 * whole way from 0 to `whole`, less for part of it. Starts out already there.
 */
export function useGlide(to: number, { seconds, whole = 1, on = true }: { seconds: number; whole?: number; on?: boolean }): number {
  const invalidate = useThree((s) => s.invalidate);
  const [now, setNow] = React.useState(to);
  const move = React.useRef({ from: to, to, shown: to, t: 1, seconds });
  React.useLayoutEffect(() => {
    const m = move.current;
    if (m.to === to) return;
    const far = Math.abs(to - m.shown) / whole;
    move.current = { from: m.shown, to, shown: m.shown, t: on && !lessMotion() ? 0 : 1, seconds: Math.max(0.25, seconds * Math.min(1, far)) };
    if (move.current.t < 1) easeLights();
    else {
      move.current.shown = to;
      setNow(to);
      touchShadows();
    }
    invalidate();
  }, [to, on, seconds, whole, invalidate]);
  useFrame((_, delta) => {
    const m = move.current;
    if (m.t >= 1) return;
    invalidate();
    if (pictureHeld()) return;
    m.t = Math.min(1, m.t + Math.min(delta, 0.1) / m.seconds);
    m.shown = m.t === 1 ? m.to : m.from + (m.to - m.from) * ease(m.t);
    setNow(m.shown);
    touchShadows();
  });
  return now;
}
