"use client";

import * as React from "react";
import { create } from "zustand";
import type { Room, Season } from "../types";
import { presentHome } from "../garden/present";
import { useProjectStore } from "../store/projectStore";
import { useUIStore } from "../store/uiStore";
import { connected } from "../stairwells";
import type { Plan } from "./cast";
import { VIBES, hourSeconds, isNight, seasonOf, wrapHour, type Moment, type Vibe } from "./day";
import { DAYS, homeAt, householdOf, type Household } from "./house";

/**
 * Playing the house through its day: what time it is there, who is doing what,
 * and copies of the rooms as they are at that hour. The home itself is only
 * read: nothing here is saved, shared or can be undone.
 */

export const SPEEDS = [1, 2, 4] as const;

interface LiveState extends Moment {
  on: boolean;
  playing: boolean;
  speed: number;
  /** The player's buttons are folded to a chip. */
  minimised: boolean;
  /** Bumped when the clock was moved by hand: everyone is straight where they'd be. */
  jump: number;
  household: Household | null;
  rooms: Room[];
  plan: Plan;

  start: () => void;
  stop: () => void;
  setPlaying: (playing: boolean) => void;
  setSpeed: (speed: number) => void;
  setMinimised: (minimised: boolean) => void;
  goTo: (hour: number) => void;
  setVibe: (vibe: Vibe) => void;
  /** An hour goes by. */
  tick: () => void;
}

const homeRooms = () => {
  const { rooms, activeProjectId } = useProjectStore.getState();
  return rooms.filter((r) => r.projectId === activeProjectId);
};
const seasonNow = (): Season => {
  const { rooms, activeRoomId } = useProjectStore.getState();
  return rooms.find((r) => r.id === activeRoomId)?.lighting.sunTime?.season ?? seasonOf(new Date());
};
/** Opens at the time it is, unless everybody would be asleep. */
const openingHour = () => {
  const h = new Date().getHours();
  return isNight(h) ? 7 : h;
};

export const useLive = create<LiveState>()((set, get) => {
  let stopWatching: (() => void) | null = null;
  const at = (patch: Partial<Moment> & { jump?: number; household?: Household }) =>
    set((s) => {
      const next = { ...s, ...patch };
      if (!next.household) return patch;
      const { hour, vibe, season, day } = next;
      return { ...patch, ...homeAt(next.household, { hour, vibe, season, day }, s.plan) };
    });
  return {
    on: false,
    playing: false,
    speed: 1,
    minimised: false,
    hour: 7,
    vibe: "everyday",
    season: "winter",
    day: 0,
    jump: 0,
    household: null,
    rooms: [],
    plan: new Map(),

    start: () => {
      if (get().on) return;
      const rooms = homeRooms();
      if (!rooms.length) return;
      const ui = useUIStore.getState();
      ui.closeWallView();
      ui.select(null);
      ui.setPreview(null);
      ui.setLightMap({ show: false });
      ui.setSidebarOpen(false);
      if (ui.viewMode === "plan") ui.setViewMode("dollhouse");
      const season = seasonNow();
      at({ hour: openingHour(), vibe: "everyday", day: 0, season, household: householdOf(rooms, season), jump: get().jump + 1 });
      set({ on: true, playing: true, minimised: false });
      useUIStore.setState({ live: true });
      let known = rooms;
      stopWatching = useProjectStore.subscribe(() => {
        // someone else in the household changed the home meanwhile
        const now = homeRooms();
        if (now.length === known.length && now.every((r, i) => r === known[i])) return;
        const moved = now[0]?.projectId !== known[0]?.projectId;
        known = now;
        if (!now.length || moved) get().stop();
        else at({ household: householdOf(now, get().season) });
      });
    },
    stop: () => {
      if (!get().on) return;
      stopWatching?.();
      stopWatching = null;
      set({ on: false, playing: false, household: null, rooms: [], plan: new Map() });
      useUIStore.setState({ live: false });
    },
    setPlaying: (playing) => set({ playing }),
    setSpeed: (speed) => set({ speed }),
    setMinimised: (minimised) => set({ minimised }),
    goTo: (hour) => {
      const h = wrapHour(Math.round(hour));
      if (h !== get().hour) at({ hour: h, jump: get().jump + 1 });
    },
    setVibe: (vibe) => at({ vibe, hour: VIBES[vibe].hour, jump: get().jump + 1 }),
    tick: () => {
      const hour = wrapHour(get().hour + 1);
      at({ hour, day: hour === 0 ? (get().day + 1) % DAYS : get().day });
    },
  };
});

/** Moves the clock on while it plays. Waits while the page is out of sight. */
export function useLiveClock() {
  const { on, playing, speed, hour, jump } = useLive();
  React.useEffect(() => {
    if (!on || !playing) return;
    let left = (hourSeconds(hour) * 1000) / speed;
    let since = performance.now();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const run = () => {
      since = performance.now();
      timer = setTimeout(() => useLive.getState().tick(), left);
    };
    const seen = () => {
      if (document.hidden) {
        if (timer) clearTimeout(timer);
        timer = null;
        left = Math.max(500, left - (performance.now() - since));
      } else if (!timer) run();
    };
    if (!document.hidden) run();
    document.addEventListener("visibilitychange", seen);
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", seen);
    };
  }, [on, playing, speed, hour, jump]);
}

/** The home's rooms as they should be drawn: as designed, as they are at this hour while the day plays, or at the time a garden is being shown off. */
export function useShownRooms(): Room[] {
  const rooms = useProjectStore((s) => s.rooms);
  const live = useLive((s) => (s.on ? s.rooms : null));
  const presenting = useUIStore((s) => s.presenting);
  const season = useProjectStore((s) => s.rooms.find((r) => r.id === s.activeRoomId)?.lighting.sunTime?.season);
  return connected(live ?? (presenting ? presentHome(rooms, presenting, season) : rooms));
}
