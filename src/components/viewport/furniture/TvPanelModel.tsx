"use client";

import * as React from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { FurniturePlacement } from "@/lib/types";
import { alongWallOf, wallFacedBy } from "@/lib/geometry/wallPlace";
import { SceneRoomContext } from "../houseContext";
import { setGrain } from "./board";
import { panelStrips, panelStyleOf } from "@/lib/furniture/tvPanel";

/**
 * A TV panel: strips, ribs, slabs, framed panels, padding or a plain board on a
 * thin backing. The front is one merged mesh, however many strips it has.
 *
 * It is built with the strips lying along X and the mesh is turned upright, so
 * wood grain (which runs along X) always follows the strips.
 */

type Solid = { u0: number; u1: number; v0: number; v1: number; n0: number; n1: number; round?: number };

function box({ u0, u1, v0, v1, n0, n1, round = 0 }: Solid): THREE.BufferGeometry {
  const w = u1 - u0;
  const h = v1 - v0;
  const d = n1 - n0;
  const r = Math.min(round, w / 2.01, h / 2.01, d / 2.01);
  const g = r > 0.1 ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d);
  g.translate((u0 + u1) / 2, (v0 + v1) / 2, (n0 + n1) / 2);
  return g.index ? g.toNonIndexed() : g;
}

/** A rounded rib lying along X: half a tube, squashed to `depth`. */
function rib(len: number, v0: number, width: number, n0: number, depth: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 1, len, 10, 1, false, 0, Math.PI);
  // the half tube bulges towards +X; lay it along X and turn the bulge to face +Z
  g.rotateY(-Math.PI / 2);
  g.rotateZ(Math.PI / 2);
  g.scale(1, width / 2, depth);
  g.translate(0, v0 + width / 2, n0);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

/** Front and backing of a panel `len` along the strips and `span` across them, centred, `depth` deep from z = 0. */
export function panelGeometry(params: FurniturePlacement["params"], len: number, span: number, depth: number) {
  const style = panelStyleOf(params);
  const { count, pitch } = panelStrips(style, !!params.panelWide, span);
  const L = len / 2;
  const S = span / 2;
  const at = (i: number) => -S + i * pitch;
  const front: THREE.BufferGeometry[] = [];
  let backing = depth * 0.45;
  if (style === "plain") {
    backing = 0;
    front.push(box({ u0: -L, u1: L, v0: -S, v1: S, n0: 0, n1: depth, round: 0.4 }));
  } else if (style === "slats") {
    const gap = pitch * 0.32;
    for (let i = 0; i < count; i++) front.push(box({ u0: -L, u1: L, v0: at(i) + (i ? gap / 2 : 0), v1: at(i + 1) - (i < count - 1 ? gap / 2 : 0), n0: backing, n1: depth }));
  } else if (style === "fluted") {
    for (let i = 0; i < count; i++) front.push(rib(len, at(i), pitch, backing, depth - backing));
  } else if (style === "padded") {
    backing = Math.min(1.2, depth * 0.3);
    for (let i = 0; i < count; i++) front.push(box({ u0: -L, u1: L, v0: at(i) + 0.05, v1: at(i + 1) - 0.05, n0: backing, n1: depth, round: Math.min(pitch * 0.3, (depth - backing) * 0.48) }));
  } else if (style === "slabs") {
    backing = depth * 0.7;
    const j = 0.35;
    const rows = Math.max(1, Math.round(len / (params.panelWide ? 240 : 120)));
    for (let i = 0; i < count; i++)
      for (let k = 0; k < rows; k++)
        front.push(box({ u0: -L + (k * len) / rows + (k ? j : 0), u1: -L + ((k + 1) * len) / rows - (k < rows - 1 ? j : 0), v0: at(i) + (i ? j : 0), v1: at(i + 1) - (i < count - 1 ? j : 0), n0: backing, n1: depth }));
  } else {
    // framed panels: rails and stiles, and in each frame a board set back from them with a thin shadow line round it
    const base = depth * 0.55;
    backing = depth * 0.25;
    const line = 0.7;
    const rail = Math.min(8, len / 6, pitch / 4);
    front.push(box({ u0: -L, u1: -L + rail, v0: -S, v1: S, n0: backing, n1: depth }), box({ u0: L - rail, u1: L, v0: -S, v1: S, n0: backing, n1: depth }));
    const edge = (i: number) => (i === 0 ? at(0) + rail : i === count ? at(count) - rail : at(i));
    for (let i = 0; i <= count; i++) {
      const c = at(i);
      const v0 = i === 0 ? c : i === count ? c - rail : c - rail / 2;
      front.push(box({ u0: -L + rail, u1: L - rail, v0, v1: v0 + rail, n0: backing, n1: depth }));
      if (i < count) front.push(box({ u0: -L + rail + line, u1: L - rail - line, v0: edge(i) + (i ? rail / 2 : 0) + line, v1: edge(i + 1) - (i + 1 < count ? rail / 2 : 0) - line, n0: backing, n1: base }));
    }
  }
  // said outright: the whole panel is often longer across the strips than along them
  const merged = setGrain(mergeGeometries(front)!, "x");
  front.forEach((g) => g.dispose());
  return { front: merged, backing };
}

const GLOW = { warm: "#ffc27a", cool: "#dcebff" } as const;
/** How far the glow spreads over the wall round the panel (cm). */
const SPREAD = 32;

let glowTexture: THREE.CanvasTexture | null = null;
/** Light fading out from an edge: bright at the bottom of the picture, nothing at the top. */
function fade() {
  if (glowTexture) return glowTexture;
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(4, 128);
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 4; x++) {
      const t = y / 127;
      img.data.set([255, 255, 255, Math.round(255 * t ** 2.4)], (y * 4 + x) * 4);
    }
  ctx.putImageData(img, 0, 0);
  glowTexture = new THREE.CanvasTexture(c);
  return glowTexture;
}

/** Wall left on each side of the panel (cm), so the glow stops at the ceiling, the floor and the corners. */
type Space = { left: number; right: number; up: number; down: number };

/** A flat frame round a w × h rectangle, `s` wide at most; v runs from 0 at the panel to 1 at its outer edge. */
function glowRing(w: number, h: number, s: number, space: Space) {
  const pos: number[] = [];
  const uv: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => {
    for (const [p, v] of [[a, 0], [b, 0], [c, 1], [a, 0], [c, 1], [d, 1]] as const) {
      pos.push(p[0], p[1], 0);
      uv.push(0.5, v);
    }
  };
  const x = w / 2;
  const y = h / 2;
  const inn = [[-x, -y], [x, -y], [x, y], [-x, y]];
  // the corners are rounded off with a small fan, so the light spreads evenly
  for (let i = 0; i < 4; i++) {
    const a = inn[i];
    const b = inn[(i + 1) % 4];
    const n = [Math.sign(b[1] - a[1]), -Math.sign(b[0] - a[0])];
    quad(b, a, [a[0] + n[0] * s, a[1] + n[1] * s], [b[0] + n[0] * s, b[1] + n[1] * s]);
    const n0 = Math.atan2(n[1], n[0]);
    for (let k = 0; k < 6; k++) {
      const p = (t: number) => [b[0] + Math.cos(n0 + (t * Math.PI) / 12) * s, b[1] + Math.sin(n0 + (t * Math.PI) / 12) * s];
      const [p0, p1] = [p(k), p(k + 1)];
      pos.push(b[0], b[1], 0, p0[0], p0[1], 0, p1[0], p1[1], 0);
      uv.push(0.5, 0, 0.5, 1, 0.5, 1);
    }
  }
  const cut = clipToWall(pos, uv, { x0: -x - space.left, x1: x + space.right, y0: -y - space.down, y1: y + space.up });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(cut.pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(cut.uv, 2));
  return g;
}

/** Cut flat triangles off at a rectangle's edges, keeping how bright they are at every point. */
function clipToWall(pos: number[], uv: number[], r: { x0: number; x1: number; y0: number; y1: number }) {
  const out = { pos: [] as number[], uv: [] as number[] };
  const inside = [(q: number[]) => q[0] - r.x0, (q: number[]) => r.x1 - q[0], (q: number[]) => q[1] - r.y0, (q: number[]) => r.y1 - q[1]];
  for (let t = 0; t < pos.length / 9; t++) {
    let poly = [0, 1, 2].map((k) => [pos[t * 9 + k * 3], pos[t * 9 + k * 3 + 1], uv[t * 6 + k * 2 + 1]]);
    for (const side of inside) {
      const next: number[][] = [];
      poly.forEach((a, i) => {
        const b = poly[(i + 1) % poly.length];
        const [da, db] = [side(a), side(b)];
        if (da >= 0) next.push(a);
        if (da >= 0 !== db >= 0) next.push(a.map((v, j) => v + ((b[j] - v) * da) / (da - db)));
      });
      poly = next;
    }
    for (let i = 1; i < poly.length - 1; i++)
      for (const q of [poly[0], poly[i], poly[i + 1]]) {
        out.pos.push(q[0], q[1], 0);
        out.uv.push(0.5, q[2]);
      }
  }
  return out;
}

export function TvPanelModel({ p, m, ceilingCm }: { p: FurniturePlacement; ceilingCm: number; m: { main: THREE.Material; accent: THREE.Material } }) {
  const w = p.widthCm;
  const h = p.heightCm;
  const d = p.depthCm;
  const upright = !p.params.panelAcross;
  const { panelStyle, panelWide } = p.params;
  const built = React.useMemo(() => panelGeometry({ panelStyle, panelWide }, upright ? h : w, upright ? w : h, d), [panelStyle, panelWide, upright, w, h, d]);
  React.useEffect(() => () => built.front.dispose(), [built]);
  const glow = p.params.panelGlow ?? "off";
  const room = React.useContext(SceneRoomContext);
  const wall = room ? wallFacedBy(room, p) : null;
  const at = wall ? alongWallOf(wall, p) : 0;
  const left = wall ? Math.max(0, at - w / 2) : SPREAD;
  const right = wall ? Math.max(0, wall.length - at - w / 2) : SPREAD;
  const down = Math.max(0, p.elevationCm);
  const up = Math.max(0, ceilingCm - p.elevationCm - h);
  const ring = React.useMemo(() => (glow === "off" ? null : glowRing(w, h, SPREAD, { left, right, up, down })), [glow, w, h, left, right, up, down]);
  React.useEffect(() => () => ring?.dispose(), [ring]);
  return (
    <group>
      <group position={[0, h / 2, -d / 2]}>
        <mesh geometry={built.front} material={m.main} rotation={[0, 0, upright ? Math.PI / 2 : 0]} castShadow receiveShadow />
        {built.backing > 0 && (
          <mesh material={m.accent} position={[0, 0, built.backing / 2]} castShadow receiveShadow>
            <boxGeometry args={[w - 0.1, h - 0.1, built.backing]} />
          </mesh>
        )}
        {/* the light strip's glow on the wall. Painted on, not a real light: adding lights rebuilds every shader in the room */}
        {ring && glow !== "off" && (
          <mesh geometry={ring} position={[0, 0, 0.3]} raycast={() => null} renderOrder={1}>
            <meshBasicMaterial color={GLOW[glow]} map={fade()} transparent opacity={0.55} blending={THREE.AdditiveBlending} toneMapped={false} depthWrite={false} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-8} />
          </mesh>
        )}
      </group>
    </group>
  );
}
