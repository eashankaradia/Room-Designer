"use client";

import * as React from "react";
import * as THREE from "three";
import type { FloorMaterialId, FurniturePlacement } from "@/lib/types";
import { areaRoundHouse, groundArea, groundAt, housesOn, liftOver, steppingStones } from "@/lib/garden/ground";
import { isGarden } from "@/lib/garden/boundaries";
import { isShaped } from "@/lib/garden/terrain";
import { areaPolygon, cutShape, inset, outlineOf, toPlan } from "@/lib/geometry/areaShape";
import { distToSegment, pointInPolygon, type Pt } from "@/lib/geometry/shape";
import { SceneRoomContext } from "../houseContext";
import { useProjectStore } from "@/lib/store/projectStore";
import { mulberry32 } from "@/lib/materials/patterns";
import { drawnIn } from "@/lib/geometry/edging";
import { borderColorOf, edgingDef, isDeck, isLaid, layingOf } from "@/lib/garden/laying";
import { borderGeometry, sweep } from "./edgeForms";
import { groundAs } from "./groundMaterial";
import { matFor } from "./gardenMaterials";
import { Kit } from "./kit";
import { BED_SEASON, seasonFor } from "@/lib/garden/seasons";
import { KitModel } from "./KitModel";
import { planting, tint } from "./plantForms";
import { ShapedArea, Steps, goesUpAndDown } from "./ShapedArea";

/** A patio, deck, path, lawn, flower bed, stepping stones or pond, in the piece's own frame (cm). */
export function AreaModel({ p }: { p: FurniturePlacement }) {
  const garden = React.useContext(SceneRoomContext);
  const lift = garden ? liftOver(p, garden.furniture) : 0;
  const shown = goesUpAndDown(p, garden?.furniture ?? []) ? <ShapedArea p={p} /> : p.params.area === "steps" ? <Steps p={p} /> : model(p);
  return lift ? <group position={[0, lift, 0]}>{shown}</group> : shown;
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
      return p.params.laying && isLaid(p.params.ground ?? "sandstone-paving") ? <Laid p={p} /> : <Plain p={p} />;
  }
}

export const isRaised = (g: FloorMaterialId) => !["lawn", "meadow", "artificial-grass", "gravel", "bark", "soil", "decorative-stone"].includes(g);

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
export function cutGeometry(pieces: Pt[][]) {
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
  const held = !isRaised(ground) && p.params.bedEdge;
  const houses = held && clear && garden ? housesOn(p, garden, rooms) : [];
  const build = () => {
    const k = new Kit(3);
    if (held) edging(k, areaPolygon(p), p, h + 2, houses, 0.2); // just proud of the ground's own side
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
      <mesh geometry={top} position={[0, h, 0]} material={groundAs(ground, p.params.laying)} receiveShadow castShadow={h > 8} />
      <KitModel id={JSON.stringify([w, d, h, round, ground, edge, cutKey, held, p.params.bedEdgeColor])} build={build} />
    </>
  );
}

/** The strip that holds in a bed, a lawn or gravel. */
export function edging(k: Kit, pts: Pt[], p: FurniturePlacement, top: number, holes: Pt[][] = [], out = 0) {
  const id = p.params.bedEdge ?? "none";
  const def = edgingDef(id);
  if (!def.widthCm) return;
  const color = p.params.bedEdgeColor ?? def.color;
  const t = def.widthCm;
  const mat = ({ timber: "wood", sleepers: "wood", brick: "brick", stone: "stone", steel: "metal" } as const)[id as "timber"];
  const r = Math.min(id === "steel" ? 0.2 : id === "stone" ? 1.6 : 0.6, top / 3);
  k.add(mat, color, sweep(pts, [[-out, 0], [-out, top - r], [r, top], [t - r, top], [t, top - r], [t, 0]], { holes }));
}

/** Paving or decking whose colour, size, pattern or edge has been chosen. */
function Laid({ p }: { p: FurniturePlacement }) {
  const { heightCm: h, accentColor: riser } = p;
  const garden = React.useContext(SceneRoomContext);
  const rooms = useProjectStore((s) => s.rooms);
  const ground = p.params.ground ?? "sandstone-paving";
  const laying = p.params.laying!;
  const l = layingOf(ground, laying)!;
  const poly = React.useMemo(() => areaPolygon(p), [p]);
  const houses = React.useMemo(() => (garden && isGarden(garden) && areaRoundHouse(p, garden, rooms) ? housesOn(p, garden, rooms) : []), [garden, rooms, p]);
  const edge = laying.edge ?? "plain";
  const wide = edge === "border" ? laying.borderCm ?? (l.kind === "deck" ? l.wideCm : 20) : 0;
  const slab = Math.min(l.thicknessCm, h);
  const nose = edge === "bullnose" ? Math.min(slab / 2, 2.5) : 0;
  const key = JSON.stringify([poly, houses, wide, slab, nose, h, riser, l.color, l.kind]);
  const { top, border } = React.useMemo(() => {
    const row = wide || nose ? drawnIn(poly, wide || nose) : null;
    const inner = row?.inner ?? poly;
    return { top: cutGeometry(houses.length ? cutShape(inner, houses) : [inner]), border: wide && row ? borderGeometry(row, houses) : null };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(
    () => () => {
      top.dispose();
      border?.dispose();
    },
    [top, border],
  );
  const build = () => {
    const k = new Kit(3);
    const mat = l.kind === "deck" ? "wood" : "render";
    const o = { holes: houses };
    if (h - slab > 0.1) k.add(mat, riser, sweep(poly, [[0, 0], [0, h - slab]], o));
    // too narrow to round over: a plain edge
    const r = nose && drawnIn(poly, nose) ? nose : 0;
    const shade = edge === "border" ? borderColorOf(l.color, laying.borderColor) : l.color;
    if (r) k.add(mat, shade, sweep(poly, [[0, h - slab], ...Array.from({ length: 6 }, (_, i): [number, number] => [r * (1 - Math.cos((i / 5) * Math.PI * 0.5)), h - r + r * Math.sin((i / 5) * Math.PI * 0.5)])], { ...o, smooth: true }));
    else k.add(mat, shade, sweep(poly, [[0, h - slab], [0, h]], o));
    return k.build();
  };
  const borderLook = { ...laying, color: borderColorOf(l.color, laying.borderColor), pattern: "straight" as const, longCm: l.kind === "deck" ? 240 : Math.max(20, Math.min(90, l.longCm)), wideCm: wide || 20, turnDeg: 0 };
  return (
    <>
      <mesh geometry={top} position={[0, h, 0]} material={groundAs(ground, laying)} receiveShadow castShadow={h > 8} />
      {border && <mesh geometry={border} position={[0, h, 0]} material={groundAs(ground, borderLook)} receiveShadow />}
      <KitModel id={key + edge + (laying.borderColor ?? "")} build={build} />
    </>
  );
}

function FlowerBed({ p }: { p: FurniturePlacement }) {
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  const round = p.params.shape === "round";
  const room = React.useContext(SceneRoomContext);
  const season = seasonFor(room?.plantView, room?.lighting.sunTime?.season);
  const own = useOwnShape(p);
  const ground = p.params.ground ?? "soil";
  const edge = p.params.bedEdge;
  const around = edge ? edgingDef(edge).widthCm : 0;
  const top = React.useMemo(() => (own.pts || edge ? cutGeometry([own.pts ?? areaPolygon(p)]) : topGeometry(w - 5, d - 5, round)), [w, d, round, own.pts, edge]);
  React.useEffect(() => () => top.dispose(), [top]);
  const build = () => {
    const k = new Kit(11);
    if (season) k.growing = { ...BED_SEASON[season], density: 1 };
    if (edge) {
      const pts = areaPolygon(p);
      edging(k, pts, p, h);
      const inside = (x: number, z: number, margin: number) => pointInPolygon(pts, { x, z }, 0) && !pts.some((a, i) => distToSegment({ x, z }, a, pts[(i + 1) % pts.length]) < margin + around + 2);
      planting(k, w, d, h - 2, 52, "#5d8a3e", p.accentColor, 17, 0.8, false, inside);
      return k.build();
    }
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
      <mesh geometry={top} position={[0, h - 1.5, 0]} material={groundAs(ground, p.params.laying)} receiveShadow />
      <KitModel id={JSON.stringify([w, d, h, round, p.accentColor, own.key, edge, p.params.bedEdgeColor, season])} build={build} />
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
  // on a slope each lies on the ground where it is
  const others = React.useContext(SceneRoomContext)?.furniture.filter((o) => o.category === "gardenArea" && isShaped(o)) ?? [];
  const lie = (q: Pt) => {
    if (!others.length) return 0;
    const at = toPlan(p, q);
    const on = groundArea(at.x, at.z, others);
    return on ? groundAt(at.x, at.z, others) - p.elevationCm : 0;
  };
  return (
    <>
      {stones.map((s, i) => (
        <mesh key={i} geometry={s.g} position={[s.x, lie(s), s.z]} material={groundAs(p.params.ground ?? "sandstone-paving", p.params.laying)} castShadow receiveShadow />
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
