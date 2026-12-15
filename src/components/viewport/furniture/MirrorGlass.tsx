"use client";

import * as React from "react";
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { useFrame, useThree } from "@react-three/fiber";
import { useUIStore } from "@/lib/store/uiStore";
import { kelvinToHex } from "@/lib/lighting";
import { useSceneLighting } from "../lightingContext";
import { withCutawayShown } from "../cutaway";
import { useViewProgress } from "../progress";

const plain = new THREE.MeshStandardMaterial({ color: "#dfe5e6", roughness: 0.03, metalness: 1 });

/**
 * Mirror glass facing +Z, w × h cm, centred at the origin. With reflections on
 * it is a true planar mirror (the room is drawn again from the mirror's side,
 * including walls that are cut away or hidden from the camera), otherwise a
 * shiny metal stand-in. Either way it throws some of the room's light back
 * out, as a soft panel of light. Round and oval mirrors pass `round`.
 */
export function MirrorGlass({ w, h, round = false }: { w: number; h: number; round?: boolean }) {
  const on = useUIStore((s) => s.settings.mirrorReflections);
  const dpr = useThree((s) => s.viewport.dpr);
  const reflector = React.useMemo(() => {
    if (!on) return null;
    const geo = round ? new THREE.CircleGeometry(0.5, 48) : new THREE.PlaneGeometry(1, 1);
    // texture sized to the mirror, capped so phones stay smooth
    const base = Math.min(1024, Math.max(256, Math.round(Math.max(w, h) * 4 * Math.min(dpr, 1.5))));
    const ratio = w / h;
    const r = new Reflector(geo, {
      // The shader overlay-blends this tint, where 0.5 (linear) leaves the
      // reflection exactly as bright as the room: just under that, because good
      // mirror glass gives back about 92% of the light, with a faint cool cast.
      color: new THREE.Color().setRGB(0.462, 0.47, 0.472, THREE.LinearSRGBColorSpace),
      textureWidth: ratio >= 1 ? base : Math.round(base * ratio),
      textureHeight: ratio >= 1 ? Math.round(base / ratio) : base,
      clipBias: 0.003,
      multisample: 0,
    });
    r.scale.set(w, h, 1);
    // Draw the reflection with cut-away walls (and what hangs on them) put back,
    // so a mirror shows the opposite wall even when the camera can't.
    const draw = r.onBeforeRender.bind(r);
    r.onBeforeRender = (...args: Parameters<THREE.Object3D["onBeforeRender"]>) => {
      withCutawayShown(() => draw(...args));
      r.userData.drawn = true;
    };
    return r;
  }, [on, w, h, round, dpr]);

  // the corner badge counts mirrors until each has drawn its first reflection
  const frames = React.useRef(0);
  const counted = React.useRef(false);
  React.useEffect(() => {
    if (!reflector) return;
    const p = useViewProgress.getState();
    p.mirrorAdded();
    counted.current = true;
    frames.current = 0;
    return () => {
      if (counted.current) useViewProgress.getState().mirrorRemoved(false);
      counted.current = false;
      reflector.geometry.dispose();
      reflector.dispose();
    };
  }, [reflector]);
  useFrame(() => {
    if (!reflector || !counted.current) return;
    frames.current += 1;
    // off-screen or facing away, a mirror draws nothing: stop waiting for it
    if (reflector.userData.drawn || frames.current > 3) {
      counted.current = false;
      useViewProgress.getState().mirrorDrawn();
    }
  });

  return (
    <>
      {reflector ? (
        <primitive object={reflector} />
      ) : (
        <mesh scale={[w, h, 1]} material={plain}>
          {round ? <circleGeometry args={[0.5, 48]} /> : <planeGeometry args={[1, 1]} />}
        </mesh>
      )}
      <MirrorBounce w={w} h={h} round={round} />
    </>
  );
}

/**
 * The light a mirror sends back into the room: a soft panel of light the size
 * of the glass, as bright as the room it faces (daylight, lamps and bounce
 * light), coloured like the light falling on it.
 */
function MirrorBounce({ w, h, round }: { w: number; h: number; round: boolean }) {
  const L = useSceneLighting().room;
  const area = (w * h) / 10000;
  if (area < 0.02) return null;
  const day = Math.min(1, L.daylight);
  const lamps = Math.min(1.2, L.fixtures) * (L.overhead ? 1 : 0.6);
  // in scene units an area light of ~7.7 is a lit TV (220 nits); a well-lit room's walls are a fraction of that
  const intensity = 0.9 * (2.4 * day + 1.1 * lamps + 0.5 * L.ambient);
  if (intensity < 0.05) return null;
  const color = new THREE.Color(kelvinToHex(day >= lamps * 0.5 ? Math.max(L.sunKelvin, 5000) : 2900));
  const s = round ? 0.82 : 1;
  // area lights shine towards -Z, so turn it round to face the room
  return <rectAreaLight position={[0, 0, 0.6]} rotation={[0, Math.PI, 0]} width={(w * s) / 100} height={(h * s) / 100} intensity={intensity} color={color} />;
}
