"use client";

import * as React from "react";
import * as THREE from "three";
import type { FurniturePlacement } from "@/lib/types";
import { bookcaseKind, ladderDepth, shelfKind, shelvingLayout, type Board, type ShelvingLayout } from "@/lib/furniture/shelving";
import { DOOR_T, pairHinges } from "@/lib/furniture/wardrobe";
import { Box, Leaf, useExtras, type WardrobeMats } from "./WardrobeModel";
import { ShelfFill } from "./ShelfFill";
import { Contents, Standing } from "./storage/Contents";
import { thingsIn } from "@/lib/furniture/storage";

/**
 * Wall shelves and bookcases, drawn from shelvingLayout, so the boards you see
 * are the ones things stand on. Main colour is the boards and carcass; accent
 * is brackets, rails, pipes, frames, hooks and handles.
 */
export function ShelvingModel({ p, m }: { p: FurniturePlacement; m: WardrobeMats }) {
  const lay = shelvingLayout(p);
  const standing = React.useContext(Standing);
  // no books where their own things are
  const taken = (s: (typeof lay.spaces)[number]) => {
    const key = `s${s.row}c${lay.spaces.filter((o) => o.row === s.row).indexOf(s)}`;
    return thingsIn(p, key).length > 0 || standing.includes(`"${key}"`);
  };
  const kind = p.category === "shelf" ? shelfKind(p) : bookcaseKind(p);
  return (
    <group>
      {kind === "corner" ? <CornerBoards p={p} lay={lay} m={m} /> : lay.boards.map((b, i) => <Box key={`b${i}`} {...b} m={m.main} />)}
      {lay.panels.map((b, i) => (
        <Box key={`p${i}`} {...b} m={m.main} />
      ))}
      <Fixings p={p} kind={kind} lay={lay} m={m} />
      <Contents p={p} />
      {p.params.filled && <ShelfFill spaces={lay.spaces.filter((s) => !taken(s)).filter((s) => s.clear !== Infinity || p.category === "shelf" || s.y < 150)} seed={Math.round(p.widthCm * 7 + p.heightCm)} />}
    </group>
  );
}

/** A round bar between two points. */
function Rod({ a, b, r, m }: { a: [number, number, number]; b: [number, number, number]; r: number; m: THREE.Material }) {
  const [ax, ay, az] = a;
  const [bx, by, bz] = b;
  const [pos, quat, len] = React.useMemo(() => {
    const from = new THREE.Vector3(ax, ay, az);
    const to = new THREE.Vector3(bx, by, bz);
    const dir = to.clone().sub(from);
    const l = dir.length();
    return [from.clone().add(to).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()), l] as const;
  }, [ax, ay, az, bx, by, bz]);
  return (
    <mesh position={pos} quaternion={quat} material={m} castShadow receiveShadow>
      <cylinderGeometry args={[r, r, len, 12]} />
    </mesh>
  );
}

function Fixings({ p, kind, lay, m }: { p: FurniturePlacement; kind: string; lay: ShelvingLayout; m: WardrobeMats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const back = -d / 2;
  // one support near each end, and more under a long shelf
  const across = (inset: number, every = 90) => {
    const n = Math.max(2, Math.ceil(w / every) + 1);
    return Array.from({ length: n }, (_, i) => -w / 2 + inset + (i * (w - 2 * inset)) / (n - 1));
  };
  if (kind === "bracket") {
    const y = lay.boards[0].y0;
    const reach = d * 0.85;
    return (
      <group>
        {across(Math.min(14, w * 0.18)).map((x) => (
          <group key={x}>
            <Box x0={x - 1.2} x1={x + 1.2} y0={0} y1={y} z0={back} z1={back + 0.7} m={m.accent} />
            <Box x0={x - 1.2} x1={x + 1.2} y0={y - 0.7} y1={y} z0={back} z1={back + reach} m={m.accent} />
            <Rod a={[x, y * 0.15, back + 0.7]} b={[x, y - 0.7, back + reach * 0.85]} r={0.6} m={m.accent} />
          </group>
        ))}
      </group>
    );
  }
  if (kind === "hooks") {
    const rail = lay.panels[0];
    const n = Math.max(2, Math.round(w / 16));
    const y = (rail.y0 + rail.y1) / 2;
    return (
      <group>
        {Array.from({ length: n }, (_, i) => {
          const x = rail.x0 + ((i + 0.5) * (rail.x1 - rail.x0)) / n;
          return (
            <group key={i}>
              <Rod a={[x, y + 2, rail.z1]} b={[x, y - 2.5, rail.z1 + 4]} r={0.55} m={m.metal} />
              <Rod a={[x, y - 2.5, rail.z1 + 4]} b={[x, y + 1, rail.z1 + 6.5]} r={0.55} m={m.metal} />
              <mesh position={[x, y + 1.3, rail.z1 + 6.7]} material={m.metal} castShadow>
                <sphereGeometry args={[1, 12, 8]} />
              </mesh>
            </group>
          );
        })}
      </group>
    );
  }
  if (kind === "rails")
    return (
      <group>
        {across(Math.min(12, w * 0.15)).map((x) => (
          <group key={x}>
            <Box x0={x - 1.2} x1={x + 1.2} y0={0} y1={h} z0={back} z1={back + 1.5} m={m.accent} />
            {lay.boards.map((b, i) => (
              <Box key={i} x0={x - 0.6} x1={x + 0.6} y0={b.y0 - Math.min(3, b.y0)} y1={b.y0} z0={back + 1.5} z1={back + d * 0.88} m={m.accent} />
            ))}
          </group>
        ))}
      </group>
    );
  if (kind === "pipe") {
    const r = 1.35;
    const z = d / 2 - 4;
    const top = h - r;
    return (
      <group>
        {across(Math.min(12, w * 0.15)).map((x) => (
          <group key={x}>
            <Rod a={[x, r, z]} b={[x, top, z]} r={r} m={m.metal} />
            {[r, top].map((y) => (
              <group key={y}>
                <Rod a={[x, y, back + 0.5]} b={[x, y, z]} r={r} m={m.metal} />
                <mesh position={[x, y, z]} material={m.metal} castShadow>
                  <sphereGeometry args={[r * 1.35, 14, 10]} />
                </mesh>
                <mesh position={[x, Math.max(3.2, Math.min(h - 3.2, y)), back + 0.5]} rotation={[Math.PI / 2, 0, 0]} material={m.metal}>
                  <cylinderGeometry args={[3.2, 3.2, 1, 18]} />
                </mesh>
              </group>
            ))}
          </group>
        ))}
      </group>
    );
  }
  if (kind === "ladder")
    return (
      <group>
        {[-w / 2 + 1.2, w / 2 - 1.2].map((x) => (
          <group key={x}>
            {/* the front rail leans back to the wall; a light one runs up behind */}
            <LeaningRail x={x} d={d} h={h} m={m.accent} />
            <Box x0={x - 1.2} x1={x + 1.2} y0={0} y1={h} z0={back} z1={back + 2} m={m.accent} />
            {lay.boards.map((b, i) => (
              <Box key={i} x0={x - 0.8} x1={x + 0.8} y0={b.y0 - 2} y1={b.y0} z0={back} z1={b.z1} m={m.accent} />
            ))}
          </group>
        ))}
      </group>
    );
  if (kind === "frame") {
    const t = 1.6;
    return (
      <group>
        {[-w / 2, w / 2 - t].flatMap((x) => [back, d / 2 - t].map((z) => <Box key={`${x}${z}`} x0={x - 0.05} x1={x + t + 0.05} y0={0} y1={h} z0={z - 0.05} z1={z + t + 0.05} m={m.metal} />))}
        {lay.boards.map((b, i) => (
          <group key={i}>
            <Box x0={-w / 2 + t} x1={w / 2 - t} y0={b.y0 - 1.2} y1={b.y0} z0={d / 2 - t} z1={d / 2} m={m.metal} />
            <Box x0={-w / 2 + t} x1={w / 2 - t} y0={b.y0 - 1.2} y1={b.y0} z0={back} z1={back + t} m={m.metal} />
          </group>
        ))}
      </group>
    );
  }
  if (kind === "cupboard") return <LowerCupboard p={p} h={lay.cupboardH} m={m} />;
  return null;
}

function LeaningRail({ x, d, h, m }: { x: number; d: number; h: number; m: THREE.Material }) {
  const geo = React.useMemo(() => {
    const z0 = -d / 2 + d;
    const z1 = -d / 2 + ladderDepth(d, h, h);
    const s = new THREE.Shape([new THREE.Vector2(z0 - 3.5, 0), new THREE.Vector2(z0, 0), new THREE.Vector2(z1, h), new THREE.Vector2(z1 - 3.5, h)]);
    const g = new THREE.ExtrudeGeometry(s, { depth: 2.4, bevelEnabled: false });
    // drawn in (z, y), pushed out along x
    g.rotateY(-Math.PI / 2);
    g.translate(1.2, 0, 0);
    return g;
  }, [d, h]);
  React.useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} position={[x, 0, 0]} material={m} castShadow receiveShadow />;
}

function LowerCupboard({ p, h, m }: { p: FurniturePlacement; h: number; m: WardrobeMats }) {
  const x = useExtras();
  const w = p.widthCm;
  const zF = p.depthCm / 2 - DOOR_T;
  const y0 = Math.min(6, p.heightCm * 0.06);
  const n = Math.max(1, Math.round(w / 45));
  return (
    <group>
      <Box x0={-w / 2} x1={w / 2} y0={y0} y1={h - 2} z0={-p.depthCm / 2} z1={zF} m={m.main} />
      {pairHinges(n).map((hinge, i) => (
        <group key={i} position={[-w / 2 + ((i + 0.5) * w) / n, y0 + 0.2, zF]}>
          <Leaf w={w / n - 0.4} h={h - 2 - y0 - 0.6} style={p.params.doorStyle ?? "flat"} handle={p.params.handle ?? "knob"} handleSide={hinge === "left" ? "right" : "left"} handleY={(h - y0) * 0.7} m={m} x={x} />
        </group>
      ))}
    </group>
  );
}

/** Quarter-round boards with their square corner in the corner of the room. */
function CornerBoards({ p, lay, m }: { p: FurniturePlacement; lay: ShelvingLayout; m: WardrobeMats }) {
  const right = p.params.corner === "right";
  const w = p.widthCm;
  const d = p.depthCm;
  const t = lay.boards[0].y1 - lay.boards[0].y0;
  const geo = React.useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(w, 0);
    s.absellipse(0, 0, w, d, 0, Math.PI / 2, false, 0);
    s.lineTo(0, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 24 });
    // drawn flat in (x, z); stand the thickness up
    g.rotateX(Math.PI / 2);
    g.translate(0, t, 0);
    if (right) {
      // mirrored for the other corner: a quarter turn swaps the two straight edges
      g.scale(d / w, 1, w / d);
      g.rotateY(-Math.PI / 2);
    }
    return g;
  }, [w, d, t, right]);
  React.useEffect(() => () => geo.dispose(), [geo]);
  const cx = right ? w / 2 : -w / 2;
  const top = lay.boards[lay.boards.length - 1];
  const spine = (b: Board) => b.y0;
  return (
    <group>
      {lay.boards.map((b, i) => (
        <mesh key={i} geometry={geo} position={[cx, b.y0, -d / 2]} material={m.main} castShadow receiveShadow />
      ))}
      {/* the two wall boards that hold them */}
      <Box x0={-w / 2} x1={w / 2} y0={0} y1={spine(top)} z0={-d / 2} z1={-d / 2 + 1.2} m={m.main} />
      <Box x0={right ? w / 2 - 1.2 : -w / 2} x1={right ? w / 2 : -w / 2 + 1.2} y0={0} y1={spine(top)} z0={-d / 2} z1={d / 2} m={m.main} />
    </group>
  );
}
