"use client";

import { create } from "zustand";

/**
 * What the 3D view is still getting ready, for the percentage badge in its
 * corner: the scene's first picture, mirrors drawing their first reflection,
 * and a high-quality render's frames. Files (3D models, photos) are tracked
 * by three's loading manager and read with drei's useProgress.
 */
interface ProgressState {
  /** The canvas exists and has drawn its first frame. */
  stage: "script" | "canvas" | "ready";
  /** Mirrors that haven't drawn a reflection yet. */
  mirrorsPending: number;
  mirrorsTotal: number;
  /** High-quality render: frames done out of frames needed. */
  renderFrames: [number, number] | null;
  setStage: (stage: ProgressState["stage"]) => void;
  mirrorAdded: () => void;
  mirrorDrawn: () => void;
  mirrorRemoved: (drawn: boolean) => void;
  setRenderFrames: (f: [number, number] | null) => void;
}

export const useViewProgress = create<ProgressState>((set) => ({
  stage: "script",
  mirrorsPending: 0,
  mirrorsTotal: 0,
  renderFrames: null,
  setStage: (stage) => set({ stage }),
  mirrorAdded: () => set((s) => ({ mirrorsPending: s.mirrorsPending + 1, mirrorsTotal: s.mirrorsTotal + 1 })),
  mirrorDrawn: () => set((s) => ({ mirrorsPending: Math.max(0, s.mirrorsPending - 1) })),
  mirrorRemoved: (drawn) =>
    set((s) => {
      const pending = drawn ? s.mirrorsPending : Math.max(0, s.mirrorsPending - 1);
      // once nothing is pending the batch is done: start counting afresh
      return { mirrorsPending: pending, mirrorsTotal: pending === 0 ? 0 : Math.max(pending, s.mirrorsTotal - 1) };
    }),
  setRenderFrames: (renderFrames) => set({ renderFrames }),
}));

/**
 * One number for the badge, 0 to 100, and what it is waiting for; null when
 * nothing is loading.
 */
export function overallProgress(
  s: Pick<ProgressState, "stage" | "mirrorsPending" | "mirrorsTotal" | "renderFrames">,
  files: { active: boolean; loaded: number; total: number },
): { pct: number; label: string } | null {
  if (s.renderFrames) {
    const [done, need] = s.renderFrames;
    return { pct: Math.min(99, Math.round(5 + (95 * done) / need)), label: "Rendering" };
  }
  const fileFrac = files.total > 0 ? files.loaded / files.total : 1;
  if (s.stage !== "ready") {
    const base = s.stage === "script" ? 5 : 35;
    return { pct: Math.min(95, Math.round(base + (s.stage === "script" ? 25 : 55) * (files.active ? fileFrac : 1))), label: "Loading 3D" };
  }
  if (files.active && files.total > 0) return { pct: Math.min(99, Math.round(100 * fileFrac)), label: "Loading" };
  if (s.mirrorsPending > 0) {
    const total = Math.max(s.mirrorsTotal, s.mirrorsPending);
    return { pct: Math.min(99, Math.round((100 * (total - s.mirrorsPending)) / total)), label: "Reflections" };
  }
  return null;
}
