"use client";

import * as React from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { CurtainHanging } from "@/lib/curtains";
import type { CurtainHeading } from "@/lib/types";
import { kits, useParts } from "./features/joinery";

/** How far below the middle of the pole or track the fabric starts (cm). */
export const FABRIC_BELOW: Record<CurtainHanging, number> = { pole: 3, track: 1.7 };

/** The same for a curtain with this heading: one with eyelets stands up a little over its pole. */
export const fabricBelow = (hanging: CurtainHanging, heading: CurtainHeading) => (heading === "eyelet" ? -4 : FABRIC_BELOW[hanging]);

/**
 * What curtains hang from, in cm: x along the wall, y up, z out from it. The
 * fabric runs from x0 to x1; a pole carries on a little past it, but not
 * beyond min and max (the ends of the wall). Each curtain starts at one of
 * panels and has a ring or glider at every fold.
 */
export function CurtainRail({ hanging, x0, x1, y, z, wallZ = 0, min = -Infinity, max = Infinity, panels, panelW, folds, material, heading = "pinch" }: { hanging: CurtainHanging; x0: number; x1: number; y: number; z: number; wallZ?: number; min?: number; max?: number; panels: number[]; panelW: number; folds: number; material: THREE.Material; heading?: CurtainHeading }) {
  // a ring at the front of every pleat, or an eyelet each time the fabric crosses the pole
  const hooks = heading === "eyelet" ? Array.from({ length: folds * 2 - 1 }, (_, i) => (i + 1) / 2) : Array.from({ length: folds }, (_, i) => i + 0.25);
  const at = panels.flatMap((p) => hooks.map((n) => (p + (n / folds) * panelW).toFixed(1))).join(" ");
  // all the rings (or gliders) are one shape, so a wide window costs no more to draw
  const hookGeo = React.useMemo(() => {
    const one = heading === "eyelet" ? new THREE.TorusGeometry(2.5, 0.5, 8, 22).rotateY(Math.PI / 2 - 0.35) : hanging === "pole" ? ringShape() : new THREE.BoxGeometry(0.5, 1.2, 0.8).translate(0, -1.4, 0);
    const all = at ? at.split(" ").map((x) => one.clone().translate(Number(x), 0, 0)) : [];
    const merged = all.length ? mergeGeometries(all) : new THREE.BufferGeometry();
    for (const g of all) g.dispose();
    one.dispose();
    return merged;
  }, [at, hanging, heading]);
  React.useEffect(() => () => hookGeo.dispose(), [hookGeo]);

  const track = hanging === "track";
  const a = Math.max(min, x0 - (track ? 0.8 : 6));
  const b = Math.min(max, x1 + (track ? 0.8 : 6));
  const rail = useParts(() => {
    const { hard } = kits("hard");
    if (track) {
      // a slim channel, open underneath for the gliders
      hard.bar("x", [[z - 1.4, y - 0.8], [z - 1.4, y + 0.8], [z - 1.2, y + 1], [z + 1.2, y + 1], [z + 1.4, y + 0.8], [z + 1.4, y - 0.8], [z + 1.2, y - 1], [z + 0.35, y - 1], [z + 0.35, y - 0.4], [z - 0.35, y - 0.4], [z - 0.35, y - 1], [z - 1.2, y - 1]], a, b);
      for (const [p, q] of [[a, a + 0.7], [b - 0.7, b]]) hard.box(p, q, y - 1.15, y + 1.15, z - 1.55, z + 1.55, 0.3);
      const brackets = Math.max(2, Math.ceil((b - a) / 70) + 1);
      for (let i = 0; i < brackets; i++) {
        const x = a + 4 + (i / (brackets - 1)) * (b - a - 8);
        hard.box(x - 0.9, x + 0.9, y + 0.5, y + 1.3, wallZ, z + 0.6, 0.12).box(x - 0.9, x + 0.9, y - 1.6, y + 1.3, wallZ, wallZ + 0.4, 0.12);
      }
      return { hard };
    }
    hard.rod([a, y, z], [b, y, z], 1.4, 20);
    for (const [end, way] of [[a, -1], [b, 1]]) {
      if (end - 2.4 < min || end + 2.4 > max) continue;
      // a collar, then a ball with a small tip
      hard.rod([end - way * 1.6, y, z], [end + way * 0.2, y, z], 1.75, 20);
      hard.add(new THREE.SphereGeometry(2.3, 20, 14), end + way * 0.9, y, z);
    }
    for (const x of [Math.max(a + 1, x0 - 1.5), Math.min(b - 1, x1 + 1.5)]) {
      // a round plate on the wall, an arm, and a cup the pole lies in
      hard.rod([x, y - 0.6, wallZ], [x, y - 0.6, wallZ + 0.8], 2.9, 20, 2.5);
      hard.rod([x, y - 0.6, wallZ + 0.6], [x, y - 0.6, z - 1.2], 0.8, 12);
      hard.add(new THREE.TorusGeometry(1.6, 0.4, 8, 20), x, y, z, 0, Math.PI / 2, 0);
    }
    return { hard };
  }, [track, a, b, x0, x1, y, z, wallZ, min, max]);

  return (
    <group>
      {rail.hard && <mesh geometry={rail.hard} material={material} castShadow receiveShadow />}
      <mesh geometry={hookGeo} material={material} position={[0, y, z]} castShadow />
    </group>
  );
}

/** A ring over the pole, with the little eye under it that holds the curtain. */
function ringShape() {
  const parts = [new THREE.TorusGeometry(2.1, 0.28, 8, 20).rotateY(Math.PI / 2).translate(0, -0.6, 0), new THREE.TorusGeometry(0.45, 0.13, 5, 10).translate(0, -3.2, 0)];
  const one = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return one;
}
