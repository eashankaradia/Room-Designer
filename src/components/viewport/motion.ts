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
let until = 0;
/** Something is about to let in more or less light: let the light change gradually with it (see EaseLights). */
export const easeLights = () => void (until = performance.now() + LOOK_OUT_MS);
export const easingLights = () => performance.now() < until;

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
