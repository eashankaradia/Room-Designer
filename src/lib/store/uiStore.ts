"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { WallSide } from "../types";

export type ViewMode = "orbit" | "dollhouse" | "top" | "walk" | "plan";
export type Projection = "perspective" | "orthographic";
export type SidebarSection =
  | "projects"
  | "rooms"
  | "materials"
  | "references"
  | "settings";

export type Selection =
  | { kind: "room" }
  | { kind: "wall"; wall: WallSide }
  | { kind: "feature"; id: string }
  | null;

export interface Settings {
  eyeHeightCm: number;
  walkSpeedCmPerSec: number;
  shadows: boolean;
  showGrid: boolean;
  showDimensions: boolean;
  quality: "balanced" | "high";
}

interface UIState {
  viewMode: ViewMode;
  projection: Projection;
  /** Automatically hide walls between the camera and the room (dollhouse cut-away). */
  cutaway: boolean;
  hiddenWalls: WallSide[];
  showCeiling: boolean;
  selection: Selection;
  sidebarSection: SidebarSection;
  activePhotoId: string | null;
  photoOverlay: { mode: "panel" | "overlay"; opacity: number };
  settings: Settings;
  /** Increments to ask the camera rig to re-frame the room. */
  frameRequest: number;

  setViewMode: (m: ViewMode) => void;
  setProjection: (p: Projection) => void;
  setCutaway: (v: boolean) => void;
  toggleWall: (w: WallSide) => void;
  showAllWalls: () => void;
  setShowCeiling: (v: boolean) => void;
  select: (s: Selection) => void;
  setSidebarSection: (s: SidebarSection) => void;
  setActivePhoto: (id: string | null) => void;
  setPhotoOverlay: (p: Partial<UIState["photoOverlay"]>) => void;
  updateSettings: (s: Partial<Settings>) => void;
  requestFrame: () => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      viewMode: "dollhouse",
      projection: "perspective",
      cutaway: true,
      hiddenWalls: [],
      showCeiling: false,
      selection: null,
      sidebarSection: "rooms",
      activePhotoId: null,
      photoOverlay: { mode: "panel", opacity: 0.5 },
      settings: {
        eyeHeightCm: 160,
        walkSpeedCmPerSec: 140,
        shadows: true,
        showGrid: true,
        showDimensions: true,
        quality: "balanced",
      },
      frameRequest: 0,

      setViewMode: (viewMode) =>
        set((s) => ({ viewMode, frameRequest: s.frameRequest + 1, showCeiling: viewMode === "walk" ? true : s.showCeiling })),
      setProjection: (projection) => set((s) => ({ projection, frameRequest: s.frameRequest + 1 })),
      setCutaway: (cutaway) => set({ cutaway }),
      toggleWall: (w) =>
        set((s) => ({ hiddenWalls: s.hiddenWalls.includes(w) ? s.hiddenWalls.filter((x) => x !== w) : [...s.hiddenWalls, w] })),
      showAllWalls: () => set({ hiddenWalls: [] }),
      setShowCeiling: (showCeiling) => set({ showCeiling }),
      select: (selection) => set({ selection }),
      setSidebarSection: (sidebarSection) => set({ sidebarSection }),
      setActivePhoto: (activePhotoId) => set({ activePhotoId }),
      setPhotoOverlay: (p) => set((s) => ({ photoOverlay: { ...s.photoOverlay, ...p } })),
      updateSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
      requestFrame: () => set((s) => ({ frameRequest: s.frameRequest + 1 })),
    }),
    {
      name: "room-designer:ui",
      partialize: (s) => ({
        viewMode: s.viewMode === "walk" ? "dollhouse" : s.viewMode,
        projection: s.projection,
        cutaway: s.cutaway,
        settings: s.settings,
        sidebarSection: s.sidebarSection,
        photoOverlay: s.photoOverlay,
      }),
    },
  ),
);
