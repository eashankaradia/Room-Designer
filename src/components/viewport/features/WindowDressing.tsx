"use client";

import * as React from "react";
import * as THREE from "three";
import type { BayWindowFeature, CurtainHeading, Room, WallId, WindowDressing, WindowFeature } from "@/lib/types";
import { Box, Part, useStandardMaterial } from "../primitives";
import { mulberry32 } from "@/lib/materials/patterns";
import { clothMaterial } from "./cloth";
import { surfaceMaterial } from "../surfaceMaterials";
import { kits, useParts, type Kit } from "./joinery";
import { CurtainRail, fabricBelow } from "../CurtainRail";
import { FULLNESS, curtainSpan, curtainWidth, headingOf, railHeight, railOf } from "@/lib/curtains";
import { isBlackout, isSealed } from "@/lib/blackout";
import { drapeAt, drapeRows, drapedBoxes, touching, type DrapedBox, type Hang } from "@/lib/drape";
import { wallLength } from "@/lib/geometry/room";
import { useUIStore } from "@/lib/store/uiStore";
import { useGlide } from "../motion";
import { alcoveOf, SILL_PROUD_CM } from "@/lib/windowAlcove";

/**
 * Curtains and blinds, in the wall's local frame (cm): x along the wall, y up,
 * z out into the room from the wall face. They hang over the opening.
 */
export function WindowDressingMesh({ feature: f, room }: { feature: WindowFeature | BayWindowFeature; room: Room }) {
  const d = useDrawn(f.dressing);
  if (!d || d.kind === "none") return null;
  const x0 = f.offsetCm;
  const x1 = f.offsetCm + f.widthCm;
  const top = f.elevationCm + f.heightCm;
  const sill = f.type === "bayWindow" ? 0 : f.elevationCm;
  const blindSill = f.type === "bayWindow" ? f.elevationCm : sill;
  // curtains hang in front of the wall; a blind or shutters go back into an alcove, against the window
  const set = alcoveOf(f);
  const inside = set >= 10;
  // named for what a tap on them works (see lib/interactions.ts): a blind behind curtains is worked on its own
  const main = `dressing-${f.id}`;
  const blindIn = (b: WindowDressing) => (inside ? <group position={[0, 0, -set]}><Blind d={b} x0={x0 + 5} x1={x1 - 5} top={top - 8} sill={blindSill + SILL_PROUD_CM + 0.2} room={room} /></group> : <Blind d={b} x0={x0} x1={x1} top={top} sill={blindSill} room={room} />);
  if (d.kind === "curtains" || d.kind === "sheers")
    return (
      <group>
        <group name={main}><Curtains d={d} wall={f.wall} x0={x0} x1={x1} top={top} sill={sill} room={room} /></group>
        {d.blind && d.blind.kind !== "none" && <group name={`blind-${f.id}`}>{blindIn(d.blind)}</group>}
      </group>
    );
  if (d.kind === "shutters") return <group name={main} position={[0, 0, inside ? -set : 0]}><Shutters d={d} x0={x0} x1={x1} top={top} sill={inside ? blindSill + SILL_PROUD_CM + 0.2 : blindSill} /></group>;
  return <group name={main}>{blindIn(d)}</group>;
}

const DRAW_SECONDS = 1.6;
/** These are made of more or fewer parts the further they are down, which costs a moment every time: while the day plays they go straight there. */
const STEPPED = new Set(["venetian", "roman"]);

/** Curtains and blinds are drawn over a second or two instead of all at once. */
function useDrawn(d: WindowDressing | undefined): WindowDressing | undefined {
  const live = useUIStore((s) => s.live);
  const steps = !!d && (STEPPED.has(d.kind) || (!!d.blind && STEPPED.has(d.blind.kind)));
  const how = { seconds: DRAW_SECONDS, whole: 100, on: !(live && steps) };
  const main = useGlide(d?.closedPct ?? 0, how);
  const blind = useGlide(d?.blind?.closedPct ?? 0, how);
  return React.useMemo(() => {
    if (!d || (main === d.closedPct && (!d.blind || blind === d.blind.closedPct))) return d;
    return { ...d, closedPct: main, ...(d.blind ? { blind: { ...d.blind, closedPct: blind } } : {}) };
  }, [d, main, blind]);
}

/** Plantation shutters fitted across the opening: hinged panels of louvres that tilt shut. */
function Shutters({ d, x0, x1, top, sill }: { d: WindowDressing; x0: number; x1: number; top: number; sill: number }) {
  const shut = Math.min(100, Math.max(0, d.closedPct)) / 100;
  const mat = useStandardMaterial({ color: d.color, roughness: 0.6 }, d.color);
  const parts = useParts(() => {
    const k = kits("paint", "metal");
    const w = x1 - x0;
    const h = Math.max(10, top - sill);
    const count = Math.max(1, Math.round(w / 45));
    const stile = 4.5;
    const rail = Math.min(7, h * 0.12);
    const z = 2.5;
    // the frame the panels are hinged to
    const edge = 2.2;
    k.paint.round(x0, x1, sill, top, [[0, -1], [0, 2.8], [0.5, 3.3], [edge - 0.5, 3.3], [edge, 2.8], [edge, -1]], { z: 1 });
    const [a0, b0, y0, y1] = [x0 + edge, x1 - edge, sill + edge, top - edge];
    const pw = (b0 - a0) / count;
    // tall shutters get a divider rail half way so each half tilts like the real thing
    const mid = h > 140 ? (y0 + y1) / 2 : null;
    const bands: Array<[number, number]> = mid ? [[y0 + rail, mid - rail / 2], [mid + rail / 2, y1 - rail]] : [[y0 + rail, y1 - rail]];
    // open louvres lie flat (seen edge-on), shut ones stand upright and overlap
    const tilt = (Math.PI / 2) * (1 - shut) * 0.92;
    for (let i = 0; i < count; i++) {
      const a = a0 + i * pw + 0.15;
      const b = a0 + (i + 1) * pw - 0.15;
      k.paint.box(a, a + stile, y0 + 0.2, y1 - 0.2, z - 1.4, z + 1.4, 0.3).box(b - stile, b, y0 + 0.2, y1 - 0.2, z - 1.4, z + 1.4, 0.3);
      for (const [p, q] of [[y0 + 0.2, y0 + rail], [y1 - rail, y1 - 0.2], ...(mid ? [[mid - rail / 2, mid + rail / 2]] : [])]) k.paint.box(a + stile, b - stile, p, q, z - 1.3, z + 1.3, 0.12);
      for (const [p, q] of bands) {
        const n = Math.max(1, Math.round((q - p) / 7.6));
        const pitch = (q - p) / n;
        // blades thin to a soft edge front and back
        const blade = Array.from({ length: 12 }, (_, j): [number, number] => {
          const t = (j / 12) * Math.PI * 2;
          const [u, v] = [Math.cos(t) * (pitch / 2 + 0.35), Math.sin(t) * 0.55];
          return [v * Math.cos(tilt) - u * Math.sin(tilt), u * Math.cos(tilt) + v * Math.sin(tilt)];
        });
        for (let j = 0; j < n; j++) {
          const y = p + (j + 0.5) * pitch;
          k.paint.bar("x", blade.map(([u, v]) => [z + u, y + v]), a + stile + 0.1, b - stile - 0.1);
        }
      }
      const left = i < count / 2;
      for (const y of [y0 + h * 0.14, y1 - h * 0.14]) k.metal.rod([left ? a : b, y - 3, z + 1.6], [left ? a : b, y + 3, z + 1.6], 0.45, 8);
      if (i === 0 || i === count - 1) k.metal.add(new THREE.SphereGeometry(0.9, 12, 8), left ? b - stile / 2 : a + stile / 2, mid ?? (y0 + y1) / 2, z + 2.1);
    }
    return k;
  }, [x0, x1, top, sill, shut]);
  const metal = useStandardMaterial({ color: "#c6c2ba", roughness: 0.3, metalness: 0.6 }, "shutter metal");
  return (
    <group>
      <Part g={parts.paint} m={mat} />
      <Part g={parts.metal} m={metal} cast={false} />
    </group>
  );
}

/** The heading of a curtain, where its pleats are stitched, and the hem at its foot (cm). */
const HEADING_CM = 8;
const HEM_CM = 7;
/** How dark the deepest part of a fold gets. */
const FOLD_SHADE = 0.42;

/** The heights a curtain that hangs clear needs points at: more where its heading opens out and either side of the hem's edge. */
function clearRows(height: number): number[] {
  const ys = Array.from({ length: 17 }, (_, i) => height / 2 - (height * i) / 16);
  return withDetail(ys, height / 2, -height / 2);
}
function withDetail(ys: number[], top: number, bottom: number): number[] {
  const drop = top - bottom;
  if (drop < 40) return ys;
  const more = [0.45, 1, 1.5, 2.2, 3].map((k) => top - HEADING_CM * k).concat([bottom + HEM_CM + 0.4, bottom + HEM_CM]);
  const kept = ys.filter((y, i) => i === 0 || i === ys.length - 1 || more.every((m) => Math.abs(m - y) > 0.2));
  return [...kept, ...more].sort((a, b) => b - a);
}

/**
 * A curtain panel: a strip of fabric pinched into pleats at its heading, that
 * open into soft folds below and fall more loosely lower down, no two the same.
 * Eyelet and wave headings keep one even wave from top to bottom instead.
 * The insides of the folds are coloured darker, and the foot has a turned-up hem.
 * With `over`, it falls over those things; x is where the panel's middle is on the wall.
 */
export function pleatGeometry(width: number, height: number, folds: number, depth: number, over?: { boxes: DrapedBox[]; hang: Hang; x: number }, heading: CurtainHeading = "pinch") {
  const { top, bottom } = over?.hang ?? { top: height / 2, bottom: -height / 2 };
  const middle = (top + bottom) / 2;
  const rows = over ? withDetail(drapeRows(over.boxes, over.hang), top, bottom) : clearRows(height);
  const g = new THREE.PlaneGeometry(width, height, Math.max(16, Math.round(folds * (heading === "pencil" ? 18 : 12))), rows.length - 1);
  const pos = g.attributes.position;
  const perRow = pos.count / rows.length;
  for (let i = 0; i < pos.count; i++) {
    const y = rows[Math.floor(i / perRow)];
    pos.setY(i, y - middle);
    g.attributes.uv.setY(i, (y - bottom) / (top - bottom));
  }
  const shade = new Float32Array(pos.count * 3);
  const headed = height >= 40;
  const even = heading === "eyelet" || heading === "wave";
  const rand = mulberry32(Math.round(folds * 131 + height));
  const own = Array.from({ length: Math.ceil(folds) + 2 }, () => ({ deep: 0.7 + rand() * 0.5, lean: rand() - 0.5, soft: rand(), long: rand() }));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    // rounding can put the outermost points a hair outside
    const across = Math.min(1, Math.max(0, x / width + 0.5));
    const down = Math.max(0, 0.5 - pos.getY(i) / height);
    const loose = Math.sqrt(down) * (even ? 0.4 : 1);
    const n = across * folds;
    const f = own[Math.floor(n)];
    const next = own[Math.floor(n) + 1];
    const k = n - Math.floor(n);
    const mix = (a: number, b: number) => a + (b - a) * k * k * (3 - 2 * k);
    // the sides of the panel hang straight
    const free = Math.min(1, Math.min(across, 1 - across) * folds);
    const wander = mix(f.lean, next.lean) * loose * free * 1.5;
    const deep = 1 + (mix(f.deep, next.deep) - 1) * (0.25 + 0.75 * loose);
    const t = n * Math.PI * 2 + wander;
    // rounder at the front of a fold than a plain wave, and creased behind it lower down
    const soft = Math.sin(t) + 0.16 * Math.sin(2 * t + f.soft) * loose;
    // at the heading: narrow pinched pleats, with flat fabric between them
    const pinch = heading === "pencil" ? 0.3 * Math.sin(n * Math.PI * 6) : 1.7 * Math.pow(Math.max(0, 0.5 + 0.5 * Math.sin(n * Math.PI * 2)), 5) - 0.7;
    const below = (down * height) / HEADING_CM;
    const eased = Math.min(1, Math.max(0, (below - 0.8) / 2.6));
    const open = headed && !even ? eased * eased * (3 - 2 * eased) : 1;
    const wave = pinch + (soft - pinch) * open;
    // some folds only form part of the way down
    const forms = 1 - 0.28 * mix(f.long, next.long) * (1 - loose) * (even ? 0 : open);
    const hem = headed && (1 - down) * height <= HEM_CM ? 0.35 : 0;
    const z = (wave * deep * forms * depth * (0.72 + 0.28 * loose)) / 2 + hem;
    const sway = x + Math.cos(t) * depth * 0.09 * loose * free;
    const lie = over ? drapeAt(over.boxes, over.hang, over.x + sway, pos.getY(i) + middle) : null;
    pos.setZ(i, lie ? z * lie.folds + lie.out : z);
    pos.setX(i, sway);
    // light finds its way to the front of a fold, not to the back of it
    const out = Math.min(1, Math.max(0, wave * 0.5 + 0.5));
    const lit = 1 - FOLD_SHADE * (1 - out) ** 1.5 * (lie ? lie.folds : 1) * Math.min(1, depth / 5);
    shade.fill(lit, i * 3, i * 3 + 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(shade, 3));
  g.computeVertexNormals();
  return g;
}

/** The end of a curtain that wraps round to the wall: flat fabric from the wall out to the curtain's edge at x, bending with it. */
function returnGeometry(x: number, hang: Hang, over: DrapedBox[]) {
  const rows = drapeRows(over, hang);
  const g = new THREE.PlaneGeometry(1, 1, 1, rows.length - 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = rows[Math.floor(i / 2)];
    // a little past the edge, so no gap shows between the two
    pos.setXYZ(i, x, y, i % 2 ? hang.z + drapeAt(over, hang, x, y).out + 0.6 : 0);
  }
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(pos.count * 3).fill(0.85), 3));
  g.computeVertexNormals();
  return g;
}

/** The white lining on the window side of blackout curtains. */
const LINING = "#f1eee7";
/** How far behind the fabric it is (cm). */
const LINING_BEHIND = 0.4;

/** The most a fold reaches from the middle of the fabric, as a share of the pleats' depth. */
export const FOLD_REACH = 0.68;

function Curtains({ d, wall, x0, x1, top, sill, room }: { d: WindowDressing; wall: WallId; x0: number; x1: number; top: number; sill: number; room: Room }) {
  const sheer = d.kind === "sheers";
  const blackout = isBlackout(d);
  const sealed = isSealed(d);
  const hanging = railOf(d);
  const heading = headingOf(d);
  const wallCm = wallLength(room, wall);
  const railY = railHeight(d, top, room.ceilingHeightCm);
  const z = 9;
  const span = curtainSpan(d, { offsetCm: x0, widthCm: x1 - x0, wallCm });
  const closed = Math.min(100, Math.max(0, d.closedPct)) / 100;
  const panelW = curtainWidth(d, span.widthCm);
  const bottom = d.length === "floor" ? 1 : d.length === "belowSill" ? Math.max(1, sill - 15) : Math.max(1, sill - 1);
  const drop = Math.max(10, railY - fabricBelow(hanging, heading) - bottom);
  // the same folds however far they are drawn, closer and deeper when the fabric is bunched up
  // blackout fabric is heavier, and falls in fewer, fuller folds
  // more fabric for the width makes more folds, and deeper ones
  const full = (d.fullness ?? FULLNESS) / FULLNESS;
  const folds = Math.max(3, Math.round((span.widthCm / 2 / (blackout ? 13 : 11)) * Math.sqrt(full)));
  const depth = (sheer ? 3 : blackout ? 7 : 6) * (1.3 - 0.5 * closed) * full;
  const fabric = React.useMemo(() => clothMaterial(d.color, sheer ? { sheer } : { glow: blackout ? 0 : undefined, finish: d.finish }), [d.color, d.finish, sheer, blackout]);
  React.useEffect(() => () => fabric.dispose(), [fabric]);
  const fabricTop = bottom + drop;
  const left = span.x0 + panelW / 2;
  const right = span.x1 - panelW / 2;
  // as text, so moving something elsewhere in the room doesn't make the fabric again
  const boxes = JSON.stringify(drapedBoxes(room, wall, fabricTop));
  const geos = React.useMemo(() => {
    const hang: Hang = { z, foldCm: depth * FOLD_REACH, top: fabricTop, bottom };
    const over = touching(JSON.parse(boxes) as DrapedBox[], hang);
    // the two sides are the same shape unless something is in the way
    if (!over.length) return [pleatGeometry(panelW, drop, folds, depth, undefined, heading)];
    return [left, right].map((x) => pleatGeometry(panelW, drop, folds, depth, { boxes: over, hang, x }, heading));
  }, [heading, boxes, panelW, drop, folds, depth, fabricTop, bottom, left, right]);
  React.useEffect(() => () => geos.forEach((g) => g.dispose()), [geos]);
  const returns = React.useMemo(() => {
    if (!sealed) return [];
    const hang: Hang = { z, foldCm: depth * FOLD_REACH, top: fabricTop, bottom };
    const over = touching(JSON.parse(boxes) as DrapedBox[], hang);
    return [span.x0, span.x1].map((x) => returnGeometry(x, hang, over));
  }, [sealed, boxes, depth, fabricTop, bottom, span.x0, span.x1]);
  React.useEffect(() => () => returns.forEach((g) => g.dispose()), [returns]);
  const lining = useStandardMaterial({ color: LINING, roughness: 0.95, side: THREE.DoubleSide }, "lining");
  // a pole is metal, a track is painted
  const hw = useStandardMaterial({ color: d.hardwareColor, roughness: 0.35, metalness: hanging === "track" ? 0.05 : 0.6 }, `${hanging} ${d.hardwareColor}`);
  const y = bottom + drop / 2;
  return (
    <group>
      <CurtainRail
        hanging={hanging}
        x0={span.x0}
        x1={span.x1}
        y={railY}
        z={z}
        min={0}
        max={wallCm}
        panels={[span.x0, span.x1 - panelW]}
        panelW={panelW}
        folds={folds}
        heading={heading}
        material={hw}
      />
      {[left, right].map((x, i) => (
        <mesh key={i} geometry={geos[i] ?? geos[0]} material={fabric} position={[x, y, z]} castShadow={!sheer} receiveShadow />
      ))}
      {blackout && [left, right].map((x, i) => <mesh key={`l${i}`} geometry={geos[i] ?? geos[0]} material={lining} position={[x, y, z - LINING_BEHIND]} receiveShadow />)}
      {returns.map((g, i) => <mesh key={`r${i}`} geometry={g} material={fabric} castShadow receiveShadow />)}
    </group>
  );
}

function Blind({ d, x0, x1, top, sill, room }: { d: WindowDressing; x0: number; x1: number; top: number; sill: number; room: Room }) {
  const lowered = Math.min(100, Math.max(0, d.closedPct)) / 100;
  const railY = Math.min(room.ceilingHeightCm - 2, top + 6);
  const bx0 = x0 - 4;
  const bx1 = x1 + 4;
  const fullDrop = Math.max(5, railY - sill);
  const drop = fullDrop * lowered;
  const z = 4;
  const blackout = isBlackout(d);
  const wood = d.kind === "venetian" && !!d.wooden;
  const smooth = blackout && d.kind !== "roman";
  const fabric = React.useMemo(() => {
    // coated blackout fabric is smooth; a blackout roman blind has its lining behind an ordinary one
    if (wood) return surfaceMaterial(d.color, d.finish ?? "oak", { roughness: 0.5 });
    if (d.kind === "venetian" || smooth) return new THREE.MeshStandardMaterial({ color: d.color, roughness: smooth ? 0.75 : 0.42, side: THREE.DoubleSide });
    return clothMaterial(d.color, { folds: false, glow: blackout ? 0 : undefined, finish: d.kind === "roman" ? d.finish : undefined });
  }, [d.color, d.kind, d.finish, wood, smooth, blackout]);
  React.useEffect(() => () => fabric.dispose(), [fabric]);
  const hw = useStandardMaterial({ color: d.hardwareColor, roughness: 0.4, metalness: 0.4 }, d.hardwareColor);

  const channels = isSealed(d) && <Channels x0={bx0} x1={bx1} top={railY} sill={sill} z={z} material={hw} />;

  if (d.kind === "pleated")
    return (
      <group>
        {channels}
        <Pleated fabric={fabric} hw={hw} bx0={bx0} bx1={bx1} railY={railY} drop={drop} z={z} />
      </group>
    );
  return (
    <group>
      {channels}
      <BlindParts kind={d.kind} wide={wood} x0={bx0} x1={bx1} railY={railY} sill={sill} fullDrop={fullDrop} drop={drop} z={z} fabric={fabric} hw={hw} />
    </group>
  );
}

interface BlindSize {
  x0: number;
  x1: number;
  railY: number;
  sill: number;
  fullDrop: number;
  drop: number;
  z: number;
  /** Wide wooden slats. */
  wide?: boolean;
}

const BLIND_SHAPES: Partial<Record<WindowDressing["kind"], (k: Record<"cloth" | "hard", Kit>, s: BlindSize) => void>> = { roller: rollerBlind, roman: romanBlind, vertical: verticalBlind, venetian: venetianBlind };

function BlindParts({ kind, fabric, hw, ...s }: BlindSize & { kind: WindowDressing["kind"]; fabric: THREE.Material; hw: THREE.Material }) {
  const parts = useParts(() => {
    const k = kits("cloth", "hard");
    BLIND_SHAPES[kind]?.(k, s);
    return k;
  }, [kind, s.x0, s.x1, s.railY, s.sill, s.fullDrop, s.drop, s.z, s.wide]);
  return (
    <>
      <Part g={parts.cloth} m={fabric} />
      <Part g={parts.hard} m={hw} />
    </>
  );
}

/** Fabric on a tube between two brackets: the roll gets thinner as the blind comes down. */
function rollerBlind({ cloth, hard }: Record<"cloth" | "hard", Kit>, { x0, x1, railY, fullDrop, drop, z }: BlindSize) {
  const y = railY - 3;
  const front = z + 2.8;
  const roll = Math.sqrt(1.7 ** 2 + ((fullDrop - drop) * 0.05) / Math.PI);
  const mid = front - roll;
  cloth.rod([x0 + 1, y, mid], [x1 - 1, y, mid], roll, 24);
  if (drop > 0.5) cloth.sheet("x", [[front, y], [front, y - drop]], x0 + 1, x1 - 1);
  // the weighted bar in its hem
  hard.bar("x", oval(front, y - drop - 0.9, 0.55, 1.1), x0 + 1, x1 - 1);
  for (const [a, b] of [[x0 + 0.3, x0 + 0.7], [x1 - 0.7, x1 - 0.3]]) hard.box(a, b, y - 3, y + 3.4, 0, z + 3.2, 0.12);
  for (const s of [-1, 1]) hard.rod([s < 0 ? x0 + 0.2 : x1 - 0.2, y, mid], [s < 0 ? x0 + 1.1 : x1 - 1.1, y, mid], 1.5, 16);
  hard.chain(x1 - 0.1, y - 1, mid, Math.min(90, fullDrop * 0.65));
}

/** A flat oval, as a section. */
const oval = (u: number, v: number, ru: number, rv: number): Array<[number, number]> => Array.from({ length: 14 }, (_, i) => [u + Math.cos((i / 7) * Math.PI) * ru, v + Math.sin((i / 7) * Math.PI) * rv]);

/** Height of one fold of a roman blind when it is pulled up, and of fabric between two of its rods. */
const ROMAN_FOLD = 5;
const ROMAN_PANEL = 27;

/** Fabric with rods across the back: flat when down, and folding up from the foot into a stack of soft loops. */
function romanBlind({ cloth, hard }: Record<"cloth" | "hard", Kit>, { x0, x1, railY, fullDrop, drop, z }: BlindSize) {
  hard.box(x0, x1, railY - 2, railY + 1.6, 0, z, 0.2);
  const panels = Math.max(2, Math.round(fullDrop / ROMAN_PANEL));
  const loops = Math.min(panels - 1, Math.ceil(((fullDrop - drop) / fullDrop) * (panels - 0.01)));
  const stack = loops * ROMAN_FOLD + 9;
  const long = Math.max(drop, stack);
  const [y0, y1] = [railY - long, railY + 1.7];
  const front = z + 0.8;
  const line: Array<[number, number]> = [[front, y1]];
  // flat, with a slight give at each rod
  const flat = y0 + stack;
  const each = fullDrop / panels;
  for (let y = railY - each; y > flat + 4; y -= each) line.push([front + 0.45, y + each / 2], [front + 0.1, y + 0.8], [front - 0.35, y], [front + 0.1, y - 0.8]);
  line.push([front + 0.2, flat + 2], [front, flat]);
  // each loop hangs over the one under it, fullest near its foot
  for (let i = 0; i < loops; i++) {
    const top = flat - i * ROMAN_FOLD;
    const reach = 3.4 - i * 0.25;
    for (const [s, r] of [[0.2, 0.22], [0.45, 0.55], [0.7, 0.86], [0.9, 1], [1.06, 0.92], [1.14, 0.66], [1.12, 0.36], [1.02, 0.14]]) line.push([front + reach * r, top - s * ROMAN_FOLD]);
  }
  const foot = flat - loops * ROMAN_FOLD;
  line.push([front + 0.3, foot - 1.5], [front + 0.2, y0 + 3], [front + 0.35, y0 + 2.7], [front + 0.35, y0], [front - 0.3, y0]);
  cloth.sheet("x", line, x0 + 0.6, x1 - 0.6);
  hard.chain(x1 - 1, railY - 2, z - 1.6, Math.min(80, fullDrop * 0.6));
}

/** 89 mm vanes hanging from the rail, drawn across from the left; open vanes turn edge-on. */
function verticalBlind({ cloth, hard }: Record<"cloth" | "hard", Kit>, { x0, x1, railY, sill, fullDrop, drop, z }: BlindSize) {
  const vane = 8.9;
  const width = x1 - x0;
  const lowered = drop / fullDrop;
  const covered = Math.max(vane * 1.5, width * lowered);
  const n = Math.max(2, Math.round(width / (vane * 0.9)));
  const pitch = (covered - vane) / (n - 1);
  const bottom = Math.max(sill, 1);
  const top = Math.max(bottom + 5, railY - 4.5);
  const yaw = lowered >= 0.98 ? 0.25 : lowered > 0.1 ? 0.5 : 1.35;
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const mid = z + 1.5;
  hard.box(x0, x1, railY - 3, railY + 1, z - 1, z + 4, 0.35);
  const place = (cx: number, u: number, v: number): [number, number] => [cx + u * c + v * s, mid - u * s + v * c];
  for (let i = 0; i < n; i++) {
    const cx = x0 + vane / 2 + i * pitch;
    // fabric vanes curl a little across their width
    const across = [-1, -0.6, -0.2, 0.2, 0.6, 1].map((u) => place(cx, (u * vane) / 2, 0.55 * (1 - u * u)));
    cloth.sheet("y", across, bottom, top);
    // the pocket at the foot with a weight in it
    const pocket = [-0.94, 0, 0.94].map((u) => place(cx, (u * vane) / 2, 0.55 * (1 - u * u) + 0.25));
    cloth.sheet("y", pocket, bottom, bottom + 3.5);
    hard.rod([cx, top - 0.5, mid], [cx, railY - 2.8, mid], 0.45, 8);
    if (i) {
      const [a, b] = [place(cx - pitch, 0, 0.8), place(cx, 0, 0.8)];
      if (pitch > 1) hard.rod([a[0], bottom + 1.2, a[1]], [b[0], bottom + 1.2, b[1]], 0.1, 4);
    }
  }
  hard.chain(x1 - 1, railY - 3, z - 0.5, Math.min(90, fullDrop * 0.6));
}

/** Slats on ladder cords, a rail along the foot and a wand to tilt them: curved 25 mm metal, or flat 50 mm wood with cloth tapes. Raised slats stack on the rail at the foot. */
function venetianBlind({ cloth, hard }: Record<"cloth" | "hard", Kit>, { x0, x1, railY, fullDrop, drop, z, wide }: BlindSize) {
  const pitch = wide ? 4.2 : 2.2;
  const half = wide ? 2.5 : 1.25;
  const thick = wide ? 0.42 : 0.32;
  const total = Math.max(3, Math.floor((fullDrop - 5) / pitch));
  const mid = z + half - 0.25;
  const under = railY - (wide ? 4.5 : 3);
  // as the foot comes up, slats land on it one by one
  const room = Math.max(total * thick, drop - 5);
  const stacked = Math.min(total, Math.max(0, Math.round((total * pitch - room) / (pitch - thick))));
  const hung = total - stacked;
  const step = hung ? (room - stacked * thick) / hung : 0;
  if (wide) cloth.box(x0 - 0.4, x1 + 0.4, under - 1.2, railY + 1.4, mid + half - 0.2, mid + half + 1, 0.25);
  hard.box(x0, x1, under, railY + 1, mid - half + 0.25, mid + half - 0.25, 0.2);
  const [c, s] = [Math.cos(0.35), Math.sin(0.35)];
  const turned = (y: number, u: number, v: number): [number, number] => [mid + u * c + v * s, y - u * s + v * c];
  for (let i = 0; i < hung; i++) {
    const y = under - (i + 0.8) * step;
    if (wide) cloth.bar("x", ([[-half, -0.12], [-half, 0.12], [-half + 0.15, 0.18], [half - 0.15, 0.18], [half, 0.12], [half, -0.12], [half - 0.15, -0.18], [-half + 0.15, -0.18]] as const).map(([u, v]) => turned(y, u, v)), x0 + 0.5, x1 - 0.5);
    else cloth.sheet("x", [-1, -0.5, 0, 0.5, 1].map((t) => turned(y, t * half, 0.24 * (1 - t * t))), x0 + 0.5, x1 - 0.5);
  }
  const pile = under - hung * step;
  // lying together slim ones are closer than the eye can tell apart, so a few thicker layers stand for them
  const layers = wide ? stacked : Math.ceil((stacked * thick) / 0.9);
  const layer = (stacked * thick) / Math.max(1, layers);
  for (let i = 0; i < layers; i++) cloth.box(x0 + 0.5, x1 - 0.5, pile - (i + 1) * layer, pile - i * layer, mid - half, mid + half, wide ? 0.12 : 0.2);
  const foot = under - room - 0.6;
  if (wide) cloth.box(x0 + 0.5, x1 - 0.5, foot - 1.4, foot + 0.4, mid - half, mid + half, 0.3);
  else cloth.bar("x", oval(mid, foot - 0.4, 1.3, 0.7), x0 + 0.5, x1 - 0.5);
  const width = x1 - x0;
  const ladders = Math.max(2, Math.round(width / 55) + 1);
  const tape = wide ? 1.2 : 0.08;
  for (let i = 0; i < ladders; i++) {
    const x = x0 + 12 + ((width - 24) * i) / (ladders - 1);
    for (const dz of [-half - 0.1, half + 0.1]) (wide ? hard : cloth).box(x - tape, x + tape, foot, under, mid + dz - 0.05, mid + dz + 0.05, 0);
  }
  const wand = mid + half + (wide ? 1.4 : 0.9);
  hard.rod([x0 + 5, under + 0.5, wand], [x0 + 5, under - Math.min(60, fullDrop * 0.5), wand + 0.2], wide ? 0.5 : 0.35, 6);
}

/** What closes off the edges of a blackout blind: a channel down each side that its fabric runs in, and a box round the top. */
function Channels({ x0, x1, top, sill, z, material }: { x0: number; x1: number; top: number; sill: number; z: number; material: THREE.Material }) {
  const front = z + 5;
  const under = top - 7.5;
  return (
    <group>
      <Box x0={x0 - 1} x1={x1 + 1} y0={under} y1={top + 1.5} z0={0} z1={front} material={material} />
      <Box x0={x0 - 1} x1={x0 + 2.5} y0={sill} y1={under} z0={0} z1={front - 0.5} material={material} />
      <Box x0={x1 - 2.5} x1={x1 + 1} y0={sill} y1={under} z0={0} z1={front - 0.5} material={material} />
    </group>
  );
}

/** A pleated (concertina) blind: crisp 2 cm folds that bunch up at the top when raised. */
function Pleated({ fabric, hw, bx0, bx1, railY, drop, z }: { fabric: THREE.Material; hw: THREE.Material; bx0: number; bx1: number; railY: number; drop: number; z: number }) {
  const geo = React.useMemo(() => {
    const h = Math.max(1, drop);
    const folds = Math.max(1, Math.round(h / 2));
    const g = new THREE.PlaneGeometry(bx1 - bx0 - 2, h, 1, folds * 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const row = Math.round(((pos.getY(i) + h / 2) / h) * folds * 2);
      pos.setZ(i, row % 2 ? 0.9 : 0);
    }
    // each fold its own flat face, so the creases stay crisp
    const crisp = g.toNonIndexed();
    g.dispose();
    crisp.computeVertexNormals();
    return crisp;
  }, [bx0, bx1, drop]);
  React.useEffect(() => () => geo.dispose(), [geo]);
  const parts = useParts(() => {
    const k = kits("hard");
    k.hard.box(bx0, bx1, railY - 3, railY + 1, z - 1, z + 3, 0.35);
    k.hard.bar("x", [[z - 0.1, railY - 3 - drop], [z + 2.4, railY - 3 - drop], [z + 2.6, railY - 3.5 - drop], [z + 2.3, railY - 5 - drop], [z, railY - 5 - drop], [z - 0.3, railY - 3.5 - drop]], bx0 + 0.5, bx1 - 0.5);
    k.hard.box((bx0 + bx1) / 2 - 1.5, (bx0 + bx1) / 2 + 1.5, railY - 5.6 - drop, railY - 4.6 - drop, z + 1.8, z + 3.4, 0.3);
    return k;
  }, [bx0, bx1, railY, drop, z]);
  return (
    <group>
      {drop > 1 && <mesh geometry={geo} material={fabric} position={[(bx0 + bx1) / 2, railY - 3 - drop / 2, z + 1]} castShadow receiveShadow />}
      <Part g={parts.hard} m={hw} />
    </group>
  );
}
