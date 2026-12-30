"use client";

import * as React from "react";
import type { RootState } from "@react-three/fiber";
import { Canvas } from "@react-three/fiber";
import { PieceStage } from "@/components/furniture/PieceStage";
import { sharedSurface } from "@/components/viewport/surfaceMaterials";
import { SURFACE_FINISHES } from "@/lib/materials/surfaces";
import { PRESETS, type FurniturePreset } from "@/lib/furniture/catalog";
import { previewStamp } from "@/lib/furniture/previews";

/** Drawn at twice the size and scaled down, for clean edges. */
const DRAW = 880;
const SIZE = 440;

declare global {
  interface Window {
    pieceIds?: () => Record<string, string>;
    loadMaterials?: () => void;
    drawPiece?: (id: string) => Promise<string>;
  }
}

/**
 * Where the pictures in public/previews come from: scripts/previews/make.mjs opens
 * this page and asks it for each piece in turn. ?piece=armchair shows one to look at.
 */
export default function Page() {
  const [id, setId] = React.useState("armchair");
  const root = React.useRef<RootState | null>(null);
  const [change, setChange] = React.useState<Partial<FurniturePreset>>({});
  const preset = React.useMemo(() => {
    const p = PRESETS.find((x) => x.id === id);
    return p && { ...p, ...change, params: { ...p.params, ...change.params } };
  }, [id, change]);

  React.useEffect(() => {
    const asked = new URLSearchParams(location.search).get("piece");
    if (asked) setId(asked);
    // &change={"params":{"armStyle":"rolled"}} shows it changed
    setChange(JSON.parse(new URLSearchParams(location.search).get("change") ?? "{}"));
    window.pieceIds = () => Object.fromEntries(PRESETS.map((p) => [p.id, previewStamp(p)]));
    // every grain and weave is fetched before the first picture, so that none is caught without it
    window.loadMaterials = () => SURFACE_FINISHES.forEach((d) => sharedSurface("#ffffff", d.id));
    window.drawPiece = async (next) => {
      const p = PRESETS.find((x) => x.id === next);
      const state = root.current;
      if (!p || !state) throw new Error(`cannot draw ${next}`);
      setId(next);
      const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
      // people and cars are fetched; pictures and patterns on things land a moment after them
      await wait(p.category === "person" || p.category === "car" ? 4000 : 450);
      for (let i = 0; i < 3; i++) {
        state.gl.render(state.scene, state.camera);
        await wait(40);
      }
      state.gl.render(state.scene, state.camera);
      const small = document.createElement("canvas");
      small.width = small.height = SIZE;
      const g = small.getContext("2d")!;
      g.imageSmoothingQuality = "high";
      g.drawImage(state.gl.domElement, 0, 0, SIZE, SIZE);
      return small.toDataURL("image/webp", 0.82);
    };
    return () => {
      delete window.loadMaterials;
      delete window.drawPiece;
      delete window.pieceIds;
    };
  }, []);

  if (!preset) return <p>No such piece.</p>;
  return (
    <div style={{ width: DRAW, height: DRAW }}>
      <Canvas key="stage" dpr={1} frameloop="demand" shadows="percentage" gl={{ preserveDrawingBuffer: true }} camera={{ fov: 26 }} onCreated={(s) => void (root.current = s)}>
        <PieceStage key={preset.id + JSON.stringify(change)} preset={preset} />
      </Canvas>
    </div>
  );
}
