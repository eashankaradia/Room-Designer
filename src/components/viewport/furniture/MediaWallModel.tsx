"use client";

import * as React from "react";
import * as THREE from "three";
import type { FurniturePlacement } from "@/lib/types";
import { SHELF_BOARD_CM, around, mediaWallHollows, mediaWallLayout, type Opening } from "@/lib/furniture/mediaWall";
import { Contents } from "./storage/Contents";
import { Bar, B } from "./primitives";
import { StyledFront, frontStyle } from "./StyledFront";
import { Battens, ShelfLights, type StorageMats } from "./StorageParts";
import { useGlowBoost, usePieceOn } from "./Powered";

const FLAMES = { amber: ["#ff8a2a", "#ffc46b"], blue: ["#3f8cff", "#a9d4ff"], violet: ["#a45bff", "#e3c2ff"] };

/**
 * A built-out media wall: a false wall with a TV recess, an electric fire below
 * it, shelves or cupboards at each side and drawers or cupboards along the
 * bottom. Main colour is the plaster, accent the shelves and fire surround.
 */
export function MediaWall({ p, m }: { p: FurniturePlacement; m: StorageMats }) {
  const q = p.params;
  const L = mediaWallLayout(p);
  const d = p.depthCm;
  const w = p.widthCm;
  const back = -d / 2;
  const front = d / 2;
  const on = usePieceOn();
  const lit = q.led !== false && on;
  const holes = [L.tv, L.fire, ...L.shelves].filter((h) => h !== null) as Opening[];
  const led = React.useMemo(() => new THREE.MeshStandardMaterial({ color: "#fff4dc", emissive: new THREE.Color(q.ledColor ?? "#ffd9a0"), emissiveIntensity: lit ? 1.6 : 0 }), [lit, q.ledColor]);
  React.useEffect(() => () => led.dispose(), [led]);
  const glass = React.useMemo(() => new THREE.MeshStandardMaterial({ color: "#0d0c0c", roughness: 0.25 }), []);
  React.useEffect(() => () => glass.dispose(), [glass]);
  const shelf = m.part("shelf", m.accent);
  const feature = m.part("feature", m.accent);
  const fronts = { ...m, main: m.part("fronts", m.main) };
  const depth = holes[0]?.depth ?? d;
  const middle = q.mediaFace ?? "plain";
  const inside = q.parts?.inside ? m.part("inside", m.main) : null;
  return (
    <group>
      {/* the back of every recess, and the front around them, so each opening is a real recess */}
      <B x0={-w / 2} x1={w / 2} y0={0} y1={p.heightCm} z0={back} z1={back + depth} m={m.main} />
      {holes.length > 0 && around({ x0: -w / 2, x1: w / 2, y0: 0, y1: p.heightCm }, holes).map((r) => <B key={`${r.x0} ${r.y0}`} {...r} z0={back + depth} z1={front} m={m.main} />)}
      {inside && [L.tv, ...L.shelves].map((o, i) => o && <B key={i} x0={o.x0} x1={o.x1} y0={o.y0} y1={o.y1} z0={back + o.depth} z1={back + o.depth + 0.15} m={inside} />)}
      {middle === "slats" && <Battens areas={L.face} pitch={4.6} width={2.8} z={front} out={1.6} m={feature} />}
      {middle === "boards" && <Battens areas={L.face} pitch={15} width={14.4} z={front} out={0.8} m={feature} />}
      {middle === "slabs" && <Battens areas={L.face} pitch={80} width={79.7} rows={120} z={front} out={0.8} m={feature} />}
      {L.shelves.map((s) => (
        <group key={s.side}>
          {s.boards.map((y) => (
            <B key={y} x0={s.x0 + 0.5} x1={s.x1 - 0.5} y0={y - SHELF_BOARD_CM} y1={y} z0={back + s.depth} z1={front - 1} m={shelf} />
          ))}
          {s.rise > 0 && <ArchTop o={s} z0={back + s.depth} z1={front} m={m.main} />}
          {lit && !q.ledColor && !s.rise && <B x0={s.x0 + 1} x1={s.x1 - 1} y0={s.y1 - 0.8} y1={s.y1} z0={front - 3} z1={front - 2} m={led} />}
        </group>
      ))}
      <Contents p={p} />
      {/* a light with a colour chosen also glows down the back of every shelf */}
      {lit && q.ledColor && <ShelfLights color={q.ledColor} areas={mediaWallHollows(p).map((h) => {
        // under an arch the glow comes from the top of the arch
        const arch = L.shelves.find((s) => s.rise > 0 && h.x0 < s.x1 && h.x1 > s.x0 && h.y1 > s.y1 - s.rise - 1);
        return { x0: h.x0, x1: h.x1, y0: h.y0, y1: arch ? arch.y1 : h.y1, noStrip: !!arch, z0: back + h.depth + 0.15, z1: h.key === "alcove" ? back + h.depth + 2 : front - 1 };
      })} />}
      {L.tv && lit && <B x0={L.tv.x0 + 0.5} x1={L.tv.x1 - 0.5} y0={L.tv.y1 - 0.8} y1={L.tv.y1} z0={back + L.tv.depth} z1={back + L.tv.depth + 1} m={led} />}
      {L.fronts.map((c) => (
        <group key={c.key} position={[0, 0, front - 0.6]}>
          <StyledFront c={{ ...c, col: 0, row: 0, stack: 1, handleAt: c.kind === "drawer" ? "middle" : c.hinge === "left" ? "right" : "left" }} gap={0.3} style={frontStyle(q.doorStyle, { kind: "drawer" })} handle={q.handle ?? "bar"} at={c.kind === "drawer" ? "middle" : c.hinge === "left" ? "right" : "left"} m={fronts} />
        </group>
      ))}
      {L.fire && (
        <group>
          {/* black glass behind, the fire in front of it, and a thin surround */}
          <B x0={L.fire.x0} x1={L.fire.x1} y0={L.fire.y0} y1={L.fire.y1} z0={back + L.fire.depth - 0.5} z1={back + L.fire.depth + 0.2} m={glass} />
          <FireBed o={L.fire} z={back + L.fire.depth} front={front} bed={q.fireBed ?? "ribbon"} flame={q.flame ?? "amber"} />
          {around({ x0: L.fire.x0 - 1.5, x1: L.fire.x1 + 1.5, y0: L.fire.y0 - 1.5, y1: L.fire.y1 + 1.5 }, [L.fire]).map((r) => <B key={`${r.x0} ${r.y0}`} {...r} z0={front - 0.1} z1={front + 0.3} m={m.accent} />)}
          {q.mantel && <B x0={Math.max(L.middle.x0, L.fire.x0 - 14)} x1={Math.min(L.middle.x1, L.fire.x1 + 14)} y0={L.fire.y1 + 5} y1={L.fire.y1 + 13} z0={front} z1={front + 9} m={shelf} r={0.5} />}
        </group>
      )}
    </group>
  );
}

/** Fills the corners over an arch in the top of an opening. */
function ArchTop({ o, z0, z1, m }: { o: Opening & { rise: number }; z0: number; z1: number; m: THREE.Material }) {
  const { x0, x1, y1, rise } = o;
  const geo = React.useMemo(() => {
    const c = (x0 + x1) / 2;
    const s = new THREE.Shape();
    s.moveTo(x0, y1 - rise);
    s.absellipse(c, y1 - rise, (x1 - x0) / 2, rise - 0.1, Math.PI, 0, true, 0);
    s.lineTo(x1, y1);
    s.lineTo(x0, y1);
    s.lineTo(x0, y1 - rise);
    return new THREE.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: false, curveSegments: 28 }).translate(0, 0, z0);
  }, [x0, x1, y1, rise, z0, z1]);
  React.useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={m} castShadow receiveShadow />;
}

/** A flame one unit high: round at the foot, drawn out to a point. */
const FLAME = new THREE.LatheGeometry([[0, 0], [0.7, 0.05], [0.98, 0.18], [0.95, 0.32], [0.7, 0.52], [0.38, 0.72], [0.14, 0.88], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 12);

/** What burns: a glowing ribbon, or flames over logs or crystals. */
function FireBed({ o, z, front, bed, flame }: { o: Opening; z: number; front: number; bed: "ribbon" | "logs" | "crystals"; flame: keyof typeof FLAMES }) {
  const [glow, tip] = FLAMES[flame];
  const on = usePieceOn();
  const bright = useGlowBoost();
  const boost = on ? (bright > 1 ? 3 : 1) : 0;
  const mats = React.useMemo(
    () => ({
      bed: new THREE.MeshStandardMaterial({ color: "#2a1408", emissive: new THREE.Color(glow), emissiveIntensity: 1.8 * boost, roughness: 0.8 }),
      flame: new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }),
      tip: new THREE.MeshBasicMaterial({ color: tip, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }),
      log: new THREE.MeshStandardMaterial({ color: "#4a3527", roughness: 0.95 }),
      stone: new THREE.MeshStandardMaterial({ color: "#e6eef2", emissive: new THREE.Color(glow), emissiveIntensity: 0.25 * boost, roughness: 0.1 }),
    }),
    [glow, tip, boost],
  );
  React.useEffect(() => () => Object.values(mats).forEach((x) => x.dispose()), [mats]);
  const strip = <B x0={o.x0 + 4} x1={o.x1 - 4} y0={o.y0 + 3} y1={o.y0 + (bed === "ribbon" ? 11 : 5)} z0={z} z1={z + 6} m={mats.bed} />;
  if (bed === "ribbon") return strip;
  const span = o.x1 - o.x0 - 12;
  const high = o.y1 - o.y0;
  const zc = Math.min(z + 9, front - 4);
  const n = Math.max(4, Math.round(span / 9));
  // the same every time it is drawn, but not in step
  const vary = (i: number) => 0.55 + 0.45 * Math.abs(Math.sin(i * 2.4 + 1));
  return (
    <group>
      {strip}
      {on && Array.from({ length: n }, (_, i) => {
        const x = o.x0 + 6 + ((i + 0.5) * span) / n;
        const h = high * 0.62 * vary(i);
        return (
          <group key={i} position={[x, o.y0 + 4, zc - 3]}>
            <mesh scale={[4.8, h, 2]} rotation={[0, 0, (vary(i + 5) - 0.8) * 0.3]} material={mats.flame} geometry={FLAME} />
            <mesh position={[0, 0, 0.4]} scale={[2.6, h * 0.6, 1]} material={mats.tip} geometry={FLAME} />
          </group>
        );
      })}
      {bed === "logs"
        ? Array.from({ length: Math.max(2, Math.round(span / 26)) }, (_, i, all = Math.max(2, Math.round(span / 26))) => {
            const x = o.x0 + 6 + ((i + 0.5) * span) / all;
            const tilt = (i % 2 ? 1 : -1) * 2.2;
            return <Bar key={i} a={[x - 14, o.y0 + 4.5 - tilt * 0.5, zc + (i % 2) * 2 - 1]} b={[x + 14, o.y0 + 6 + tilt, zc - (i % 2) * 2 + 1]} r0={2.8} r1={2.3} m={mats.log} />;
          })
        : Array.from({ length: Math.round(span / 4) }, (_, i) => (
            <mesh key={i} position={[o.x0 + 6 + (i + 0.5) * 4, o.y0 + 4 + vary(i), zc - 1 + vary(i + 3) * 3]} rotation={[i, i * 2, 0]} material={mats.stone}>
              <octahedronGeometry args={[1.6 + vary(i)]} />
            </mesh>
          ))}
    </group>
  );
}
