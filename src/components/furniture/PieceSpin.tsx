"use client";

import * as React from "react";
import type { Vector3 } from "three";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { FurniturePreset } from "@/lib/furniture/catalog";
import { PieceStage } from "./PieceStage";

/** One piece in 3D, to turn round with a finger. Draws only while it is being turned. */
export default function PieceSpin({ piece }: { piece: FurniturePreset }) {
  const [middle, setMiddle] = React.useState<Vector3 | null>(null);
  return (
    <Canvas frameloop="demand" dpr={[1, 2]} shadows="percentage" camera={{ fov: 26 }} data-testid="piece-spin">
      <PieceStage key={piece.id} preset={piece} onFramed={setMiddle} />
      {middle && <OrbitControls target={middle} enablePan={false} enableDamping={false} maxPolarAngle={Math.PI * 0.62} />}
    </Canvas>
  );
}
