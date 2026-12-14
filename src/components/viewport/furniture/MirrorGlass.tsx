"use client";

import * as React from "react";
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { useThree } from "@react-three/fiber";
import { useUIStore } from "@/lib/store/uiStore";

const plain = new THREE.MeshStandardMaterial({ color: "#dfe5e6", roughness: 0.03, metalness: 1 });

/**
 * Mirror glass facing +Z, w × h cm, centred at the origin. With reflections on
 * it is a true planar mirror (the room is drawn again from the mirror's side),
 * otherwise a shiny metal stand-in. Round and oval mirrors pass `round`.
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
      color: 0xd5d9d9,
      textureWidth: ratio >= 1 ? base : Math.round(base * ratio),
      textureHeight: ratio >= 1 ? Math.round(base / ratio) : base,
      clipBias: 0.003,
      multisample: 0,
    });
    r.scale.set(w, h, 1);
    return r;
  }, [on, w, h, round, dpr]);
  React.useEffect(
    () => () => {
      if (!reflector) return;
      reflector.geometry.dispose();
      reflector.dispose();
    },
    [reflector],
  );
  if (reflector) return <primitive object={reflector} />;
  return (
    <mesh scale={[w, h, 1]} material={plain}>
      {round ? <circleGeometry args={[0.5, 48]} /> : <planeGeometry args={[1, 1]} />}
    </mesh>
  );
}
