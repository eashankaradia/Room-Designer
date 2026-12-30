"use client";

import * as THREE from "three";
import type { DoorHandle, DoorStyle } from "@/lib/types";
import type { HandleSpot, UnitCell } from "@/lib/furniture/units";
import { DOOR_T, seesThrough } from "@/lib/furniture/wardrobe";
import { surfaceMaterial } from "../surfaceMaterials";
import { Handle, Leaf, type Extras, type WardrobeMats } from "./WardrobeModel";

let shared: Extras | null = null;
/** Glass, cane and shadow, shared by every front in the house rather than made for each. */
const extras = () =>
  (shared ??= {
    glass: new THREE.MeshStandardMaterial({ color: "#c9d3d4", roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.32, depthWrite: false }),
    cane: surfaceMaterial("#dcc296", "rattan", { roughness: 0.7 }),
    shadow: new THREE.MeshStandardMaterial({ color: "#2a2826", roughness: 0.9 }),
    clothes: [],
  });

/** A drawer can't be see-through or a mirror: beside doors that are, it is plain. */
export const frontStyle = (style: DoorStyle | undefined, c: Pick<UnitCell, "kind">): DoorStyle => (style === "mirror" || (seesThrough(style) && c.kind !== "door") ? "flat" : (style ?? "flat"));

/** One door or drawer face in any of the wardrobe's door styles, with its handle, its back at z = 0. */
export function StyledFront({ c, gap, style, handle, at, m }: { c: UnitCell; gap: number; style: DoorStyle; handle: DoorHandle; at: HandleSpot; m: WardrobeMats }) {
  const x = extras();
  const w = c.x1 - c.x0 - 2 * gap;
  const h = c.y1 - c.y0 - 2 * gap;
  const across = at !== "left" && at !== "right";
  const edge = handle === "edge";
  const cx = (c.x0 + c.x1) / 2;
  // an edge pull sits right on the edge; it is drawn 7 cm above the point it is given
  const hx = at === "left" ? c.x0 + (edge ? 1.2 : 4) : at === "right" ? c.x1 - (edge ? 1.2 : 4) : cx;
  const hy = edge && across ? (at === "bottom" ? c.y0 - 5.6 : c.y1 - 8.4) : at === "top" ? c.y1 - Math.min(5, h * 0.3) : at === "bottom" ? c.y0 + 5 : at === "middle" ? (c.y0 + c.y1) / 2 : c.y0 + h * (h > 100 ? 0.5 : 0.72);
  const len = across ? Math.min(handle === "long" ? 60 : 16, w * (handle === "long" ? 0.75 : 0.4)) : Math.min(handle === "long" ? 90 : 14, h * 0.6);
  return (
    <group>
      <group position={[cx, c.y0 + gap, 0]}>
        <Leaf w={w} h={h} style={style} handle="none" handleSide="right" grain={c.kind === "drawer" && style !== "fluted" ? "x" : "y"} m={m} x={x} />
      </group>
      <Handle kind={handle} at={[hx, hy, DOOR_T]} horizontal={across} len={len} m={m} x={x} />
    </group>
  );
}
