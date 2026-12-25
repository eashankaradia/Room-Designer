"use client";

import * as React from "react";
import * as THREE from "three";
import type { FurniturePlacement } from "@/lib/types";
import { isDrawnExact, type DressingDecor } from "@/lib/furniture/dressing";
import { hasThings } from "@/lib/furniture/storage";
import { buildAccessory } from "./buildAccessory";
import { buildDressing } from "./buildDressing";
import type { DressMat } from "./shapes";
import { Contents } from "../storage/Contents";

/** The piece's own materials, made from its colours and finishes. */
export interface DressingMats {
  main: THREE.Material;
  accent: THREE.Material;
  metal: THREE.Material;
  fabric: THREE.Material;
  white: THREE.Material;
}

const OWN: ReadonlySet<string> = new Set<keyof DressingMats>(["main", "accent", "metal", "fabric", "white"]);
type Shared = Exclude<DressMat, keyof DressingMats>;
let shared: Record<Shared, THREE.Material> | null = null;

/**
 * Materials every dressing room piece shares. No lamps and no true mirrors
 * here: each of those costs a phone a redraw or a rebuild of the whole room
 * (see viewport/redraw.tsx), so mirrors are polished metal and bulbs only glow.
 */
export function sharedMats() {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  return (shared ??= {
    cloth: std({ roughness: 0.95 }),
    leather: std({ roughness: 0.42 }),
    shiny: std({ roughness: 0.25, metalness: 0.7 }),
    glass: std({ roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false }),
    // part metal, part pale: it picks up the room where it can, and never turns black where there is nothing to reflect
    mirror: new THREE.MeshStandardMaterial({ color: "#cbd8dc", roughness: 0.1, metalness: 0.5 }),
    glow: new THREE.MeshStandardMaterial({ color: "#fffaf0", roughness: 0.3, emissive: "#ffdfae", emissiveIntensity: 0.9 }),
    ember: std({ roughness: 0.6, emissive: "#ff6a14", emissiveIntensity: 0.8 }),
  });
}

export type Built = ReturnType<typeof buildDressing>;

/** Stretch what was built so it fills exactly the size it was given. */
export function fill(parts: Built, w: number, d: number, h: number): Built {
  const box = new THREE.Box3();
  for (const { geometry } of parts) {
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox!);
  }
  const size = box.getSize(new THREE.Vector3());
  const mid = box.getCenter(new THREE.Vector3());
  const m = new THREE.Matrix4().makeScale(w / size.x, h / size.y, d / size.z).multiply(new THREE.Matrix4().makeTranslation(-mid.x, -box.min.y, -mid.z));
  for (const { geometry } of parts) geometry.applyMatrix4(m);
  return parts;
}

/** Rows of this piece's shelves that things in the room stand on (see takenRows): it draws no clothes or shoes there. */
export const TakenRows = React.createContext("");

export function DressingModel({ p, m, accessory }: { p: FurniturePlacement; m: DressingMats; accessory?: DressingDecor }) {
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  const { dressing } = p.params;
  // once the person says what goes in it, the ready-made clothes and shoes make way
  const filled = hasThings(p) ? false : p.params.filled;
  const { category } = p;
  const taken = React.useContext(TakenRows);
  const parts = React.useMemo(() => {
    if (accessory) return fill(buildAccessory(accessory, { w, d, h }), w, d, h);
    const piece = { category, params: { dressing, filled }, widthCm: w, depthCm: d, heightCm: h };
    const built = buildDressing(piece, new Set(taken ? taken.split(",").map(Number) : []));
    return isDrawnExact(piece) ? built : fill(built, w, d, h);
  }, [accessory, category, dressing, filled, taken, w, d, h]);
  return (
    <group>
      <Parts parts={parts} m={m} />
      {!accessory && <Contents p={p} />}
    </group>
  );
}

/** What a recipe built, in the piece's own materials and the shared ones. */
export function Parts({ parts, m }: { parts: Built; m: DressingMats }) {
  React.useEffect(() => () => parts.forEach((q) => q.geometry.dispose()), [parts]);
  const common = sharedMats();
  return (
    <group>
      {parts.map((q) => (
        <mesh key={q.mat} geometry={q.geometry} material={OWN.has(q.mat) ? m[q.mat as keyof DressingMats] : common[q.mat as Shared]} castShadow={q.shadow} receiveShadow={q.mat !== "mirror" && q.mat !== "glow"} />
      ))}
    </group>
  );
}
