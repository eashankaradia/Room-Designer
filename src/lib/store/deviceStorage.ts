"use client";

import { create } from "zustand";
import { isViewOnly, memoryStorage } from "../share/viewOnly";

/**
 * Saving on this device uses the browser's localStorage, which most browsers
 * cap at about 5 MB. When a save doesn't fit, say so instead of failing
 * silently, so the person can sign in (which saves to their account) or tidy up.
 */
export const useDeviceStorage = create<{ full: boolean; bytes: number }>(() => ({ full: false, bytes: 0 }));

/** Roughly how much of the usual 5 MB a save of this size uses. */
export const LIMIT_BYTES = 5 * 1024 * 1024;

export const safeLocalStorage: Storage = {
  get length() {
    return localStorage.length;
  },
  clear: () => localStorage.clear(),
  key: (i) => localStorage.key(i),
  getItem: (k) => localStorage.getItem(k),
  removeItem: (k) => localStorage.removeItem(k),
  setItem: (k, v) => {
    // localStorage keeps UTF-16, two bytes a character
    const bytes = v.length * 2;
    // the warning is about your work: a small settings save that fits mustn't clear it
    const main = k === "room-designer:v1";
    try {
      localStorage.setItem(k, v);
      if (main) useDeviceStorage.setState({ full: false, bytes });
    } catch (e) {
      if (main) useDeviceStorage.setState({ full: true, bytes });
      console.warn("Couldn't save on this device: storage is full", e);
    }
  },
};

let pageMemory: Storage | null = null;
/** Where the stores keep their state: this device, or nowhere on a read-only link. */
export function pageStorage(): Storage {
  if (!isViewOnly()) return safeLocalStorage;
  return (pageMemory ??= memoryStorage());
}
