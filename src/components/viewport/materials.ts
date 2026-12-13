"use client";

import * as React from "react";
import * as THREE from "three";
import type { Room, WallSide } from "@/lib/types";
import { WALL_SIDES } from "@/lib/types";

export interface RoomMaterials {
  paint: Record<WallSide, THREE.MeshStandardMaterial>;
  section: THREE.MeshStandardMaterial;
  exterior: THREE.MeshStandardMaterial;
  skirting: THREE.MeshStandardMaterial;
  ceiling: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  whiteSatin: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  darkMetal: THREE.MeshStandardMaterial;
  firebox: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  oak: THREE.MeshStandardMaterial;
  roof: THREE.MeshStandardMaterial;
  plastic: THREE.MeshStandardMaterial;
  slot: THREE.MeshStandardMaterial;
}

export function wallColor(room: Room, side: WallSide) {
  return room.wallFinishes[side]?.color ?? room.wallColor;
}

/** Shared materials for the room shell and fixtures. Recreated only when colours change. */
export function useRoomMaterials(room: Room): RoomMaterials {
  const colours = WALL_SIDES.map((s) => wallColor(room, s)).join("|");
  const mats = React.useMemo<RoomMaterials>(() => {
    const paint = Object.fromEntries(
      WALL_SIDES.map((s) => [s, new THREE.MeshStandardMaterial({ color: wallColor(room, s), roughness: 0.92, metalness: 0 })]),
    ) as Record<WallSide, THREE.MeshStandardMaterial>;
    return {
      paint,
      section: new THREE.MeshStandardMaterial({ color: "#5a534c", roughness: 1 }),
      exterior: new THREE.MeshStandardMaterial({ color: "#e4ddd2", roughness: 0.95 }),
      skirting: new THREE.MeshStandardMaterial({ color: room.skirtingColor, roughness: 0.45 }),
      ceiling: new THREE.MeshStandardMaterial({ color: room.ceilingColor, roughness: 0.95, side: THREE.FrontSide }),
      glass: new THREE.MeshPhysicalMaterial({
        color: "#dfe8ec",
        roughness: 0.04,
        metalness: 0,
        transparent: true,
        opacity: 0.18,
        reflectivity: 0.6,
        depthWrite: false,
      }),
      whiteSatin: new THREE.MeshStandardMaterial({ color: "#f6f4ef", roughness: 0.4 }),
      metal: new THREE.MeshStandardMaterial({ color: "#b9b4ac", roughness: 0.3, metalness: 0.85 }),
      darkMetal: new THREE.MeshStandardMaterial({ color: "#2d2a27", roughness: 0.45, metalness: 0.6 }),
      firebox: new THREE.MeshStandardMaterial({ color: "#2f2a26", roughness: 0.95 }),
      stone: new THREE.MeshStandardMaterial({ color: "#cfc6b8", roughness: 0.7 }),
      oak: new THREE.MeshStandardMaterial({ color: "#b68e62", roughness: 0.55 }),
      roof: new THREE.MeshStandardMaterial({ color: "#5f6266", roughness: 0.9 }),
      plastic: new THREE.MeshStandardMaterial({ color: "#f7f6f2", roughness: 0.35 }),
      slot: new THREE.MeshStandardMaterial({ color: "#2a2724", roughness: 0.8 }),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colours, room.skirtingColor, room.ceilingColor]);

  React.useEffect(
    () => () => {
      for (const v of Object.values(mats)) {
        if (v instanceof THREE.Material) v.dispose();
        else for (const m of Object.values(v as Record<string, THREE.Material>)) m.dispose();
      }
    },
    [mats],
  );
  return mats;
}
