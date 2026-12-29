"use client";

import * as React from "react";
import { useFrame } from "@react-three/fiber";
import { useUIStore } from "@/lib/store/uiStore";
import { lessMotion, pictureHeld } from "./motion";
import { playScreen, screensSeen } from "./furniture/screens";

/** Between two pictures on a screen (ms): often enough to look on, seldom enough for a phone to stay cool. */
const EVERY_MS = 120;
/** A flame flutters faster than a picture on a screen changes. */
const FLAME_MS = 45;
const SLOWEST_MS = 800;
/** A slow device gets this many times as long to rest as a picture takes it. */
const REST = 3;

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
  const played = React.useRef(-EVERY_MS);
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
    timer.current = setTimeout(() => {
      timer.current = null;
      const now = performance.now();
      // beside a candle, screens still keep to their own pace
      if (now - played.current >= EVERY_MS) {
        played.current = now;
        kinds.forEach(playScreen);
      }
      asked.current = performance.now();
      invalidate();
    }, Math.min(SLOWEST_MS, Math.max(kinds.includes("flame") ? FLAME_MS : EVERY_MS, cost.current * REST)));
    // after the picture is drawn
  }, 2);
  return null;
}
