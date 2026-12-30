"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import type { Room, SavedView } from "@/lib/types";
import { CM_PER_UNIT } from "@/lib/units";
import { useUIStore } from "@/lib/store/uiStore";
import { myChair, press, release, releaseAll, spend, useWalkStore, walker, type WalkMove } from "@/lib/store/walkStore";
import { buried, headingTo, seatOfView, seatToTake, sitPlaces, startSpot, step, turnBetween, walkFloor, type SitPlace } from "@/lib/walk";
import type { Pt } from "@/lib/geometry/shape";
import { groundAt } from "@/lib/garden/ground";
import { touchShadows } from "./redraw";

const KEYS: Record<string, WalkMove> = {
  KeyW: "forward",
  ArrowUp: "forward",
  KeyS: "back",
  ArrowDown: "back",
  KeyA: "left",
  KeyD: "right",
  ArrowLeft: "turnLeft",
  ArrowRight: "turnRight",
  ShiftLeft: "fast",
  ShiftRight: "fast",
};
/** Radians a second. */
const TURNING = 1.4;
/** Seconds it takes to sit down or get up, and the longest a walk to a seat may last. */
const SITTING = 0.9;
const LONGEST_WALK = 2.4;
/** Looking slightly down once seated, as you do. */
const SEATED_PITCH = 0.08;

interface Pose extends Pt {
  y: number;
  yaw: number;
  pitch: number;
}
/** Walking over to a seat, then a smooth change from one pose to another. */
interface Trip {
  way: Pt[];
  speed: number;
  from: Pose | null;
  to: Pose;
  t: number;
  done: () => void;
}

const ease = (t: number) => t * t * (3 - 2 * t);

/**
 * Eye-level walkthrough. Drag to look around; the arrows on screen, the arrow
 * keys or WASD walk and turn, Shift hurries. It starts on clear floor and
 * stays on it: furniture is walked round, or sat on.
 */
export function WalkControls({ room }: { room: Room }) {
  const { camera, gl, invalidate } = useThree();
  const eyeCm = Math.min(useUIStore((s) => s.settings.eyeHeightCm), room.ceilingHeightCm - 10);
  const speed = useUIStore((s) => s.settings.walkSpeedCmPerSec);
  const frameRequest = useUIStore((s) => s.frameRequest);
  /** Where you are (plan cm) and where you look: yaw clockwise from north, pitch down. */
  const me = React.useRef<Pose>({ x: 0, y: 160, z: 0, yaw: 0, pitch: 0 });
  /** Eyes at this height instead of your own, until you move: a saved view taken from elsewhere. */
  const viewHeight = React.useRef<number | null>(null);
  const seat = React.useRef<SitPlace | null>(null);
  const trip = React.useRef<Trip | null>(null);

  // where things stand; what they look like doesn't matter here
  const key = JSON.stringify([room.id, room.lengthCm, room.widthCm, room.shape, room.features, room.wells?.up.map((w) => w.parts), room.furniture.map((f) => [f.id, f.category, f.xCm, f.zCm, f.elevationCm, f.rotationDeg, f.widthCm, f.depthCm, f.heightCm, f.params])]);
  const ground = React.useMemo(() => {
    const areas = room.furniture.filter((f) => f.category === "gardenArea");
    // in a garden your eyes go up and down with the ground you are on
    return { room, floor: walkFloor(room), eyes: (q: Pt) => eyeCm + (areas.length ? groundAt(q.x, q.z, areas) : 0) };
  }, [key, eyeCm]); // eslint-disable-line react-hooks/exhaustive-deps

  const leaveSeat = React.useCallback(() => {
    seat.current = null;
    if (myChair.size) touchShadows();
    myChair.clear();
    useWalkStore.getState().setSittingOn(null);
  }, []);
  const takeSeat = React.useCallback((p: SitPlace) => {
    seat.current = p;
    myChair.clear();
    for (const id of p.chair?.ids ?? []) myChair.set(id, p.chair!.by);
    touchShadows();
    useWalkStore.getState().setSittingOn(p.seat.pieceId);
  }, []);
  const seatedPose = (p: SitPlace): Pose => ({ ...p.eye, yaw: p.heading, pitch: SEATED_PITCH });

  const applied = React.useRef<{ request: number; view: SavedView } | null>(null);
  React.useEffect(() => {
    trip.current = null;
    releaseAll();
    leaveSeat();
    viewHeight.current = null;
    const { floor } = ground;
    // like Framer: the same view again when only the camera was swapped for the walking one
    const pending = useUIStore.getState().pendingView ?? (applied.current?.request === frameRequest ? applied.current.view : null);
    if (pending && pending.mode === "walk") {
      applied.current = { request: frameRequest, view: pending };
      const [x, y, z] = pending.position;
      const [dx, dy, dz] = pending.target.map((v, i) => v - pending.position[i]);
      const at = { x: x * CM_PER_UNIT + room.lengthCm / 2, y: y * CM_PER_UNIT, z: z * CM_PER_UNIT + room.widthCm / 2 };
      Object.assign(me.current, at, { yaw: Math.atan2(dx, -dz), pitch: -Math.atan2(dy, Math.hypot(dx, dz)) });
      viewHeight.current = at.y;
      const from = seatOfView(room, sitPlaces(room, floor, eyeCm), at);
      if (from) {
        takeSeat(from);
        Object.assign(me.current, from.eye);
      } else if (buried(room, at)) Object.assign(me.current, floor.nearest(at) ?? {});
      useUIStore.getState().clearPendingView();
    } else {
      const start = startSpot(room, floor);
      Object.assign(me.current, { x: start?.x ?? room.lengthCm / 2, z: start?.z ?? room.widthCm / 2, y: ground.eyes(start ?? { x: room.lengthCm / 2, z: room.widthCm / 2 }), yaw: start?.heading ?? 0, pitch: 0 });
    }
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, room.id, frameRequest]);
  React.useEffect(() => {
    // the browser tests see where you are through this
    (window as { onWalk?: (me: Pose) => void }).onWalk?.(me.current);
    return leaveSeat;
  }, [leaveSeat]);

  // furniture moved, or another design: never left standing in the middle of a sofa
  const known = React.useRef(ground);
  React.useEffect(() => {
    if (known.current === ground) return;
    const sameRoom = known.current.room.id === ground.room.id;
    known.current = ground;
    if (!sameRoom) return;
    trip.current = null;
    if (seat.current) {
      const was = seat.current.seat;
      const still = sitPlaces(ground.room, ground.floor, eyeCm).find((p) => p.seat.pieceId === was.pieceId && Math.hypot(p.seat.xCm - was.xCm, p.seat.zCm - was.zCm) < 5);
      if (still) {
        takeSeat(still);
        Object.assign(me.current, still.eye);
      } else leaveSeat();
    }
    if (!seat.current && !ground.floor.free(me.current)) Object.assign(me.current, ground.floor.nearest(me.current) ?? {});
    invalidate();
  }, [ground, eyeCm, invalidate, leaveSeat, takeSeat]);

  /* ------------------------- Sitting and standing ------------------------- */
  React.useEffect(() => {
    const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const go = (way: Pt[], to: Pose, done: () => void) => {
      if (quick) {
        Object.assign(me.current, to);
        done();
        return invalidate();
      }
      let long = 0;
      way.forEach((p, i) => (long += Math.hypot(p.x - (way[i - 1] ?? me.current).x, p.z - (way[i - 1] ?? me.current).z)));
      trip.current = { way: [...way], speed: Math.max(speed, long / LONGEST_WALK), from: null, to, t: 0, done };
      invalidate();
    };
    walker.wake = invalidate;
    walker.stand = () => {
      const s = seat.current;
      if (!s) return;
      const at = ground.floor.nearest(s.stand) ?? s.stand;
      const { yaw } = me.current;
      go([], { ...at, y: ground.eyes(at), yaw, pitch: 0 }, leaveSeat);
    };
    walker.sit = (pieceId) => {
      const from = seat.current;
      const all = sitPlaces(ground.room, ground.floor, eyeCm).filter((p) => (pieceId ? p.seat.pieceId === pieceId : true) && p.seat !== from?.seat);
      const to = seatToTake(all, me.current, me.current.yaw);
      if (!to) return;
      releaseAll();
      viewHeight.current = null;
      if (from) leaveSeat();
      const here = from ? from.stand : me.current;
      // only shuffling along the same sofa: no need to get up for that
      const way = from?.seat.pieceId === to.seat.pieceId ? [] : (ground.floor.path(here, to.stand) ?? []);
      go(way, seatedPose(to), () => takeSeat(to));
    };
    return () => {
      walker.wake = walker.stand = () => {};
      walker.sit = () => {};
    };
  }, [ground, eyeCm, speed, invalidate, leaveSeat, takeSeat]);

  /* ----------------------------- Hands on it ------------------------------ */
  React.useEffect(() => {
    const el = gl.domElement;
    let finger: number | null = null;
    let lastX = 0;
    let lastY = 0;
    const down = (e: PointerEvent) => {
      if (finger !== null) return;
      finger = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== finger) return;
      me.current.yaw += (e.clientX - lastX) * 0.004;
      me.current.pitch = THREE.MathUtils.clamp(me.current.pitch + (e.clientY - lastY) * 0.004, -1.35, 1.35);
      lastX = e.clientX;
      lastY = e.clientY;
      invalidate();
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== finger) return;
      finger = null;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    };
    const isTyping = () => {
      const a = document.activeElement;
      return a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || a?.getAttribute("role") === "slider" || a?.getAttribute("role") === "menuitem" || (a as HTMLElement | null)?.isContentEditable;
    };
    const kd = (e: KeyboardEvent) => {
      if (!KEYS[e.code] || isTyping() || e.ctrlKey || e.metaKey || e.altKey) return;
      press(KEYS[e.code]);
      if (e.code.startsWith("Arrow")) e.preventDefault();
    };
    const ku = (e: KeyboardEvent) => KEYS[e.code] && release(KEYS[e.code]);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    window.addEventListener("blur", releaseAll);
    el.style.cursor = "grab";
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("blur", releaseAll);
      releaseAll();
      el.style.cursor = "";
    };
  }, [gl, invalidate]);

  useFrame((_, delta) => {
    const m = me.current;
    const dt = Math.min(delta, 0.1);
    if (walker.held.size || walker.owed.size || trip.current) invalidate();
    const hurry = spend("fast", dt) > 0 ? 2 : 1;
    m.yaw += (spend("turnRight", dt) - spend("turnLeft", dt)) * TURNING;
    const f = spend("forward", dt) - spend("back", dt);
    const s = spend("right", dt) - spend("left", dt);
    // changed your mind on the way over
    if ((f || s) && trip.current?.way.length) trip.current = null;
    const t = trip.current;
    // walking off means getting up first
    if ((f || s) && seat.current && !t) walker.stand();
    else if (t) travel(m, t, dt);
    else if (f || s) {
      viewHeight.current = null;
      // yaw 0 looks north (-Z) and grows clockwise
      const [sin, cos] = [Math.sin(m.yaw), Math.cos(m.yaw)];
      const v = (speed * hurry) / Math.max(1, Math.hypot(f, s) / dt);
      Object.assign(m, step(ground.room, ground.floor, m, (sin * f + cos * s) * v, (-cos * f + sin * s) * v));
    }
    if (!seat.current && !t) {
      const y = viewHeight.current ?? ground.eyes(m);
      // up and down steps as smoothly as you walk
      const by = viewHeight.current === null && Math.abs(y - m.y) < 60 ? (y - m.y) * Math.min(1, dt * 9) : y - m.y;
      m.y = Math.abs(y - m.y - by) < 0.3 ? y : m.y + by;
      if (m.y !== y) invalidate();
    }
    camera.position.set((m.x - room.lengthCm / 2) / CM_PER_UNIT, m.y / CM_PER_UNIT, (m.z - room.widthCm / 2) / CM_PER_UNIT);
    camera.rotation.set(-m.pitch, -m.yaw, 0, "YXZ");
  });

  const travel = (m: Pose, t: Trip, dt: number) => {
    let left = t.speed * dt;
    // up from another seat first
    if (t.way.length) m.y += (ground.eyes(m) - m.y) * Math.min(1, dt * 6);
    while (t.way.length && left > 0) {
      const next = t.way[0];
      const d = Math.hypot(next.x - m.x, next.z - m.z);
      // look where you're going, unless it's only a step
      if (d > 40) m.yaw += turnBetween(m.yaw, headingTo(m, next)) * Math.min(1, dt * 6);
      if (d <= left) {
        Object.assign(m, next);
        t.way.shift();
      } else Object.assign(m, { x: m.x + ((next.x - m.x) * left) / d, z: m.z + ((next.z - m.z) * left) / d });
      left -= d;
    }
    if (t.way.length) return;
    t.from ??= { ...m };
    t.t = Math.min(1, t.t + dt / SITTING);
    const k = ease(t.t);
    const mix = (a: number, b: number) => a + (b - a) * k;
    Object.assign(m, { x: mix(t.from.x, t.to.x), y: mix(t.from.y, t.to.y), z: mix(t.from.z, t.to.z), yaw: t.from.yaw + turnBetween(t.from.yaw, t.to.yaw) * k, pitch: mix(t.from.pitch, t.to.pitch) });
    if (t.t < 1) return;
    trip.current = null;
    t.done();
  };
  return null;
}
