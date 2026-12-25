"use client";

import * as React from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import type { FurniturePlacement } from "@/lib/types";
import { carDef } from "@/lib/furniture/cars";
import { drawFrames, touchShadows } from "../redraw";
import { carNow, loadCar, type CarMat, type CarShape } from "./carShape";

let shared: Record<Exclude<CarMat, "paint" | "alloy">, THREE.Material> | null = null;
/** Materials every car shares. Nothing here lights the room or mirrors it, so a car costs a phone no more than any other piece. */
function sharedMats() {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  return (shared ??= {
    glass: std({ roughness: 0.05, metalness: 0.1, transparent: true, depthWrite: false, envMapIntensity: 1.3 }),
    // part metal: it picks up the surroundings where it can, and never turns black where there is nothing to reflect
    metal: std({ roughness: 0.18, metalness: 0.75 }),
    shiny: std({ roughness: 0.12, metalness: 0 }),
    dull: std({ roughness: 0.8, metalness: 0 }),
  });
}

function useCar(file: string): CarShape | null | "failed" {
  const [, again] = React.useReducer((n: number) => n + 1, 0);
  const [failed, setFailed] = React.useState<string | null>(null);
  const get = useThree((s) => s.get);
  React.useEffect(() => {
    if (carNow(file)) return;
    let gone = false;
    loadCar(file).then(
      () => {
        if (gone) return;
        again();
        touchShadows();
        drawFrames(get(), 6);
      },
      () => !gone && setFailed(file),
    );
    return () => void (gone = true);
  }, [file, get]);
  return carNow(file) ?? (failed === file ? "failed" : null);
}

const CASTS: ReadonlySet<CarMat> = new Set<CarMat>(["paint", "alloy", "dull"]);
const noRay = () => null;

/** A car, stretched to the size of its piece. Its paint and wheels take the piece's two colours. */
export function CarModel({ p }: { p: FurniturePlacement }) {
  const def = carDef(p);
  const shape = useCar(def.file);
  const mats = React.useMemo(
    () => ({
      paint: new THREE.MeshPhysicalMaterial({ roughness: 0.38, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04 }),
      alloy: new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.65 }),
    }),
    [],
  );
  React.useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  React.useLayoutEffect(() => {
    mats.paint.color.set(p.color);
    mats.alloy.color.set(p.accentColor);
  }, [mats, p.color, p.accentColor]);

  const { widthCm: w, depthCm: d, heightCm: h } = p;
  const [w0, d0, h0] = def.size;
  const body = (w * def.bodyCm) / w0;
  const all = { ...sharedMats(), ...mats };
  return (
    <>
      {shape && shape !== "failed" && (
        <group scale={[w / w0, h / h0, d / d0]}>
          {(Object.entries(shape) as Array<[CarMat, THREE.BufferGeometry]>).map(([mat, geometry]) => (
            <mesh key={mat} geometry={geometry} material={all[mat]} castShadow={CASTS.has(mat)} receiveShadow={mat !== "glass"} raycast={noRay} renderOrder={mat === "glass" ? 1 : 0} dispose={null} />
          ))}
        </group>
      )}
      {/* what the pointer finds, and what shows if the car can't be fetched: testing every panel of it would be slow */}
      {[
        { size: [body, h * 0.55, d] as const, at: [0, h * 0.42, 0] as const },
        { size: [body * 0.8, h * 0.3, d * 0.5] as const, at: [0, h * 0.85, -d * 0.04] as const },
      ].map(({ size, at }, i) => (
        <mesh key={i} position={[...at]} castShadow={shape === "failed"}>
          <boxGeometry args={[...size]} />
          {shape === "failed" ? <meshStandardMaterial color={p.color} roughness={0.5} /> : <meshBasicMaterial visible={false} />}
        </mesh>
      ))}
    </>
  );
}
