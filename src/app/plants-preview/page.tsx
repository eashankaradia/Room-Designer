"use client";
import * as React from "react";
import { Canvas } from "@react-three/fiber";
import { FurnitureModel } from "@/components/viewport/furniture/models";
import { PRESETS, placementFromPreset } from "@/lib/furniture/catalog";
import { isBathroom } from "@/lib/furniture/bathroom";

export default function Page() {
  const [filter] = React.useState(() => (typeof window !== "undefined" ? new URLSearchParams(location.search).get("only") ?? "" : ""));
  // ?cat=decoration shows the home items instead of the plants; ?cat=bathroom the sinks, toilets, baths and showers
  const [cat] = React.useState(() => (typeof window !== "undefined" ? new URLSearchParams(location.search).get("cat") ?? "plant" : "plant"));
  const list = PRESETS.filter((p) => (cat === "bathroom" ? isBathroom(p.category) : p.category === cat) && p.id.includes(filter));
  const cols = Math.ceil(Math.sqrt(list.length * 1.6));
  // ?cat=wardrobe&open=1 shows the wardrobes with their doors open
  const [open] = React.useState(() => typeof window !== "undefined" && new URLSearchParams(location.search).get("open") === "1");
  const gap = cat === "plant" ? 130 : cat === "bathroom" ? 200 : cat === "wardrobe" ? 290 : cat === "bed" ? 260 : 60;
  const k = gap / 130;
  const rows = Math.ceil(list.length / cols);
  return (
    <div style={{ width: "100vw", height: "100vh", background: "#eee" }}>
      <Canvas shadows camera={{ position: [0, (3.2 + rows * 0.4) * k, (2 + rows * 1.6) * k], fov: 40 }} onCreated={({ camera }) => camera.lookAt(0, 0.4 * k * k, -0.2 * k)}>
        <hemisphereLight args={["#ffffff", "#b8a990", 1.4]} />
        <directionalLight position={[3, 6, 4]} intensity={2.2} castShadow />
        <group scale={0.01}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[4000, 4000]} /><meshStandardMaterial color="#e8e2d8" /></mesh>
          {list.map((pre, i) => {
            const base = placementFromPreset(pre, { lengthCm: 500, widthCm: 500, ceilingHeightCm: 240, furniture: [] });
            const pl = { ...base, id: pre.id, params: open ? { ...base.params, doorsOpen: true } : base.params };
            const x = ((i % cols) - (cols - 1) / 2) * gap;
            const z = (Math.floor(i / cols) - (rows - 1) / 2) * gap;
            const y = pl.params.hanging || (cat === "plant" && pl.elevationCm > 0) ? 40 : 0;
            return <group key={pre.id} position={[x, y, z]}><FurnitureModel p={pl} ceilingCm={240} /></group>;
          })}
        </group>
      </Canvas>
    </div>
  );
}
