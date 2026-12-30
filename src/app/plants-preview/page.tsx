"use client";
import * as React from "react";
import { Canvas } from "@react-three/fiber";
import { Studio } from "@/components/viewport/Studio";
import { FurnitureModel } from "@/components/viewport/furniture/models";
import { PRESETS, placementFromPreset } from "@/lib/furniture/catalog";
import { LOOKS, applyLook, type LookId } from "@/lib/furniture/looks";
import type { FurniturePlacement } from "@/lib/types";
import { isLight } from "@/lib/lighting";
import { DECOR_BY_KIND } from "@/lib/furniture/decor";
import { HOUSEHOLD_BY_KIND } from "@/lib/furniture/household";
import { isBathroom } from "@/lib/furniture/bathroom";
import { GARDEN_BY_KIND } from "@/lib/garden/items";
import { DEFAULT_GARDEN, createGarden } from "@/lib/garden/garden";
import { OutdoorLighting } from "@/components/viewport/garden/OutdoorLight";

const PREVIEW_GARDEN = createGarden("preview", DEFAULT_GARDEN, []);

export default function Page() {
  const [filter] = React.useState(() => (typeof window !== "undefined" ? new URLSearchParams(location.search).get("only") ?? "" : ""));
  // ?cat=decoration shows the home items instead of the plants; ?cat=bathroom the sinks, toilets, baths and showers
  const [cat] = React.useState(() => (typeof window !== "undefined" ? new URLSearchParams(location.search).get("cat") ?? "plant" : "plant"));
  // &group=dressing for the shoes, bags and jewellery; ?cat=dressingRoom for the furniture that goes with them
  // ?cat=diningChair or barStool for the chairs and stools; &turn=150 turns every piece round to see its back
  const [turn] = React.useState(() => (typeof window !== "undefined" ? Number(new URLSearchParams(location.search).get("turn") ?? 0) : 0));
  // ?cat=household for the bigger things for every room (one room of them with &group=children)
  // ?cat=garageStorage for racking, workbenches and tool walls (&only=bench narrows any of them down by id)
  // ?cat=car for the cars, on a sunny drive
  // ?cat=garden, gardenArea or gardenWall shows the garden pieces (one group of items with &group=trees, or a heading of plants with &group=climbers), under a real sky
  const [group] = React.useState(() => (typeof window !== "undefined" ? new URLSearchParams(location.search).get("group") ?? "" : ""));
  // ?cat=appliance&group=sink,hob for kitchen appliances of those kinds
  // ?cat=light shows every light and lit picture, switched on in a dim room, on a wall where they hang on one
  const lights = cat === "light";
  const outdoors = cat.startsWith("garden") || cat === "car";
  // &tries=[{"params":{"legs":"hairpin"}},{"look":"boho"}] draws each piece once for each of these changes, side by side
  const [tries] = React.useState<Array<Partial<FurniturePlacement> & { look?: LookId }>>(() => JSON.parse((typeof window !== "undefined" && new URLSearchParams(location.search).get("tries")) || "[{}]"));
  const pieces = PRESETS.filter((p) => (lights ? isLight(p) && !p.id.startsWith("garden-") : cat === "bathroom" ? isBathroom(p.category) : p.category === cat) && p.id.includes(filter) && (!group || (p.params.appliance ? group.split(",").includes(p.params.appliance) : p.params.garden ? [GARDEN_BY_KIND[p.params.garden].group, GARDEN_BY_KIND[p.params.garden].heading as string].includes(group) : p.params.household ? HOUSEHOLD_BY_KIND[p.params.household].group === group : p.params.decor ? DECOR_BY_KIND[p.params.decor].group === group : false)));
  // &ids=toilet-wall,bath-freestanding shows exactly those; &cam=x,y,z,tx,ty,tz puts the camera there, looking at tx,ty,tz (m); &gap=60 sets how far apart they stand
  const [ids] = React.useState(() => (typeof window !== "undefined" ? new URLSearchParams(location.search).get("ids")?.split(",") : undefined));
  const [cam] = React.useState(() => (typeof window !== "undefined" ? new URLSearchParams(location.search).get("cam")?.split(",").map(Number) : undefined));
  const list = (ids ? ids.flatMap((id) => PRESETS.find((p) => p.id === id) ?? []) : pieces).flatMap((pre) => tries.map((change, i) => ({ ...pre, id: tries.length > 1 ? `${pre.id}-${i}` : pre.id, change })));
  // &front=1 stands them in one row and looks straight at them
  const [facing] = React.useState(() => typeof window !== "undefined" && new URLSearchParams(location.search).get("front") === "1");
  const cols = facing || ids ? list.length : Math.ceil(Math.sqrt(list.length * 1.6));
  // ?cat=wardrobe&open=1 shows the wardrobes with their doors open
  // &evening=1 for lamplight instead of day
  const [evening] = React.useState(() => typeof window !== "undefined" && new URLSearchParams(location.search).get("evening") === "1");
  const [open] = React.useState(() => typeof window !== "undefined" && new URLSearchParams(location.search).get("open") === "1");
  // ?cat=shelf, bookcase or cabinet; &filled=1 puts books on the shelves
  const [filled] = React.useState(() => typeof window !== "undefined" && new URLSearchParams(location.search).get("filled") === "1");
  const wide = Math.max(...list.map((p) => Math.max(p.widthCm, p.depthCm))) + 30;
  const gap = Number(typeof window !== "undefined" && new URLSearchParams(location.search).get("gap")) || (tries.length > 1 || ["garageStorage", "mediaWall"].includes(cat) ? wide : cat === "diningChair" || cat === "barStool" ? 85 : cat === "car" ? 480 : cat === "appliance" ? Math.max(...list.map((p) => Math.max(p.widthCm, p.depthCm) + (p.heightCm < 45 && p.widthCm < 45 ? 12 : 45)), 40) : cat === "household" ? 215 : cat === "dressingRoom" || cat === "dressingTable" ? 175 : cat === "plant" ? 130 : lights ? 170 : cat === "bathroom" ? 200 : ["shelf", "bookcase", "cabinet"].includes(cat) ? 170 : cat === "wardrobe" ? 290 : cat === "bed" ? 260 : cat === "tvPanel" || cat === "staircase" ? 270 : outdoors ? Math.max(...list.map((p) => Math.max(p.widthCm, p.depthCm) + 40), 60) : 60);
  const k = gap / 130;
  // big things: come in as close as their row allows
  const near = outdoors ? 0.62 : 1;
  // &zoom=2 comes in closer on the middle
  const zoom = Number(typeof window !== "undefined" && new URLSearchParams(location.search).get("zoom")) || 1;
  const rows = Math.ceil(list.length / cols);
  return (
    <div style={{ width: "100vw", height: "100vh", background: "#eee" }}>
      <Canvas shadows camera={{ near: cam ? 0.02 : 0.1, position: cam ? [cam[0], cam[1], cam[2]] : facing ? [0, 1.5, 1.7 * cols * k + 1] : [0, (3.2 + rows * 0.4) * k * near, (2 + rows * 1.6) * k * near], fov: 40, zoom }} onCreated={({ camera }) => cam ? camera.lookAt(cam[3], cam[4], cam[5]) : camera.lookAt(0, facing ? 0.9 : outdoors ? 0.5 : cat === "garageStorage" ? 0.8 : 0.4 * k * k, -0.2 * k)}>
        {outdoors ? (
          <OutdoorLighting room={PREVIEW_GARDEN} sky="sunny" spanM={(cols * gap) / 100} />
        ) : (
          <>
            <hemisphereLight args={evening ? ["#ffd9ae", "#6b5138", 0.35] : ["#ffffff", "#b8a990", lights ? 0.9 : 1.4]} />
            {evening ? <spotLight position={[1.4, 2.6, 2.4]} color="#ffc68a" intensity={26} angle={1} penumbra={1} castShadow shadow-bias={-0.0003} shadow-normalBias={0.02} /> : <directionalLight position={[3, 6, 4]} intensity={lights ? 1 : 2.2} castShadow shadow-bias={-0.0003} shadow-normalBias={0.02} />}
            <Studio intensity={evening ? 0.08 : 0.3} />
          </>
        )}
        <group scale={0.01}>
          {!outdoors && <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[4000, 4000]} /><meshStandardMaterial color="#e8e2d8" /></mesh>}
          {list.map((pre, i) => {
            const base = placementFromPreset(pre, { lengthCm: 500, widthCm: 500, ceilingHeightCm: 240, furniture: [] });
            const pl0 = { ...base, id: pre.id, params: open ? { ...base.params, doorsOpen: true } : filled ? { ...base.params, filled: true } : base.params };
            const { look, params, ...rest } = pre.change;
            const styled = look ? { ...pl0, ...applyLook(pl0, LOOKS.find((l) => l.id === look)!) } : pl0;
            const pl = { ...styled, ...rest, params: { ...styled.params, ...params } };
            const x = ((i % cols) - (cols - 1) / 2) * gap;
            const z = (Math.floor(i / cols) - (rows - 1) / 2) * gap;
            const y = pl.params.hanging || (cat === "plant" && pl.elevationCm > 0) ? 40 : 0;
            return <group key={pre.id} position={[x, y, z]} rotation={[0, (turn * Math.PI) / 180, 0]}><FurnitureModel p={pl} ceilingCm={240} /></group>;
          })}
        </group>
      </Canvas>
    </div>
  );
}
