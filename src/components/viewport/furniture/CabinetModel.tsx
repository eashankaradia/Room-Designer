"use client";

import * as React from "react";
import * as THREE from "three";
import { setGrain } from "./board";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { FurniturePlacement } from "@/lib/types";
import { CURVED_TOP, archRise, cabinetLayout, type CabinetDoor, type CabinetLayout } from "@/lib/furniture/cabinets";
import { DOOR_T, seesThrough } from "@/lib/furniture/wardrobe";
import { Legs } from "./primitives";
import { BoardedBack, ShelfLights, TopSlab, WARM_LED, type StorageMats } from "./StorageParts";
import { Box, Gap, Handle, Leaf, WardrobeLegs, useExtras, type Extras, Hinges } from "./WardrobeModel";
import { ShelfFill, type FillKind } from "./ShelfFill";
import { Contents, Standing } from "./storage/Contents";
import { DrawerBox } from "./UnitBody";
import { STEEL_JOINT, hasThings, isOnTop, storageSpaces } from "@/lib/furniture/storage";
import { glowWay, litFrom } from "@/lib/furniture/shelfGlow";
import { drawerIsOpen, drawerPull } from "@/lib/furniture/units";
import { usePieceOn } from "./Powered";

/**
 * Cabinets, drawn from cabinetLayout with the wardrobe's doors, handles and
 * legs. Glass doors (or doors shown open) show the shelves inside, with
 * crockery on them, or bottles in a drinks cabinet.
 */
export function CabinetModel({ p, m }: { p: FurniturePlacement; m: StorageMats }) {
  const lay = cabinetLayout(p);
  const x = useExtras();
  const on = usePieceOn();
  const lit = p.params.led && on ? storageSpaces(p).filter((s) => s.visible && s.kind === "shelf" && !isOnTop(s.key) && lay.kind !== "shoe") : [];
  return (
    <group>
      {lay.grid ? <SteelFramed p={p} lay={lay} m={m} x={x} /> : <Carcass p={p} lay={lay} m={m} x={x} />}
      {lit.length > 0 && <ShelfLights areas={litFrom(lit.map((s) => ({ x0: s.x0, x1: s.x1, y0: s.y, y1: s.y + s.clear, z0: s.z0 + (p.params.backPanel === "boarded" ? 0.9 : 0.1), z1: s.z1 })), glowWay(p.params))} color={p.params.ledColor ?? WARM_LED} />}
    </group>
  );
}

function Carcass({ p, lay, m, x }: { p: FurniturePlacement; lay: CabinetLayout; m: StorageMats; x: Extras }) {
  const w = p.widthCm;
  const h = p.heightCm;
  const zB = -p.depthCm / 2;
  const { zF, baseH } = lay;
  const legs = p.params.legs ?? "plinth";
  const t = 1.8;
  const arched = lay.kind === "arched";
  const glassSides = lay.kind === "display";
  const straight = arched ? h - archRise(p) : lay.doorY1;
  const { curve } = lay;
  // the top of the part with doors, and the part with drawers under or over it
  const doorTop = arched || curve ? h : lay.doorY1;
  const top = curve ? h - CURVED_TOP : doorTop;
  const [dy0, dy1] = lay.drawersY;
  const fronts = m.part("fronts", m.main);
  const inner = m.part("inside", m.main);
  const y0 = lay.doorY0;
  const side = (s: -1 | 1) => (s < 0 ? { x0: -w / 2 + curve, x1: -w / 2 + curve + t } : { x0: w / 2 - curve - t, x1: w / 2 - curve });
  const keys = lay.drawers.map((_, i) => `d${i}`);
  const pulled = lay.drawers.flatMap((_, i) => (drawerIsOpen(p, keys[i], keys, lay.doors.length > 0) ? [i] : []));
  const drawerRows = [...new Set(lay.drawers.map((d) => d.y0))];
  return (
    <group>
      {curve > 0 && <CurvedEnds p={p} lay={lay} m={m.main} plinth={baseH > 0 && legs === "plinth"} />}
      {baseH > 0 && legs === "plinth" && !curve && <Box x0={-w / 2 + 1} x1={w / 2 - 1} y0={0} y1={baseH} z0={zB + 1} z1={zF - 2} m={m.main} />}
      {baseH > 0 && ["tapered", "block", "metal"].includes(legs) && <WardrobeLegs L={w - curve} zB={zB} zF={zF} h={baseH} style={legs} m={m.part("legs", legs === "metal" ? m.metal : m.accent)} />}
      {baseH > 0 && ["hairpin", "splayed", "turned", "sled"].includes(legs) && <Legs w={w - curve} d={p.depthCm} h={baseH} style={legs} m={m.part("legs", legs === "hairpin" || legs === "sled" ? m.metal : m.accent)} />}
      {lay.topH > 0 && <TopSlab w={w} d={p.depthCm} y0={h - lay.topH} y1={h} style={p.params.topStyle} m={m.part("top", m.main)} />}
      {/* the drawers under or over the doors, or the whole of a cabinet with no doors */}
      {dy1 > dy0 && !pulled.length && <Box x0={-w / 2 + curve} x1={w / 2 - curve} y0={dy0} y1={dy1} z0={zB} z1={zF} m={m.main} />}
      {pulled.length > 0 && (
        <group>
          <Box x0={-w / 2 + curve} x1={w / 2 - curve} y0={dy0} y1={dy1} z0={zB} z1={zB + t} m={m.main} />
          {([-1, 1] as const).map((s) => (
            <Box key={s} {...side(s)} y0={dy0} y1={dy1} z0={zB + t} z1={zF} m={m.main} />
          ))}
          <Box x0={-w / 2 + curve + t} x1={w / 2 - curve - t} y0={dy0} y1={dy0 + 1} z0={zB + t} z1={zF} m={m.main} />
          <Box x0={-w / 2 + curve + t} x1={w / 2 - curve - t} y0={dy1 - 1} y1={dy1} z0={zB + t} z1={zF} m={m.main} />
          {/* the drawers that are shut fill their part of it */}
          {lay.drawers.map((dr, i) => !pulled.includes(i) && <Box key={i} x0={Math.max(dr.x0, -w / 2 + curve + t)} x1={Math.min(dr.x1, w / 2 - curve - t)} y0={dr.y0} y1={dr.y1} z0={zB + t} z1={zF} m={m.main} />)}
        </group>
      )}
      {lay.drawers.map((dr, i) => {
        const dh = dr.y1 - dr.y0;
        const flap = lay.kind === "shoe";
        const out = pulled.includes(i);
        const things = out && <Contents p={p} only={(s) => s.key === keys[i]} />;
        const front = (
          <>
            <Box x0={dr.x0 + 0.3} x1={dr.x1 - 0.3} y0={dr.y0 + 0.3} y1={dr.y1 - 0.3} z0={zF} z1={zF + DOOR_T} m={fronts} />
            <Handle kind={lay.handle} horizontal at={[(dr.x0 + dr.x1) / 2, lay.handle === "edge" ? dr.y1 - 8.3 : flap ? dr.y1 - 5 : dr.y0 + dh / 2, zF + DOOR_T]} len={Math.min(lay.handle === "long" ? 50 : 16, (dr.x1 - dr.x0) * 0.5)} m={m} x={x} />
          </>
        );
        if (!out)
          return (
            <group key={i}>
              {front}
              <Gap x0={dr.x0 + 0.1} x1={dr.x1 - 0.1} y0={dr.y0} y1={dr.y1} z={zF} />
            </group>
          );
        // a flap tips out about its bottom edge, with the shoes standing in it
        if (flap)
          return (
            <group key={i} position={[0, dr.y0, zF]} rotation={[0.55, 0, 0]}>
              <group position={[0, -dr.y0, -zF]}>
                {front}
                <Box x0={dr.x0 + 2} x1={dr.x1 - 2} y0={dr.y0 + 1.6} y1={dr.y0 + 2.8} z0={zB + 4} z1={zF} m={m.main} />
                {things}
              </group>
            </group>
          );
        return (
          <group key={i} position={[0, 0, drawerPull(zF - zB, drawerRows.indexOf(dr.y0), drawerRows.length)]}>
            {front}
            <group position={[0, 0, zF]}>
              <DrawerBox x0={dr.x0 + t} x1={dr.x1 - t} y0={dr.y0 + 1.6} y1={dr.y1 - 1.6} depth={zF - zB - 2 * t} m={m} />
            </group>
            {things}
          </group>
        );
      })}
      {lay.doors.length > 0 && (
        <group>
          {/* carcass behind the doors */}
          {([-1, 1] as const).map((s) =>
            glassSides ? (
              <group key={s}>
                <Box {...side(s)} y0={y0} y1={doorTop} z0={zB} z1={zB + 3} m={m.main} />
                <Box {...side(s)} y0={y0} y1={doorTop} z0={zF - 3} z1={zF} m={m.main} />
                <Box x0={s < 0 ? -w / 2 + 0.6 : w / 2 - 1} x1={s < 0 ? -w / 2 + 1 : w / 2 - 0.6} y0={y0 + t} y1={doorTop - t} z0={zB + 3} z1={zF - 3} m={x.glass} cast={false} />
              </group>
            ) : (
              <Box key={s} {...side(s)} y0={y0} y1={straight} z0={zB} z1={zF} m={m.main} />
            ),
          )}
          <Box x0={-w / 2 + curve + t} x1={w / 2 - curve - t} y0={y0} y1={y0 + t} z0={zB} z1={zF} m={m.main} />
          {arched ? (
            <Arch w={w} h={h} rise={h - straight} t={t} z0={zB} z1={zF} m={m.main} />
          ) : (
            <>
              {!curve && <Box x0={-w / 2 + t} x1={w / 2 - t} y0={doorTop - t} y1={doorTop} z0={zB} z1={zF} m={m.main} />}
              <Box x0={-w / 2 + curve + t} x1={w / 2 - curve - t} y0={y0 + t} y1={top - (curve ? 0 : t)} z0={zB} z1={zB + t} m={inner} />
              {p.params.backPanel === "boarded" && (lay.showInside || lay.bays.length > 0) && <BoardedBack area={{ x0: -w / 2 + curve + t, x1: w / 2 - curve - t, y0: y0 + t, y1: top - t }} z={zB + t} m={inner} />}
            </>
          )}
          {arched && <Box x0={-w / 2 + t} x1={w / 2 - t} y0={y0 + t} y1={straight} z0={zB} z1={zB + t} m={inner} />}
          {lay.bays.map((b) => (
            <group key="bay">
              {/* the middle comes forward level with the doors */}
              {[b.x0, b.x1 - t].map((bx) => <Box key={bx} x0={bx} x1={bx + t} y0={y0} y1={doorTop} z0={zB} z1={zF + DOOR_T} m={m.main} />)}
              {[y0, doorTop - t].map((by) => <Box key={by} x0={b.x0 + t} x1={b.x1 - t} y0={by} y1={by + t} z0={zF} z1={zF + DOOR_T} m={m.main} />)}
              <Inside p={p} lay={lay} x0={b.x0 + t} x1={b.x1 - t} top={doorTop - t} zB={zB + t} m={m} kind="books" at="m" />
            </group>
          ))}
          {lay.showInside && (lay.bays.length ? [[-w / 2 + t, lay.bays[0].x0], [lay.bays[0].x1, w / 2 - t]] : [[-w / 2 + curve + 2, w / 2 - curve - 2]]).map(([a, b], i) => <Inside key={a} at={i ? "r" : "s"} p={p} lay={lay} x0={a} x1={b} top={arched ? straight : curve ? top : doorTop - t} zB={zB + t} m={m} />)}
          <Contents p={p} only={(s) => !s.key.startsWith("d")} />
          {!lay.showInside && !arched && lay.doors.map((dr, i) => <Gap key={`gap${i}`} x0={dr.x0} x1={dr.x1} y0={dr.y0 + 0.3} y1={dr.y1 - 0.3} z={zF} />)}
          {lay.doors.map((dr, i) => (
            <Door key={i} dr={dr} lay={lay} p={p} m={{ ...m, main: fronts }} x={x} />
          ))}
        </group>
      )}
    </group>
  );
}

function Inside({ p, lay, x0, x1, top, zB, m, kind, at }: { p: FurniturePlacement; lay: CabinetLayout; x0: number; x1: number; top: number; zB: number; m: StorageMats; kind?: FillKind; at: string }) {
  const standing = React.useContext(Standing);
  const z1 = lay.zF - 1.5;
  return (
    <group>
      {lay.shelves.slice(1).map((y) => (
        <Box key={y} x0={x0} x1={x1} y0={y - 1.4} y1={y} z0={zB} z1={z1} m={m.part("inside", m.main)} />
      ))}
      {p.params.filled !== false && !hasThings(p) && (
        <ShelfFill
          kind={kind ?? (lay.doorStyle === "fluted" ? "bottles" : "crockery")}
          seed={Math.round(p.widthCm + p.heightCm + x0)}
          spaces={lay.shelves.map((y, i) => ({ x0, x1, y, clear: (lay.shelves[i + 1] ?? top) - y - 1.4, z0: zB, z1 })).filter((_, i) => !standing.includes(`"${at}${i}"`))}
        />
      )}
    </group>
  );
}

/** Outline of a cabinet from above, its two front corners curved, drawn with its front downwards. */
function curvedOutline(w: number, d: number, r: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, d / 2);
  s.lineTo(-w / 2, -d / 2 + r);
  s.absarc(-w / 2 + r, -d / 2 + r, r, Math.PI, Math.PI * 1.5, false);
  s.absarc(w / 2 - r, -d / 2 + r, r, Math.PI * 1.5, Math.PI * 2, false);
  s.lineTo(w / 2, d / 2);
  s.lineTo(-w / 2, d / 2);
  return s;
}

/** The curved ends of a cabinet, the top that runs over the doors and round them, and its plinth. Fluted when its doors are. */
function CurvedEnds({ p, lay, m, plinth }: { p: FurniturePlacement; lay: CabinetLayout; m: THREE.Material; plinth: boolean }) {
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  const { curve: r, baseH } = lay;
  const fluted = lay.doorStyle === "fluted";
  const geos = React.useMemo(() => {
    const up = (s: THREE.Shape, y0: number, y1: number) => new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false, curveSegments: 20 }).rotateX(-Math.PI / 2).translate(0, y0, 0);
    const out: THREE.BufferGeometry[] = [setGrain(up(curvedOutline(w, d, r), h - CURVED_TOP, h), "x")];
    if (plinth) out.push(setGrain(up(curvedOutline(w - 5, d - 5, Math.max(1, r - 2.5)), 0, baseH), "x"));
    const flute = fluted ? 0.7 : 0;
    const top = h - CURVED_TOP;
    for (const s of [-1, 1]) {
      const e = new THREE.Shape();
      const cx = w / 2 - r;
      e.moveTo(s * cx, d / 2);
      e.lineTo(s * cx, -d / 2 + flute);
      e.absarc(s * cx, -d / 2 + r, r - flute, -Math.PI / 2, s > 0 ? 0 : -Math.PI, s < 0);
      e.lineTo(s * (w / 2 - flute), d / 2);
      e.lineTo(s * cx, d / 2);
      out.push(setGrain(up(e, baseH, top), "y"));
      if (!fluted) continue;
      // the doors' flutes carry on round the curve and along the side
      const arc = (Math.PI / 2) * r;
      const run = arc + d - r;
      const n = Math.round(run / 3.2);
      for (let i = 0; i < n; i++) {
        const at = ((i + 0.5) / n) * run;
        const a = Math.min(at, arc) / r;
        const back = Math.max(0, at - arc);
        const g = new THREE.CylinderGeometry(run / n / 2, run / n / 2, top - baseH - 0.4, 10);
        g.scale(1, 1, 0.5).rotateY(s * a);
        g.translate(s * (cx + Math.sin(a) * (r - flute)), (baseH + top) / 2, d / 2 - r + Math.cos(a) * (r - flute) - back);
        out.push(setGrain(g, "y", i * 3.1, i * 1.7));
      }
    }
    const merged = mergeGeometries(out.map((g) => (g.index ? g.toNonIndexed() : g)))!;
    out.forEach((g) => g.dispose());
    return merged;
  }, [w, d, h, r, baseH, fluted, plinth]);
  React.useEffect(() => () => geos.dispose(), [geos]);
  return <mesh geometry={geos} material={m} castShadow receiveShadow />;
}

/** Panels held in a frame of steel tube, with a ball at every joint. */
function SteelFramed({ p, lay, m, x }: { p: FurniturePlacement; lay: CabinetLayout; m: StorageMats; x: Extras }) {
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  const { baseH } = lay;
  const { cols, rows } = lay.grid!;
  const standing = React.useContext(Standing);
  const r = 0.95;
  const joint = STEEL_JOINT;
  const frame = React.useMemo(() => {
    const xs = Array.from({ length: cols + 1 }, (_, i) => -w / 2 + joint + (i * (w - 2 * joint)) / cols);
    const ys = Array.from({ length: rows + 1 }, (_, i) => Math.max(joint, baseH) + (i * (h - joint - Math.max(joint, baseH))) / rows);
    const zs = [-d / 2 + joint, d / 2 - joint];
    const out: THREE.BufferGeometry[] = [];
    const bar = (at: [number, number, number], len: number, axis: "x" | "y" | "z") => {
      const g = new THREE.CylinderGeometry(r, r, len, 12);
      if (axis === "x") g.rotateZ(Math.PI / 2);
      if (axis === "z") g.rotateX(Math.PI / 2);
      out.push(g.translate(...at));
    };
    for (const z of zs) {
      for (const y of ys) bar([0, y, z], w - 2 * joint, "x");
      for (const bx of xs) bar([bx, h / 2, z], h - 2 * joint, "y");
      for (const y of ys) for (const bx of xs) out.push(new THREE.SphereGeometry(joint, 14, 10).translate(bx, y, z));
      // feet
      if (baseH > 0) for (const bx of xs) out.push(new THREE.CylinderGeometry(1.7, 1.7, 1.4, 16).translate(bx, 0.7, z));
    }
    for (const y of ys) for (const bx of xs) bar([bx, y, 0], d - 2 * joint, "z");
    const merged = mergeGeometries(out.map((g) => g.toNonIndexed()))!;
    out.forEach((g) => g.dispose());
    return { merged, xs, ys };
  }, [w, d, h, cols, rows, baseH]);
  React.useEffect(() => () => frame.merged.dispose(), [frame]);
  const { xs, ys } = frame;
  const zf = d / 2 - joint;
  const col = (c: { x0: number }) => Math.round(((c.x0 + w / 2) / w) * cols);
  const row = (c: { y0: number }) => Math.round(((c.y0 - baseH) / (h - baseH)) * rows);
  return (
    <group>
      <mesh geometry={frame.merged} material={m.metal} castShadow receiveShadow />
      {/* tops and shelves, sides and back */}
      {ys.map((y) => <Box key={`y${y}`} x0={xs[0]} x1={xs[cols]} y0={y - 0.4} y1={y + 0.5} z0={-zf} z1={zf} m={m.main} />)}
      {xs.map((bx) => <Box key={`x${bx}`} x0={bx - 0.4} x1={bx + 0.4} y0={ys[0]} y1={ys[rows]} z0={-zf} z1={zf} m={m.main} />)}
      <Box x0={xs[0]} x1={xs[cols]} y0={ys[0]} y1={ys[rows]} z0={-zf - 0.4} z1={-zf + 0.4} m={m.part("inside", m.main)} />
      {lay.drawers.map((c, i) => {
        const [a, b] = [xs[col(c)], xs[col(c) + 1]];
        const [y0, y1] = [ys[row(c)], ys[row(c) + 1]];
        return (
          <group key={i}>
            <Box x0={a + r + 0.2} x1={b - r - 0.2} y0={y0 + r + 0.2} y1={y1 - r - 0.2} z0={zf - 0.7} z1={zf + 0.5} m={m.part("fronts", m.main)} />
            <Handle kind={lay.handle} horizontal at={[(a + b) / 2, y1 - (lay.handle === "edge" ? 9.6 : 7), zf + 0.5]} len={Math.min(lay.handle === "long" ? 50 : 16, (b - a) * 0.5)} m={m} x={x} />
          </group>
        );
      })}
      <Contents p={p} />
      {p.params.filled !== false && !hasThings(p) && lay.bays.length > 0 && (
        <ShelfFill kind="books" seed={Math.round(w + h)} spaces={lay.bays.map((c) => ({ x0: xs[col(c)] + 1.5, x1: xs[col(c) + 1] - 1.5, y: ys[row(c)] + 0.5, clear: ys[row(c) + 1] - ys[row(c)] - 2, z0: -zf + 1, z1: zf - 3 })).filter((_, i) => !standing.includes(`"b${i}"`))} />
      )}
    </group>
  );
}

const OPEN = (105 * Math.PI) / 180;

function Door({ dr, lay, p, m, x }: { dr: CabinetDoor; lay: CabinetLayout; p: FurniturePlacement; m: StorageMats; x: Extras }) {
  const w = dr.x1 - dr.x0;
  const h = dr.y1 - dr.y0;
  const left = dr.hinge === "left";
  // reachable: near the bottom of a cabinet on the wall, about waist height on a tall one
  const handleY = p.params.mount === "wall" || dr.upper ? Math.min(14, h * 0.4) : Math.max(h * 0.3, Math.min(h - 14, 105 - dr.y0));
  return (
    <group position={[left ? dr.x0 : dr.x1, dr.y0, lay.zF]} rotation={[0, lay.open ? (left ? -OPEN : OPEN) : 0, 0]}>
      {lay.open && lay.kind !== "arched" && <Hinges h={h} left={left} />}
      <group position={[left ? w / 2 : -w / 2, 0.2, 0]}>
        {lay.kind === "arched" ? (
          <ArchLeaf w={w - 0.4} h={h - 0.4} rise={archRise(p)} tallSide={left ? "right" : "left"} lay={lay} handleY={handleY} m={m} x={x} />
        ) : (
          <Leaf w={w - 0.4} h={h - 0.4} style={dr.style} handle={lay.handle} handleSide={left ? "right" : "left"} handleY={handleY} m={m} x={x} />
        )}
      </group>
    </group>
  );
}

/** Half of an arch: a leaf `w` wide, its free edge the full height, curving down to its hinge edge. */
function halfArch(w: number, h: number, rise: number, inset: number) {
  const s = new THREE.Shape();
  const a = w - 2 * inset;
  const b = Math.max(1, rise - inset);
  s.moveTo(inset, inset);
  s.lineTo(inset, h - rise);
  // from the hinge edge up to the top of the free edge
  s.absellipse(inset + a, h - rise, a, b, Math.PI, Math.PI / 2, true, 0);
  s.lineTo(inset + a, inset);
  s.lineTo(inset, inset);
  return s;
}

function ArchLeaf({ w, h, rise, tallSide, lay, handleY, m, x }: { w: number; h: number; rise: number; tallSide: "left" | "right"; lay: CabinetLayout; handleY: number; m: StorageMats; x: Extras }) {
  const glass = seesThrough(lay.doorStyle);
  const [frame, pane] = React.useMemo(() => {
    const f = Math.min(5, w * 0.14);
    const inner = halfArch(w, h, rise, f);
    const outer = halfArch(w, h, rise, 0);
    outer.holes.push(new THREE.Path(inner.getPoints(20)));
    const opts = { bevelEnabled: false, curveSegments: 24 };
    const g = [new THREE.ExtrudeGeometry(outer, { ...opts, depth: DOOR_T }), new THREE.ExtrudeGeometry(inner, { ...opts, depth: glass ? 0.4 : DOOR_T - 0.7 })];
    if (glass) g[1].translate(0, 0, DOOR_T / 2 - 0.2);
    for (const q of g) setGrain(q.translate(-w / 2, 0, 0), "y");
    return g;
  }, [w, h, rise, glass]);
  React.useEffect(() => () => [frame, pane].forEach((g) => g.dispose()), [frame, pane]);
  const fill = glass ? x.glass : lay.doorStyle === "rattan" ? x.cane : m.main;
  return (
    <group>
      {/* the leaf is drawn with its free edge on the right; turned round, it is the other leaf */}
      <group rotation={[0, tallSide === "right" ? 0 : Math.PI, 0]} position={[0, 0, tallSide === "right" ? 0 : DOOR_T]}>
        <mesh geometry={frame} material={m.main} castShadow receiveShadow />
        <mesh geometry={pane} material={fill} position={[0, 0, tallSide === "right" || glass ? 0 : 0.7]} castShadow={!glass} receiveShadow />
      </group>
      <Handle kind={lay.handle} at={[tallSide === "right" ? w / 2 - 3 : -w / 2 + 3, handleY, DOOR_T]} len={lay.handle === "long" ? Math.min(h * 0.5, 90) : 18} m={m} x={x} />
    </group>
  );
}

/** The curved top of an arched cabinet, and the back behind it. */
function Arch({ w, h, rise, t, z0, z1, m }: { w: number; h: number; rise: number; t: number; z0: number; z1: number; m: THREE.Material }) {
  const [hoop, back] = React.useMemo(() => {
    const y = h - rise;
    const outer = new THREE.Shape();
    outer.moveTo(w / 2, y);
    outer.absellipse(0, y, w / 2, rise, 0, Math.PI, false, 0);
    outer.lineTo(-w / 2 + t, y);
    outer.absellipse(0, y, w / 2 - t, rise - t, Math.PI, 0, true, 0);
    outer.lineTo(w / 2, y);
    const inner = new THREE.Shape();
    inner.moveTo(w / 2 - t, y);
    inner.absellipse(0, y, w / 2 - t, rise - t, 0, Math.PI, false, 0);
    inner.lineTo(w / 2 - t, y);
    const a = new THREE.ExtrudeGeometry(outer, { depth: z1 - z0, bevelEnabled: false, curveSegments: 32 });
    const b = new THREE.ExtrudeGeometry(inner, { depth: t, bevelEnabled: false, curveSegments: 32 });
    a.translate(0, 0, z0);
    b.translate(0, 0, z0);
    return [setGrain(a, "y"), setGrain(b, "y")];
  }, [w, h, rise, t, z0, z1]);
  React.useEffect(() => () => [hoop, back].forEach((g) => g.dispose()), [hoop, back]);
  return (
    <group>
      <mesh geometry={hoop} material={m} castShadow receiveShadow />
      <mesh geometry={back} material={m} castShadow receiveShadow />
    </group>
  );
}
