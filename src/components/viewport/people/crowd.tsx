"use client";

import * as React from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { Room } from "@/lib/types";
import { Crowd } from "@/lib/people/life";
import { DayCrowd, type Whereabouts } from "@/lib/people/day";
import { useLive } from "@/lib/live/liveStore";
import { BedWatch } from "@/lib/people/inBed";
import { useUIStore } from "@/lib/store/uiStore";
import { useHouseRoom } from "../houseContext";
import { touchShadows } from "../redraw";
import { setLiveOpen } from "./liveOpen";

/** The people of the room being drawn. */
export const CrowdContext = React.createContext<React.RefObject<Crowd | null> | null>(null);

/** Time between pictures (ms) while people are on the move, and while they only sit or stand. */
const MOVING_MS = 33;
const CALM_MS = 80;
/** On a device that can't keep up, never slower than this. */
const SLOWEST_MS = 80;

/** Everyone's whereabouts, for each canvas: the room and those seen through its doors, or the whole house. */
const whereabouts = new WeakMap<object, Whereabouts>();
const whereaboutsIn = (canvas: object) => whereabouts.get(canvas) ?? whereabouts.set(canvas, new Map()).get(canvas)!;

/** What people have to know about the room. While it stays the same they carry on with what they're doing. */
function layoutKey(room: Room, live: boolean) {
  return JSON.stringify([
    // curtains and TVs come and go with the hours
    room.lengthCm, room.widthCm, room.shape, live ? room.features.map((f) => ("dressing" in f ? { ...f, dressing: undefined } : f)) : room.features,
    room.furniture.map((f) => (f.category === "person" ? [f.id, f.heightCm, f.params.figure] : [f.id, f.xCm, f.zCm, f.elevationCm, f.rotationDeg, f.widthCm, f.depthCm, f.heightCm, live && (f.category === "tv" || f.category === "curtains") ? null : f.params])),
  ]);
}
const personKey = (f: Room["furniture"][number], held: boolean) => JSON.stringify([f.xCm, f.zCm, f.rotationDeg, f.params.pose, f.params.sitCm, held]);

/**
 * Brings the room's people to life. It asks for its own pictures, about thirty
 * a second and fewer when nobody is on the move, rather than as many as the
 * screen can show, so a phone has time left for everything else.
 */
export function CrowdLife({ room, show, children }: { room: Room; show: boolean; children: React.ReactNode }) {
  const crowd = React.useRef<Crowd | null>(null);
  const house = useHouseRoom();
  // seen through a doorway they move along with this room's pictures, without asking for any; nor on a floor out of sight
  const live = useUIStore((s) => s.live);
  // and the whole house, while its day plays, has one clock for all its rooms (see HouseClock)
  const passive = !!house?.lit || !!house?.away || (!!house && live);
  const held = useUIStore((s) => (!house && s.selection?.kind === "furniture" ? s.selection.id : null));
  const get = useThree((s) => s.get);
  const people = room.furniture.some((f) => f.category === "person");
  const key = people && show ? layoutKey(room, live) : null;
  const known = React.useRef(new Map<string, string>());

  React.useLayoutEffect(() => {
    if (crowd.current instanceof DayCrowd && (key === null || !live || crowd.current.roomId !== room.id)) {
      crowd.current.dispose();
      crowd.current = null;
    }
    if (key === null) {
      crowd.current = null;
      return;
    }
    const still = new Set(held ? [held] : []);
    if (live) {
      const { plan } = useLive.getState();
      if (crowd.current instanceof DayCrowd) crowd.current.setRoom(room);
      else crowd.current = new DayCrowd(room, Math.random, whereaboutsIn(get().gl));
      (crowd.current as DayCrowd).setTasks(plan, true);
    } else if (crowd.current && !(crowd.current instanceof DayCrowd)) crowd.current.setRoom(room, still);
    else crowd.current = new Crowd(room, Math.random, still);
    // the browser tests look in on people, and hurry them along, through this
    if (!house) (window as { onRoomPeople?: (c: Crowd) => void }).onRoomPeople?.(crowd.current);
    known.current = new Map(room.furniture.filter((f) => f.category === "person").map((f) => [f.id, personKey(f, f.id === held)]));
    get().invalidate();
  }, [key, live]); // eslint-disable-line react-hooks/exhaustive-deps

  // the next hour: whoever has something else to do goes and does it
  const plan = useLive((s) => s.plan);
  const jump = useLive((s) => s.jump);
  const jumped = React.useRef(jump);
  React.useLayoutEffect(() => {
    const c = crowd.current;
    if (live && c instanceof DayCrowd) c.setTasks(plan, jumped.current !== jump);
    jumped.current = jump;
  }, [live, plan, jump]);
  React.useEffect(
    () => () => {
      if (crowd.current instanceof DayCrowd) crowd.current.dispose();
    },
    [],
  );

  // one person moved, sat down or picked up: the others carry on
  React.useLayoutEffect(() => {
    // while the day plays nobody is picked up: they only do what the day has for them
    if (live) return;
    for (const f of room.furniture) {
      if (f.category !== "person" || !known.current.has(f.id)) continue;
      const now = personKey(f, f.id === held);
      if (known.current.get(f.id) === now) continue;
      known.current.set(f.id, now);
      crowd.current?.hold(f, f.id === held);
    }
  }, [room.furniture, held, live]);

  const beds = React.useRef(new BedWatch());
  React.useEffect(() => {
    const watch = beds.current;
    return () => watch.look([]);
  }, []);
  const swinging = React.useRef(new Set<string>());
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const pace = React.useRef({ due: 0, late: 0 });
  React.useEffect(() => {
    const doors = swinging.current;
    return () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      doors.forEach((id) => setLiveOpen(id, null));
      doors.clear();
    };
  }, []);

  useFrame((state, seconds) => {
    const c = crowd.current;
    for (const id of swinging.current)
      if (!c?.doors.has(id)) {
        setLiveOpen(id, null);
        swinging.current.delete(id);
        touchShadows();
      }
    if (!c?.lively) return beds.current.look([]);
    c.step(Math.min(seconds, 0.1));
    beds.current.look(c.people);
    for (const [id, d] of c.doors) {
      setLiveOpen(id, d.now);
      swinging.current.add(id);
    }
    if (passive) return;
    const calm = c.calm;
    if (!calm) touchShadows();
    if (timer.current) return;
    const now = performance.now();
    const p = pace.current;
    // how long the last picture we asked for kept the device: leave it as long again to rest
    if (p.due) p.late = p.late * 0.8 + Math.min(100, Math.max(0, now - p.due)) * 0.2;
    const wait = calm ? CALM_MS : Math.min(SLOWEST_MS, MOVING_MS + Math.max(0, p.late - 17));
    p.due = now + wait;
    timer.current = setTimeout(() => {
      timer.current = null;
      state.invalidate();
    }, wait);
  }, -1);

  return <CrowdContext.Provider value={crowd}>{children}</CrowdContext.Provider>;
}

/** Is anyone in this room going to walk about (and so perhaps open a wardrobe)? */
export const hasWalkers = (room: Pick<Room, "furniture"> | null) => !!room?.furniture.some((f) => f.category === "person" && f.params.pose === "walk");
