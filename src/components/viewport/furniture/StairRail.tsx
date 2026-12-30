"use client";

import * as React from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { FurniturePlacement } from "@/lib/types";
import { POST_CM, nosingAt, railColours, railLayout, spindlesAlong, treadTopAt, type RailLayout, type RailRun } from "@/lib/furniture/stairRail";
import { surfaceMaterial } from "../surfaceMaterials";

/**
 * A staircase's rail: banisters and wall handrails, from railLayout. Every part
 * made of one material is merged into one mesh, so even a long run of spindles
 * costs the view a single draw.
 */

/** Bend a shape built along X (its X is distance along the run) onto the run, sheared to climb with it. */
function onRun(g: THREE.BufferGeometry, r: RailRun): THREE.BufferGeometry {
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const s = pos.getX(i);
    const w = pos.getZ(i);
    pos.setXYZ(i, r.at.x + r.dir.x * s - r.dir.z * w, nosingAt(r, s) + pos.getY(i), r.at.z + r.dir.z * s + r.dir.x * w);
  }
  g.computeVertexNormals();
  return g;
}

/** A bar from s0 to s1 along a run, between two heights above the nosing line. */
const bar = (r: RailRun, s0: number, s1: number, lo: number, hi: number, thick: number) => onRun(new THREE.BoxGeometry(s1 - s0, hi - lo, thick).translate((s0 + s1) / 2, (lo + hi) / 2, 0), r);
const roundBar = (r: RailRun, s0: number, s1: number, y: number, radius: number) => onRun(new THREE.CylinderGeometry(radius, radius, s1 - s0, 14).rotateZ(Math.PI / 2).translate((s0 + s1) / 2, y, 0), r);
const upright = (x: number, z: number, y0: number, y1: number, size: number) => new THREE.BoxGeometry(size, y1 - y0, size).translate(x, (y0 + y1) / 2, z);
const rod = (x: number, z: number, y0: number, y1: number, radius: number) => new THREE.CylinderGeometry(radius, radius, y1 - y0, 10).translate(x, (y0 + y1) / 2, z);

/** A turned spindle: square-ish ends with a vase and beads between, stretched to its height. */
const TURNED: Array<[number, number]> = [[0, 1.9], [0.14, 1.9], [0.15, 1.1], [0.17, 1.8], [0.19, 1.1], [0.3, 2], [0.42, 1.5], [0.6, 1], [0.78, 1.1], [0.8, 1.7], [0.82, 1.1], [0.84, 1.9], [1, 1.9]];
const turned = (x: number, z: number, y0: number, y1: number) => new THREE.LatheGeometry(TURNED.map(([t, r]) => new THREE.Vector2(r, t * (y1 - y0))), 10).translate(x, y0, z);

export type RailPart = Part;
type Part = "rail" | "posts" | "bars" | "glass";

export function buildRail(L: RailLayout, p: Pick<FurniturePlacement, "params">): Array<{ part: Part; geometry: THREE.BufferGeometry }> {
  const style = p.params.railStyle ?? "spindles";
  const shape = p.params.railShape ?? "square";
  const H = L.heightCm;
  const parts: Record<Part, THREE.BufferGeometry[]> = { rail: [], posts: [], bars: [], glass: [] };
  const handrail = (r: RailRun) => {
    if (shape === "round") parts.rail.push(roundBar(r, r.s0, r.s1, H - 2.6, 2.6));
    else if (shape === "flat") parts.rail.push(bar(r, r.s0, r.s1, H - 3, H, 9));
    else parts.rail.push(bar(r, r.s0, r.s1, H - 5, H, 6));
  };
  const under = H - (shape === "flat" ? 2.5 : shape === "round" ? 3 : 4.5); // just inside the handrail

  for (const r of L.banisters) {
    handrail(r);
    const each = (gap: number, make: (x: number, z: number, y0: number, y1: number) => THREE.BufferGeometry) => {
      for (const s of spindlesAlong(r, gap)) parts.bars.push(make(r.at.x + r.dir.x * s, r.at.z + r.dir.z * s, treadTopAt(r, s), nosingAt(r, s) + under));
    };
    if (style === "spindles") each(12, (x, z, y0, y1) => upright(x, z, y0, y1, 3.2));
    else if (style === "turned") each(12.5, turned);
    else if (style === "metal") each(11, (x, z, y0, y1) => rod(x, z, y0, y1, 0.7));
    else if (style === "bars") {
      const n = Math.round((H - 14) / 11);
      for (let i = 0; i < n; i++) parts.bars.push(roundBar(r, r.s0, r.s1, 10 + ((H - 14) * i) / n, 0.7));
    } else if (style === "glass") {
      const a = r.s0 + POST_CM / 2;
      const b = r.s1 - POST_CM / 2;
      const n = Math.max(1, Math.round((b - a) / 95));
      for (let i = 0; i < n; i++) parts.glass.push(bar(r, a + ((b - a) * i) / n + 0.8, a + ((b - a) * (i + 1)) / n - 0.8, 4, under, 1.2));
      parts.bars.push(bar(r, r.s0, r.s1, 2, 6, 3));
    } else {
      // a solid side: down into the steps on a flight, onto the floor of a landing
      parts.bars.push(bar(r, r.s0, r.s1, -r.rise, under, 5));
    }
  }
  const top = p.params.postTop ?? "plain";
  for (const q of L.posts) {
    const y1 = q.y1 + 5;
    parts.posts.push(upright(q.x, q.z, q.y0, y1, POST_CM));
    if (top !== "plain") parts.posts.push(upright(q.x, q.z, y1, y1 + 2, POST_CM + 2.5));
    if (top === "cap") parts.posts.push(new THREE.ConeGeometry((POST_CM / 2) * Math.SQRT2, 3, 4).rotateY(Math.PI / 4).translate(q.x, y1 + 3.5, q.z));
    if (top === "ball") parts.posts.push(new THREE.SphereGeometry(4.6, 18, 12).translate(q.x, y1 + 6, q.z));
  }
  for (const r of L.handrails) {
    handrail(r);
    for (const s of [r.s0 + 12, ...spindlesAlong(r, 95, 12), r.s1 - 12]) {
      // a bracket: out to the wall below the rail, then up into it
      const x = r.at.x + r.dir.x * s;
      const z = r.at.z + r.dir.z * s;
      const y = nosingAt(r, s) + H;
      parts.bars.push(rod(x, z, y - 9, y - 3, 0.7));
      parts.bars.push(new THREE.BoxGeometry(r.out.x ? 6 : 1.4, 1.4, r.out.z ? 6 : 1.4).translate(x + r.out.x * 3, y - 9, z + r.out.z * 3));
      parts.bars.push(new THREE.BoxGeometry(r.out.x ? 0.6 : 5, 5, r.out.z ? 0.6 : 5).translate(x + r.out.x * 5.7, y - 9, z + r.out.z * 5.7));
    }
  }
  for (const q of L.risers) parts.rail.push(rod(q.x, q.z, q.y0 - 3, q.y1 - 0.5, 2.6));

  return (Object.keys(parts) as Part[]).flatMap((part) => {
    if (!parts[part].length) return [];
    const geometry = mergeGeometries(parts[part], false);
    parts[part].forEach((g) => g.dispose());
    return geometry ? [{ part, geometry }] : [];
  });
}

export function StairRail({ p, posts }: { p: FurniturePlacement; posts: THREE.Material }) {
  const { widthCm, depthCm, heightCm, params } = p;
  const layout = React.useMemo(() => railLayout({ widthCm, depthCm, heightCm, params }), [widthCm, depthCm, heightCm, params]);
  return <Rails layout={layout} p={p} posts={posts} />;
}

type Railed = Pick<FurniturePlacement, "params" | "accentColor" | "finish">;

/** The colour and finish of a staircase's posts, for a rail drawn away from the stairs themselves. */
export function usePostMaterial(p: Railed): THREE.Material {
  const finish = p.finish?.accent;
  const posts = React.useMemo(() => surfaceMaterial(p.accentColor, finish, { roughness: 0.45, metalness: 0.05 }), [p.accentColor, finish]);
  React.useEffect(() => () => posts.dispose(), [posts]);
  return posts;
}

/** Any lengths of rail, in the look of the staircase they belong to. */
export function Rails({ layout, p, posts }: { layout: RailLayout; p: Railed; posts: THREE.Material }) {
  const { params, accentColor } = p;
  const accentFinish = p.finish?.accent;
  const built = React.useMemo(() => buildRail(layout, { params }), [layout, params]);
  React.useEffect(() => () => built.forEach((b) => b.geometry.dispose()), [built]);

  const c = railColours(params, accentColor);
  const railFinish = params.railFinish ?? (params.railColor ? "plain" : accentFinish);
  const own = !!params.barColor || c.metalBars;
  const railMat = React.useMemo(() => surfaceMaterial(c.rail, railFinish, { roughness: 0.45 }), [c.rail, railFinish]);
  const barMat = React.useMemo(() => (own ? surfaceMaterial(c.bars, undefined, { roughness: 0.4, metalness: c.metalBars ? 0.6 : 0 }) : null), [own, c.bars, c.metalBars]);
  const glassMat = React.useMemo(() => new THREE.MeshStandardMaterial({ color: "#d9ecef", roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.25, depthWrite: false }), []);
  React.useEffect(() => () => railMat.dispose(), [railMat]);
  React.useEffect(() => () => barMat?.dispose(), [barMat]);
  React.useEffect(() => () => glassMat.dispose(), [glassMat]);

  const mats: Record<Part, THREE.Material> = { rail: railMat, posts, bars: barMat ?? posts, glass: glassMat };
  return (
    <group>
      {built.map(({ part, geometry }) => (
        <mesh key={part} geometry={geometry} material={mats[part]} castShadow={part !== "glass"} receiveShadow={part !== "glass"} />
      ))}
    </group>
  );
}
