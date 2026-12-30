"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import type { Room, SavedView } from "@/lib/types";
import { CM_PER_UNIT } from "@/lib/units";
import { useUIStore } from "@/lib/store/uiStore";
import { myChair, press, release, releaseAll, spend, useWalkStore, walker, type WalkMove } from "@/lib/store/walkStore";
import { buried, headingTo, pace, seatOfView, seatToTake, sitPlaces, startSpot, step, turnBetween, walkFloor, type SitPlace } from "@/lib/walk";
import type { Pt } from "@/lib/geometry/shape";
import { isCandle } from "@/lib/roomControls";
import { isOn } from "@/lib/furniture/switches";
import { stirAir } from "@/lib/furniture/air";
import { groundAt } from "@/lib/garden/ground";
import { touchShadows } from "./redraw";

const KEYS: Record<string, WalkMove> = {
  KeyW: "forward",
  ArrowUp: "forward",
  KeyS: "back",
  ArrowDown: "back",
  KeyA: "left",
  KeyD: "right",
  ArrowLeft: "left",
  ArrowRight: "right",
  KeyQ: "turnLeft",
  KeyE: "turnRight",
  KeyR: "lookUp",
  KeyF: "lookDown",
  PageUp: "lookUp",
  PageDown: "lookDown",
  ShiftLeft: "fast",
  ShiftRight: "fast",
};
/** How the head is turned by the arrows unless set otherwise, and how much the view follows a finger or the mouse then (radians a dot). */
const USUAL_TURN = 80;
const FOLLOW = 0.004;
/** Up and down is a shorter way than round. */
const TILTING = 0.7;
/** Seconds to get most of the way to walking pace, to a stop, into a turn, and to where a finger has turned the view. */
const SET_OFF = 0.13;
const PULL_UP = 0.09;
const TURN_IN = 0.1;
const CATCH_UP = 0.045;
const LEVEL = 0.12;
/** Slower than this is standing still: cm a second, radians a second. */
const STILL = 1.5;
const STEADY = 0.01;
const TILT = 1.35;
/** A finger that moves further than this is looking round, not tapping (px). */
const A_DRAG = 6;
/** Passing this close to a candle, its flame feels it (cm). */
const PASSING = 130;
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
  /** Null for only a step aside. */
  to: Pose | null;
  t: number;
  done: () => void;
}

/** Further than this isn't a step aside (cm). */
const STEP_ASIDE = 120;

const ease = (t: number) => t * t * (3 - 2 * t);

/**
 * Eye-level walkthrough. The arrows on screen, the arrow keys or WASD walk and
 * sidestep, Shift hurries; your head turns by itself with the other arrows, Q
 * and E, R and F, by dragging, or with the mouse. It starts on clear floor and
 * stays on it: furniture is walked round, or sat on.
 */
export function WalkControls({ room }: { room: Room }) {
  const { camera, gl, invalidate } = useThree();
  const eyeCm = Math.min(useUIStore((s) => s.settings.eyeHeightCm), room.ceilingHeightCm - 10);
  const speed = useUIStore((s) => s.settings.walkSpeedCmPerSec);
  const turnDeg = useUIStore((s) => s.settings.walkTurnDegPerSec);
  const frameRequest = useUIStore((s) => s.frameRequest);
  /** Where you are (plan cm) and where you look: yaw clockwise from north, pitch down. */
  const me = React.useRef<Pose>({ x: 0, y: 160, z: 0, yaw: 0, pitch: 0 });
  /** Eyes at this height instead of your own, until you move: a saved view taken from elsewhere. */
  const viewHeight = React.useRef<number | null>(null);
  const seat = React.useRef<SitPlace | null>(null);
  const trip = React.useRef<Trip | null>(null);

  /** How fast you are going (cm a second along the plan) and your head is turning (radians a second), and what a finger has still to turn it by. */
  const going = React.useRef({ x: 0, z: 0, yaw: 0, pitch: 0, toYaw: 0, toPitch: 0, level: false, resting: true });

  // where things stand; what they look like, and whether they are switched on, doesn't matter here
  const key = JSON.stringify([
    room.id, room.lengthCm, room.widthCm, room.shape,
    room.features.map((f) => ("dressing" in f ? { ...f, dressing: undefined } : f)),
    room.wells?.up.map((w) => w.parts),
    room.furniture.map((f) => [f.id, f.category, f.xCm, f.zCm, f.elevationCm, f.rotationDeg, f.widthCm, f.depthCm, f.heightCm, { ...f.params, on: undefined, tvOn: undefined, drawn: undefined, doorsOpen: undefined }]),
  ]);
  const ground = React.useMemo(() => {
    const areas = room.furniture.filter((f) => f.category === "gardenArea");
    // in a garden your eyes go up and down with the ground you are on
    return { room, floor: walkFloor(room), eyes: (q: Pt) => eyeCm + (areas.length ? groundAt(q.x, q.z, areas) : 0) };
  }, [key, eyeCm]); // eslint-disable-line react-hooks/exhaustive-deps

  const candles = React.useRef<Pt[]>([]);
  React.useEffect(() => void (candles.current = room.furniture.filter((f) => isCandle(f) && isOn(f)).map((f) => ({ x: f.xCm, z: f.zCm }))), [room.furniture]);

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
    Object.assign(going.current, { x: 0, z: 0, yaw: 0, pitch: 0, toYaw: 0, toPitch: 0, level: false });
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
    if (!seat.current && !ground.floor.free(me.current)) {
      const to = ground.floor.nearest(me.current);
      const far = to ? Math.hypot(to.x - me.current.x, to.z - me.current.z) : 0;
      // a door opening towards you: step back out of its way
      if (to && far < STEP_ASIDE) trip.current = { way: [to], speed: Math.max(60, far / 0.5), from: null, to: null, t: 0, done: () => {} };
      else Object.assign(me.current, to ?? {});
    }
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
    walker.level = () => {
      going.current.level = true;
      invalidate();
    };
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
      walker.wake = walker.stand = walker.level = () => {};
      walker.sit = () => {};
    };
  }, [ground, eyeCm, speed, invalidate, leaveSeat, takeSeat]);

  /* ----------------------------- Hands on it ------------------------------ */
  React.useEffect(() => {
    const el = gl.domElement;
    let finger: number | null = null;
    let from = { x: 0, y: 0 };
    let last = { x: 0, y: 0 };
    const follow = (dx: number, dy: number) => {
      const by = (FOLLOW * useUIStore.getState().settings.walkTurnDegPerSec) / USUAL_TURN;
      going.current.toYaw += dx * by;
      going.current.toPitch += dy * by;
      going.current.level = false;
      invalidate();
    };
    const down = (e: PointerEvent) => {
      if (finger !== null || document.pointerLockElement === el) return;
      walker.dragged = false;
      finger = e.pointerId;
      last = from = { x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== finger) return;
      // a tap with a finger is never quite still: only then does the view start to follow
      if (!walker.dragged) {
        if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < A_DRAG) return;
        walker.dragged = true;
      }
      follow(e.clientX - last.x, e.clientY - last.y);
      last = { x: e.clientX, y: e.clientY };
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== finger) return;
      finger = null;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    };
    // the mouse turning your head with nothing held down, until Esc
    const MOST = 180;
    const byMouse = (e: MouseEvent) => {
      if (document.pointerLockElement !== el) return;
      // some browsers send one huge jump now and then
      if (Math.abs(e.movementX) < MOST && Math.abs(e.movementY) < MOST) follow(e.movementX * 0.6, e.movementY * 0.6);
    };
    const locked = () => {
      const on = document.pointerLockElement === el;
      walker.dragged = false;
      useWalkStore.getState().setMouseLook(on);
      useWalkStore.getState().setPointing(on ? "middle" : "mouse");
      invalidate();
    };
    walker.lookByMouse = (on) => {
      if (!on) return document.exitPointerLock?.();
      // refused for a moment after Esc: the button can be pressed again
      void Promise.resolve(el.requestPointerLock?.()).catch(() => {});
    };
    const isTyping = (code: string) => {
      const a = document.activeElement;
      return a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || (a?.getAttribute("role") === "slider" && /^(Arrow|Page)/.test(code)) || a?.getAttribute("role") === "menuitem" || (a as HTMLElement | null)?.isContentEditable;
    };
    const kd = (e: KeyboardEvent) => {
      if (isTyping(e.code) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === "KeyM" && !e.repeat) return walker.lookByMouse(document.pointerLockElement !== el);
      if (!KEYS[e.code]) return;
      press(KEYS[e.code]);
      if (e.code.startsWith("Arrow")) e.preventDefault();
    };
    const ku = (e: KeyboardEvent) => KEYS[e.code] && release(KEYS[e.code]);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    document.addEventListener("mousemove", byMouse);
    document.addEventListener("pointerlockchange", locked);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    window.addEventListener("blur", releaseAll);
    el.style.cursor = "grab";
    // a finger turns your head; without this a phone takes the movement for scrolling or going back a page
    const touching = el.style.touchAction;
    el.style.touchAction = "none";
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      document.removeEventListener("mousemove", byMouse);
      document.removeEventListener("pointerlockchange", locked);
      if (document.pointerLockElement === el) document.exitPointerLock();
      useWalkStore.getState().setMouseLook(false);
      walker.lookByMouse = () => {};
      walker.dragged = false;
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("blur", releaseAll);
      releaseAll();
      el.style.touchAction = touching;
      el.style.cursor = "";
    };
  }, [gl, invalidate]);

  useFrame((_, delta) => {
    const m = me.current;
    const g = going.current;
    // the view rests between movements: the time since the last picture isn't time spent walking
    const dt = g.resting ? Math.min(delta, 1 / 60) : Math.min(delta, 0.25);
    const hurry = spend("fast", dt) > 0 ? 2 : 1;

    // your head turns on its own, whether you walk or not
    const turning = THREE.MathUtils.degToRad(turnDeg);
    const yaw = pace(g.yaw, ((spend("turnRight", dt) - spend("turnLeft", dt)) / dt) * turning, dt, TURN_IN);
    const tilt = pace(g.pitch, ((spend("lookDown", dt) - spend("lookUp", dt)) / dt) * turning * TILTING, dt, TURN_IN);
    const caught = 1 - Math.exp(-dt / CATCH_UP);
    m.yaw += yaw.moved + g.toYaw * caught;
    let pitch = m.pitch + tilt.moved + g.toPitch * caught;
    if (tilt.speed || g.toPitch) g.level &&= Math.abs(tilt.speed) < STEADY && !g.toPitch;
    if (g.level) pitch *= Math.exp(-dt / LEVEL);
    if (Math.abs(pitch) < 0.002) g.level = false;
    m.pitch = THREE.MathUtils.clamp(pitch, -TILT, TILT);
    g.yaw = Math.abs(yaw.speed) < STEADY ? 0 : yaw.speed;
    g.pitch = Math.abs(tilt.speed) < STEADY || m.pitch !== pitch ? 0 : tilt.speed;
    g.toYaw = Math.abs(g.toYaw) < 1e-4 ? 0 : g.toYaw * (1 - caught);
    g.toPitch = Math.abs(g.toPitch) < 1e-4 ? 0 : g.toPitch * (1 - caught);

    const f = (spend("forward", dt) - spend("back", dt)) / dt;
    const s = (spend("right", dt) - spend("left", dt)) / dt;
    // changed your mind on the way over
    if ((f || s) && trip.current?.way.length && trip.current.to) trip.current = null;
    const t = trip.current;
    // walking off means getting up first
    if ((f || s) && seat.current && !t) walker.stand();
    else if (t) travel(m, t, dt);
    else if (!seat.current) {
      // yaw 0 looks north (-Z) and grows clockwise
      const [sin, cos] = [Math.sin(m.yaw), Math.cos(m.yaw)];
      const v = (speed * hurry) / Math.max(1, Math.hypot(f, s));
      const settle = f || s ? SET_OFF : PULL_UP;
      const x = pace(g.x, (sin * f + cos * s) * v, dt, settle);
      const z = pace(g.z, (-cos * f + sin * s) * v, dt, settle);
      if (f || s) viewHeight.current = null;
      const was = { x: m.x, z: m.z };
      if (Math.hypot(x.moved, z.moved) > 0.01) Object.assign(m, step(ground.room, ground.floor, m, x.moved, z.moved));
      const stopped = !f && !s && Math.hypot(x.speed, z.speed) < STILL;
      // up against something: no speed left over to slide off with
      const share = Math.min(1, Math.hypot(m.x - was.x, m.z - was.z) / Math.max(0.01, Math.hypot(x.moved, z.moved)));
      Object.assign(g, stopped ? { x: 0, z: 0 } : { x: x.speed * share, z: z.speed * share });
      if (Math.hypot(g.x, g.z) > 40 && candles.current.some((c) => Math.hypot(c.x - m.x, c.z - m.z) < PASSING)) stirAir(0.55);
    }
    if (trip.current || seat.current) g.x = g.z = 0;
    walker.busy = !!trip.current?.to;
    g.resting = !walker.held.size && !walker.owed.size && !trip.current && !g.level && !g.x && !g.z && !g.yaw && !g.pitch && !g.toYaw && !g.toPitch;
    if (!seat.current && !trip.current?.to) {
      const y = viewHeight.current ?? ground.eyes(m);
      // up and down steps as smoothly as you walk
      const by = viewHeight.current === null && Math.abs(y - m.y) < 60 ? (y - m.y) * Math.min(1, dt * 9) : y - m.y;
      m.y = Math.abs(y - m.y - by) < 0.3 ? y : m.y + by;
      if (m.y !== y) g.resting = false;
    }
    if (!g.resting) invalidate();
    camera.position.set((m.x - room.lengthCm / 2) / CM_PER_UNIT, m.y / CM_PER_UNIT, (m.z - room.widthCm / 2) / CM_PER_UNIT);
    camera.rotation.set(-m.pitch, -m.yaw, 0, "YXZ");
    // like the other controls, before anything is drawn from there (see SteadyEye)
  }, -1);

  const travel = (m: Pose, t: Trip, dt: number) => {
    let left = t.speed * dt;
    // up from another seat first
    if (t.way.length && t.to) m.y += (ground.eyes(m) - m.y) * Math.min(1, dt * 6);
    while (t.way.length && left > 0) {
      const next = t.way[0];
      const d = Math.hypot(next.x - m.x, next.z - m.z);
      // look where you're going, unless it's only a step
      if (d > 40 && t.to) m.yaw += turnBetween(m.yaw, headingTo(m, next)) * Math.min(1, dt * 6);
      if (d <= left) {
        Object.assign(m, next);
        t.way.shift();
      } else Object.assign(m, { x: m.x + ((next.x - m.x) * left) / d, z: m.z + ((next.z - m.z) * left) / d });
      left -= d;
    }
    if (t.way.length) return;
    if (!t.to) return void (trip.current = null);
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
