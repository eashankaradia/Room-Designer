"use client";

import * as React from "react";
import { useFrame } from "@react-three/fiber";
import { useUIStore } from "@/lib/store/uiStore";
import { lessMotion, pictureHeld } from "./motion";
import { playScreen, restOf, screensSeen } from "./furniture/screens";

const SLOWEST_MS = 800;
/** A slow device gets this many times as long to rest as a picture takes it. */
const REST = 3;
/** Less for a TV's menu: it slides for half a second and then keeps still, which is rest enough. */
const MENU_REST = 1;

/**
 * Keeps the TVs and computers that are on, and candles that are lit, moving. The room only draws when
 * something changes, so this asks for a picture now and then, and only after
 * one that had a lit screen or a flame in it: none on, or none in view, and it rests.
 * (While the day plays the TVs have programmes of their own.)
 */
export function Screens() {
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const asked = React.useRef(0);
  const cost = React.useRef(0);
  React.useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    },
    [],
  );
  useFrame(({ invalidate }) => {
    if (asked.current) {
      cost.current = cost.current * 0.7 + (performance.now() - asked.current) * 0.3;
      asked.current = 0;
    }
    const kinds = screensSeen();
    if (!kinds.length || timer.current || pictureHeld() || useUIStore.getState().live || lessMotion()) return;
    const tired = Math.min(SLOWEST_MS, cost.current * (kinds.every((k) => k === "tv") ? MENU_REST : REST));
    timer.current = setTimeout(() => {
      timer.current = null;
      kinds.forEach(playScreen);
      asked.current = performance.now();
      invalidate();
    }, Math.max(restOf(kinds), tired));
    // after the picture is drawn
  }, 2);
  return null;
}
