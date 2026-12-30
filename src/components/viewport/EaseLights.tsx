"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { OUTDOOR_GROUND } from "./lightingContext";
import { touchShadows } from "./redraw";
import { easingLights, easingSeconds, pictureHeld, stepFades } from "./motion";
import { useUIStore } from "@/lib/store/uiStore";

const SECONDS = 2.2;

/** Something that is a few numbers: a light's strength, colour and place, or how bright the picture is. */
interface Eased {
  shown: number[];
  from: number[];
  to: number[];
  at: number;
  put: (v: number[]) => void;
}

/**
 * From one hour to the next, light changes over a couple of seconds: lamps
 * come up, the sun goes round and the sky darkens. Whatever sets the lights
 * sets them outright; this notices, and takes them there gradually. Only
 * brightness, colour and place move, so no shader is ever built for it.
 * Outside the playing day it does so only when curtains, doors or the time of
 * day are changing the light (see motion.ts); anything else shows at once.
 * `inside`: for a scene of its own, seen through a doorway.
 */
export function EaseLights({ inside = false }: { inside?: boolean }) {
  const known = React.useRef(new Map<object, Eased>());
  React.useEffect(() => {
    const all = known.current;
    // the day stopped half way through a change: leave everything as it was meant to be
    return () => {
      for (const e of all.values()) if (e.at < 1) e.put(e.to);
      all.clear();
    };
  }, []);
  useFrame(({ scene, gl, invalidate }, seconds) => {
    const all = known.current;
    const seen = new Set<object>();
    const live = useUIStore.getState().live;
    const gradual = live || easingLights();
    const step = pictureHeld() ? 0 : Math.min(seconds, 0.1) / (live ? SECONDS : easingSeconds());
    let moving = !inside && !pictureHeld() && stepFades(Math.min(seconds, 0.1));
    let sun = false;
    const ease = (key: object, now: number[], put: (v: number[]) => void, shadows = false) => {
      seen.add(key);
      let e = all.get(key);
      if (!e) return void all.set(key, { shown: now, from: now, to: now, at: 1, put });
      e.put = put;
      const changed = now.some((v, i) => Math.abs(v - e!.shown[i]) > 1e-6);
      if (changed && !gradual) return void Object.assign(e, { shown: now, from: now, to: now, at: 1 });
      if (changed) e = Object.assign(e, { from: e.shown, to: now, at: 0 });
      if (e.at >= 1) return;
      e.at = Math.min(1, e.at + step);
      const k = e.at * e.at * (3 - 2 * e.at);
      const { from, to } = e;
      e.shown = e.at === 1 ? to : from.map((v, i) => v + (to[i] - v) * k);
      put(e.shown);
      moving = true;
      sun ||= shadows;
    };
    if (!inside) ease(gl, [gl.toneMappingExposure], ([x]) => void (gl.toneMappingExposure = x));
    ease(known, [scene.environmentIntensity], ([x]) => void (scene.environmentIntensity = x));
    const sky = scene.background;
    if (sky instanceof THREE.Color) ease(scene, sky.toArray(), (v) => void (scene.background instanceof THREE.Color && scene.background.fromArray(v)));
    scene.traverse((o) => {
      if (o.name === OUTDOOR_GROUND) {
        const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial;
        ease(o, m.color.toArray(), (v) => void m.color.fromArray(v));
        return;
      }
      const l = o as THREE.Light;
      if (!l.isLight || l.userData.noEase) return;
      const far = l as THREE.DirectionalLight;
      if (far.isDirectionalLight)
        ease(l, [l.intensity, ...l.color.toArray(), ...l.position.toArray()], (v) => {
          l.intensity = v[0];
          l.color.setRGB(v[1], v[2], v[3]);
          l.position.set(v[4], v[5], v[6]);
        }, true);
      else
        ease(l, [l.intensity, ...l.color.toArray()], (v) => {
          l.intensity = v[0];
          l.color.setRGB(v[1], v[2], v[3]);
        });
    });
    for (const k of all.keys()) if (!seen.has(k)) all.delete(k);
    if (sun) touchShadows();
    if (moving) invalidate();
  }, -1.5);
  return null;
}
