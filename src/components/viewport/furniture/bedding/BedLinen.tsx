"use client";

import * as React from "react";
import * as THREE from "three";
import { bedFrame, linenLook, linenOf, padsOf, sleptIn, type BedFrame, type LinenPart, type Made, type Pad } from "@/lib/furniture/bedding";
import type { FurniturePlacement, PartLook } from "@/lib/types";
import { coversOf, useInBed } from "@/lib/people/inBed";
import { cord, drape, pillow, skirt, tassels, type Block, type Drape, type Draped } from "./cloth";
import { clothMaterial } from "./prints";

/** Everything on the mattress: covers, pillows, cushions and a throw, each lying on the one before (see lib/furniture/bedding.ts). */

const CREASE = { pressed: 0, soft: 1, rumpled: 2 } as const;
const FILL = { light: 2.6, medium: 4.6, plump: 7 } as const;

export function useCloth(look: PartLook, crease: number): THREE.MeshStandardMaterial {
  const { color, finish, print, printColor } = look;
  const m = React.useMemo(() => clothMaterial({ color, finish, print, printColor }, crease), [color, finish, print, printColor, crease]);
  React.useEffect(() => () => m.dispose(), [m]);
  return m;
}

interface Layer {
  part: LinenPart;
  geometry: THREE.BufferGeometry;
  at?: Pad;
}

const thickOf = (l: Made) => (l.cover === "duvet" ? FILL[l.fill] : l.cover === "quilt" ? 1.9 : l.cover === "blanket" ? 1.1 : 0);

/** The covers and the throw. */
function covers(f: BedFrame, l: Made, reach: number): Layer[] {
  const out: Layer[] = [];
  const crease = CREASE[l.crease];
  const foot = f.mz0 + f.md;
  const half = f.mw / 2;
  const thick = thickOf(l);
  const block: Block = { half, foot, top: f.mTop, round: l.cover === "duvet" ? 5.5 : 3.2, rail: f.w / 2 - half + (l.valance ? 0.8 : 0), railFoot: f.d / 2 - foot + (l.valance ? 0.8 : 0), railY: f.frameTop };
  const shortHem = f.framed ? f.frameTop + 1.5 : f.frameTop - 3;
  const hemY = l.drop === "tucked" ? f.frameTop + 0.2 : l.drop === "short" ? shortHem : Math.max(f.legH + 3, f.frameTop - 16);
  const push = (part: LinenPart, d: Draped) => {
    out.push({ part, geometry: d.geometry });
    return d;
  };
  const piped = l.edge === "piped" && l.cover !== "blanket";
  let top: Draped | undefined;

  if (l.cover !== "none") {
    const head = Math.min(reach + 3, f.mz0 + f.md * 0.56);
    const messy = l.made === "unmade" ? 1 : 0;
    const base: Omit<Drape, "from"> = {
      block,
      hang: l.drop,
      hemY,
      thick,
      crease: (l.cover === "duvet" ? 0.3 + 1.15 * crease : 0.12 + 0.4 * crease) + messy * 1.4,
      billow: (l.cover === "duvet" ? 0.45 + 0.2 * thick + 0.3 * crease : 0.2) + messy * 1.6,
      fold: l.drop === "tucked" ? 0 : (0.75 + 0.3 * crease) * (l.drop === "long" ? 1.1 : 0.8),
      quilted: l.cover === "quilt" ? 13 : undefined,
      step: l.cover === "quilt" ? 1.5 : 2,
      seed: 3,
    };
    // where the cover starts, and how much of it is folded back there
    let back: ((x: number) => number) | null = null;
    let across: [number, number] | undefined;
    const made = l.cover === "blanket" && l.made === "neat" ? "turned" : l.made;
    let lineAt: (x: number) => number = () => head;
    if (made === "turned") back = () => (l.cover === "blanket" ? 24 : 32);
    else if (made === "corner") {
      const from = -half * 0.35;
      // the flap stops short of anything lying across the foot
      const k = Math.min(0.6, (foot - 68 - head) / (2.1 * (half - from)));
      lineAt = (x) => head + Math.max(0, x - from) * k;
      back = (x) => 3 + Math.max(0, x - from) * k;
      across = [from, half * 0.97];
    } else if (made === "folded") {
      const line = Math.max(head, foot - 78);
      lineAt = () => line;
      back = () => Math.min(62, foot - line - 10);
    } else if (made === "relaxed") {
      lineAt = (x) => head + 3 + 2.6 * Math.sin(x / 31 + 1) + 0.05 * (x + half);
      back = (x) => 27 + 5 * Math.sin(x / 26 + 2.4) + 0.05 * x;
    } else if (made === "unmade") {
      lineAt = (x) => head + 6 + 62 * Math.min(1.1, Math.max(0, (x + half * 0.9) / (2 * half))) ** 1.5 + 4 * Math.sin(x / 19);
      back = (x) => 24 + 24 * Math.min(1.1, Math.max(0, (x + half) / (2 * half))) + 5 * Math.sin(x / 14 + 1);
    }
    const cover = push("duvet", drape({ ...base, from: back ? (x) => lineAt(x) + 2.2 : lineAt }));
    top = cover;
    const cords: Array<[Draped, Array<keyof Draped["hems"]>]> = [[cover, back ? ["end", "left", "right"] : ["start", "end", "left", "right"]]];
    if (back) {
      const width = back;
      const sheet = l.cover === "blanket";
      const band = push(
        sheet ? "sheet" : "reverse",
        drape({ ...base, from: lineAt, to: (x) => lineAt(x) + width(x), across, under: cover.surface, foldedEdge: true, thick: sheet ? 0.9 : thick * (messy ? 1.1 : 0.85), quilted: undefined, crease: sheet ? 0.2 + 0.25 * crease : base.crease * 1.1, billow: sheet ? 0.15 : base.billow, step: 2, seed: 57 }),
      );
      cords.push([band, ["end"]]);
      const [a, b] = across ?? [-Infinity, Infinity];
      top = { ...band, surface: (x, z) => (x >= a && x <= b && z >= lineAt(x) && z <= lineAt(x) + width(x) ? band.surface(x, z) : cover.surface(x, z)) };
    }
    if (piped) for (const [d, sides] of cords) for (const s of sides) out.push({ part: "trim", geometry: cord(d.hems[s], 0.42) });
  }

  if (l.throw !== "none") {
    const under = top?.surface;
    const hang = l.drop === "long" ? "long" : "short";
    const loose = l.throw === "foot" ? 0.4 : 1;
    const base: Omit<Drape, "from"> = { block, hang, hemY: hang === "long" ? Math.max(f.legH + 5, f.frameTop - 9) : f.frameTop + 5, under, thick: 1.2, crease: 0.35 + 0.75 * loose, billow: 0.25 + 0.5 * loose, fold: 0.7, seed: 91, step: 1.8 };
    const d = push(
      "throw",
      l.throw === "foot"
        ? drape({ ...base, from: () => foot - 62, to: () => foot - 16 })
        : l.throw === "half"
          ? drape({ ...base, from: (x) => foot - 72 + 3 * Math.sin(x / 33) })
          : drape({ ...base, from: () => foot - 112, to: () => foot + 26, across: [half * 0.42 - 40, half * 0.42 + 40], spin: { deg: 27, x: half * 0.42, z: foot - 42 } }),
    );
    if (l.tassels)
      for (const side of l.throw === "corner" ? (["start", "end"] as const) : (["left", "right"] as const)) {
        const g = tassels(d.hems[side], 6, 1);
        if (g) out.push({ part: "throw", geometry: g });
      }
  }
  if (l.valance) out.push({ part: "valance", geometry: skirt(f.w + 0.4, -f.d / 2 + f.head, f.d / 2 + 0.2, 0.6, f.frameTop - 1) });
  return out;
}

function padLayers(pads: Pad[], l: Made): Layer[] {
  const crease = CREASE[l.crease];
  return pads.flatMap((at) => {
    const cushion = at.kind === "cushion";
    const { geometry, seam } = pillow({ w: at.w, l: at.l, t: at.t, edge: cushion ? "plain" : l.edge, crease: cushion ? 0.5 : crease, lying: at.tilt < 20, seed: at.seed });
    return [{ part: at.part, geometry, at }, ...(!cushion && l.edge === "piped" ? [{ part: "trim" as const, geometry: cord(seam, 0.45, true), at }] : [])];
  });
}

const rad = (d: number) => (d * Math.PI) / 180;

function LayerMesh({ layer, p, crease }: { layer: Layer; p: FurniturePlacement; crease: number }) {
  const material = useCloth(linenLook(p, layer.part), crease);
  const { at } = layer;
  const mesh = <mesh geometry={layer.geometry} material={material} dispose={null} castShadow receiveShadow />;
  if (!at) return mesh;
  return (
    <group position={[at.x, at.y, at.z]} rotation={[0, rad(at.turn), 0]}>
      <group rotation={[rad(at.tilt), 0, 0]}>{mesh}</group>
    </group>
  );
}

export function BedLinen({ p }: { p: FurniturePlacement }) {
  const asleep = useInBed((s) => !!s.beds[p.id]);
  const l = asleep ? sleptIn(linenOf(p), bedFrame(p).across) : linenOf(p);
  // the shapes only change with the bed's size and how it is made up, never with a colour
  const key = JSON.stringify([bedFrame(p), l]);
  const layers = React.useMemo(() => {
    const [f, made] = JSON.parse(key) as [BedFrame, Made];
    const { pads, reach } = padsOf(p, made, thickOf(made));
    return [...covers(f, made, reach), ...padLayers(pads, made)];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` holds everything about p that matters here
  }, [key]);
  React.useEffect(() => () => layers.forEach((x) => x.geometry.dispose()), [layers]);
  // whoever lies in the bed is under the same cloth
  const over = useCloth(linenLook(p, l.cover === "none" ? "sheet" : "duvet"), CREASE[l.crease]);
  React.useEffect(() => {
    coversOf.set(p.id, over);
    return () => void (coversOf.get(p.id) === over && coversOf.delete(p.id));
  }, [p.id, over]);
  return (
    <group>
      {layers.map((layer, i) => (
        <LayerMesh key={i} layer={layer} p={p} crease={layer.part === "scatter" || layer.part === "frontCushion" ? 0.5 : CREASE[l.crease]} />
      ))}
    </group>
  );
}
