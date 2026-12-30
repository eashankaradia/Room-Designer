"use client";

import * as React from "react";
import * as THREE from "three";
import type { FurniturePlacement, PartLook } from "@/lib/types";
import { SHELF_BOARD_CM, around, mediaWallHollows, mediaWallLayout, type MediaWallLayout, type Opening } from "@/lib/furniture/mediaWall";
import { glowWay, litFrom } from "@/lib/furniture/shelfGlow";
import { surfaceMaterial } from "../surfaceMaterials";
import { setGrain } from "./board";
import { FACE_OUT, facingGeometry, isMergedFace, isShaded, type MergedFace } from "./mediaFacing";
import { Contents } from "./storage/Contents";
import { Bar, B } from "./primitives";
import { StyledFront, frontStyle } from "./StyledFront";
import { Battens, ShelfLights, WARM_LED, type StorageMats } from "./StorageParts";
import { useGlowBoost, usePieceOn } from "./Powered";

const FLAMES = { amber: ["#ff8a2a", "#ffc46b"], blue: ["#3f8cff", "#a9d4ff"], violet: ["#a45bff", "#e3c2ff"] };

/**
 * A built-out media wall: a false wall with a TV recess, an electric fire below
 * it, shelves or cupboards at each side and drawers or cupboards along the
 * bottom. It can be rounded at the ends, stand forward like a chimney breast or
 * float off the floor. Main colour is the plaster, accent the shelves and fire surround.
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
  const holes = [L.tv, L.fire, ...L.shelves, ...L.logs].filter((h) => h !== null) as Opening[];
  const led = React.useMemo(() => new THREE.MeshStandardMaterial({ color: "#fff4dc", emissive: new THREE.Color(q.ledColor ?? "#ffd9a0"), emissiveIntensity: lit ? 1.6 : 0 }), [lit, q.ledColor]);
  React.useEffect(() => () => led.dispose(), [led]);
  const glass = React.useMemo(() => new THREE.MeshStandardMaterial({ color: "#0d0c0c", roughness: 0.25 }), []);
  React.useEffect(() => () => glass.dispose(), [glass]);
  const shelf = m.part("shelf", m.accent);
  const middle = q.mediaFace ?? "plain";
  const feature = m.part("feature", middle === "panelled" ? m.main : m.accent);
  const fronts = { ...m, main: m.part("fronts", m.main) };
  const ledColor = q.ledColor ?? WARM_LED;
  // a light with a colour chosen, or that glows up, glows over the back of every shelf; otherwise there is only a strip at the top
  const way = glowWay(q);
  const glowing = !!q.ledColor || way !== "below";
  // where the facing stops at the top, and the face behind each opening
  const cornice = q.topStyle === "cornice" ? 12 : 0;
  const frontAt = (o: { x0: number; x1: number }) => back + L.bodies.find((b) => o.x0 < b.x1 && o.x1 > b.x0)!.front;
  const inside = q.parts?.inside ? m.part("inside", m.main) : null;
  return (
    <group>
      {/* the back of every recess, and the front around them, so each opening is a real recess */}
      {L.bodies.map((o) => {
        const [r0, r1] = [o.x0 <= -w / 2 ? L.round.left : 0, o.x1 >= w / 2 ? L.round.right : 0];
        const z1 = back + o.front;
        const all = { y0: L.base, y1: p.heightCm, m: m.main };
        return (
          <group key={o.x0}>
            <B x0={o.x0} x1={o.x1} z0={back} z1={back + o.back} {...all} />
            {around({ x0: o.x0 + r0, x1: o.x1 - r1, y0: L.base, y1: p.heightCm }, holes).map((r) => <B key={`${r.x0} ${r.y0}`} {...r} z0={back + o.back} z1={z1} m={m.main} />)}
            {r0 > 0 && <B x0={o.x0} x1={o.x0 + r0} z0={back + o.back} z1={z1 - r0} {...all} />}
            {r1 > 0 && <B x0={o.x1 - r1} x1={o.x1} z0={back + o.back} z1={z1 - r1} {...all} />}
            <Ends L={L} w={w} z={z1} out={0} {...all} />
          </group>
        );
      })}
      {cornice > 0 && L.bodies.map((o) => [3.2, 5, 7.5].map((out, i) => {
        const y = { y0: p.heightCm - cornice + i * 4, y1: p.heightCm - cornice + (i + 1) * 4, m: m.main };
        const z1 = back + o.front;
        // round the corners of a chimney breast, but never past the ends of the wall
        return (
          <group key={`${o.x0} ${i}`}>
            <B x0={Math.max(-w / 2 + L.round.left, o.x0 - out)} x1={Math.min(w / 2 - L.round.right, o.x1 + out)} z0={z1 - (o.front === d ? 0.5 : 0)} z1={z1 + out} {...y} />
            <Ends L={L} w={w} z={z1} out={out} {...y} />
          </group>
        );
      }))}
      {isMergedFace(middle) && <Facing face={middle} L={L} w={w} h={p.heightCm - cornice} z={front} look={q.parts?.feature ?? { color: p.accentColor, finish: p.finish?.accent }} m={feature} />}
      {L.lines.map((l) => <B key={`${l.x0} ${l.y0}`} x0={l.x0} x1={l.x1} y0={l.y0} y1={Math.min(l.y1, p.heightCm - cornice)} z0={front - 0.2} z1={front + Math.max(0.3, FACE_OUT[middle] * 0.6)} m={led} />)}
      {lit && (L.lines.length > 0 || L.base > 0) && <Wash quads={washes(L, w, d, p.heightCm - cornice, front + FACE_OUT[middle] + 0.15)} color={ledColor} />}
      {L.base > 0 && <B x0={-w / 2 + 8} x1={w / 2 - 8} y0={L.base - 0.8} y1={L.base} z0={back + 6} z1={back + 8} m={led} />}
      {L.logs.map((o) => <Logs key={o.x0} o={o} z0={back + o.depth} z1={frontAt(o) - 3} />)}
      {inside && [L.tv, ...L.shelves].map((o, i) => o && <B key={i} x0={o.x0} x1={o.x1} y0={o.y0} y1={o.y1} z0={back + o.depth} z1={back + o.depth + 0.15} m={inside} />)}
      {middle === "slats" && <Battens areas={L.face} pitch={4.6} width={2.8} z={front} out={1.6} m={feature} />}
      {middle === "boards" && <Battens areas={L.face} pitch={15} width={14.4} z={front} out={0.8} m={feature} />}
      {L.shelves.map((s) => (
        <group key={`${s.side}${s.col}`}>
          {s.boards.map((y) => (
            <B key={y} x0={s.x0 + 0.5} x1={s.x1 - 0.5} y0={y - SHELF_BOARD_CM} y1={y} z0={back + s.depth} z1={frontAt(s) - 1} m={shelf} />
          ))}
          {s.rise > 0 && <ArchTop o={s} z0={back + s.depth} z1={frontAt(s)} m={m.main} />}
          {lit && !glowing && !s.rise && <B x0={s.x0 + 1} x1={s.x1 - 1} y0={s.y1 - 0.8} y1={s.y1} z0={frontAt(s) - 3} z1={frontAt(s) - 2} m={led} />}
        </group>
      ))}
      <Contents p={p} />
      {lit && glowing && <ShelfLights color={ledColor} areas={mediaWallHollows(p).flatMap((h) => {
        // the TV's alcove is no shelf: it is always lit from its top
        if (h.key === "alcove" && !q.ledColor) return [];
        // under an arch the glow comes from the top of the arch
        const arch = L.shelves.find((s) => s.rise > 0 && h.x0 < s.x1 && h.x1 > s.x0 && h.y1 > s.y1 - s.rise - 1);
        const area = { x0: h.x0, x1: h.x1, y0: h.y0, y1: arch ? arch.y1 : h.y1, noStrip: !!arch, z0: back + h.depth + 0.15, z1: h.key === "alcove" ? back + h.depth + 2 : back + h.front - 1 };
        return h.key === "alcove" ? [area] : litFrom([area], way);
      })} />}
      {L.tv && lit && <B x0={L.tv.x0 + 0.5} x1={L.tv.x1 - 0.5} y0={L.tv.y1 - 0.8} y1={L.tv.y1} z0={back + L.tv.depth} z1={back + L.tv.depth + 1} m={led} />}
      {L.fronts.map((c) => (
        <group key={c.key} position={[0, 0, frontAt(c) - 0.6]}>
          <StyledFront c={{ ...c, col: 0, row: 0, stack: 1, handleAt: c.kind === "drawer" ? "middle" : c.hinge === "left" ? "right" : "left" }} gap={0.3} style={frontStyle(q.doorStyle, { kind: "drawer" })} handle={q.handle ?? "bar"} at={c.kind === "drawer" ? "middle" : c.hinge === "left" ? "right" : "left"} m={fronts} />
        </group>
      ))}
      {L.fire && (
        <group>
          {/* black glass behind, the fire in front of it, and a thin surround */}
          <B x0={L.fire.x0} x1={L.fire.x1} y0={L.fire.y0} y1={L.fire.y1} z0={back + L.fire.depth - 0.5} z1={back + L.fire.depth + 0.2} m={glass} />
          <FireBed o={L.fire} z={back + L.fire.depth} front={front} bed={q.fireBed ?? "ribbon"} flame={q.flame ?? "amber"} />
          {around({ x0: Math.max(-w / 2, L.fire.x0 - 1.5), x1: Math.min(w / 2, L.fire.x1 + 1.5), y0: L.fire.y0 - 1.5, y1: L.fire.y1 + 1.5 }, [L.fire]).map((r) => <B key={`${r.x0} ${r.y0}`} {...r} z0={front - 0.1} z1={front + Math.max(0.3, FACE_OUT[middle] + 0.2)} m={m.accent} />)}
          {q.mantel && <B x0={Math.max(L.middle.x0, L.fire.x0 - 14)} x1={Math.min(L.middle.x1, L.fire.x1 + 14)} y0={L.fire.y1 + 5} y1={L.fire.y1 + 13} z0={front} z1={front + 9} m={shelf} r={0.5} />}
        </group>
      )}
    </group>
  );
}

/** The rounded ends, `out` bigger all round for a cornice. */
function Ends({ L, w, z, out, y0, y1, m }: { L: MediaWallLayout; w: number; z: number; out: number; y0: number; y1: number; m: THREE.Material }) {
  return ([[L.round.left, -1], [L.round.right, 1]] as const).map(([r, sign]) =>
    r > 0 ? (
      <mesh key={sign} position={[sign * (w / 2 - r), (y0 + y1) / 2, z - r]} material={m} castShadow receiveShadow>
        <cylinderGeometry args={[r + out, r + out, y1 - y0, 20, 1, false, sign < 0 ? -Math.PI / 2 : 0, Math.PI / 2]} />
      </mesh>
    ) : null,
  );
}

type FaceOf = Parameters<typeof facingGeometry>[1];

/** The middle's facing in one mesh. Brick and stone need a material of their own that takes the shade of each. */
function Facing({ face, L, w, h, z, look, m }: { face: MergedFace; L: MediaWallLayout; w: number; h: number; z: number; look: PartLook; m: THREE.Material }) {
  const key = JSON.stringify({ face: L.face, lines: L.lines, tv: L.tv, fire: L.fire, fronts: L.fronts, round: L.round, middle: L.middle, base: L.base });
  const upright = face === "fluted";
  const geo = React.useMemo(() => {
    const g = facingGeometry(face, JSON.parse(key) as FaceOf, w, h, z);
    // wood grain runs along X: the ribs are laid down, and the mesh stood up again
    if (upright) g?.rotateZ(-Math.PI / 2);
    // said outright, as the whole facing may be longer the other way
    return g && setGrain(g, "x");
  }, [face, key, w, h, z, upright]);
  React.useEffect(() => () => geo?.dispose(), [geo]);
  const shaded = isShaded(face);
  const { color, finish, polish } = look;
  const own = React.useMemo(() => {
    if (!shaded) return null;
    const x = surfaceMaterial(color, finish, { roughness: 0.9 }, polish);
    x.vertexColors = true;
    return x;
  }, [shaded, color, finish, polish]);
  React.useEffect(() => () => own?.dispose(), [own]);
  return geo && <mesh geometry={geo} material={own ?? m} rotation={[0, 0, upright ? Math.PI / 2 : 0]} castShadow receiveShadow />;
}

/** Four corners, each with how bright the glow is there. */
type Quad = Array<[x: number, y: number, z: number, bright: number]>;

/** The glow beside lines of light, and under a floating wall. */
function washes(L: MediaWallLayout, w: number, d: number, h: number, z: number): Quad[] {
  const out: Quad[] = [];
  const holes = [L.tv, L.fire, ...L.fronts, ...L.shelves, ...L.logs].filter((o) => o !== null);
  const [from, to] = [Math.min(...L.face.map((f) => f.x0)), Math.max(...L.face.map((f) => f.x1))];
  for (const l of L.lines) {
    const y1 = Math.min(l.y1, h);
    const near = holes.filter((o) => o.y0 < y1 && o.y1 > l.y0);
    const left = Math.max(l.x0 - 16, from, ...near.filter((o) => o.x1 <= l.x0).map((o) => o.x1));
    const right = Math.min(l.x1 + 16, to, ...near.filter((o) => o.x0 >= l.x1).map((o) => o.x0));
    out.push([[left, l.y0, z, 0], [l.x0, l.y0, z, 0.28], [l.x0, y1, z, 0.28], [left, y1, z, 0]], [[l.x1, l.y0, z, 0.28], [right, l.y0, z, 0], [right, y1, z, 0], [l.x1, y1, z, 0.28]]);
  }
  if (L.base > 0) {
    // over the floor, brightest at the wall and gone a little in front of it; softer towards each end
    const xs: Array<[number, number]> = [[-w / 2 - 10, 0], [-w / 2 + 25, 1], [w / 2 - 25, 1], [w / 2 + 10, 0]];
    const zs: Array<[number, number]> = [[-d / 2 + 0.5, 0.34], [d / 2, 0.16], [d / 2 + 26, 0]];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 2; j++) out.push([[xs[i][0], 0.4, zs[j + 1][0], xs[i][1] * zs[j + 1][1]], [xs[i + 1][0], 0.4, zs[j + 1][0], xs[i + 1][1] * zs[j + 1][1]], [xs[i + 1][0], 0.4, zs[j][0], xs[i + 1][1] * zs[j][1]], [xs[i][0], 0.4, zs[j][0], xs[i][1] * zs[j][1]]]);
      const [a, b] = [Math.max(-w / 2, xs[i][0]), Math.min(w / 2, xs[i + 1][0])];
      out.push([[a, 0.4, -d / 2 + 0.4, xs[i][1] * 0.4], [b, 0.4, -d / 2 + 0.4, xs[i + 1][1] * 0.4], [b, L.base, -d / 2 + 0.4, xs[i + 1][1] * 0.6], [a, L.base, -d / 2 + 0.4, xs[i][1] * 0.6]]);
    }
  }
  return out;
}

const noRay = () => null;

/** Painted glow, like ShelfLights: not a real light, so it costs nothing. */
function Wash({ quads, color }: { quads: Quad[]; color: string }) {
  const key = JSON.stringify([quads, color]);
  const geo = React.useMemo(() => {
    const [list, hex] = JSON.parse(key) as [Quad[], string];
    const c = new THREE.Color(hex);
    const at: number[] = [];
    const tint: number[] = [];
    for (const q of list)
      for (const i of [0, 1, 2, 0, 2, 3]) {
        const [x, y, z, s] = q[i];
        at.push(x, y, z);
        tint.push(c.r * s, c.g * s, c.b * s);
      }
    return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at, 3)).setAttribute("color", new THREE.Float32BufferAttribute(tint, 3));
  }, [key]);
  React.useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} raycast={noRay} renderOrder={1}>
      <meshBasicMaterial vertexColors transparent blending={THREE.AdditiveBlending} depthWrite={false} />
    </mesh>
  );
}

/** Logs stacked end-on in a tall hollow, most of the way up. */
function Logs({ o, z0, z1 }: { o: Opening; z0: number; z1: number }) {
  const ref = React.useRef<THREE.InstancedMesh>(null);
  const { x0, x1, y0, y1 } = o;
  const spots = React.useMemo(() => {
    const across = Math.max(1, Math.round((x1 - x0) / 11));
    const r = (x1 - x0) / across / 2;
    const vary = (i: number) => Math.abs(Math.sin(i * 12.9 + 4.1));
    const out: Array<[x: number, y: number, r: number, turn: number]> = [];
    const top = y0 + (y1 - y0) * 0.72;
    for (let j = 0; y0 + r + (j + 1) * r * 1.75 < top; j++) {
      const n = across > 1 ? across - (j % 2) : 1;
      for (let i = 0; i < n; i++) {
        const k = out.length;
        out.push([x0 + r + (i * 2 + (across > 1 ? j % 2 : 0)) * r, y0 + r + j * r * 1.75, r * (0.88 + 0.12 * vary(k)), vary(k + 9) * 6]);
      }
    }
    return out;
  }, [x0, x1, y0, y1]);
  const mats = React.useMemo(() => {
    const bark = new THREE.MeshStandardMaterial({ color: "#5a4231", roughness: 0.95 });
    const cut = new THREE.MeshStandardMaterial({ color: "#c8a273", roughness: 0.85 });
    return [bark, cut, cut];
  }, []);
  React.useEffect(() => () => mats.forEach((x) => x.dispose()), [mats]);
  React.useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const at = new THREE.Object3D();
    spots.forEach(([x, y, r, turn], i) => {
      const len = z1 - z0 - (i % 3);
      at.position.set(x, y, z0 + len / 2);
      at.rotation.set(Math.PI / 2, turn, 0);
      at.scale.set(r, len, r);
      at.updateMatrix();
      mesh.setMatrixAt(i, at.matrix);
      const shade = 0.8 + 0.2 * Math.abs(Math.sin(i * 7.3));
      mesh.setColorAt(i, new THREE.Color(shade, shade, shade));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
  }, [spots, z0, z1]);
  if (!spots.length || z1 - z0 < 5) return null;
  return (
    <instancedMesh key={spots.length} ref={ref} args={[undefined, undefined, spots.length]} material={mats} castShadow receiveShadow>
      <cylinderGeometry args={[1, 1, 1, 9]} />
    </instancedMesh>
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
