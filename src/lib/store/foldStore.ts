"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { pageStorage } from "./deviceStorage";

/**
 * Which panel sections and subsections are folded shut, by name. Remembered
 * on this device, so a section you closed stays closed in every room.
 */
interface FoldState {
  folded: string[];
  toggle: (key: string) => void;
}

export const useFoldStore = create<FoldState>()(
  persist(
    (set) => ({
      folded: [],
      toggle: (key) => set((s) => ({ folded: s.folded.includes(key) ? s.folded.filter((k) => k !== key) : [...s.folded, key] })),
    }),
    { name: "room-designer:folds", storage: createJSONStorage(() => pageStorage()) },
  ),
);

export function useFold(key: string | undefined) {
  const folded = useFoldStore((s) => (key ? s.folded.includes(key) : false));
  const toggle = useFoldStore((s) => s.toggle);
  return { folded, toggle: () => key && toggle(key) };
}
