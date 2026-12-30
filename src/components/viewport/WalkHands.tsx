"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import type { Room } from "@/lib/types";
import { CM_PER_UNIT } from "@/lib/units";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { useWalkStore, walker } from "@/lib/store/walkStore";
import { airy, interactionOf, targetKey, targetNamed, type Target } from "@/lib/interactions";
import { doorsOf, isOpen, openingOf } from "@/lib/doorways";
import { wallFrame } from "@/lib/geometry/room";
import { setBreeze } from "@/lib/furniture/air";
import { drawn } from "./pickVisible";
import { meant, type EasyHit } from "./furniture/easyTap";
import { LAMP_SECONDS, easeLights } from "./motion";

/** Between two looks at what is pointed at (ms): it means testing a ray against the room. */
const LOOK_MS = 110;
const BREEZE = 0.22;

const NAMED = /^(furniture|feature|pane|dressing|blind)-/;
/** The name the scene gives the nearest thing this is part of. */
function nameOf(o: THREE.Object3D | null): string | null {
  for (; o; o = o.parent) if (NAMED.test(o.name)) return o.name;
  return null;
}

/** What the scene calls the object to draw a line round. */
export function sceneName(t: Target): string {
  if (t.on === "piece") return `furniture-${t.id}`;
  return `${t.part === "curtains" ? "dressing" : t.part === "blind" ? "blind" : t.part === "window" ? "pane" : "feature"}-${t.id}`;
}

/** Work something: the light it gives comes and goes with it instead of at once. */
export function work(act: () => void) {
  easeLights(LAMP_SECONDS);
  act();
  walker.wake();
}

/**
 * Hands on a walk: finds what is under the mouse, or in the middle of the view
 * by touch, and works it when it is tapped. What can be done with each thing is
 * in lib/interactions.ts.
 */
export function WalkHands({ room }: { room: Room }) {
  const get = useThree((s) => s.get);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const here = React.useRef(room);
  React.useLayoutEffect(() => void (here.current = room), [room]);
  const look = React.useRef<() => void>(() => {});

  React.useEffect(() => setBreeze(airy(room) ? BREEZE : 0), [room]);
  React.useEffect(() => () => setBreeze(0), []);
  React.useEffect(
    () =>
      useWalkStore.subscribe((s, was) => {
        if (s.aimed !== was.aimed || s.picked !== was.picked) invalidate();
      }),
    [invalidate],
  );
  // another room: nothing here is pointed at any more
  React.useEffect(() => {
    useWalkStore.setState({ aimed: null, picked: null });
    return () => useWalkStore.setState({ aimed: null, picked: null });
  }, [room.id]);

  React.useEffect(() => {
    const el = gl.domElement;
    const ray = new THREE.Raycaster();
    ray.params.Line.threshold = 0;
    ray.params.Points.threshold = 0;
    const at = new THREE.Vector2();
    /** Where the mouse is over the view; null when it isn't. */
    let mouse: { x: number; y: number } | null = null;
    const walk = useWalkStore.getState;
    if (window.matchMedia("(pointer: coarse)").matches) walk().setPointing("middle");

    const around = () => ({ room: here.current, rooms: useProjectStore.getState().rooms });

    /** What is at a point of the view, if anything can be done with it. */
    const find = (x: number, y: number): Target | null => {
      const { camera, scene } = get();
      const room = here.current;
      at.set(x, y);
      ray.setFromCamera(at, camera);
      const hits = (ray.intersectObjects(scene.children, true) as EasyHit[]).filter((h) => drawn(h.object));
      const does = (t: Target | null) => (t && interactionOf(around(), t) ? t : null);
      const nearest = hits.find((h) => h.near === undefined);
      // through a door that stands open there is nothing of this room to hit
      const way = openDoorAt(room, ray.ray, nearest?.distance ?? Infinity);
      if (way) return does({ on: "feature", id: way, part: "doorway" });
      const name = nearest && nameOf(nearest.object);
      if (nearest && name && !name.startsWith("furniture")) {
        const t = does(targetNamed(room, name));
        // a candle right beside the finger wins over the window behind it
        if (t && hits[0].near === undefined) return t;
      }
      const hit = meant(hits, (id) => !!does({ on: "piece", id }));
      if (hit) {
        const p = room.furniture.find((f) => f.id === hit.id);
        const t = p && does(targetNamed(room, `furniture-${p.id}`, hit.y === null ? undefined : hit.y * CM_PER_UNIT - p.elevationCm));
        if (t) return t;
      }
      return name ? does(targetNamed(room, name)) : null;
    };
    const pointAt = (e: { clientX: number; clientY: number }): [number, number] => {
      const b = el.getBoundingClientRect();
      return [((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2];
    };
    const aim = (t: Target | null) => {
      if (targetKey(t) !== targetKey(walk().aimed)) walk().setAimed(t);
      if (walk().pointing === "mouse") el.style.cursor = t ? "pointer" : "grab";
    };

    let timer: ReturnType<typeof setTimeout> | null = null;
    const lookNow = () => {
      timer = null;
      if (walker.busy) return aim(null);
      if (walk().pointing === "middle") return aim(find(0, 0));
      aim(mouse ? find(...pointAt({ clientX: mouse.x, clientY: mouse.y })) : null);
    };
    // at the end of a wait, so the last movement always counts
    look.current = () => void (timer ??= setTimeout(lookNow, LOOK_MS));

    const work1 = (t: Target): boolean => {
      const it = interactionOf(around(), t);
      const does = it?.abilities[0];
      if (!does) return false;
      const bare = useUIStore.getState().controlsHidden;
      // just the room on screen: no panel, so only what a tap does by itself
      if (bare && !does.act) return false;
      if (does.act) work(does.act);
      useUIStore.getState().select(null);
      walk().setPicked(bare ? null : t);
      look.current();
      return true;
    };
    walker.tap = (e) => {
      if (walker.dragged || walker.busy) return walker.busy;
      const locked = document.pointerLockElement === el;
      const t = find(...(locked ? ([0, 0] as [number, number]) : pointAt(e)));
      if (t) return work1(t);
      // a tap elsewhere puts the panel away, and that is all it does
      const open = !!walk().picked;
      walk().setPicked(null);
      return open || locked;
    };
    walker.use = () => {
      const t = walk().aimed;
      if (t && !walker.busy) work1(t);
    };

    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        mouse = null;
        if (walk().pointing !== "middle") walk().setPointing("middle");
        return;
      }
      mouse = { x: e.clientX, y: e.clientY };
      if (!walk().mouseLook && walk().pointing !== "mouse") walk().setPointing("mouse");
      if (!e.buttons) look.current();
    };
    const out = () => {
      mouse = null;
      if (walk().pointing === "mouse") aim(null);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return walk().setPicked(null);
      if (e.key !== "Enter" || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const a = document.activeElement;
      if (a && a !== document.body && a !== el) return;
      walker.use();
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerdown", move);
    el.addEventListener("pointerleave", out);
    window.addEventListener("keydown", key);
    look.current();
    return () => {
      if (timer) clearTimeout(timer);
      look.current = () => {};
      walker.tap = null;
      walker.use = () => {};
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerdown", move);
      el.removeEventListener("pointerleave", out);
      window.removeEventListener("keydown", key);
      el.style.cursor = "";
      document.body.style.cursor = "";
    };
  }, [gl, get]);

  // the view turned, or something in the room changed: look again
  const last = React.useRef({ view: new THREE.Matrix4(), room: room as Room | null });
  useFrame(({ camera }) => {
    const l = last.current;
    if (l.room === room && l.view.equals(camera.matrixWorld)) return;
    l.room = room;
    l.view.copy(camera.matrixWorld);
    look.current();
  });
  return null;
}

const inverse = new THREE.Matrix4();
const local = new THREE.Ray();
/** The open door a ray goes out through, before it meets anything nearer than `upTo` (m). */
function openDoorAt(room: Room, ray: THREE.Ray, upTo: number): string | null {
  // into plan centimetres
  inverse.makeScale(CM_PER_UNIT, CM_PER_UNIT, CM_PER_UNIT).setPosition(room.lengthCm / 2, 0, room.widthCm / 2);
  local.copy(ray).applyMatrix4(inverse);
  for (const f of doorsOf(room)) {
    if (!isOpen(f)) continue;
    const w = wallFrame(room, f.wall);
    const towards = local.direction.x * w.normalX + local.direction.z * w.normalZ;
    // only out of the room
    if (towards >= -1e-4) continue;
    const far = ((w.originX - local.origin.x) * w.normalX + (w.originZ - local.origin.z) * w.normalZ) / towards;
    if (far <= 0 || far / CM_PER_UNIT > upTo) continue;
    const p = { x: local.origin.x + local.direction.x * far, y: local.origin.y + local.direction.y * far, z: local.origin.z + local.direction.z * far };
    const u = (p.x - w.originX) * w.dirX + (p.z - w.originZ) * w.dirZ;
    const r = openingOf(f);
    if (u > r.x0 && u < r.x1 && p.y > r.y0 && p.y < r.y1) return f.id;
  }
  return null;
}
