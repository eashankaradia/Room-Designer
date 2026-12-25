"use client";

import * as React from "react";
import * as THREE from "three";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import type { FurniturePlacement, Room } from "@/lib/types";
import { bearingTo, ringRadius, turnTo } from "@/lib/furniture/swivel";
import { commitTurn, previewTurn } from "@/lib/furniture/turning";
import { useUIStore } from "@/lib/store/uiStore";

const COLOR = "#a8683f";

/**
 * A ring on the floor round a seat that turns on its base, with a knob at its
 * front. Drag anywhere on the ring and the seat follows the finger round.
 * `p` is the piece as shown, so the knob moves with it.
 */
export function SwivelRing({ room, p }: { room: Room; p: FurniturePlacement }) {
  const group = React.useRef<THREE.Group>(null!);
  const controls = useThree((s) => s.controls) as { enabled: boolean } | null;
  const gl = useThree((s) => s.gl);
  const drag = React.useRef<{ id: number; offset: number } | null>(null);
  const [hot, setHot] = React.useState(false);
  const r = ringRadius(p);

  /** Where the pointer is on the floor, in the room's centimetres. */
  const spot = (e: ThreeEvent<PointerEvent>) => {
    const frame = group.current.parent!;
    const y = group.current.getWorldPosition(new THREE.Vector3()).y;
    const at = e.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), new THREE.Vector3());
    return at ? frame.worldToLocal(at) : null;
  };
  const end = (e: ThreeEvent<PointerEvent>, save: boolean) => {
    if (drag.current?.id !== e.pointerId) return;
    e.stopPropagation();
    drag.current = null;
    (e.target as Element).releasePointerCapture?.(e.pointerId);
    if (controls) controls.enabled = true;
    gl.domElement.style.cursor = "";
    if (save) commitTurn(room.id, p.id);
    else useUIStore.getState().setPreview(null);
  };
  // let go of the camera if the ring goes away mid-turn
  React.useEffect(
    () => () => {
      if (drag.current && controls) controls.enabled = true;
    },
    [controls],
  );

  const grab = {
    onPointerDown: (e: ThreeEvent<PointerEvent>) => {
      if (e.button !== 0 || drag.current) return;
      const at = spot(e);
      if (!at) return;
      e.stopPropagation();
      drag.current = { id: e.pointerId, offset: p.rotationDeg - bearingTo(p, at.x, at.z) };
      (e.target as Element).setPointerCapture?.(e.pointerId);
      if (controls) controls.enabled = false;
      gl.domElement.style.cursor = "grabbing";
    },
    onPointerMove: (e: ThreeEvent<PointerEvent>) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      e.stopPropagation();
      const at = spot(e);
      if (at) previewTurn(p, turnTo(bearingTo(p, at.x, at.z) + d.offset, useUIStore.getState().settings.snapping && !e.altKey));
    },
    onPointerUp: (e: ThreeEvent<PointerEvent>) => end(e, true),
    onPointerCancel: (e: ThreeEvent<PointerEvent>) => end(e, false),
    onClick: (e: ThreeEvent<MouseEvent>) => e.stopPropagation(),
    onPointerOver: () => {
      setHot(true);
      if (!drag.current) gl.domElement.style.cursor = "grab";
    },
    onPointerOut: () => {
      setHot(false);
      if (!drag.current) gl.domElement.style.cursor = "";
    },
  };

  return (
    <group ref={group} position={[p.xCm, p.elevationCm + 2.5, p.zCm]} rotation={[0, THREE.MathUtils.degToRad(-p.rotationDeg), 0]} name="swivel-ring">
      <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={() => null} renderOrder={10}>
        <ringGeometry args={[r - 1.3, r + 1.3, 72]} />
        <meshBasicMaterial toneMapped={false} color={COLOR} transparent opacity={hot ? 0.95 : 0.6} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {/* the knob shows through the seat, so it can be found from behind */}
      <mesh position={[0, 2, r]} raycast={() => null} renderOrder={12}>
        <sphereGeometry args={[hot ? 6.5 : 5.5, 20, 14]} />
        <meshBasicMaterial toneMapped={false} color={COLOR} transparent depthTest={false} />
      </mesh>
      {/* what a finger takes hold of: a wide band and a big ball, not seen (hidden meshes would not be hit) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} {...grab}>
        <ringGeometry args={[r - 7, r + 15, 48]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 4, r]} {...grab}>
        <sphereGeometry args={[14, 12, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}
