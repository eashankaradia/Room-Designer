"use client";

import * as React from "react";
import * as THREE from "three";
import type { FurniturePlacement, PartId } from "@/lib/types";
import { mulberry32 } from "@/lib/materials/patterns";
import { seatingLook } from "@/lib/furniture/seating";
import { surfaceMaterial } from "../../surfaceMaterials";
import { buildSeating, type SeatPart } from "./buildSeating";

let cane: THREE.Material | null = null;
/** Cane is always cane coloured, whatever the fabric. Shared by every chair. */
const caneMaterial = () => (cane ??= surfaceMaterial("#d2b382", "rattan", { roughness: 0.7 }));

let cordTexture: THREE.CanvasTexture | null = null;
/** A woven cord seat from above: cords run in from each side and meet on the diagonals. Pale, for the piece's colour to tint. */
function cordPicture() {
  if (cordTexture) return cordTexture;
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d")!;
  const rand = mulberry32(7);
  const cords = 58;
  const step = size / cords;
  for (let side = 0; side < 4; side++) {
    c.save();
    c.translate(size / 2, size / 2);
    c.rotate((side * Math.PI) / 2);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(-size / 2 - 1, -size / 2 - 1);
    c.lineTo(size / 2 + 1, -size / 2 - 1);
    c.clip();
    for (let i = 0; i < cords; i++) {
      const x = -size / 2 + i * step;
      const v = 225 + Math.round(rand() * 25) - (side % 2) * 14;
      const g = c.createLinearGradient(x, 0, x + step, 0);
      g.addColorStop(0, "#75706a");
      g.addColorStop(0.3, `rgb(${v},${v},${v})`);
      g.addColorStop(0.65, `rgb(${v},${v},${v})`);
      g.addColorStop(1, "#75706a");
      c.fillStyle = g;
      c.fillRect(x, -size / 2, step + 0.5, size / 2);
    }
    c.restore();
  }
  cordTexture = new THREE.CanvasTexture(canvas);
  cordTexture.colorSpace = THREE.SRGBColorSpace;
  cordTexture.anisotropy = 8;
  return cordTexture;
}

/** A dining chair or stool in one of the designs of lib/furniture/seating.ts. */
export function SeatingModel({ p, m }: { p: FurniturePlacement; m: { main: THREE.Material; fabric: THREE.MeshStandardMaterial; accent: THREE.Material; metal: THREE.Material; part: (id: PartId, fallback: THREE.MeshStandardMaterial) => THREE.Material } }) {
  const { category, params, widthCm, depthCm, heightCm } = p;
  const { seating, seatCover, backCover, seatLegs, seatArms, seatDetail, footrest, seatHeightCm } = params;
  const parts = React.useMemo(
    () => buildSeating({ category, params: { seating, seatCover, backCover, seatLegs, seatArms, seatDetail, footrest, seatHeightCm }, widthCm, depthCm, heightCm }),
    [category, seating, seatCover, backCover, seatLegs, seatArms, seatDetail, footrest, seatHeightCm, widthCm, depthCm, heightCm],
  );
  React.useEffect(() => () => parts.forEach((q) => q.geometry.dispose()), [parts]);
  const look = seatingLook(p);
  const woven = look.seat === "woven";
  const cord = React.useMemo(() => (woven ? new THREE.MeshStandardMaterial({ color: p.color, map: cordPicture(), roughness: 0.9 }) : null), [woven, p.color]);
  React.useEffect(() => () => cord?.dispose(), [cord]);
  // a café chair is painted, not bare metal
  const frame = look.metalLegs && look.kind !== "cafe" ? m.metal : m.accent;
  const mats: Record<SeatPart, THREE.Material> = {
    seat: look.seat === "fabric" && look.kind !== "shell" ? m.fabric : m.main,
    cord: cord ?? m.main,
    back: m.part("back", m.fabric),
    frame,
    cane: caneMaterial(),
  };
  return (
    <group>
      {parts.map((q) => (
        <mesh key={q.mat} geometry={q.geometry} material={mats[q.mat]} castShadow receiveShadow />
      ))}
    </group>
  );
}
