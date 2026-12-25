"use client";

import * as React from "react";
import * as THREE from "three";
import type { FurniturePlacement, PartId } from "@/lib/types";
import { garageTop, TOOL_BOARD, usualContents, type GarageFront } from "@/lib/furniture/garage";
import { hasThings } from "@/lib/furniture/storage";

import { drawerIsOpen, drawerPull, type UnitCell } from "@/lib/furniture/units";
import { Parts, type DressingMats } from "../dressing/DressingModel";
import { StyledFront, frontStyle } from "../StyledFront";
import { Contents } from "../storage/Contents";
import { DrawerBox } from "../UnitBody";
import type { WardrobeMats } from "../WardrobeModel";
import { surfaceMaterial } from "../../surfaceMaterials";
import { buildGarage } from "./buildGarage";

const OPEN = (105 * Math.PI) / 180;

/** The worktop's timber, a chest's rubber mat and a rack's steel, one each for the whole house. */
const tops = new Map<string, THREE.MeshStandardMaterial>();
const topMaterial = (color: string) => {
  if (!tops.has(color)) tops.set(color, surfaceMaterial(color, color === garageTop({ params: {} }) ? "oak" : undefined, { roughness: 0.65 }));
  return tops.get(color)!;
};
let plainBoard: THREE.MeshStandardMaterial | null = null;

/** Pictures with gaps in them: wires on a 5 cm grid, and a pegboard's holes. */
let gaps: { wire: THREE.CanvasTexture; holes: THREE.CanvasTexture } | null = null;
function gapPictures() {
  const draw = (paint: (c: CanvasRenderingContext2D) => void) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#000";
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = "#fff";
    paint(c);
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  return (gaps ??= {
    wire: draw((c) => {
      c.fillRect(0, 0, 7, 64);
      c.fillRect(0, 0, 64, 7);
    }),
    holes: draw((c) => {
      for (const x of [16, 48]) for (const y of [16, 48]) {
        c.beginPath();
        c.arc(x, y, 5, 0, Math.PI * 2);
        c.fill();
      }
    }),
  });
}
let holeMaterial: THREE.MeshStandardMaterial | null = null;

type Mats = DressingMats & WardrobeMats & { main: THREE.MeshStandardMaterial; metal: THREE.MeshStandardMaterial; part: (id: PartId, fallback: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial };

/** Garage storage: racking, wall units, workbenches, tool walls, chests, lockers and racks (see lib/furniture/garage.ts). */
export function GarageModel({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const { widthCm: w, depthCm: d, heightCm: h, category } = p;
  // rebuilt only when its shape changes, not when it is moved, opened or painted
  const { garage, bays, sections, shelves, deck, toolBoard, toolSet, benchUnder, benchBack, vice, castors, filled } = p.params;
  const shape = JSON.stringify({ garage, bays, sections, shelves, deck, toolBoard, toolSet, benchUnder, benchBack, vice, castors, filled });
  const built = React.useMemo(() => buildGarage({ category, params: JSON.parse(shape), widthCm: w, depthCm: d, heightCm: h }), [category, shape, w, d, h]);
  React.useEffect(() => () => [built.wire, built.holes].forEach((g) => g?.dispose()), [built]);

  const wireColor = built.lay.areas.length && built.lay.kind !== "racking" ? m.part("back", m.metal) : m.metal;
  const wire = React.useMemo(() => {
    if (!built.wire) return null;
    const made = wireColor.clone();
    made.alphaMap = gapPictures().wire;
    // see-through rather than cut out, so it fades evenly from far away
    made.transparent = true;
    made.depthWrite = false;
    made.side = THREE.DoubleSide;
    return made;
  }, [built.wire, wireColor]);
  React.useEffect(() => () => wire?.dispose(), [wire]);
  if (built.holes) holeMaterial ??= new THREE.MeshStandardMaterial({ color: "#3d3a36", roughness: 1, alphaMap: gapPictures().holes, transparent: true, depthWrite: false });

  const own: DressingMats = { ...m, fabric: m.part("top", topMaterial(garageTop(p))), white: m.part("back", (plainBoard ??= new THREE.MeshStandardMaterial({ color: TOOL_BOARD, roughness: 0.75 }))) };
  // until it is given things of its own, it shows a few ready-made ones
  const shown = React.useMemo(() => (p.params.filled === false || hasThings(p) ? p : { ...p, params: { ...p.params, contents: { ...p.params.contents, ...usualContents(p) } } }), [p]);
  const { fronts } = built.lay;
  const drawers = fronts.filter((f) => f.kind === "drawer").map((f) => f.key);
  const drawerKeys = new Set(drawers);
  const doors = fronts.length > drawers.length;
  return (
    <group>
      <Parts parts={built.parts} m={own} />
      {built.wire && wire && <mesh geometry={built.wire} material={wire} receiveShadow />}
      {built.holes && <mesh geometry={built.holes} material={holeMaterial!} receiveShadow />}
      {fronts.map((f) => (
        <Front key={f.key} f={f} p={p} m={m} open={f.kind === "door" ? !!p.params.doorsOpen : drawerIsOpen(p, f.key, drawers, doors)}>
          {f.kind === "drawer" && <Contents p={shown} only={(s) => s.key === f.key} />}
        </Front>
      ))}
      <Contents p={shown} only={(s) => !drawerKeys.has(s.key)} />
    </group>
  );
}

/** A door on its hinge or a drawer on its runners. `children` are what is in the drawer, in the piece's own frame. */
function Front({ f, p, m, open, children }: { f: GarageFront; p: FurniturePlacement; m: Mats; open: boolean; children?: React.ReactNode }) {
  const c = f as unknown as UnitCell;
  const face = <StyledFront c={c} gap={0.3} style={frontStyle(p.params.doorStyle, c)} handle={p.params.handle ?? "bar"} at={f.handleAt} m={{ ...m, main: m.part("fronts", m.main) }} />;
  if (!open) return <group position={[0, 0, f.z]}>{face}</group>;
  if (f.kind === "door") {
    const at = f.hinge === "left" ? f.x0 : f.x1;
    return (
      <group position={[at, 0, f.z]} rotation={[0, f.hinge === "left" ? -OPEN : OPEN, 0]}>
        <group position={[-at, 0, 0]}>{face}</group>
      </group>
    );
  }
  return (
    <group position={[0, 0, f.z + drawerPull(f.depth, f.row, f.stack)]}>
      {face}
      <DrawerBox x0={f.x0 + 2} x1={f.x1 - 2} y0={f.y0 + 1.6} y1={f.y1 - 1} depth={f.depth - 3} m={m} />
      <group position={[0, 0, -f.z]}>{children}</group>
    </group>
  );
}
