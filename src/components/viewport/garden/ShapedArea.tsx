"use client";

import * as React from "react";
import type { FurniturePlacement } from "@/lib/types";
import { areaRoundHouse, dugOutOf, groundAt, housesOn, unevenRound } from "@/lib/garden/ground";
import { isGarden } from "@/lib/garden/boundaries";
import { borderColorOf, isDeck, isLaid, layingOf } from "@/lib/garden/laying";
import { digsIn, isShaped, sideWallDef, stepOutline, stepsIn, surfaceOf, terrainOf } from "@/lib/garden/terrain";
import { areaPolygon, areaPolygonInPlan, cutShape, fromPlan, inset, toPlan } from "@/lib/geometry/areaShape";
import { drawnIn } from "@/lib/geometry/edging";
import { pointInPolygon, type Pt } from "@/lib/geometry/shape";
import { useProjectStore } from "@/lib/store/projectStore";
import { SceneRoomContext } from "../houseContext";
import { cutGeometry, edging, isRaised } from "./AreaModel";
import { borderGeometry, drape, sweep } from "./edgeForms";
import type { MatName } from "./gardenMaterials";
import { groundAs } from "./groundMaterial";
import { Kit } from "./kit";
import { KitModel } from "./KitModel";
import { tint } from "./plantForms";

/** Garden areas that go up and down: raised, dug out, sloping and banked ground with the walls that hold it, and steps. */

type Height = (q: Pt) => number;

/** Is this area drawn here: not flat, held by a wall, dug into, or lying on ground that isn't level? */
export const goesUpAndDown = (p: FurniturePlacement, all: FurniturePlacement[]): boolean =>
  (p.params.area ?? "plain") === "plain" && (isShaped(p) || (!!p.params.sideWall && p.params.sideWall !== "none") || dugOutOf(p, all).length > 0 || unevenRound(p, all).some(isShaped));

/** An outline with a corner just either side of where each opening starts and ends, so a wall stops cleanly there. */
function split(poly: Pt[], openings: Pt[][]): Pt[] {
  return poly.flatMap((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    const at = openings
      .flatMap((o) =>
        o.map((c, k) => {
          const d = o[(k + 1) % o.length];
          const den = (b.x - a.x) * (d.z - c.z) - (b.z - a.z) * (d.x - c.x);
          if (Math.abs(den) < 1e-9) return -1;
          const t = ((c.x - a.x) * (d.z - c.z) - (c.z - a.z) * (d.x - c.x)) / den;
          const u = ((c.x - a.x) * (b.z - a.z) - (c.z - a.z) * (b.x - a.x)) / den;
          return u >= 0 && u <= 1 ? t * l : -1;
        }),
      )
      .filter((t) => t > 1 && t < l - 1)
      .sort((m, n) => m - n)
      .filter((t, k, all) => !k || t - all[k - 1] > 1);
    return [a, ...at.flatMap((t) => [t - 0.1, t + 0.1]).map((t) => ({ x: a.x + ((b.x - a.x) * t) / l, z: a.z + ((b.z - a.z) * t) / l }))];
  });
}

/** The face of a wall between two heights, `d` in from the edge. Sleepers show the joint between one and the next. */
function face(k: Kit, mat: MatName, color: string, pts: Pt[], d: number, foot: Height, head: Height, inward: boolean, range: [number, number], holes: Pt[][]) {
  const o = { holes };
  const s = inward ? -1 : 1;
  const line = (run: [number, Height][]) => sweep(pts, inward ? [...run].reverse() : run, o);
  if (mat !== "wood") return void k.add(mat, color, line([[d, foot], [d, head]]));
  const course = 20;
  for (let i = Math.floor(range[0] / course); i * course < range[1]; i++) {
    const at = (y: number): Height => (q) => Math.min(head(q), Math.max(foot(q), y));
    const [a, b] = [i * course, (i + 1) * course];
    k.add(mat, tint(color, ((i * 7) % 5) * 0.03 - 0.06), line([[d + s * 0.9, at(a)], [d, at(a + 0.9)], [d, at(b - 0.9)], [d + s * 0.9, at(b)]]));
  }
}

export function ShapedArea({ p }: { p: FurniturePlacement }) {
  const garden = React.useContext(SceneRoomContext);
  const rooms = useProjectStore((s) => s.rooms);
  const all = garden?.furniture;
  const ground = p.params.ground ?? "sandstone-paving";
  const laying = p.params.laying;
  const l = isLaid(ground) ? layingOf(ground, laying) : null;

  const around = React.useMemo(() => {
    const areas = (all ?? []).filter((f) => f.category === "gardenArea");
    const near = unevenRound(p, areas);
    const houses = garden && isGarden(garden) && areaRoundHouse(p, garden, rooms) ? housesOn(p, garden, rooms) : [];
    const pits = dugOutOf(p, areas).map((o) => areaPolygonInPlan(o).map((q) => fromPlan(p, q)));
    // where a flight of steps comes up to it, the wall runs level with the ground, with nothing to step over
    const openings = areas
      .filter((o) => o.params.area === "steps" && Math.hypot(o.xCm - p.xCm, o.zCm - p.zCm) < (Math.hypot(o.widthCm, o.depthCm) + Math.hypot(p.widthCm, p.depthCm)) / 2)
      .map((o) => {
        const [x, z] = [o.widthCm / 2, o.depthCm / 2];
        return [{ x: -x, z: -z - 45 }, { x, z: -z - 45 }, { x, z: -z + 45 }, { x: -x, z: -z + 45 }].map((q) => fromPlan(p, toPlan(o, q)));
      });
    return { near, out: [...houses, ...pits], openings };
  }, [all, garden, rooms, p]);
  // everything its shape depends on; the rest of the garden can change without making it again
  const key = JSON.stringify([p.widthCm, p.depthCm, p.heightCm, p.elevationCm, p.rotationDeg, p.xCm, p.zCm, p.params, p.accentColor, around.out, around.openings, around.near.map((o) => [o.xCm, o.zCm, o.rotationDeg, o.widthCm, o.depthCm, o.heightCm, o.elevationCm, o.params.terrain, o.params.outline, o.params.shape])]);

  const made = React.useMemo(() => {
    const { near, out, openings } = around;
    const poly = p.params.sideWall ? split(areaPolygon(p), openings) : areaPolygon(p);
    const surface = surfaceOf(p);
    const h = surface.at;
    /** The ground beside it, above or below its own base. */
    const beside: Height = near.length
      ? (q) => {
          const at = toPlan(p, q);
          return groundAt(at.x, at.z, near) - p.elevationCm;
        }
      : () => 0;
    const dug = digsIn(p);
    const bank = terrainOf(p).bankCm ?? 0;
    const def = sideWallDef(bank ? "none" : p.params.sideWall);
    const wall = def.widthCm ? drawnIn(poly, def.widthCm) : null;
    // the ground round it: what it is dug down from, or built up from
    const foot: Height = dug ? (q) => Math.max(0, beside(q)) : (q) => Math.min(0, beside(q));
    const paved = isRaised(ground);
    const inner = wall?.inner ?? poly;
    const pieces: { geometry: ReturnType<typeof drape>; look: "ground" | "border" | "bank" }[] = [];
    const lay = (flat: Pt[][], look: "ground" | "border" | "bank", straight = surface.straight) => {
      if (flat.length) pieces.push({ geometry: drape(cutGeometry(flat), h, straight), look });
    };
    if (bank && paved) {
      const level = inset(poly, bank);
      lay(cutShape(poly, [...(level.length ? [level] : []), ...out]), "bank", false);
      if (level.length) lay(out.length ? cutShape(level, out) : [level], "ground");
    } else {
      const wide = l && laying?.edge === "border" ? laying.borderCm ?? (l.kind === "deck" ? l.wideCm : 20) : 0;
      const row = wide ? drawnIn(inner, wide) : null;
      const middle = row?.inner ?? inner;
      lay(out.length ? cutShape(middle, out) : [middle], "ground");
      if (row) pieces.push({ geometry: drape(borderGeometry(row, out), h, surface.straight), look: "border" });
    }

    const k = new Kit(3);
    const range: [number, number] = [Math.min(surface.low, 0, ...near.map((o) => o.elevationCm - p.elevationCm + surfaceOf(o).low)) - 2, Math.max(surface.top, ...(dug ? poly.map(foot) : [0])) + 1];
    if (wall) {
      const color = p.params.sideWallColor ?? def.color;
      const mat: MatName = ({ brick: "brick", stone: "stone", render: "render", sleepers: "wood" } as const)[def.id as "brick"];
      const upTo: Height = (q) => Math.max(h(q), dug ? foot(q) : -Infinity);
      /** Where there's next to nothing to hold up, the wall runs out level with the ground. */
      const much: Height = (q) => openings.some((o) => pointInPolygon(o, q, 0)) ? 0 : Math.min(1, Math.abs(h(q) - foot(q)) / 12);
      const head: Height = (q) => upTo(q) + (def.capCm ? 0 : 2 * much(q));
      face(k, mat, color, poly, 0, (q) => (h(q) >= foot(q) ? foot(q) : foot(q) - 1), head, false, [range[0], range[1] + 3], out);
      face(k, mat, color, poly, def.widthCm, (q) => h(q) - 1, head, true, [range[0], range[1] + 3], out);
      if (def.capCm) {
        const t = def.widthCm;
        const over = def.id === "render" ? 1.5 : 2.5;
        const cap: Height = (q) => upTo(q) + 0.1 + def.capCm * much(q);
        k.add("render", def.id === "brick" ? "#c9c2b4" : tint(color, -0.08), sweep(poly, [[0, head], [-over, head], [-over, cap], [t + over, cap], [t + over, head], [t, head]], { holes: out }));
      } else k.add(mat, tint(color, 0.05), sweep(poly, [[0, head], [def.widthCm, head]], { holes: out }));
    } else if (!bank) {
      const mat: MatName = paved ? (isDeck(ground) ? "wood" : "render") : "soil";
      const side = paved ? p.accentColor : "#5a4636";
      const slab = l ? Math.min(l.thicknessCm, p.heightCm) : 0;
      // the paving itself shows at the edge, above what it is laid on
      const under: Height = slab && !dug ? (q) => Math.max(foot(q), h(q) - slab) : h;
      k.add(mat, side, sweep(poly, [[0, foot], [0, under]], { holes: out }));
      if (slab && !dug) k.add(mat, laying?.edge === "border" ? borderColorOf(l!.color, laying.borderColor) : l!.color, sweep(poly, [[0, under], [0, h]], { holes: out }));
      if (!paved && p.params.bedEdge && !isShaped(p)) edging(k, poly, p, p.heightCm + 2, out, 0.2);
    } else if (near.length) k.add("soil", "#5a4636", sweep(poly, [[0, foot], [0, h]], { holes: out }));
    return { pieces, parts: k.build() };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => made.pieces.forEach((g) => g.geometry.dispose()), [made]);

  const lawn = garden?.floorMaterial === "meadow" ? "meadow" : "lawn";
  const looks = {
    ground: groundAs(ground, laying),
    border: l && laying ? groundAs(ground, { ...laying, color: borderColorOf(l.color, laying.borderColor), pattern: "straight", longCm: l.kind === "deck" ? 240 : Math.max(20, Math.min(90, l.longCm)), wideCm: laying.borderCm ?? 20, turnDeg: 0 }) : groundAs(ground, laying),
    bank: groundAs(lawn, garden && garden.floorMaterial === lawn ? garden.floorLaying : undefined),
  };
  return (
    <>
      {made.pieces.map((g, i) => (
        <mesh key={i} geometry={g.geometry} material={looks[g.look]} receiveShadow castShadow />
      ))}
      <KitModel id={key} build={() => made.parts} />
    </>
  );
}

/** A flight of steps, the bottom one at the front. */
export function Steps({ p }: { p: FurniturePlacement }) {
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  const ground = p.params.ground ?? "sandstone-paving";
  const paved = isRaised(ground);
  const l = isLaid(ground) ? layingOf(ground, p.params.laying) : null;
  const n = stepsIn(p);
  const def = sideWallDef(p.params.sideWall);
  const wallColor = p.params.sideWallColor ?? def.color;
  const key = JSON.stringify([w, d, h, n, p.params.shape, ground, p.params.laying, p.accentColor, def.id, wallColor]);
  const made = React.useMemo(() => {
    const rise = h / n;
    /** How far a tread stands out over the riser under it, and how thick it is. */
    const nose = paved ? 2 : 0;
    const slab = paved ? Math.min(4, rise * 0.4) : 0;
    const k = new Kit(3);
    const mat: MatName = def.id === "none" ? (isDeck(ground) ? "wood" : paved ? "render" : "wood") : ({ brick: "brick", stone: "stone", render: "render", sleepers: "wood" } as const)[def.id as "brick"];
    const riser = def.id === "none" ? (paved ? p.accentColor : "#8a6a4a") : wallColor;
    const edge = l?.color ?? p.accentColor;
    const treads = Array.from({ length: n }, (_, i) => {
      const pts = stepOutline(p, i);
      const top = rise * (i + 1);
      const set = nose ? drawnIn(pts, nose)?.inner ?? pts : pts;
      k.add(mat, riser, sweep(set, [[0, rise * i - (i ? 1 : 0)], [0, top - slab]]));
      if (slab) k.add(isDeck(ground) ? "wood" : "render", edge, sweep(pts, [[nose, top - slab], [0, top - slab], [0, top - 0.5], [0.5, top]]));
      // held by a sleeper or a brick along the front, with gravel, grass or bark behind it
      if (!paved) k.add(mat, tint(riser, 0.06), sweep(pts, [[0, top], [Math.min(8, d / n / 3), top + 0.6], [Math.min(8, d / n / 3), top - 1]]));
      const next = i < n - 1 ? stepOutline(p, i + 1) : null;
      const cut = next ? cutShape(pts, [nose ? drawnIn(next, nose + 0.5)?.inner ?? next : next]) : [pts];
      return { geometry: cutGeometry(cut), y: top };
    });
    return { treads, parts: k.build() };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => made.treads.forEach((t) => t.geometry.dispose()), [made]);
  return (
    <>
      {made.treads.map((t, i) => (
        <mesh key={i} geometry={t.geometry} position={[0, t.y, 0]} material={groundAs(ground, p.params.laying)} receiveShadow castShadow />
      ))}
      <KitModel id={key} build={() => made.parts} />
    </>
  );
}
