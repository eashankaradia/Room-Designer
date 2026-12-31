"use client";

import * as React from "react";
import type { RootState } from "@react-three/fiber";
import { Canvas } from "@react-three/fiber";
import { PieceStage } from "@/components/furniture/PieceStage";
import { sharedSurface } from "@/components/viewport/surfaceMaterials";
import { SURFACE_FINISHES } from "@/lib/materials/surfaces";
import { PRESETS, type FurniturePreset } from "@/lib/furniture/catalog";
import { previewStamp } from "@/lib/furniture/previews";
import { SHADES } from "@/lib/furniture/shades";

/** Drawn at twice the size and scaled down, for clean edges. */
const DRAW = 880;
const SIZE = 440;
/** A lamp shade is shown small, among the others, without the flex it hangs from: the square of the drawing that it fills. */
const SHADE_SIZE = 200;
const SHADE_CROP = { x: 110, y: 240, size: 640 };

declare global {
  interface Window {
    pieceIds?: () => Record<string, string>;
    loadMaterials?: () => void;
    drawPiece?: (id: string) => Promise<string>;
    shadeIds?: () => string[];
    drawShade?: (id: string) => Promise<string>;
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
    const draw = async (next: string, change: Partial<FurniturePreset>, size: number, from: { x: number; y: number; size: number }) => {
      const p = PRESETS.find((x) => x.id === next);
      const state = root.current;
      if (!p || !state) throw new Error(`cannot draw ${next}`);
      setId(next);
      setChange(change);
      const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
      // people and cars are fetched; pictures and patterns on things land a moment after them
      await wait(p.category === "person" || p.category === "car" ? 4000 : 450);
      for (let i = 0; i < 3; i++) {
        state.gl.render(state.scene, state.camera);
        await wait(40);
      }
      state.gl.render(state.scene, state.camera);
      const small = document.createElement("canvas");
      small.width = small.height = size;
      const g = small.getContext("2d")!;
      g.imageSmoothingQuality = "high";
      g.drawImage(state.gl.domElement, from.x, from.y, from.size, from.size, 0, 0, size, size);
      return small.toDataURL("image/webp", 0.82);
    };
    window.drawPiece = (next) => draw(next, {}, SIZE, { x: 0, y: 0, size: DRAW });
    window.shadeIds = () => SHADES.map((s) => s.id);
    // every shade on the same plain pendant, in the colour it comes in
    window.drawShade = (shade) => {
      const def = SHADES.find((s) => s.id === shade)!;
      return draw("lamp-pendant", { color: def.color, params: { lamp: "pendant", shade: def.id } }, SHADE_SIZE, SHADE_CROP);
    };
    return () => {
      delete window.loadMaterials;
      delete window.drawPiece;
      delete window.shadeIds;
      delete window.drawShade;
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
