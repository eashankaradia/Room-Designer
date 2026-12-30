"use client";

import * as React from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import type { FurniturePlacement } from "@/lib/types";
import { carDef } from "@/lib/furniture/cars";
import { drawFrames, touchShadows } from "../redraw";
import { carNow, loadCar, type CarMat, type LoadedCar } from "./carShape";

/**
 * Clear things fade with how see-through they are, and their shine with them,
 * which leaves a windscreen looking like smoke. Glass is clear and still
 * reflects all it should, so the shine is put back at full strength.
 */
function keepsShine<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      /* glsl */ `
      {
        #ifdef TONE_MAPPING
          float seen = toneMappingExposure;
        #else
          float seen = 1.0;
        #endif
        float a = diffuseColor.a;
        float b = a + (1.0 - a) * clamp(dot(totalSpecular, vec3(0.21, 0.72, 0.07)) * seen, 0.0, 1.0);
        outgoingLight = (totalDiffuse * a + totalSpecular) / max(b, 0.001);
        diffuseColor.a = b;
      }
      #include <opaque_fragment>`,
    );
  };
  m.customProgramCacheKey = () => "car-glass";
  return m;
}

type SharedMat = Exclude<CarMat, "paint" | "alloy">;
let shared: (Record<SharedMat, THREE.Material> & { ground: THREE.Material }) | null = null;
/** Materials every car shares. Nothing here lights the room or mirrors it, so a car costs a phone no more than any other piece. */
function sharedMats() {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  return (shared ??= {
    glass: keepsShine(std({ roughness: 0.03, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 1.4 })),
    // part metal: it picks up the surroundings where it can, and never turns black where there is nothing to reflect
    metal: std({ roughness: 0.14, metalness: 0.88 }),
    shiny: std({ roughness: 0.08, metalness: 0 }),
    dull: std({ roughness: 0.78, metalness: 0 }),
    // a shader of its own, which photos leave out: there the light makes this shade by itself
    ground: new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
      vertexShader: "attribute float dark; varying float vDark; void main() { vDark = dark; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying float vDark; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 0.85 * smoothstep(0.02, 1.0, vDark)); }",
    }),
  });
}

function useCar(file: string): LoadedCar | null | "failed" {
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
  const car = useCar(def.file);
  const mats = React.useMemo(
    () => ({
      paint: new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.03, userData: { foldShade: true } }),
      alloy: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0.92, userData: { foldShade: true } }),
    }),
    [],
  );
  React.useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  React.useLayoutEffect(() => {
    mats.paint.color.set(p.color);
    // white and near-black are solid paints; the others have metal flakes under the lacquer
    const { r, g, b } = mats.paint.color;
    const lightness = r * 0.21 + g * 0.72 + b * 0.07;
    const metallic = lightness < 0.7 && lightness > 0.012;
    // flakes send light back brighter than the shade on a colour chart
    if (metallic) mats.paint.color.multiplyScalar(0.72);
    mats.paint.metalness = metallic ? 0.85 : 0;
    mats.paint.roughness = metallic ? 0.36 : 0.5;
    mats.alloy.color.set(p.accentColor).multiplyScalar(0.72);
  }, [mats, p.color, p.accentColor]);

  const { widthCm: w, depthCm: d, heightCm: h } = p;
  const [w0, d0, h0] = def.size;
  const body = (w * def.bodyCm) / w0;
  const { ground, ...rest } = sharedMats();
  const all = { ...rest, ...mats };
  return (
    <>
      {car && car !== "failed" && (
        <group scale={[w / w0, h / h0, d / d0]}>
          {(Object.entries(car.shape) as Array<[CarMat, THREE.BufferGeometry]>).map(([mat, geometry]) => (
            <mesh key={mat} geometry={geometry} material={all[mat]} castShadow={CASTS.has(mat)} receiveShadow={mat !== "glass"} raycast={noRay} renderOrder={mat === "glass" ? 1 : 0} dispose={null} />
          ))}
          <mesh geometry={car.ground} material={ground} raycast={noRay} dispose={null} />
        </group>
      )}
      {/* what the pointer finds, and what shows if the car can't be fetched: testing every panel of it would be slow */}
      {[
        { size: [body, h * 0.55, d] as const, at: [0, h * 0.42, 0] as const },
        { size: [body * 0.8, h * 0.3, d * 0.5] as const, at: [0, h * 0.85, -d * 0.04] as const },
      ].map(({ size, at }, i) => (
        <mesh key={i} position={[...at]} castShadow={car === "failed"}>
          <boxGeometry args={[...size]} />
          {car === "failed" ? <meshStandardMaterial color={p.color} roughness={0.5} /> : <meshBasicMaterial visible={false} />}
        </mesh>
      ))}
    </>
  );
}
