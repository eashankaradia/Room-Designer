"use client";

import * as React from "react";
import * as THREE from "three";
import type { FurniturePlacement } from "@/lib/types";
import { GROUT_LOOK, LINING_LOOK, SEAT_LOOK, tileJoints, walkInLayout, type Pane, type Span, type WalkInChoices, type WalkInLayout } from "@/lib/furniture/walkIn";
import { surfaceMaterial } from "../surfaceMaterials";
import { Bx, GlassPane, ShowerRiser, Tray, Waste, handShower, headNozzles, rainHead, type BathroomMats, type Extras } from "./bathroomParts";
import { Shape, block, drum, smooth, tube, turned } from "./shaping";

/** A walk-in shower, from its tray and glass to the bottles on its shelf. Where everything goes is worked out in lib/furniture/walkIn.ts. */

const GLASS_CM = 0.8;

type Glass = WalkInChoices["glass"];
function glassMaterials(kind: Glass) {
  const see = { transparent: true, depthWrite: false, side: THREE.DoubleSide };
  const edge = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.1, transparent: true, opacity: 0.7 });
  // seen through, a tint is as strong in a photo as here
  const tinted = (color: string, opacity: number) => new THREE.MeshStandardMaterial({ ...see, color, opacity, roughness: 0.05, metalness: 0.1, userData: { tint: 0.25 } });
  const frosted = new THREE.MeshStandardMaterial({ ...see, color: "#f0f5f5", opacity: 0.8, roughness: 0.7 });
  if (kind === "smoked") return { pane: tinted("#3f464a", 0.4), edge: edge("#22282a"), frosted };
  if (kind === "bronze") return { pane: tinted("#7a5434", 0.5), edge: edge("#4a3220"), frosted };
  if (kind === "fluted") return { pane: new THREE.MeshStandardMaterial({ ...see, color: "#e3eeee", opacity: 0.5, roughness: 0.16, metalness: 0.1 }), edge: edge("#8fb8ae"), frosted };
  return { pane: new THREE.MeshStandardMaterial({ ...see, color: "#d9ecef", opacity: 0.22, roughness: 0.05, metalness: 0.1 }), edge: edge("#7fb3a6"), frosted };
}

/** What a part is made of until it is given a look of its own. */
function useOwnMaterials(glass: Glass, m: BathroomMats) {
  const own = React.useMemo(() => {
    const comes = (l: typeof LINING_LOOK) => surfaceMaterial(l.color, l.finish, { roughness: 0.7 });
    return {
      ...glassMaterials(glass),
      lining: comes(LINING_LOOK),
      grout: comes(GROUT_LOOK),
      seat: comes(SEAT_LOOK),
      amber: new THREE.MeshStandardMaterial({ color: "#6b3d1c", roughness: 0.18 }),
      cream: new THREE.MeshStandardMaterial({ color: "#eae4d8", roughness: 0.45 }),
    };
  }, [glass]);
  React.useEffect(() => () => Object.values(own).forEach((x) => x.dispose()), [own]);
  const chosen = m.part("grout", own.grout);
  // joints lie on the tiles, so from far away they have to be let through on purpose
  const grout = React.useMemo(() => {
    const g = chosen.clone();
    g.polygonOffset = true;
    g.polygonOffsetFactor = -1;
    g.polygonOffsetUnits = -4;
    return g;
  }, [chosen]);
  React.useEffect(() => () => grout.dispose(), [grout]);
  return { ...own, grout, lining: m.part("lining", own.lining), seat: m.part("seat", own.seat), shelf: m.part("shelf", m.metal) };
}
type Own = ReturnType<typeof useOwnMaterials>;

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

/** A pane, standing along x with its middle at 0 and turned after: glass and the metal that holds it. */
function PaneModel({ pane, c, y0, h, own, x, metal, closed }: { pane: Pane; c: WalkInChoices; y0: number; h: number; own: Own; x: Extras; metal: THREE.Material; /** The end fixed to a wall: -1 or 1 along the pane, or 0. */ closed: number }) {
  const len = pane.to - pane.from;
  const mid = (pane.from + pane.to) / 2;
  const half = len / 2;
  const framed = c.frame === "full" || c.frame === "grid";
  const glass = { ...x, glass: own.pane, edge: own.edge };
  const at = (lo: number, hi: number, g: Extras, key?: string) => <GlassPane key={key} x0={-half} x1={half} y0={lo} y1={hi} z0={-GLASS_CM / 2} z1={GLASS_CM / 2} x={g} />;
  const [low, high] = [y0 + (h - y0) * 0.3, y0 + (h - y0) * 0.72];
  return (
    <group position={pane.along === "x" ? [mid, 0, pane.at] : [pane.at, 0, mid]} rotation={[0, pane.along === "x" ? 0 : -Math.PI / 2, 0]}>
      {c.glass === "band" ? [at(y0, low, glass, "a"), at(low, high, { ...glass, glass: own.frosted }, "b"), at(high, h, glass, "c")]
        : c.glass === "frosted" ? at(y0, h, { ...glass, glass: own.frosted })
        : c.glass === "fluted" ? (
          <>
            <Shape
              id={`flutes${[len, y0, h]}`}
              make={() => {
                const n = Math.max(4, Math.round(len / 2.2));
                const g = new THREE.PlaneGeometry(len, h - y0, n * 6, 1);
                const p = g.attributes.position;
                for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(Math.sin(((p.getX(i) + half) / len) * n * Math.PI)) * 0.6 - 0.2);
                g.computeVertexNormals();
                return g.translate(0, (y0 + h) / 2, 0);
              }}
              m={own.pane}
            />
            <Shape id={`fluteEdge${[len, y0, h]}`} make={() => [box(-half, half, h - 0.25, h, -0.4, 0.4), box(-half, -half + 0.25, y0, h, -0.4, 0.4), box(half - 0.25, half, y0, h, -0.4, 0.4)]} m={own.edge} shadow={false} />
          </>
        )
        : at(y0, h, glass)}
      {c.frame === "slim" && <Bx x0={-half} x1={half} y0={y0} y1={y0 + 2} z0={-1.5} z1={1.5} m={metal} />}
      {c.frame === "none" && (
        // clips to the floor and, at a wall, to that
        <Shape
          id={`clips${[len, y0, h, closed]}`}
          make={() => [
            ...[-1, 1].map((e) => block(e * half * 0.7 - 2.5, e * half * 0.7 + 2.5, y0, y0 + 4.5, -1.1, 1.1, 0.3)),
            ...(closed ? [0.2, 0.8].map((k) => block(Math.min(closed * half, closed * (half - 4.5)), Math.max(closed * half, closed * (half - 4.5)), y0 + (h - y0) * k - 2.5, y0 + (h - y0) * k + 2.5, -1.1, 1.1, 0.3)) : []),
          ]}
          m={metal}
        />
      )}
      {framed && (
        <Shape
          id={`frame${[len, y0, h, c.frame]}`}
          make={() => {
            const t = 2.4;
            const out = [box(-half, half, y0, y0 + t, -1.4, 1.4), box(-half, half, h - t, h, -1.4, 1.4), box(-half, -half + t, y0 + t, h - t, -1.4, 1.4), box(half - t, half, y0 + t, h - t, -1.4, 1.4)];
            if (c.frame === "grid") {
              const [cols, rows] = [Math.max(1, Math.round(len / 32)), Math.max(1, Math.round((h - y0) / 48))];
              for (let i = 1; i < cols; i++) out.push(box(-half + (len * i) / cols - 0.8, -half + (len * i) / cols + 0.8, y0 + t, h - t, -1, 1));
              for (let i = 1; i < rows; i++) out.push(box(-half + t, half - t, y0 + ((h - y0) * i) / rows - 0.8, y0 + ((h - y0) * i) / rows + 0.8, -0.98, 0.98));
            }
            return out;
          }}
          m={metal}
        />
      )}
      {c.towelRail && pane.along === "x" && len > 35 && (
        <Shape
          id={`towel${[len]}`}
          make={() => {
            const k = Math.min(half - 6, 28);
            return [tube([[-k - 3, 112, 3.4], [k + 3, 112, 3.4]], 0.9, { seg: 16 }), ...[-k, k].flatMap((e) => [tube([[e, 112, 0.4], [e, 112, 3.4]], 0.7), drum(1.7, 0, 0.6, { seg: 24 }).rotateX(Math.PI / 2).translate(e, 112, 0.4)])];
          }}
          m={metal}
        />
      )}
    </group>
  );
}

/** A lined wall in its own plane: x from 0 across, y from 0 up, its face at z = 0 and its back at -t. */
function Lining({ w, h, t, tiles, hole, own, metal }: { w: number; h: number; t: number; tiles: WalkInChoices["tiles"]; hole?: Span; own: Own; metal: THREE.Material }) {
  const id = [w, h, t, tiles, hole && Object.values(hole)].join();
  return (
    <group>
      {hole ? (
        <>
          {/* in one piece, so that the pattern of a stone runs on past the niche */}
          <Shape id={`niche${id}`} make={() => {
            const face = new THREE.Shape([[0, 0], [w, 0], [w, h], [0, h]].map(([a, b]) => new THREE.Vector2(a, b)));
            face.holes.push(new THREE.Path([[hole.x0, hole.y0], [hole.x0, hole.y1], [hole.x1, hole.y1], [hole.x1, hole.y0]].map(([a, b]) => new THREE.Vector2(a, b))));
            return [new THREE.ExtrudeGeometry(face, { depth: t, bevelEnabled: false }).translate(0, 0, -t), box(hole.x0 - 0.5, hole.x1 + 0.5, hole.y0 - 0.5, hole.y1 + 0.5, -t + 0.05, -t + 0.8)];
          }} m={own.lining} />
          {/* a thin metal trim round the niche */}
          <Shape id={`trim${id}`} make={() => [box(hole.x0, hole.x1, hole.y0, hole.y0 + 0.5, -2, 0.25), box(hole.x0, hole.x1, hole.y1 - 0.5, hole.y1, -2, 0.25), box(hole.x0, hole.x0 + 0.5, hole.y0, hole.y1, -2, 0.25), box(hole.x1 - 0.5, hole.x1, hole.y0, hole.y1, -2, 0.25)]} m={metal} />
        </>
      ) : (
        <Bx x0={0} x1={w} y0={0} y1={h} z0={-t} z1={0} m={own.lining} />
      )}
      {tiles !== "slab" && <Shape id={`joints${id}`} make={() => tileJoints(tiles, w, h, hole).map((r) => new THREE.PlaneGeometry(r.x1 - r.x0, r.y1 - r.y0).translate((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0.05))} m={own.grout} shadow={false} />}
    </group>
  );
}

/** The shower on its wall: x across it from the middle, z out of it. `dir` is the side the hand shower hangs on. */
function Fittings({ c, h, ceiling, deep, dir, room, metal, dark }: { c: WalkInChoices; h: number; ceiling: number; /** How far out the head may stand. */ deep: number; dir: number; /** How far to the side there is space. */ room: number; metal: THREE.Material; dark: THREE.Material }) {
  const square = c.head === "square";
  const r = Math.min(c.headCm / 2, deep / 2 - 3);
  const reach = Math.min(Math.max(20, r + 9), deep - r - 2);
  const hx = dir * Math.max(12, Math.min(22, room - 6));
  if (c.set === "bar") return <ShowerRiser x={0} z={0} y0={100} y1={h} m={metal} dark={dark} square={square} head={r} reach={reach} />;
  const bar = (v: number) => [
    tube([[-9, v, 4.6], [9, v, 4.6]], 2, { seg: 24 }),
    ...[-1, 1].map((e) => drum(2.5, 0, 4.4, { seg: 28 }).rotateZ((-e * Math.PI) / 2).translate(e * 9.4, v, 4.6)),
    ...[-1, 1].flatMap((e) => [drum(2.9, 0, 0.7, { seg: 28 }).rotateX(Math.PI / 2).translate(e * 6, v, 0), tube([[e * 6, v, 0.4], [e * 6, v, 3.4]], 1.1)]),
  ];
  const dial = (x: number, y: number, z = 0.8) => drum(2.9, 0, 3.4, { top: 2.6, seg: 32 }).rotateX(Math.PI / 2).translate(x, y, z);
  if (c.set === "hand")
    return (
      <Shape
        id={`hand${h}`}
        make={() => [
          ...bar(106),
          tube([[dir * 4, 118, 5], [dir * 4, 186, 5]], 0.95, { seg: 16 }),
          ...[122, 182].flatMap((y) => [tube([[dir * 4, y, 0.4], [dir * 4, y, 5]], 0.8), drum(2.2, 0, 0.6, { seg: 24 }).rotateX(Math.PI / 2).translate(dir * 4, y, 0)]),
          block(dir * 4 - 1.6, dir * 4 + 1.6, 164, 168, 3.4, 8, 1),
          ...handShower(dir * 4, 166, -dir * 3, 104),
        ]}
        m={metal}
      />
    );
  if (c.set === "column") {
    const y1 = Math.min(h, 200);
    return (
      <group>
        <Shape
          id={`column${[y1, square, r, reach, dir]}`}
          make={() => [
            block(-9, 9, 70, y1 - 8, 0, 5, 0.8),
            tube([[0, y1 - 12, 3], [0, y1 - 4, 5], [0, y1 - 1.6, 9], [0, y1 - 1.4, reach]], 1.2, { seg: 16, n: 40 }),
            ...rainHead(square, r, y1 - 4.2, reach),
            dial(-4, 104, 4.8),
            dial(4, 104, 4.8),
            block(dir * 9 - 1.4, dir * 9 + 1.4, 126, 130, 2, 8, 0.8),
            ...handShower(dir * 10.4, 128, dir * 4, 84),
          ]}
          m={metal}
        />
        <Shape id={`jets${[y1, square, r, reach]}`} make={() => [...headNozzles(square, r, y1 - 4.2, reach), ...[120, 140, 160].flatMap((y) => [-4, 4].map((e) => drum(1.9, 0, 0.7, { seg: 24 }).rotateX(Math.PI / 2).translate(e, y, 4.8)))]} m={dark} shadow={false} />
      </group>
    );
  }
  // the controls are in the wall, with the hand shower on a holder of its own
  const over = c.set === "ceiling";
  const y = over ? Math.max(h - 4, Math.min(ceiling - 14, 215)) : h - 8;
  const out = over ? deep / 2 : reach;
  return (
    <group>
      <Shape
        id={`hidden${[h, over, ceiling, square, r, out, hx]}`}
        make={() => [
          square ? block(-6, 6, 98, 124, 0, 0.9, 0.3) : block(-6, 6, 98, 124, 0, 0.9, 0.44),
          dial(0, 105),
          dial(0, 117),
          ...(over
            ? [tube([[0, y + 2, out], [0, ceiling, out]], 1.1, { seg: 16 }), drum(3.2, ceiling - 0.8, 0.8, { z: out, seg: 28 })]
            : [tube([[0, y + 3.6, 0.3], [0, y + 3.6, out - 3], [0, y + 3.2, out - 0.8], [0, y + 2, out]], 1.1, { seg: 16, n: 30 }), drum(3, 0, 0.8, { seg: 28 }).rotateX(Math.PI / 2).translate(0, y + 3.6, 0)]),
          ...rainHead(square, r, y, out),
          drum(2.6, 0, 0.8, { seg: 28 }).rotateX(Math.PI / 2).translate(hx, 128, 0),
          tube([[hx, 128, 0.4], [hx, 128, 6]], 1.1),
          block(hx - 1.6, hx + 1.6, 126, 130, 4.4, 8.8, 0.9),
          drum(2.4, 0, 0.8, { seg: 28 }).rotateX(Math.PI / 2).translate(hx, 101, 0),
          drum(1.3, 0, 3, { seg: 20 }).rotateX(Math.PI / 2).translate(hx, 101, 0.4),
          ...handShower(hx, 128, hx, 101),
        ]}
        m={metal}
      />
      <Shape id={`drops${[y, square, r, out]}`} make={() => headNozzles(square, r, y, out)} m={dark} shadow={false} />
    </group>
  );
}

/** Shampoo and soap, standing on y with their middle at (x, z). */
function Bottles({ x, y, z, own, dark, few }: { x: number; y: number; z: number; own: Own; dark: THREE.Material; few?: boolean }) {
  const body = (at: number, r: number, h: number) => turned([[0, 0], [r - 0.3, 0], [r, 0.3], ...smooth([[r, 0.4], [r, h - 2], [r * 0.8, h - 0.6], [1, h]], 14), [1, h + 0.8], [0, h + 0.8]], 28, [at, 0, 0]);
  const pump = (at: number, h: number) => [drum(1.15, h + 0.5, 1.4, { x: at, seg: 20 }), tube([[at, h + 1.6, 0], [at, h + 4, 0]], 0.35), tube([[at, h + 4, -0.6], [at, h + 4.1, 2.6]], 0.5)];
  return (
    <group position={[x, y, z]}>
      <Shape id={`bottles${few}`} make={() => [body(-6.5, 2.9, 14), ...(few ? [] : [body(0.2, 2.9, 14)])]} m={own.amber} />
      <Shape id="pumps" make={() => [...pump(-6.5, 14), ...(few ? [] : pump(0.2, 14))]} m={dark} />
      <Shape id={`tub${few}`} make={() => (few ? [body(0.4, 2.4, 9)] : [body(7, 2.6, 10)])} m={own.cream} />
    </group>
  );
}

function SeatModel({ l, own, solid, metal }: { l: WalkInLayout; own: Own; solid: THREE.Material; metal: THREE.Material }) {
  const q = l.seat;
  if (!q) return null;
  const { c, s, floorY } = l;
  /** Slats across a rectangle, running along its longer side. */
  const slats = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) => {
    const alongX = x1 - x0 > z1 - z0;
    const wide = alongX ? z1 - z0 : x1 - x0;
    const n = Math.max(2, Math.round(wide / 7));
    const each = (wide + 0.8) / n;
    return Array.from({ length: n }, (_, i) => (alongX ? box(x0, x1, y0, y1, z0 + i * each, z0 + (i + 1) * each - 0.8) : box(x0 + i * each, x0 + (i + 1) * each - 0.8, y0, y1, z0, z1)));
  };
  if (c.seat === "bench")
    return (
      <group>
        <Bx x0={s > 0 ? q.x0 + 1.5 : q.x0} x1={s > 0 ? q.x1 : q.x1 - 1.5} y0={floorY} y1={q.y - 3} z0={q.z0} z1={q.z1 - 1.5} m={solid} />
        <Bx x0={q.x0} x1={q.x1} y0={q.y - 3} y1={q.y} z0={q.z0} z1={q.z1} m={own.seat} r={0.5} />
      </group>
    );
  const cx = (q.x0 + q.x1) / 2;
  const cz = (q.z0 + q.z1) / 2;
  if (c.seat === "stool")
    return (
      <Shape
        id={`stool${[...Object.values(q), floorY]}`}
        make={() => [
          ...slats(q.x0, q.x1, q.z0, q.z1, q.y - 2.4, q.y),
          ...[-1, 1].flatMap((a) => [-1, 1].map((b) => box(cx + a * ((q.x1 - q.x0) / 2 - 2.6) - 1.7, cx + a * ((q.x1 - q.x0) / 2 - 2.6) + 1.7, floorY, q.y - 2.4, cz + b * ((q.z1 - q.z0) / 2 - 2.6) - 1.7, cz + b * ((q.z1 - q.z0) / 2 - 2.6) + 1.7))),
          ...[-1, 1].map((b) => box(q.x0 + 2, q.x1 - 2, q.y - 7, q.y - 2.4, cz + b * ((q.z1 - q.z0) / 2 - 2.6) - 1, cz + b * ((q.z1 - q.z0) / 2 - 2.6) + 1)),
        ]}
        m={own.seat}
      />
    );
  // fold-down: slats on two metal arms, braced back to the wall
  const wall = q.on === "back" ? q.z0 : s > 0 ? q.x1 : q.x0;
  const out = q.on === "back" ? 32 : 32 * -s;
  return (
    <group>
      <Shape id={`fold${Object.values(q)}`} make={() => slats(q.x0, q.x1, q.z0, q.z1, q.y - 2.2, q.y)} m={own.seat} />
      <Shape
        id={`arms${[...Object.values(q), s]}`}
        make={() =>
          [-13, 13].flatMap((e) => {
            const p = (away: number, y: number): [number, number, number] => (q.on === "back" ? [cx + e, y, wall + away] : [wall + away, y, cz + e]);
            return [tube([p(0, q.y - 3.2), p(out * 0.94, q.y - 3.2)], 1), tube([p(0, q.y - 20), p(out * 0.7, q.y - 3.4)], 0.8)];
          })
        }
        m={metal}
      />
    </group>
  );
}

export function WalkInShower({ p, m, x, ceilingCm }: { p: FurniturePlacement; m: BathroomMats; x: Extras; ceilingCm: number }) {
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  const l = walkInLayout(p);
  const { c, s, floorY, trayCm, backZ, endX, hold } = l;
  const own = useOwnMaterials(c.glass, m);
  const plain = m.main.userData.finish === "plain";
  const tray = plain ? x.glaze : m.main;
  const ceiling = Math.max(h + 2, ceilingCm - p.elevationCm);
  const front = d / 2 - 4;
  const level = c.tray === "level";
  const atEnd = c.at === "end";
  const slot = l.drain;
  return (
    <group>
      {level ? <Bx x0={-w / 2} x1={w / 2} y0={0} y1={trayCm} z0={-d / 2} z1={d / 2} m={tray} /> : <Tray w={w} d={d} t={trayCm} m={tray} />}
      {c.drain === "round" ? (
        <Waste y={floorY + 0.1} r={5} m={m.metal} />
      ) : (
        <>
          <Bx x0={slot.x0} x1={slot.x1} y0={floorY + 0.05} y1={floorY + 0.15} z0={slot.z0} z1={slot.z1} m={x.dark} />
          <Bx x0={slot.x0 + 0.4} x1={slot.x1 - 0.4} y0={floorY + 0.1} y1={floorY + 0.35} z0={slot.z0 + 0.4} z1={slot.z1 - 0.4} m={m.metal} />
        </>
      )}
      {c.slats && (
        <Shape
          id={`slats${[w, d, floorY, backZ, endX, l.seat?.x0, l.seat?.x1, c.seat]}`}
          make={() => {
            // they stop short of the walls, the glass and a built-in bench
            const bench = c.seat === "bench" ? l.seat : undefined;
            const [a, b] = s > 0 ? [-w / 2 + 6, (bench?.x0 ?? endX) - 5] : [(bench?.x1 ?? endX) + 5, w / 2 - 6];
            const [z0, z1] = [backZ + 5, front - 5];
            const n = Math.max(2, Math.round((z1 - z0) / 8));
            const each = (z1 - z0 + 1) / n;
            return [...Array.from({ length: n }, (_, i) => box(a, b, floorY + 1.6, floorY + 3.4, z0 + i * each, z0 + (i + 1) * each - 1)), ...[0.12, 0.5, 0.88].map((k) => box(a + (b - a) * k - 1.5, a + (b - a) * k + 1.5, floorY, floorY + 1.6, z0 + 1, z1 - 1))];
          }}
          m={own.seat}
        />
      )}

      {l.backT > 0 && (
        <group position={[-w / 2, trayCm, backZ]}>
          <Lining w={w} h={h - trayCm} t={l.backT} tiles={c.tiles} hole={c.store === "niche" && hold ? { x0: hold.x0 + w / 2, x1: hold.x1 + w / 2, y0: hold.y0 - trayCm, y1: hold.y1 - trayCm } : undefined} own={own} metal={m.metal} />
        </group>
      )}
      {l.endT > 0 && (
        // its left edge, as you face it, is at the back on the right-hand wall and at the front on the left-hand one
        <group position={[endX, trayCm, s > 0 ? backZ : d / 2]} rotation={[0, (-s * Math.PI) / 2, 0]}>
          <Lining w={d / 2 - backZ} h={h - trayCm} t={l.endT} tiles={c.tiles} own={own} metal={m.metal} />
        </group>
      )}

      {l.panes.map((pane, i) => (
        <PaneModel key={i} pane={pane} c={c} y0={trayCm} h={h} own={own} x={x} metal={m.metal} closed={pane.along === "z" ? (c.layout === "corner" ? -1 : 0) : c.layout === "corner" ? 0 : Math.sign((pane.from + pane.to) / 2 - (pane.free ?? 0))} />
      ))}
      {l.panes.map((pane, i) =>
        pane.free === undefined || c.brace === "none" ? null : c.brace === "wall" ? (
          <Bx key={i} x0={pane.free - 0.8} x1={pane.free + 0.8} y0={h - 2} y1={h - 0.4} z0={backZ} z1={front} m={m.metal} r={0.6} />
        ) : (
          <Bx key={i} x0={pane.free - 0.9} x1={pane.free + 0.9} y0={h - 5} y1={ceiling} z0={front - 0.9} z1={front + 0.9} m={m.metal} r={0.6} />
        ),
      )}

      <group position={atEnd ? [endX, 0, (backZ + front) / 2] : [l.showerAt, 0, backZ]} rotation={[0, atEnd ? (-s * Math.PI) / 2 : 0, 0]}>
        <Fittings c={c} h={h} ceiling={ceiling} deep={atEnd ? w * 0.7 : front - backZ} dir={!atEnd && c.store === "corner" ? -s : s} room={atEnd ? (front - backZ) / 2 : w / 2 - Math.abs(l.showerAt)} metal={m.metal} dark={x.dark} />
      </group>

      {c.store === "ledge" && hold && <Bx x0={hold.x0} x1={hold.x1} y0={hold.y0} y1={hold.y1} z0={backZ} z1={backZ + 11} m={own.shelf} r={0.4} />}
      {c.store === "corner" && (
        <Shape
          id={`corners${[w, d, s, backZ, endX, c.layout]}`}
          make={() =>
            [98, 134].map((y) => {
              const cx = c.layout === "corner" ? s * (w / 2 - 4.6) : endX;
              const q = new THREE.Shape();
              q.moveTo(0, 0);
              q.lineTo(20 * -s, 0);
              q.quadraticCurveTo(15 * -s, -15, 0, -20);
              q.lineTo(0, 0);
              return new THREE.ExtrudeGeometry(q, { depth: 1.2, bevelEnabled: false, curveSegments: 16 }).rotateX(-Math.PI / 2).translate(cx, y, backZ);
            })
          }
          m={own.shelf}
        />
      )}
      {c.bottles && c.store !== "none" && (c.store === "corner" ? (
        <Bottles x={(c.layout === "corner" ? s * (w / 2 - 4.6) : endX) - s * 6 + 3} y={99.2} z={backZ + 5} own={own} dark={x.dark} few />
      ) : hold ? (
        <Bottles x={(hold.x0 + hold.x1) / 2} y={c.store === "niche" ? hold.y0 + 0.5 : hold.y1} z={c.store === "niche" ? backZ - 4.6 : backZ + 5.5} own={own} dark={x.dark} few={hold.x1 - hold.x0 < 26} />
      ) : null)}

      <SeatModel l={l} own={own} solid={l.backT > 0 ? own.lining : tray} metal={m.metal} />
    </group>
  );
}
