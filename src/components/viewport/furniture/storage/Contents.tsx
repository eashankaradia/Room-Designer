"use client";

import * as React from "react";
import type * as THREE from "three";
import type { FurniturePlacement } from "@/lib/types";
import { isOnTop, storageSpaces, thingsIn, type StorageSpace } from "@/lib/furniture/storage";
import { LEAST_ROOM_CM, freeRun } from "@/lib/furniture/onTop";
import { STUFF_BY_KIND } from "@/lib/furniture/stuff";
import { sharedMats } from "../dressing/DressingModel";
import { drawStuff, stuffKit, type Slot } from "./buildStuff";

/** Stretches of this piece's shelves where the person's own pieces stand, by shelf key (see standingIn): things are drawn beside them. */
export const Standing = React.createContext("");

const GAP = 2.5;

/** The slots a space's things go in: side by side, in the order they were put there. */
function slots(s: StorageSpace, n: number, taken: Array<[number, number]>): Slot[] {
  const [x0, x1] = taken.length ? freeRun(s, taken) : [s.x0, s.x1];
  if (x1 - x0 < LEAST_ROOM_CM) return [];
  const pad = s.kind === "drawer" ? 0.6 : 1.5;
  const step = (x1 - x0 - 2 * pad + GAP) / n;
  return Array.from({ length: n }, (_, i) => ({ x0: x0 + pad + i * step, x1: x0 + pad + (i + 1) * step - GAP, z0: s.z0, z1: s.z1, y: s.y, clear: s.clear }));
}

/**
 * The things put in a piece's storage. `only` picks the spaces to draw (one
 * drawer, one arm of a corner wardrobe); left out, all of them. Nothing that
 * is behind a shut door is built unless `shut` asks for it. What is on top of
 * the piece is drawn on its own, with `ceilingCm`, whatever model is under it.
 */
export function Contents({ p, only, shut = false, ceilingCm }: { p: FurniturePlacement; only?: (s: StorageSpace) => boolean; shut?: boolean; ceilingCm?: number }) {
  const standing = React.useContext(Standing);
  const spaces = p.params.contents ? storageSpaces(p).map((s) => (isOnTop(s.key) && ceilingCm ? { ...s, clear: Math.min(s.clear, ceilingCm - p.elevationCm - s.y - 1) } : s)).filter((s) => isOnTop(s.key) === !!ceilingCm && s.clear >= (ceilingCm ? LEAST_ROOM_CM : 0) && s.drawn && (shut || s.visible) && (!only || only(s)) && thingsIn(p, s.key).length > 0) : [];
  // rebuilt only when what is drawn changes, not every time the piece is moved
  const id = JSON.stringify([spaces, spaces.map((s) => thingsIn(p, s.key)), spaces.length ? standing : ""]);
  const parts = React.useMemo(() => {
    const [list, things, taken] = JSON.parse(id) as [StorageSpace[], ReturnType<typeof thingsIn>[], string];
    if (!list.length) return [];
    const busy = (taken ? JSON.parse(taken) : {}) as Record<string, Array<[number, number]>>;
    const k = stuffKit(7);
    list.forEach((s, i) => slots(s, things[i].length, busy[s.key] ?? []).forEach((slot, j) => drawStuff(k, STUFF_BY_KIND[things[i][j].kind], slot, things[i][j].color)));
    return k.merged();
  }, [id]);
  React.useEffect(() => () => parts.forEach((q) => q.geometry.dispose()), [parts]);
  const mats = sharedMats() as Record<string, THREE.Material>;
  return (
    <group>
      {parts.map((q) => (
        <mesh key={q.mat} geometry={q.geometry} material={mats[q.mat]} castShadow={q.shadow} receiveShadow />
      ))}
    </group>
  );
}
