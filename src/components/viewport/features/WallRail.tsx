"use client";

import * as React from "react";
import * as THREE from "three";
import type { ThreeEvent } from "@react-three/fiber";
import { useFrame } from "@react-three/fiber";
import type { BalconyFeature, RailingFeature, Room, WallId } from "@/lib/types";
import { useUIStore } from "@/lib/store/uiStore";
import { BALCONY_SLAB_CM, balconyLayout, isJuliet, railPieces, railingLayout, without, type Span } from "@/lib/wallRail";
import { Rails, usePostMaterial } from "../furniture/StairRail";
import { useHouseRoom } from "../houseContext";
import { Box } from "../primitives";

/** Beside the view down the stairs, where a railing runs on past them: dim, as beyond a door that leads nowhere. */
const beyondMaterial = new THREE.MeshStandardMaterial({ color: "#6f675e", roughness: 1 });

/**
 * A handrail where a wall was, on a board along the edge of the floor. In the
 * wall's own frame. What is over the rail is drawn elsewhere: the stairs by
 * StairJoins, a garden by OutsideView.
 */
export function WallRail({ feature: f, room, thick, onClick }: { feature: RailingFeature; room: Room; thick: { key: string; of: (id: WallId) => number }; onClick: (e: ThreeEvent<MouseEvent>) => void }) {
  const t = thick.of(f.wall);
  const posts = usePostMaterial(f.rail);
  const key = JSON.stringify([f, thick.key, room.shape, room.lengthCm, room.widthCm, room.wells?.gaps, room.features.map((o) => [o.type, o.wall, o.offsetCm, o.widthCm])]);
  const { layout, pieces } = React.useMemo(() => ({ layout: railingLayout(room, f, t, thick.of), pieces: railPieces(room, f, thick.of) }), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const house = useHouseRoom();
  const how = house ? house.stairs : "alone";
  // there is only empty space over a rail, but for the view down the stairs on a walk
  const walking = useUIStore((s) => s.viewMode === "walk");
  const seen = (walking && how === "alone" && !house?.away ? (room.wells?.over ?? []) : []).filter((o) => o.featureId === f.id).map((o): Span => [o.x0, o.x1]);
  const nothing = f.outside || !seen.length ? [] : without([[f.offsetCm - 2, f.offsetCm + f.widthCm + 2]], seen).filter(([a, b]) => b - a > 2.5);
  // a rail in front of you hides nothing, so it stays when its wall would be cut away; hiding the wall by hand hides it too
  const ref = React.useRef<THREE.Group>(null);
  useFrame(() => {
    if (ref.current) ref.current.visible = !!house || !useUIStore.getState().hiddenWalls.includes(f.wall);
  });
  return (
    <group ref={ref} name={`feature-${f.id}`} onClick={onClick}>
      <Rails layout={layout} p={f.rail} posts={posts} />
      {pieces.map((p) => (
        <Box key={p.x0} x0={p.x0 - (p.meets.start ? t / 2 : 0)} x1={p.x1 + (p.meets.end ? t / 2 : 0)} y0={-0.2} y1={1.5} z0={-t} z1={1} material={posts} />
      ))}
      {nothing.map(([a, b]) => (
        <mesh key={a} position={[(a + b) / 2, room.ceilingHeightCm / 2, -t - 2]} material={beyondMaterial} raycast={() => null}>
          <planeGeometry args={[b - a, room.ceilingHeightCm]} />
        </mesh>
      ))}
    </group>
  );
}

/** A balcony on the outside of a wall `t` thick, in the wall's own frame. */
export function Balcony({ feature: f, t }: { feature: BalconyFeature; t: number }) {
  const posts = usePostMaterial(f.rail);
  const layout = React.useMemo(() => balconyLayout(f, t), [f, t]);
  const floor = React.useMemo(() => new THREE.MeshStandardMaterial({ color: f.floorColor, roughness: 0.9 }), [f.floorColor]);
  React.useEffect(() => () => floor.dispose(), [floor]);
  return (
    <group>
      <Rails layout={layout} p={f.rail} posts={posts} />
      {!isJuliet(f) && <Box x0={f.offsetCm} x1={f.offsetCm + f.widthCm} y0={-BALCONY_SLAB_CM} y1={-0.5} z0={-t - f.depthCm} z1={-t} material={floor} />}
    </group>
  );
}
