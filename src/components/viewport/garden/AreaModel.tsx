"use client";

import * as React from "react";
import * as THREE from "three";
import type { FloorMaterialId, FurniturePlacement } from "@/lib/types";
import { areaRoundHouse, liftOver, steppingStones } from "@/lib/garden/ground";
import { isGarden } from "@/lib/garden/boundaries";
import { areaPolygon, inset, outlineOf } from "@/lib/geometry/areaShape";
import { distToSegment, pointInPolygon, type Pt } from "@/lib/geometry/shape";
import { SceneRoomContext } from "../houseContext";
import { useProjectStore } from "@/lib/store/projectStore";
import { mulberry32 } from "@/lib/materials/patterns";
import { groundMaterial } from "./groundMaterial";
import { matFor } from "./gardenMaterials";
import { Kit } from "./kit";
import { KitModel } from "./KitModel";
import { planting, tint } from "./plantForms";

/** A patio, deck, path, lawn, flower bed, stepping stones or pond, in the piece's own frame (cm). */
export function AreaModel({ p }: { p: FurniturePlacement }) {
  const garden = React.useContext(SceneRoomContext);
  const lift = garden ? liftOver(p, garden.furniture) : 0;
  return lift ? <group position={[0, lift, 0]}>{model(p)}</group> : model(p);
}

function model(p: FurniturePlacement) {
  switch (p.params.area) {
    case "flowerBed":
      return <FlowerBed p={p} />;
    case "steppingStones":
      return <SteppingStones p={p} />;
    case "pond":
      return <Pond p={p} />;
    default:
      return <Plain p={p} />;
  }
}

const isDeck = (g: FloorMaterialId) => g === "deck-softwood" || g === "deck-composite";
const isRaised = (g: FloorMaterialId) => isDeck(g) || g.endsWith("paving") || !["lawn", "meadow", "artificial-grass", "gravel", "bark", "soil"].includes(g);

/** A flat top with cm UVs; round ones are ovals. */
function topGeometry(w: number, d: number, round: boolean) {
  const g: THREE.BufferGeometry = round ? new THREE.CircleGeometry(1, 72) : new THREE.PlaneGeometry(w, d);
  if (round) g.scale(w / 2, d / 2, 1);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i), -p.getZ(i));
  return g;
}

const planShape = (pts: Pt[]) => new THREE.Shape(pts.map((q) => new THREE.Vector2(q.x, -q.z)));

/** The outline an area was drawn with, and a key for it; null for a plain rectangle or oval. */
function useOwnShape(p: FurniturePlacement) {
  const key = outlineOf(p) ? JSON.stringify([p.params.outline, p.widthCm, p.depthCm]) : "";
  const pts = React.useMemo(() => (key ? areaPolygon(p) : null), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { key, pts };
}

/** A strip `t` wide just inside an outline, standing `h` high: a bed's edging. */
function rim(pts: Pt[], t: number, h: number) {
  const shape = planShape(pts);
  const hole = inset(pts, t);
  if (hole.length) shape.holes.push(new THREE.Path(hole.map((q) => new THREE.Vector2(q.x, -q.z))));
  return new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2);
}

/** The same for the pieces left round the house. */
function cutGeometry(pieces: Pt[][]) {
  const g = new THREE.ShapeGeometry(pieces.map(planShape)).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i), -p.getZ(i));
  return g;
}

function Plain({ p }: { p: FurniturePlacement }) {
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  const round = p.params.shape === "round";
  const garden = React.useContext(SceneRoomContext);
  const rooms = useProjectStore((s) => s.rooms);
  const own = useOwnShape(p);
  const clear = React.useMemo(() => (garden && isGarden(garden) ? areaRoundHouse(p, garden, rooms) : null), [garden, rooms, p]);
  // its own outline, or the pieces of it that the house leaves
  const cut = clear ?? (own.pts && [own.pts]);
  const cutKey = JSON.stringify(cut);
  const ground = p.params.ground ?? "sandstone-paving";
  const top = React.useMemo(() => (cut ? cutGeometry(cut) : topGeometry(w, d, round)), [w, d, round, cutKey]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => top.dispose(), [top]);
  const edge = p.accentColor;
  const build = () => {
    const k = new Kit(3);
    if (round && !cut) {
      const g = new THREE.CylinderGeometry(1, 1, h, 72, 1, true);
      g.scale(w / 2 - 0.05, 1, d / 2 - 0.05);
      g.translate(0, h / 2, 0);
      return k.add(isDeck(ground) ? "wood" : "render", edge, g).build();
    }
    if (cut) {
      const g = new THREE.ExtrudeGeometry(cut.map(planShape), { depth: h - 0.4, bevelEnabled: false }).rotateX(-Math.PI / 2);
      return (isRaised(ground) ? k.add(isDeck(ground) ? "wood" : "render", edge, g) : k.add("soil", "#5a4636", g)).build();
    }
    if (!isRaised(ground)) return k.box("soil", "#5a4636", -w / 2, w / 2, 0, h - 0.4, -d / 2, d / 2).build();
    const mat = isDeck(ground) ? "wood" : "render";
    const t = isDeck(ground) ? 2.5 : 1;
    for (const s of [-1, 1]) {
      k.box(mat, edge, -w / 2, w / 2, 0, h - 0.05, s > 0 ? d / 2 - t : -d / 2, s > 0 ? d / 2 : -d / 2 + t);
      k.box(mat, edge, s > 0 ? w / 2 - t : -w / 2, s > 0 ? w / 2 : -w / 2 + t, 0, h - 0.05, -d / 2 + t, d / 2 - t);
    }
    return k.build();
  };
  return (
    <>
      <mesh geometry={top} position={[0, h, 0]} material={groundMaterial(ground)} receiveShadow castShadow={h > 8} />
      <KitModel id={JSON.stringify([w, d, h, round, ground, edge, cutKey])} build={build} />
    </>
  );
}

function FlowerBed({ p }: { p: FurniturePlacement }) {
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  const round = p.params.shape === "round";
  const own = useOwnShape(p);
  const ground = p.params.ground ?? "soil";
  const top = React.useMemo(() => (own.pts ? cutGeometry([own.pts]) : topGeometry(w - 5, d - 5, round)), [w, d, round, own.pts]);
  React.useEffect(() => () => top.dispose(), [top]);
  const build = () => {
    const k = new Kit(11);
    if (own.pts) {
      const pts = own.pts;
      k.add("wood", "#8a6a4a", rim(pts, 3, h));
      const inside = (x: number, z: number, margin: number) => pointInPolygon(pts, { x, z }, 0) && !pts.some((a, i) => distToSegment({ x, z }, a, pts[(i + 1) % pts.length]) < margin + 5);
      planting(k, w, d, h - 2, 52, "#5d8a3e", p.accentColor, 17, 0.8, false, inside);
      return k.build();
    }
    if (round) {
      const n = Math.max(12, Math.round((Math.PI * (w + d)) / 2 / 21));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        k.box("brick", "#a4553c", Math.cos(a) * (w / 2 - 5) - 5, Math.cos(a) * (w / 2 - 5) + 5, 0, h, Math.sin(a) * (d / 2 - 5) - 10, Math.sin(a) * (d / 2 - 5) + 10, { rot: [0, -a, 0] });
      }
    } else {
      for (const s of [-1, 1]) {
        k.box("wood", "#8a6a4a", -w / 2, w / 2, 0, h, s > 0 ? d / 2 - 3 : -d / 2, s > 0 ? d / 2 : -d / 2 + 3);
        k.box("wood", "#8a6a4a", s > 0 ? w / 2 - 3 : -w / 2, s > 0 ? w / 2 : -w / 2 + 3, 0, h, -d / 2 + 3, d / 2 - 3);
      }
    }
    planting(k, w - 14, d - 14, h - 2, 52, "#5d8a3e", p.accentColor, 17, 0.8, round);
    return k.build();
  };
  return (
    <>
      <mesh geometry={top} position={[0, h - 1.5, 0]} material={groundMaterial(ground)} receiveShadow />
      <KitModel id={JSON.stringify([w, d, h, round, p.accentColor, own.key])} build={build} />
    </>
  );
}

function SteppingStones({ p }: { p: FurniturePlacement }) {
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  const stones = React.useMemo(() => {
    const rand = mulberry32(5);
    return steppingStones(w, d).map(({ x, z, r: most }) => {
      const r = Math.min(most, 24 + rand() * 4);
      const pts = Array.from({ length: 11 }, (_, k) => {
        const a = (k / 11) * Math.PI * 2;
        const q = r * (0.86 + rand() * 0.16);
        return new THREE.Vector2(Math.cos(a) * q, Math.sin(a) * q * 0.86);
      });
      const shape = new THREE.Shape();
      shape.setFromPoints(new THREE.SplineCurve([...pts, pts[0]]).getPoints(40));
      const g = new THREE.ExtrudeGeometry(shape, { depth: h - 0.6, bevelEnabled: true, bevelSize: 0.6, bevelThickness: 0.6, bevelSegments: 2 });
      g.rotateX(-Math.PI / 2);
      const off = rand() * 200;
      const uv = g.attributes.uv;
      for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * 0.55 + off, uv.getY(j) * 0.55 + off);
      return { g, x, z };
    });
  }, [w, d, h]);
  React.useEffect(() => () => stones.forEach((s) => s.g.dispose()), [stones]);
  return (
    <>
      {stones.map((s, i) => (
        <mesh key={i} geometry={s.g} position={[s.x, 0, s.z]} material={groundMaterial(p.params.ground ?? "sandstone-paving")} castShadow receiveShadow />
      ))}
    </>
  );
}

/** Points about `gap` apart all the way round an outline. */
function alongEdge(pts: Pt[], gap: number): Pt[] {
  const sides = pts.map((a, i) => ({ a, b: pts[(i + 1) % pts.length] })).map((s) => ({ ...s, l: Math.hypot(s.b.x - s.a.x, s.b.z - s.a.z) }));
  const total = sides.reduce((n, s) => n + s.l, 0);
  const n = Math.max(3, Math.round(total / gap));
  const out: Pt[] = [];
  let done = 0;
  for (const s of sides) {
    for (let at = Math.ceil((done * n) / total - 1e-9); (at * total) / n < done + s.l && out.length < n; at++) {
      const t = ((at * total) / n - done) / s.l;
      out.push({ x: s.a.x + (s.b.x - s.a.x) * t, z: s.a.z + (s.b.z - s.a.z) * t });
    }
    done += s.l;
  }
  return out;
}

function Pond({ p }: { p: FurniturePlacement }) {
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  const round = p.params.shape === "round";
  const own = useOwnShape(p);
  // where the ring of stones runs: the water's edge
  const shore = React.useMemo(() => own.pts && inset(own.pts, 12), [own.pts]);
  const water = React.useMemo(() => {
    const g = shore?.length ? cutGeometry([shore]) : topGeometry(w - 24, d - 24, round);
    const n = g.attributes.position.count;
    const c = new THREE.Color("#2c4a44");
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat()), 3));
    return g;
  }, [w, d, round, shore]);
  React.useEffect(() => () => water.dispose(), [water]);
  const build = () => {
    const k = new Kit(23);
    const stone = (x: number, z: number) => {
      const r = k.between(9, 13);
      k.pad("render", tint(p.accentColor, k.between(-0.12, 0.18)), x - r, x + r, -2, h * k.between(0.7, 1), z - r * 0.8, z + r * 0.8, 4.5, { rot: [0, k.between(0, 3), 0] });
    };
    if (shore?.length) alongEdge(shore, 25).forEach((q) => stone(q.x, q.z));
    else {
      const per = round ? (Math.PI * (w + d)) / 2 : 2 * (w + d);
      const n = Math.round(per / 27);
      for (let i = 0; i < n; i++) {
        let x: number;
        let z: number;
        if (round) {
          const a = (i / n) * Math.PI * 2;
          [x, z] = [Math.cos(a) * (w / 2 - 12), Math.sin(a) * (d / 2 - 12)];
        } else {
          let u = (i / n) * per;
          [x, z] = u < w ? [u - w / 2, -d / 2 + 12] : (u -= w) < d ? [w / 2 - 12, u - d / 2] : (u -= d) < w ? [w / 2 - u, d / 2 - 12] : [-w / 2 + 12, d / 2 - (u - w)];
          x = THREE.MathUtils.clamp(x, -w / 2 + 13, w / 2 - 13);
          z = THREE.MathUtils.clamp(z, -d / 2 + 13, d / 2 - 13);
        }
        stone(x, z);
      }
    }
    // lily pads, a flower, and reeds at the back
    const rand = mulberry32(8);
    const wet = (x: number, z: number) => !shore?.length || (pointInPolygon(shore, { x, z }, 0) && !shore.some((a, i) => distToSegment({ x, z }, a, shore[(i + 1) % shore.length]) < 16));
    for (let i = 0; i < 9; i++) {
      let [x, z] = [(rand() - 0.5) * w * 0.5, (rand() - 0.1) * d * 0.42];
      for (let t = 0; t < 20 && !wet(x, z); t++) [x, z] = [(rand() - 0.5) * w, (rand() - 0.5) * d];
      if (!wet(x, z)) continue;
      k.drum("felt", "#4f7d3e", [x, h * 0.45 + 0.3, z], 7 + rand() * 6, 0.4, 18);
      if (i % 4 === 0) k.leaves("bloom", "#f3c6d2", [{ at: new THREE.Vector3(x, h * 0.45 + 4, z), out: new THREE.Vector3(0, 1, 0), size: 11, light: 1 }]);
    }
    // in a pond of its own shape, the reeds stand at the back corner of the water
    const back = shore?.length ? shore.reduce((m, q) => (q.z < m.z ? q : m)) : null;
    const reeds = Array.from({ length: 12 }, () => ({ at: new THREE.Vector3((rand() - 0.7) * w * 0.35, 0, -d * 0.34 + rand() * 12), out: new THREE.Vector3(0, 1, 0), size: 55 + rand() * 25, light: 0.9 }));
    if (back) reeds.forEach((r, i) => r.at.set(back.x + ((i % 4) - 1.5) * 9, 0, back.z + 10 + Math.floor(i / 4) * 7));
    k.leaves("blade", "#6f8f48", back ? reeds.filter((r) => pointInPolygon(shore!, r.at, 0)) : reeds, { upright: true });
    return k.build();
  };
  return (
    <>
      <mesh geometry={water} position={[0, h * 0.45, 0]} material={matFor("water")} receiveShadow />
      <KitModel id={JSON.stringify([w, d, h, round, p.accentColor, own.key])} build={build} />
    </>
  );
}
