"use client";

import * as THREE from "three";
import { drawChart } from "@/lib/art/desktop";
import { programmeRest, showProgramme } from "./programme";

/**
 * What moves on the TVs and computers that are on. One small picture for every
 * TV and one for every computer, drawn again a few times a second, and only
 * while one of them is in view (see Screens.tsx).
 */
export type ScreenKind = "tv" | "computer" | "flame";

const seen = new Set<ScreenKind>();
const SEEN: Record<ScreenKind, () => void> = { tv: () => void seen.add("tv"), computer: () => void seen.add("computer"), flame: () => void seen.add("flame") };
const unseen = () => {};
/** For a lit screen's onBeforeRender: says it is in the picture being drawn. */
export const inView = (kind: ScreenKind, on: boolean) => (on ? SEEN[kind] : unseen);

/** The kinds of screen drawn since this was last asked. */
export function screensSeen(): ScreenKind[] {
  const kinds = [...seen];
  seen.clear();
  return kinds;
}

let chart: THREE.CanvasTexture | null = null;
/** The chart in a window of every computer's desktop. */
export function chartTexture() {
  if (chart || typeof document === "undefined") return chart;
  const canvas = document.createElement("canvas");
  canvas.width = 192;
  canvas.height = 128;
  drawChart(canvas, 0);
  chart = new THREE.CanvasTexture(canvas);
  chart.colorSpace = THREE.SRGBColorSpace;
  chart.generateMipmaps = false;
  chart.minFilter = THREE.LinearFilter;
  return chart;
}

/** A computer's chart changes this often (ms): often enough to look on, seldom enough for a phone to stay cool. */
const CHART_MS = 120;
/** A flame flutters faster than that. */
const FLAME_MS = 45;
/** How long the pictures on these can be left as they are (ms). */
export const restOf = (kinds: ScreenKind[]) => Math.min(...kinds.map((k) => (k === "tv" ? programmeRest() : k === "flame" ? FLAME_MS : CHART_MS)));

let charted = -CHART_MS;
/** Move the picture on. */
export function playScreen(kind: ScreenKind) {
  if (kind === "tv") return void showProgramme();
  // a flame goes by the clock
  if (kind === "flame" || !chart) return;
  // beside a candle or a TV, it still keeps to its own pace
  const now = performance.now();
  if (now - charted < CHART_MS) return;
  charted = now;
  drawChart(chart.image as HTMLCanvasElement, now / 1000);
  chart.needsUpdate = true;
}
