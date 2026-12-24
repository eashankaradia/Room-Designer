"use client";

import { AreaModel } from "../garden/AreaModel";
import { buildBoundary } from "../garden/buildBoundary";
import { buildItem } from "../garden/buildItem";
import { KitModel } from "../garden/KitModel";
import { OutdoorLamp } from "../garden/OutdoorLamp";
import { PersonBody } from "../people/Person";

import * as React from "react";
import * as THREE from "three";
import { RoundedBox } from "@react-three/drei";
import type { FurniturePlacement, PartId, SurfaceFinishId } from "@/lib/types";
import { HEADBOARD_OAK } from "@/lib/furniture/parts";
import { mulberry32 } from "@/lib/materials/patterns";
import { sofaLayout, type LRect } from "@/lib/furniture/sofa";
import { cupboardDoor, stairLayout } from "@/lib/furniture/stairs";
import { archOutline, mirrorShape, type MirrorShape } from "@/lib/furniture/mirrorShape";
import { mediaWallLayout } from "@/lib/furniture/mediaWall";
import { MirrorGlass } from "./MirrorGlass";
import { drawFringe, drawRugPattern } from "./rugPatterns";
import { PlantModel } from "./PlantModel";
import { WallArt } from "./WallArt";
import { Bulb, useGlow } from "./Bulb";
import { dressingMirror, dressingTop, hasMirrorLights } from "@/lib/furniture/dressingTable";
import { DressingMirrorLights, PictureLight, StyledLamp } from "./StyledLamp";
import { DecorModel } from "./DecorModel";
import { BathroomModel } from "./BathroomModel";
import { TvPanelModel } from "./TvPanelModel";
import { WardrobeModel } from "./WardrobeModel";
import { ShelvingModel } from "./ShelvingModel";
import { CabinetModel } from "./CabinetModel";
import { B, Buttons, Legs, Slab, TableBase } from "./primitives";
import { DressingModel } from "./dressing/DressingModel";
import { drawStreamingMenu } from "@/lib/art/tvScreen";
import { surfaceMaterial } from "../surfaceMaterials";
import { useHouseRoom } from "../houseContext";
import { useUIStore } from "@/lib/store/uiStore";
import { CANDELA_TO_SCENE, TV_NITS, tvScreenIntensity, lightOf } from "@/lib/lighting";

/**
 * Procedural, dimension-driven furniture models.
 *
 * Every model is built in centimetres in a local frame with its origin at the
 * centre of the footprint on the floor: X = width, Y = height, Z = depth with the
 * front facing +Z. The overall bounding box always equals the stored width,
 * depth and height, so what you see is exactly what you measured.
 * These are approximations of real products, and the UI labels them as such.
 */

type Mats = {
  main: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  fabric: THREE.MeshStandardMaterial;
  soft: THREE.MeshStandardMaterial;
  accentFabric: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  white: THREE.MeshStandardMaterial;
  glow: THREE.MeshStandardMaterial;
  bulb: THREE.MeshStandardMaterial;
  mirror: THREE.MeshStandardMaterial;
  soil: THREE.MeshStandardMaterial;
  leaf: THREE.MeshStandardMaterial;
  /** The material of a part given its own colour (see lib/furniture/parts.ts), or `fallback` until it is. */
  part: (id: PartId, fallback: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial;
};

function useMats(p: FurniturePlacement, photo?: THREE.Texture | null): Mats {
  const mainId = p.finish?.main;
  const accentId = p.finish?.accent;
  const own = p.params.parts;
  const parts = React.useMemo(() => {
    const out: Partial<Record<PartId, THREE.MeshStandardMaterial>> = {};
    for (const [id, look] of Object.entries(own ?? {})) out[id as PartId] = surfaceMaterial(look.color, look.finish, { roughness: id === "handles" ? 0.35 : 0.7, metalness: id === "handles" ? 0.8 : 0 });
    return out;
  }, [own]);
  React.useEffect(() => () => Object.values(parts).forEach((x) => x.dispose()), [parts]);
  const mats = React.useMemo<Omit<Mats, "part">>(() => {
    const main = new THREE.Color(p.color);
    const fabric = photo
      ? new THREE.MeshStandardMaterial({ map: photo, roughness: 0.95 })
      : surfaceMaterial(p.color, mainId, { roughness: 0.95 });
    const softColor = "#" + main.clone().offsetHSL(0, -0.03, 0.05).getHexString();
    const darker = "#" + main.clone().offsetHSL(0, 0, -0.08).getHexString();
    const accentPlain = { roughness: 0.45, metalness: isDark(p.accentColor) ? 0.3 : 0.05 };
    return {
      main: surfaceMaterial(p.color, mainId, { roughness: 0.6 }),
      accent: surfaceMaterial(p.accentColor, accentId, accentPlain),
      fabric,
      soft: photo ? fabric : surfaceMaterial(softColor, mainId, { roughness: 0.95 }),
      accentFabric: surfaceMaterial(darker, mainId, { roughness: 0.95 }),
      wood: surfaceMaterial(p.color, mainId, { roughness: 0.55 }),
      metal: surfaceMaterial(p.accentColor, accentId, { roughness: 0.35, metalness: 0.8 }),
      white: new THREE.MeshStandardMaterial({ color: "#f3f0ea", roughness: 0.85 }),
      glow: shadeMaterial(p.color, mainId, { emissive: new THREE.Color("#ffd9a0"), emissiveIntensity: 0, side: THREE.DoubleSide }),
      bulb: new THREE.MeshStandardMaterial({ color: "#fffaf0", roughness: 0.3, emissive: new THREE.Color("#ffe2b8"), emissiveIntensity: 0 }),
      mirror: new THREE.MeshStandardMaterial({ color: "#dfe5e6", roughness: 0.03, metalness: 1 }),
      soil: new THREE.MeshStandardMaterial({ color: "#3b2f26", roughness: 1 }),
      leaf: new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.75, flatShading: true }),
    };
  }, [p.color, p.accentColor, photo, mainId, accentId]);
  React.useEffect(() => () => new Set(Object.values(mats)).forEach((m) => m.dispose()), [mats]);
  // handles are drawn in `metal` by every model, so theirs is swapped here
  return React.useMemo(() => ({ ...mats, metal: parts.handles ?? mats.metal, part: (id, fallback) => parts[id] ?? fallback }), [mats, parts]);
}

/** A lamp shade: plain, or in the weave of the chosen finish, and lit from inside by its bulb. */
function shadeMaterial(color: string, id: SurfaceFinishId | undefined, glow: THREE.MeshStandardMaterialParameters) {
  const m = surfaceMaterial(color, id, { roughness: 0.9 });
  m.setValues(glow);
  return m;
}

function isDark(hex: string) {
  const c = new THREE.Color(hex);
  return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 < 0.3;
}

/* ---------------------------------- Seating --------------------------------- */

function Sofa({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const lay = sofaLayout(p);
  const h = p.heightCm;
  const { legHeight: legH, seatHeight: seatH, armHeight: armH, backThickness: bt } = lay;
  const cushionT = Math.min(14, (seatH - legH) * 0.45);
  const baseTop = seatH - cushionT;
  const backTop = h - 2;
  const cushions = m.part("cushions", m.soft);
  const open = !!p.params.reclined;
  const openExtra = Math.max(0, (p.params.openDepthCm ?? lay.sectionDepth + 60) - lay.sectionDepth);
  return (
    <group>
      {lay.bases.map((r, i) => (
        <group key={`base${i}`}>
          <Legs w={r.x1 - r.x0} d={r.z1 - r.z0} h={legH} style={p.params.legs} m={m.accent} inset={6} size={5} offset={[(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2]} />
          <B x0={r.x0} x1={r.x1} y0={legH} y1={baseTop} z0={r.z0} z1={r.z1} m={m.fabric} r={3} />
        </group>
      ))}
      {lay.backs.map((r, i) => (
        <B key={`back${i}`} x0={r.x0} x1={r.x1} y0={baseTop} y1={Math.max(armH, backTop - 12)} z0={r.z0} z1={r.z1} m={m.fabric} r={4} />
      ))}
      {lay.arms.map((r, i) => (
        <SofaArm key={`arm${i}`} r={r} y0={legH} y1={armH} style={p.params.armStyle ?? "square"} m={m.fabric} />
      ))}
      {p.params.throwOver && <SofaThrow lay={lay} m={m.part("throw", m.white)} />}
      {lay.seats.map((st, i) => {
        const r = st.rect;
        const tilt = st.recliner && open ? 0.38 : 0.12;
        // back cushion sits against the seat's back edge and leans away from it
        const cushionH = Math.max(5, backTop - seatH - 2);
        const ct = Math.min(bt * 0.8, 18);
        // turned to face the way the seat does; "left" and "right" returns face along the sofa
        const turn = st.facing === "front" ? 0 : st.facing === "towardLeft" ? -Math.PI / 2 : Math.PI / 2;
        const at: [number, number, number] = st.facing === "front" ? [(r.x0 + r.x1) / 2, seatH, r.z0] : [st.facing === "towardLeft" ? r.x1 : r.x0, seatH, (r.z0 + r.z1) / 2];
        const len = st.facing === "front" ? r.x1 - r.x0 : r.z1 - r.z0;
        const scatter = p.params.scatter ?? 0;
        // one at each end first, then the seats between
        const cushioned = [0, lay.seats.length - 1, 1, lay.seats.length - 2].slice(0, scatter).filter((n) => n === i).length;
        const back = (
          <group position={at} rotation={[0, turn, 0]}>
            <group rotation={[-tilt, 0, 0]}>
              <SofaBack len={len} h={cushionH} t={ct} style={p.params.backStyle ?? "cushions"} m={cushions} button={m.accentFabric} />
              {Array.from({ length: Math.min(2, cushioned) }, (_, k) => {
                const side = k === 1 ? -1 : i < lay.seats.length / 2 ? -1 : 1;
                const size = Math.min(40, len * 0.62, cushionH + 6);
                return (
                  <group key={k} position={[(k === 1 ? -1 : 1) * side * (len / 2 - size / 2 - 3), 0, ct * 0.4 + 5]} rotation={[-0.12, 0, side * 0.12]}>
                    <B x0={-size / 2} x1={size / 2} y0={0} y1={size} z0={-5} z1={5} m={m.part("scatter", m.accent)} r={4.5} />
                  </group>
                );
              })}
            </group>
          </group>
        );
        // footrest: a panel under the seat front that swings out when the recliner is open
        let foot: React.ReactNode = null;
        if (st.recliner) {
          const fy0 = legH + 6;
          const fy1 = Math.max(fy0 + 6, baseTop - 2);
          if (open && openExtra > 0) {
            const fy = baseTop - 4;
            foot =
              st.facing === "front" ? (
                <B x0={r.x0 + 3} x1={r.x1 - 3} y0={fy - 10} y1={fy} z0={r.z1} z1={r.z1 + openExtra} m={m.fabric} r={3} />
              ) : st.facing === "towardLeft" ? (
                <B x0={r.x0 - openExtra} x1={r.x0} y0={fy - 10} y1={fy} z0={r.z0 + 3} z1={r.z1 - 3} m={m.fabric} r={3} />
              ) : (
                <B x0={r.x1} x1={r.x1 + openExtra} y0={fy - 10} y1={fy} z0={r.z0 + 3} z1={r.z1 - 3} m={m.fabric} r={3} />
              );
          } else {
            foot =
              st.facing === "front" ? (
                <B x0={r.x0 + 4} x1={r.x1 - 4} y0={fy0} y1={fy1} z0={r.z1 - 0.5} z1={r.z1 + 0.6} m={m.accentFabric} />
              ) : st.facing === "towardLeft" ? (
                <B x0={r.x0 - 0.6} x1={r.x0 + 0.5} y0={fy0} y1={fy1} z0={r.z0 + 4} z1={r.z1 - 4} m={m.accentFabric} />
              ) : (
                <B x0={r.x1 - 0.5} x1={r.x1 + 0.6} y0={fy0} y1={fy1} z0={r.z0 + 4} z1={r.z1 - 4} m={m.accentFabric} />
              );
          }
        }
        return (
          <group key={`seat${i}`}>
            <B x0={r.x0 + 0.5} x1={r.x1 - 0.5} y0={baseTop} y1={seatH} z0={r.z0} z1={r.z1} m={cushions} r={4} />
            {back}
            {foot}
          </group>
        );
      })}
    </group>
  );
}

/** An arm: square, with a rounded top, or rolled. Lies along whichever way it is longer. */
function SofaArm({ r, y0, y1, style, m }: { r: LRect; y0: number; y1: number; style: "square" | "round" | "rolled"; m: THREE.Material }) {
  const alongZ = r.z1 - r.z0 >= r.x1 - r.x0;
  const t = alongZ ? r.x1 - r.x0 : r.z1 - r.z0;
  const len = alongZ ? r.z1 - r.z0 : r.x1 - r.x0;
  const rad = Math.min(t / 2, (y1 - y0) / 2);
  if (style === "square" || rad < 3) return <B x0={r.x0} x1={r.x1} y0={y0} y1={y1} z0={r.z0} z1={r.z1} m={m} r={5} />;
  // a rolled arm is thinner below the roll
  const thin = style === "rolled" ? t * 0.16 : 0;
  return (
    <group>
      <B x0={r.x0 + (alongZ ? thin : 0)} x1={r.x1 - (alongZ ? thin : 0)} y0={y0} y1={y1 - rad} z0={r.z0 + (alongZ ? 0 : thin)} z1={r.z1 - (alongZ ? 0 : thin)} m={m} />
      <mesh position={[(r.x0 + r.x1) / 2, y1 - rad, (r.z0 + r.z1) / 2]} rotation={alongZ ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2]} material={m} castShadow receiveShadow>
        <cylinderGeometry args={[rad, rad, len, 28]} />
      </mesh>
    </group>
  );
}

/** The back of one seat, `len` wide, standing on y = 0 and facing +Z. */
function SofaBack({ len, h, t, style, m, button }: { len: number; h: number; t: number; style: NonNullable<FurniturePlacement["params"]["backStyle"]>; m: THREE.Material; button: THREE.Material }) {
  const z0 = -t * 0.6;
  const z1 = t * 0.4;
  if (style === "channelled") {
    const n = Math.max(3, Math.round(len / 11));
    const step = len / n;
    return (
      <group>
        {Array.from({ length: n }, (_, i) => (
          <B key={i} x0={-len / 2 + i * step + 0.15} x1={-len / 2 + (i + 1) * step - 0.15} y0={0} y1={h} z0={z0} z1={z1} m={m} r={Math.min(4.5, step * 0.45)} />
        ))}
      </group>
    );
  }
  if (style === "cushions") return <B x0={-len / 2 + 1} x1={len / 2 - 1} y0={0} y1={h} z0={z0} z1={z1} m={m} r={5} />;
  return (
    <group>
      <B x0={-len / 2} x1={len / 2} y0={0} y1={h} z0={z0} z1={z1} m={m} r={2.5} />
      {style === "buttoned" && (
        <group position={[0, h / 2, z1]}>
          <Buttons w={len} h={h} m={button} />
        </group>
      )}
    </group>
  );
}

/** A throw folded over an arm, or over the front of the last seat of a sofa without one. */
function SofaThrow({ lay, m }: { lay: ReturnType<typeof sofaLayout>; m: THREE.Material }) {
  const arm = lay.arms.find((a) => a.z1 - a.z0 >= a.x1 - a.x0);
  const t = 1.2;
  if (arm) {
    const z0 = arm.z0 + (arm.z1 - arm.z0) * 0.42;
    const z1 = z0 + Math.min(38, (arm.z1 - arm.z0) * 0.4);
    const drop = Math.max(lay.legHeight + 3, lay.armHeight - 38);
    return (
      <group>
        <B x0={arm.x0 - t} x1={arm.x1 + t} y0={lay.armHeight - 0.4} y1={lay.armHeight + t} z0={z0} z1={z1} m={m} r={0.6} />
        <B x0={arm.x0 - t} x1={arm.x0} y0={drop} y1={lay.armHeight} z0={z0} z1={z1} m={m} r={0.5} />
        <B x0={arm.x1} x1={arm.x1 + t} y0={drop} y1={lay.armHeight} z0={z0} z1={z1} m={m} r={0.5} />
      </group>
    );
  }
  const s = [...lay.seats].reverse().find((q) => q.facing === "front")?.rect;
  if (!s) return null;
  const x1 = s.x1 - 5;
  const x0 = Math.max(s.x0 + 5, x1 - 42);
  return (
    <group>
      <B x0={x0} x1={x1} y0={lay.seatHeight - 0.4} y1={lay.seatHeight + t} z0={s.z0 + 4} z1={s.z1 + t} m={m} r={0.6} />
      <B x0={x0} x1={x1} y0={Math.max(lay.legHeight + 3, lay.seatHeight - 26)} y1={lay.seatHeight} z0={s.z1} z1={s.z1 + t} m={m} r={0.5} />
    </group>
  );
}

function DiningChair({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const seatH = Math.min(p.params.seatHeightCm ?? 46, h - 5);
  const t = 4;
  return (
    <group>
      <Legs w={w} d={d} h={seatH - t} style={p.params.legs ?? "tapered"} m={m.wood} inset={3} size={3.5} />
      <B x0={-w / 2} x1={w / 2} y0={seatH - t} y1={seatH} z0={-d / 2} z1={d / 2} m={m.wood} r={1} />
      <B x0={-w / 2 + 2} x1={w / 2 - 2} y0={seatH} y1={seatH + 2.5} z0={-d / 2 + 4} z1={d / 2 - 2} m={m.fabric} r={1} />
      {[-1, 1].map((s) => (
        <B key={s} x0={s * (w / 2 - 2) - 1.6} x1={s * (w / 2 - 2) + 1.6} y0={seatH} y1={h} z0={-d / 2 + 0.5} z1={-d / 2 + 3.5} m={m.wood} />
      ))}
      <B x0={-w / 2 + 1} x1={w / 2 - 1} y0={h - 14} y1={h} z0={-d / 2} z1={-d / 2 + 3} m={m.wood} r={1} />
    </group>
  );
}

/* ---------------------------------- Tables ---------------------------------- */

const TOP_T = { thin: 2, standard: 4, chunky: 8 } as const;

function Table({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const top = Math.min(TOP_T[p.params.topThickness ?? "standard"], h * (p.params.topThickness === "chunky" ? 0.2 : 0.12));
  const round = (p.params.shape ?? "rect") !== "rect";
  const legStyle = p.params.legs ?? "block";
  const base = p.params.tableBase ?? (round ? "pedestal" : "legs");
  // legs under a round top stand in the square that fits inside it
  const f = round ? 0.74 : 1;
  const shelf = !round && base === "legs" && h > 30 && (p.params.lowerShelf ?? p.category === "coffeeTable");
  return (
    <group>
      {round ? (
        <mesh position={[0, h - top / 2, 0]} scale={[w / 2, 1, d / 2]} material={m.wood} castShadow receiveShadow>
          <cylinderGeometry args={[1, 1, top, 48]} />
        </mesh>
      ) : p.params.corners === "rounded" ? (
        <Slab w={w} d={d} y0={h - top} y1={h} r={Math.min(w, d) * 0.16} m={m.wood} />
      ) : (
        <B x0={-w / 2} x1={w / 2} y0={h - top} y1={h} z0={-d / 2} z1={d / 2} m={m.wood} r={0.8} />
      )}
      {shelf && <B x0={-w / 2 + 6} x1={w / 2 - 6} y0={h * 0.25} y1={h * 0.25 + 2} z0={-d / 2 + 6} z1={d / 2 - 6} m={m.part("shelf", m.wood)} />}
      {base === "legs" ? (
        legStyle === "plinth" ? (
          <B x0={(-w * f) / 2 + 6} x1={(w * f) / 2 - 6} y0={0} y1={h - top} z0={(-d * f) / 2 + 6} z1={(d * f) / 2 - 6} m={m.accent} />
        ) : (
          <Legs w={w * f} d={d * f} h={h - top} style={legStyle} m={legStyle === "metal" ? m.metal : m.accent} inset={legStyle === "block" ? 5 : 6} size={legStyle === "block" ? 6 : 4.5} />
        )
      ) : (
        <TableBase kind={base} w={w} d={d} h={h - top} m={m.accent} />
      )}
    </group>
  );
}

/* --------------------------------- Storage ---------------------------------- */

function Cabinet({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const style = p.params.legs ?? "plinth";
  const legH = style === "plinth" ? Math.min(7, h * 0.06) : style === "none" ? 0 : Math.min(p.category === "tvUnit" ? 12 : 16, h * 0.25);
  const fronts = p.params.fronts ?? "doors";
  const sections = Math.max(1, Math.round(p.params.sections ?? Math.max(1, Math.round(w / 60))));
  const gap = 0.4;
  const bodyY0 = legH;
  const frontZ = d / 2;
  const innerH = h - bodyY0 - 2;
  const colW = (w - 2) / sections;
  const handle = (x: number, y: number, vertical: boolean, len = 12) =>
    vertical ? (
      <B x0={x - 0.6} x1={x + 0.6} y0={y - len / 2} y1={y + len / 2} z0={frontZ + 1.6} z1={frontZ + 3.4} m={m.metal} />
    ) : (
      <B x0={x - len / 2} x1={x + len / 2} y0={y - 0.6} y1={y + 0.6} z0={frontZ + 1.6} z1={frontZ + 3.4} m={m.metal} />
    );

  const columns = Array.from({ length: sections }, (_, i) => {
    const x0 = -w / 2 + 1 + i * colW;
    const x1 = x0 + colW;
    const kind = fronts === "mixed" ? (sections >= 3 && i === Math.floor(sections / 2) ? "drawers" : "doors") : fronts;
    if (kind === "open") {
      return (
        <group key={i}>
          <B x0={x0 + gap} x1={x1 - gap} y0={bodyY0 + 1} y1={bodyY0 + 1 + innerH} z0={frontZ - 1.5} z1={frontZ - 1} m={m.main} />
          <B x0={x0 + 1} x1={x1 - 1} y0={bodyY0 + innerH / 2 - 1} y1={bodyY0 + innerH / 2 + 1} z0={-d / 2 + 2} z1={frontZ - 1} m={m.main} />
        </group>
      );
    }
    if (kind === "drawers") {
      const n = Math.max(1, Math.min(8, Math.round(innerH / (p.category === "chestOfDrawers" ? 20 : 18))));
      const dh = innerH / n;
      return (
        <group key={i}>
          {Array.from({ length: n }, (_, j) => {
            const y0 = bodyY0 + 1 + j * dh;
            return (
              <group key={j}>
                <B x0={x0 + gap} x1={x1 - gap} y0={y0 + gap} y1={y0 + dh - gap} z0={frontZ} z1={frontZ + 1.6} m={m.main} r={0.3} />
                {handle((x0 + x1) / 2, y0 + dh / 2, false, Math.min(14, colW * 0.4))}
              </group>
            );
          })}
        </group>
      );
    }
    const tall = p.category === "wardrobe";
    const hy = tall ? bodyY0 + Math.min(110, innerH * 0.55) : bodyY0 + innerH * 0.75;
    return (
      <group key={i}>
        <B x0={x0 + gap} x1={x1 - gap} y0={bodyY0 + 1 + gap} y1={bodyY0 + 1 + innerH - gap} z0={frontZ} z1={frontZ + 1.6} m={m.main} r={0.3} />
        {handle(i % 2 === 0 ? x1 - 4 : x0 + 4, hy, true, tall ? 28 : 12)}
      </group>
    );
  });

  return (
    <group>
      {style === "plinth" && legH > 0 && <B x0={-w / 2 + 3} x1={w / 2 - 3} y0={0} y1={legH} z0={-d / 2 + 3} z1={frontZ - 4} m={m.accent} />}
      {style !== "plinth" && <Legs w={w} d={d} h={legH} style={style} m={style === "metal" ? m.metal : m.accent} inset={5} size={4.5} />}
      <B x0={-w / 2} x1={w / 2} y0={bodyY0} y1={h} z0={-d / 2} z1={frontZ} m={m.main} r={0.5} />
      {columns}
    </group>
  );
}

/* ----------------------------------- Bed ------------------------------------ */

function Bed({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const style = p.params.headboard ?? "panel";
  const base = p.params.bedBase ?? "frame";
  const posts = style === "fourPoster";
  const legH = base === "frame" ? 8 : 3;
  const frameTop = Math.min(base === "frame" ? 32 : 40, h * 0.35);
  const head = style === "none" ? 2 : style === "wingback" ? 10 : 8;
  const mattressT = 22;
  const mw = w - (base === "frame" ? 12 : 2);
  const md = d - head - (base === "frame" ? 10 : 2);
  const mz0 = -d / 2 + head + (base === "frame" ? 2 : 0);
  const mTop = frameTop + mattressT;
  const across = w >= 120 ? 2 : 1;
  // any more than fit side by side stand up behind the first ones
  const pillows = Math.max(0, Math.min(across * 2, p.params.pillowCount ?? across));
  const pw = (mw - 10) / across;
  // the headboard's height: a four-poster's posts are the full height, its headboard lower
  const headTop = posts ? Math.min(h, mTop + 60) : h;
  const postR = 3;
  // wooden headboards and posts are oak until given their own look, so the accent stays the bedding
  const oak = React.useMemo(() => new THREE.MeshStandardMaterial({ color: HEADBOARD_OAK, roughness: 0.55 }), []);
  React.useEffect(() => () => oak.dispose(), [oak]);
  const wood = m.part("headboard", oak);
  const padded = m.part("headboard", m.fabric);
  const linen = m.part("pillows", m.white);
  const cane = React.useMemo(() => surfaceMaterial("#dcc296", "rattan", { roughness: 0.7 }), []);
  React.useEffect(() => () => cane.dispose(), [cane]);
  let headboard: React.ReactNode = null;
  if (style === "panel" || style === "fourPoster") {
    headboard = <B x0={-w / 2} x1={w / 2} y0={legH} y1={headTop} z0={-d / 2} z1={-d / 2 + head} m={posts ? wood : padded} r={3} />;
  } else if (style === "buttoned") {
    const cols = Math.max(3, Math.round(w / 18));
    const rows = Math.max(2, Math.round((h - mTop) / 16));
    headboard = (
      <group>
        <B x0={-w / 2} x1={w / 2} y0={legH} y1={h} z0={-d / 2} z1={-d / 2 + head} m={padded} r={4} />
        {Array.from({ length: rows }, (_, r) =>
          Array.from({ length: cols - (r % 2) }, (_, c) => (
            <mesh key={`${r}-${c}`} position={[-w / 2 + (w / cols) * (c + 0.5 + (r % 2) * 0.5), mTop + 8 + r * ((h - mTop - 14) / Math.max(1, rows - 1)), -d / 2 + head + 0.2]} material={m.accentFabric}>
              <sphereGeometry args={[1, 8, 6]} />
            </mesh>
          )),
        )}
      </group>
    );
  } else if (style === "wingback") {
    headboard = (
      <group>
        <B x0={-w / 2 + 8} x1={w / 2 - 8} y0={legH} y1={h} z0={-d / 2} z1={-d / 2 + head} m={padded} r={4} />
        {[-1, 1].map((sgn) => (
          <B key={sgn} x0={sgn < 0 ? -w / 2 : w / 2 - 9} x1={sgn < 0 ? -w / 2 + 9 : w / 2} y0={legH} y1={h} z0={-d / 2} z1={-d / 2 + head + 14} m={padded} r={4} />
        ))}
      </group>
    );
  } else if (style === "slatted") {
    const n = Math.max(4, Math.round(w / 12));
    const sw = w / n;
    headboard = (
      <group>
        <B x0={-w / 2} x1={w / 2} y0={h - 6} y1={h} z0={-d / 2} z1={-d / 2 + head} m={wood} />
        {Array.from({ length: n }, (_, i) => (
          <B key={i} x0={-w / 2 + i * sw + 1.5} x1={-w / 2 + (i + 1) * sw - 1.5} y0={legH} y1={h - 6} z0={-d / 2 + 1} z1={-d / 2 + head - 1} m={wood} />
        ))}
      </group>
    );
  } else if (style === "channelled") {
    const n = Math.max(4, Math.round(w / 14));
    const step = w / n;
    headboard = (
      <group>
        {Array.from({ length: n }, (_, i) => (
          <B key={i} x0={-w / 2 + i * step + 0.2} x1={-w / 2 + (i + 1) * step - 0.2} y0={legH} y1={h} z0={-d / 2} z1={-d / 2 + head} m={padded} r={Math.min(3.8, step * 0.4)} />
        ))}
      </group>
    );
  } else if (style === "arched") {
    headboard = (
      <group position={[0, legH, -d / 2 + head / 2]}>
        <ArchPanel w={w} h={h - legH} d={head} m={padded} />
      </group>
    );
  } else if (style === "rattan") {
    const f = 5;
    headboard = (
      <group>
        <B x0={-w / 2 + f} x1={w / 2 - f} y0={legH} y1={h - f} z0={-d / 2 + 2} z1={-d / 2 + head - 2} m={cane} />
        {[-w / 2, w / 2 - f, -f / 2].map((x) => (
          <B key={x} x0={x} x1={x + f} y0={legH} y1={h - f} z0={-d / 2} z1={-d / 2 + head} m={wood} />
        ))}
        <B x0={-w / 2} x1={w / 2} y0={h - f} y1={h} z0={-d / 2} z1={-d / 2 + head} m={wood} r={1} />
      </group>
    );
  } else if (style === "metalBars") {
    const n = Math.max(5, Math.round(w / 14));
    const metal = m.part("headboard", m.metal);
    const z = -d / 2 + head / 2;
    headboard = (
      <group>
        {Array.from({ length: n + 1 }, (_, i) => {
          const end = i === 0 || i === n;
          const r = end ? 1.8 : 0.8;
          return (
            <mesh key={i} position={[-w / 2 + 2 + (i * (w - 4)) / n, (h - 2) / 2, z]} material={metal} castShadow>
              <cylinderGeometry args={[r, r, h - 2, 10]} />
            </mesh>
          );
        })}
        {[h - 2, mTop + 4].map((y) => (
          <mesh key={y} position={[0, y, z]} rotation={[0, 0, Math.PI / 2]} material={metal} castShadow>
            <cylinderGeometry args={[1.6, 1.6, w - 1, 10]} />
          </mesh>
        ))}
      </group>
    );
  }
  return (
    <group>
      {base === "frame" && <Legs w={w} d={d} h={legH} style={p.params.legs ?? "block"} m={m.part("legs", m.accent)} inset={6} size={6} />}
      {base === "frame" ? (
        <B x0={-w / 2} x1={w / 2} y0={legH} y1={frameTop} z0={-d / 2 + head} z1={d / 2} m={m.fabric} r={3} />
      ) : (
        <group>
          {/* divan: a fabric box on castors, maybe with drawers along the sides */}
          <B x0={-w / 2} x1={w / 2} y0={legH} y1={frameTop} z0={-d / 2 + head} z1={d / 2} m={m.fabric} r={2} />
          {base === "drawers" &&
            [-1, 1].flatMap((sgn) =>
              [0, 1].map((k) => {
                const z0 = -d / 2 + head + 20 + k * ((d - head - 30) / 2);
                const z1 = z0 + (d - head - 30) / 2 - 4;
                const x = sgn * (w / 2 + 0.3);
                return (
                  <group key={`${sgn}${k}`}>
                    <B x0={x - 0.4} x1={x + 0.4} y0={legH + 4} y1={frameTop - 4} z0={z0} z1={z1} m={m.accentFabric} />
                    <B x0={x + sgn * 0.4 - 0.5} x1={x + sgn * 0.4 + 0.5} y0={(legH + frameTop) / 2 - 0.6} y1={(legH + frameTop) / 2 + 0.6} z0={(z0 + z1) / 2 - 6} z1={(z0 + z1) / 2 + 6} m={m.metal} />
                  </group>
                );
              }),
            )}
        </group>
      )}
      {headboard}
      {posts && (
        <group>
          {[-w / 2 + postR, w / 2 - postR].flatMap((x) =>
            [-d / 2 + postR, d / 2 - postR].map((z) => (
              <mesh key={`${x}${z}`} position={[x, h / 2, z]} material={wood} castShadow>
                <cylinderGeometry args={[postR * 0.8, postR, h, 12]} />
              </mesh>
            )),
          )}
          {/* the canopy frame */}
          <B x0={-w / 2} x1={w / 2} y0={h - 4} y1={h} z0={-d / 2} z1={-d / 2 + 4} m={wood} />
          <B x0={-w / 2} x1={w / 2} y0={h - 4} y1={h} z0={d / 2 - 4} z1={d / 2} m={wood} />
          <B x0={-w / 2} x1={-w / 2 + 4} y0={h - 4} y1={h} z0={-d / 2} z1={d / 2} m={wood} />
          <B x0={w / 2 - 4} x1={w / 2} y0={h - 4} y1={h} z0={-d / 2} z1={d / 2} m={wood} />
        </group>
      )}
      <B x0={-mw / 2} x1={mw / 2} y0={frameTop} y1={mTop} z0={mz0} z1={mz0 + md} m={linen} r={5} />
      {/* duvet over the lower two thirds */}
      <B x0={-mw / 2 - 3} x1={mw / 2 + 3} y0={frameTop + 6} y1={mTop + 4} z0={mz0 + md * 0.32} z1={mz0 + md + 3} m={m.accent} r={4} />
      {Array.from({ length: pillows }, (_, i) => {
        const x0 = -mw / 2 + 5 + (i % across) * pw;
        if (i >= across)
          return (
            <group key={i} position={[x0 + pw / 2, mTop + 2, mz0 + 7]} rotation={[-0.25, 0, 0]}>
              <B x0={-pw / 2 + 3} x1={pw / 2 - 3} y0={0} y1={34} z0={-6} z1={6} m={linen} r={5.5} />
            </group>
          );
        // room behind for the ones standing up
        const z = mz0 + (pillows > across ? 14 : 4);
        return <B key={i} x0={x0 + 2} x1={x0 + pw - 2} y0={mTop} y1={mTop + 13} z0={z} z1={z + 36} m={linen} r={6} />;
      })}
      {p.params.bedCushions &&
        [-1, 0, 1].slice(across === 2 ? 0 : 1, across === 2 ? 3 : 2).map((k) => {
          const size = k === 0 ? 34 : 42;
          return (
            <group key={k} position={[k * Math.min(38, mw * 0.24), mTop + 4, mz0 + (pillows > across ? 60 : 50) + (k === 0 ? 9 : 0)]} rotation={[-0.5, 0, 0]}>
              <B x0={-size / 2} x1={size / 2} y0={0} y1={k === 0 ? 24 : size - 6} z0={-5} z1={5} m={m.part("scatter", m.fabric)} r={4.5} />
            </group>
          );
        })}
      {p.params.bedThrow && <B x0={-mw / 2 - 4} x1={mw / 2 + 4} y0={frameTop + 5} y1={mTop + 5.2} z0={mz0 + md * 0.68} z1={mz0 + md * 0.93} m={m.part("throw", m.fabric)} r={3} />}
    </group>
  );
}

/* ---------------------------------- Soft ----------------------------------- */

const rugCache = new Map<string, THREE.CanvasTexture>();
/** A woven pattern for a rug, drawn across the whole rug (so a border is a border). */
function rugTexture(pattern: NonNullable<FurniturePlacement["params"]["rugPattern"]>, field: string, accent: string, w: number, d: number, round: boolean, shaggy = false) {
  const key = [pattern, field, accent, Math.round(w), Math.round(d), round, shaggy].join("|");
  const hit = rugCache.get(key);
  if (hit) return hit;
  const ppc = Math.min(4, 1024 / Math.max(w, d));
  const c = document.createElement("canvas");
  c.width = Math.max(16, Math.round(w * ppc));
  c.height = Math.max(16, Math.round(d * ppc));
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = field;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = accent;
  ctx.fillStyle = accent;
  const cm = (v: number) => v * ppc;
  if (pattern === "border") {
    ctx.lineWidth = cm(4);
    const inset = cm(round ? 8 : 10);
    if (round) {
      ctx.beginPath();
      ctx.ellipse(c.width / 2, c.height / 2, c.width / 2 - inset, c.height / 2 - inset, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else ctx.strokeRect(inset, inset, c.width - 2 * inset, c.height - 2 * inset);
    ctx.lineWidth = cm(1);
    const in2 = inset + cm(7);
    if (!round) ctx.strokeRect(in2, in2, c.width - 2 * in2, c.height - 2 * in2);
  } else if (pattern === "stripes") {
    for (let x = cm(12); x < c.width; x += cm(28)) ctx.fillRect(x, 0, cm(6), c.height);
  } else if (pattern === "diamond") {
    ctx.lineWidth = cm(1.6);
    const s = cm(30);
    for (let x = -c.height; x < c.width + c.height; x += s) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + c.height, c.height);
      ctx.moveTo(x, c.height);
      ctx.lineTo(x + c.height, 0);
      ctx.stroke();
    }
  } else if (pattern === "abstract") {
    const rand = mulberry32(Math.round(w * 7 + d));
    for (let i = 0; i < 9; i++) {
      ctx.globalAlpha = 0.35 + rand() * 0.4;
      ctx.beginPath();
      ctx.ellipse(rand() * c.width, rand() * c.height, cm(15 + rand() * 45), cm(8 + rand() * 25), rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (pattern !== "plain") drawRugPattern(ctx, pattern, accent, c.width, c.height, cm);
  // pile texture
  const rand = mulberry32(5);
  if (shaggy) {
    // long strands lying every way
    ctx.lineWidth = cm(0.7);
    for (let i = 0; i < (c.width * c.height) / 60; i++) {
      const x = rand() * c.width;
      const y = rand() * c.height;
      const a = rand() * Math.PI * 2;
      ctx.strokeStyle = rand() < 0.5 ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.15)";
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * cm(3.5), y + Math.sin(a) * cm(3.5));
      ctx.stroke();
    }
  }
  for (let i = 0; i < (c.width * c.height) / 18; i++) {
    ctx.fillStyle = rand() < 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.06)";
    ctx.fillRect(rand() * c.width, rand() * c.height, 1.5, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (rugCache.size > 32) rugCache.clear();
  rugCache.set(key, tex);
  return tex;
}

function Rug({ p, m, photo }: { p: FurniturePlacement; m: Mats; photo?: THREE.Texture | null }) {
  const round = (p.params.shape ?? "rect") !== "rect";
  // tassels are part of the rug's size, at its two short ends
  const tassel = p.params.fringe && !round && !photo ? Math.min(6, Math.max(p.widthCm, p.depthCm) * 0.05) : 0;
  const alongX = p.widthCm >= p.depthCm;
  const w = p.widthCm - (alongX ? 2 * tassel : 0);
  const d = p.depthCm - (alongX ? 0 : 2 * tassel);
  const shaggy = !!p.params.shaggy;
  const h = Math.max(0.5, p.heightCm);
  const pattern = p.params.rugPattern ?? "border";
  const top = React.useMemo(() => {
    if (photo) return null;
    const map = rugTexture(pattern, p.color, p.accentColor, w, d, round, shaggy);
    return new THREE.MeshStandardMaterial({ map, roughness: 1, bumpMap: map, bumpScale: shaggy ? 2.5 : 0.4 });
  }, [photo, pattern, p.color, p.accentColor, w, d, round, shaggy]);
  React.useEffect(() => () => top?.dispose(), [top]);
  if (photo) {
    const border = Math.min(10, w * 0.05, d * 0.05);
    if (round) {
      return (
        <group>
          <mesh position={[0, h / 2, 0]} scale={[w / 2, 1, d / 2]} material={m.accent} receiveShadow>
            <cylinderGeometry args={[1, 1, h, 64]} />
          </mesh>
          <mesh position={[0, h / 2 + 0.05, 0]} scale={[w / 2 - 8, 1, d / 2 - 8]} material={m.fabric} receiveShadow>
            <cylinderGeometry args={[1, 1, h, 64]} />
          </mesh>
        </group>
      );
    }
    return (
      <group>
        <B x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={-d / 2} z1={d / 2} m={m.accent} />
        <B x0={-w / 2 + border} x1={w / 2 - border} y0={0} y1={h + 0.05} z0={-d / 2 + border} z1={d / 2 - border} m={m.fabric} />
      </group>
    );
  }
  if (round) {
    return (
      <group>
        <mesh position={[0, h / 2, 0]} scale={[w / 2, 1, d / 2]} material={m.fabric} receiveShadow>
          <cylinderGeometry args={[1, 1, h, 64]} />
        </mesh>
        <mesh position={[0, h + 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[w / 2, d / 2, 1]} material={top!} receiveShadow>
          <circleGeometry args={[1, 64]} />
        </mesh>
      </group>
    );
  }
  return (
    <group>
      <B x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={-d / 2} z1={d / 2} m={m.fabric} />
      <mesh position={[0, h + 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} material={top!} receiveShadow>
        <planeGeometry args={[w, d]} />
      </mesh>
      {tassel > 0 && <Tassels across={alongX ? d : w} out={(alongX ? w : d) / 2} len={tassel} y={h / 2} alongX={alongX} color={p.accentColor} />}
    </group>
  );
}

/** A row of tassels lying on the floor at each end of a rug. */
function Tassels({ across, out, len, y, alongX, color }: { across: number; out: number; len: number; y: number; alongX: boolean; color: string }) {
  const mat = React.useMemo(() => {
    const map = new THREE.CanvasTexture(drawFringe(document.createElement("canvas")));
    map.wrapS = THREE.RepeatWrapping;
    map.repeat.set(Math.max(1, Math.round(across / 24)), 1);
    return new THREE.MeshStandardMaterial({ color, map, alphaTest: 0.5, roughness: 1, side: THREE.DoubleSide });
  }, [across, color]);
  React.useEffect(() => () => { mat.map?.dispose(); mat.dispose(); }, [mat]);
  return (
    <group rotation={[0, alongX ? Math.PI / 2 : 0, 0]}>
      {[0, Math.PI].map((a) => (
        <group key={a} rotation={[0, a, 0]}>
          <mesh position={[0, y, out + len / 2]} rotation={[-Math.PI / 2, 0, 0]} material={mat} receiveShadow>
            <planeGeometry args={[across, len]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Curtains({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const panelW = w * { open: 0.28, half: 0.38, closed: 0.5 }[p.params.drawn ?? "open"];
  // thin fabric lets the view and the light through
  const net = React.useMemo(() => new THREE.MeshStandardMaterial({ color: p.color, roughness: 1, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }), [p.color]);
  React.useEffect(() => () => net.dispose(), [net]);
  const fabric = p.params.sheer ? net : m.fabric;
  const folds = Math.max(3, Math.round(panelW / 9));
  const r = Math.min(d * 0.35, panelW / folds / 1.6);
  return (
    <group>
      {/* pole */}
      <mesh position={[0, h - 2, -d / 2 + 3]} rotation={[0, 0, Math.PI / 2]} material={m.metal} castShadow>
        <cylinderGeometry args={[1.4, 1.4, w, 12]} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (w / 2 - panelW / 2), 0, -d / 2 + 4 + r]}>
          {Array.from({ length: folds }, (_, i) => (
            <mesh key={i} position={[-panelW / 2 + (i + 0.5) * (panelW / folds), (h - 4) / 2, (i % 2) * r * 0.6]} material={fabric} castShadow={!p.params.sheer} receiveShadow>
              <cylinderGeometry args={[r, r * 1.15, h - 4, 10, 1, true]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/* --------------------------------- Lighting -------------------------------- */

/** A lamp shade of the given style, open top and bottom, from y0 to y0 + h. */
function Shade({ style, r, h, y0, m }: { style: NonNullable<FurniturePlacement["params"]["shade"]>; r: number; h: number; y0: number; m: THREE.Material }) {
  if (style === "none") return null;
  if (style === "globe") {
    const gr = Math.min(r, h / 2);
    return (
      <mesh position={[0, y0 + h / 2, 0]} material={m}>
        <sphereGeometry args={[gr, 32, 20]} />
      </mesh>
    );
  }
  if (style === "dome") {
    return (
      <mesh position={[0, y0, 0]} scale={[1, h / r, 1]} material={m}>
        <sphereGeometry args={[r, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
    );
  }
  const top = style === "cone" ? r * 0.45 : r * 0.92;
  return (
    <mesh position={[0, y0 + h / 2, 0]} material={m}>
      <cylinderGeometry args={[top, r, h, 40, 1, true]} />
    </mesh>
  );
}

/** What a table lamp stands on, up to y = h. */
function LampBase({ kind, r, h, m }: { kind: NonNullable<FurniturePlacement["params"]["lampBase"]>; r: number; h: number; m: THREE.Material }) {
  const profile = React.useMemo(() => {
    const at: Record<string, Array<[number, number]>> = {
      column: [[0, 0], [1, 0], [1, 0.05], [0.4, 0.08], [0.4, 1], [0, 1]],
      bottle: [[0, 0], [0.75, 0], [1, 0.14], [1, 0.45], [0.8, 0.62], [0.3, 0.78], [0.22, 1], [0, 1]],
      cone: [[0, 0], [1, 0], [0.98, 0.04], [0.16, 1], [0, 1]],
    };
    return at[kind]?.map(([x, y]) => new THREE.Vector2(x * r, y * h));
  }, [kind, r, h]);
  if (kind === "block") return <B x0={-r * 0.8} x1={r * 0.8} y0={0} y1={h} z0={-r * 0.8} z1={r * 0.8} m={m} r={0.8} />;
  if (profile)
    return (
      <mesh material={m} castShadow receiveShadow>
        <latheGeometry args={[profile, 32]} />
      </mesh>
    );
  return (
    <mesh position={[0, h / 2, 0]} material={m} castShadow>
      <sphereGeometry args={[r, 24, 16]} />
    </mesh>
  );
}

const DOWN: [number, number, number] = [0, -1, 0];

function Lamp({ p, m, ceilingCm }: { p: FurniturePlacement; m: Mats; ceilingCm: number }) {
  useGlow(p, m);
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const kind = p.params.lamp ?? "floor";
  const shade = p.params.shade ?? (kind === "spot" || kind === "strip" ? "none" : "drum");
  const shadeR = Math.min(w, d) / 2;
  const tilt = ((lightOf(p).tiltDeg ?? 0) * Math.PI) / 180;
  const bulbAt = (y: number): [number, number, number] => [0, y, 0];

  if (kind === "bollard" || kind === "lantern" || kind === "festoon" || kind === "firePit") return <OutdoorLamp p={p} light={(at) => <Bulb p={p} source={{ kind: "point", at, dir: DOWN, share: 1 }} />} />;
  if (p.params.lampStyle || kind === "picture") return <StyledLamp p={p} m={m} ceilingCm={ceilingCm} />;
  if (kind === "spot") {
    const r = Math.min(w, d) / 2;
    return (
      <group>
        <mesh position={[0, h - 0.4, 0]} material={m.accent}>
          <cylinderGeometry args={[r, r, 0.8, 32]} />
        </mesh>
        <mesh position={[0, h - 1, 0]} material={m.metal}>
          <cylinderGeometry args={[r * 0.75, r * 0.6, h - 1.5, 24, 1, true]} />
        </mesh>
        <mesh position={[0, 0.6, 0]} material={m.bulb}>
          <cylinderGeometry args={[r * 0.55, r * 0.55, 0.4, 24]} />
        </mesh>
        {/* straight down, tilted towards the fitting's front */}
        <Bulb p={p} source={{ kind: "spot", at: bulbAt(0.2), dir: [0, -Math.cos(tilt), Math.sin(tilt)], share: 1 }} />
      </group>
    );
  }
  if (kind === "strip") {
    return (
      <group>
        <B x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={-d / 2} z1={d / 2} m={m.accent} />
        <B x0={-w / 2 + 0.5} x1={w / 2 - 0.5} y0={-0.05} y1={0.2} z0={-d / 4} z1={d / 4} m={m.bulb} />
        <Bulb p={p} source={{ kind: "bar", at: [0, -0.1, 0], dir: [0, -Math.cos(tilt), Math.sin(tilt)], share: 1, widthCm: w }} />
      </group>
    );
  }
  if (kind === "pendant" || kind === "ceiling") {
    const cord = kind === "pendant" ? Math.max(0, ceilingCm - (p.elevationCm + h)) : 0;
    const canopyH = kind === "ceiling" ? Math.min(4, h * 0.2) : 0;
    const shadeH = h - canopyH;
    return (
      <group>
        {cord > 0 && (
          <>
            <mesh position={[0, h + cord / 2, 0]} material={m.metal}>
              <cylinderGeometry args={[0.3, 0.3, cord, 6]} />
            </mesh>
            <mesh position={[0, h + cord - 1, 0]} material={m.metal}>
              <cylinderGeometry args={[5, 5, 2, 20]} />
            </mesh>
          </>
        )}
        {kind === "ceiling" && (
          <mesh position={[0, h - canopyH / 2, 0]} material={m.accent}>
            <cylinderGeometry args={[Math.min(10, shadeR * 0.6), Math.min(10, shadeR * 0.6), canopyH, 24]} />
          </mesh>
        )}
        <Shade style={shade} r={shadeR} h={shadeH} y0={0} m={m.glow} />
        <mesh position={[0, shadeH * 0.45, 0]} material={m.bulb}>
          <sphereGeometry args={[Math.min(3.5, shadeR * 0.3), 16, 12]} />
        </mesh>
        <Bulb p={p} source={{ kind: "point", at: bulbAt(shadeH * 0.35), dir: DOWN, share: 1 }} />
      </group>
    );
  }
  if (kind === "wall") {
    const shadeH = Math.min(h * 0.8, 22);
    return (
      <group>
        <B x0={-4} x1={4} y0={h * 0.25} y1={h * 0.75} z0={-d / 2} z1={-d / 2 + 1.2} m={m.metal} />
        <B x0={-0.8} x1={0.8} y0={h / 2 - 0.8} y1={h / 2 + 0.8} z0={-d / 2} z1={0} m={m.metal} />
        <group position={[0, 0, 0]}>
          <Shade style={shade} r={Math.min(shadeR, d / 2)} h={shadeH} y0={(h - shadeH) / 2} m={m.glow} />
        </group>
        <mesh position={[0, h / 2, 0]} material={m.bulb}>
          <sphereGeometry args={[2.5, 12, 10]} />
        </mesh>
        <Bulb p={p} source={{ kind: "point", at: bulbAt(h / 2), dir: DOWN, share: 1 }} />
      </group>
    );
  }
  if (kind === "table") {
    const baseH = h * 0.5;
    const shadeH = h - baseH;
    return (
      <group>
        <LampBase kind={p.params.lampBase ?? "ball"} r={Math.min(w * 0.28, baseH / 2)} h={baseH} m={m.accent} />
        <mesh position={[0, baseH + 2, 0]} material={m.metal}>
          <cylinderGeometry args={[0.6, 0.6, 4, 8]} />
        </mesh>
        <Shade style={shade} r={shadeR} h={shadeH} y0={baseH} m={m.glow} />
        <mesh position={[0, baseH + shadeH * 0.3, 0]} material={m.bulb}>
          <sphereGeometry args={[2.5, 12, 10]} />
        </mesh>
        <Bulb p={p} source={{ kind: "point", at: bulbAt(baseH + shadeH * 0.4), dir: DOWN, share: 1 }} />
      </group>
    );
  }
  // floor lamp
  const shadeH = Math.min(35, h * 0.22);
  return (
    <group>
      <mesh position={[0, 1.2, 0]} material={m.metal} castShadow receiveShadow>
        <cylinderGeometry args={[w * 0.4, w * 0.42, 2.4, 32]} />
      </mesh>
      <mesh position={[0, (h - shadeH) / 2, 0]} material={m.metal} castShadow>
        <cylinderGeometry args={[0.9, 0.9, h - shadeH, 10]} />
      </mesh>
      <Shade style={shade} r={shadeR} h={shadeH} y0={h - shadeH} m={m.glow} />
      <mesh position={[0, h - shadeH * 0.6, 0]} material={m.bulb}>
        <sphereGeometry args={[2.5, 12, 10]} />
      </mesh>
      <Bulb p={p} source={{ kind: "point", at: bulbAt(h - shadeH / 2), dir: DOWN, share: 1 }} />
    </group>
  );
}

/* ---------------------------------- Others ---------------------------------- */

function Mirror({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const h = p.heightCm;
  const leaning = p.params.mount === "leaning";
  const t = leaning ? 3 : Math.max(1, p.depthCm);
  // a leaning mirror stands on the floor with its top against the wall: the tilt follows from the depth
  const tilt = leaning ? Math.asin(Math.min(0.5, Math.max(0, (p.depthCm - t) / h))) : 0;
  const body = (
    <MirrorBody w={w} h={h} d={t} shape={mirrorShape(p)} m={m} band={mirrorBand(p)} />
  );
  if (!leaning) return <group position={[0, 0, -p.depthCm / 2 + t / 2]}>{body}</group>;
  return (
    <group position={[0, 0, p.depthCm / 2 - t / 2]} rotation={[-tilt, 0, 0]}>
      {body}
    </group>
  );
}

/** Width of a mirror's frame, or undefined for the usual one. */
function mirrorBand(p: FurniturePlacement) {
  const small = Math.min(p.widthCm, p.heightCm);
  const style = p.params.frameWidth ?? "standard";
  return style === "none" ? 0.4 : style === "slim" ? Math.min(1.5, small * 0.04) : style === "wide" ? Math.min(9, small * 0.14) : undefined;
}

function MirrorBody({ w, h, d, shape, m, band }: { w: number; h: number; d: number; shape: MirrorShape; m: Mats; band?: number }) {
  if (shape === "round") {
    return (
      <group>
      <group position={[0, h / 2, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <mesh scale={[w / 2, 1, h / 2]} material={m.main} castShadow>
          <cylinderGeometry args={[1, 1, d, 48]} />
        </mesh>
      </group>
      <group position={[0, h / 2, d / 2 + 0.06]}>
        <MirrorGlass w={w - 2 * (band ?? 3)} h={h - 2 * (band ?? 3)} shape="round" />
      </group>
      </group>
    );
  }
  const f = band ?? Math.min(4, w * 0.06);
  return (
    <group>
      {shape === "arch" ? <ArchPanel w={w} h={h} d={d} m={m.main} /> : <B x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={-d / 2} z1={d / 2} m={m.main} />}
      <group position={[0, h / 2, d / 2 + 0.06]}>
        <MirrorGlass w={w - 2 * f} h={h - 2 * f} shape={shape} />
      </group>
    </group>
  );
}

/** A flat panel with an arched top, standing on y = 0. */
function ArchPanel({ w, h, d, m }: { w: number; h: number; d: number; m: THREE.Material }) {
  const geometry = React.useMemo(() => {
    const outline = new THREE.Shape(archOutline(w, h).map(([x, y]) => new THREE.Vector2(x, y + h / 2)));
    return new THREE.ExtrudeGeometry(outline, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
  }, [w, h, d]);
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={m} castShadow receiveShadow />;
}

function MirrorCabinet({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const doors = Math.max(1, Math.min(4, p.params.sections ?? 2));
  const dw = (w - 1) / doors;
  return (
    <group>
      <B x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={-d / 2} z1={d / 2 - 2} m={m.main} r={0.6} />
      {Array.from({ length: doors }, (_, i) => {
        const x0 = -w / 2 + 0.5 + i * dw;
        return (
          <group key={i}>
            <B x0={x0 + 0.2} x1={x0 + dw - 0.2} y0={0.5} y1={h - 0.5} z0={d / 2 - 2} z1={d / 2 - 0.3} m={m.main} />
            <group position={[x0 + dw / 2, h / 2, d / 2 - 0.25]}>
              <MirrorGlass w={dw - 1.2} h={h - 1.8} />
            </group>
          </group>
        );
      })}
    </group>
  );
}

function BarStool({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const h = p.heightCm;
  const seatH = Math.min(p.params.seatHeightCm ?? h, h);
  const r = w / 2;
  const seatT = 5;
  const legR = r * 0.8;
  const legLen = seatH - seatT;
  const splay = Math.atan2(r * 0.15, legLen);
  return (
    <group>
      <mesh position={[0, seatH - seatT / 2, 0]} material={m.main} castShadow receiveShadow>
        <cylinderGeometry args={[r * 0.95, r * 0.85, seatT, 32]} />
      </mesh>
      {h > seatH + 5 && <B x0={-r * 0.8} x1={r * 0.8} y0={seatH} y1={h} z0={-r} z1={-r + 3} m={m.main} r={1.2} />}
      {[45, 135, 225, 315].map((a) => {
        const rad = (a * Math.PI) / 180;
        return (
          <mesh key={a} position={[Math.cos(rad) * legR * 0.82, legLen / 2, Math.sin(rad) * legR * 0.82]} rotation={[Math.sin(rad) * splay, 0, -Math.cos(rad) * splay]} material={m.metal} castShadow>
            <cylinderGeometry args={[1, 1, legLen, 8]} />
          </mesh>
        );
      })}
      <mesh position={[0, Math.min(30, seatH * 0.4), 0]} rotation={[Math.PI / 2, 0, 0]} material={m.metal}>
        <torusGeometry args={[legR * 0.86, 0.8, 8, 32]} />
      </mesh>
    </group>
  );
}

let tvPicture: THREE.CanvasTexture | null = null;
/** A switched-on TV shows a streaming app's home menu as its holding screen. */
function tvPictureTexture() {
  if (tvPicture || typeof document === "undefined") return tvPicture;
  tvPicture = new THREE.CanvasTexture(drawStreamingMenu(document.createElement("canvas")));
  tvPicture.colorSpace = THREE.SRGBColorSpace;
  tvPicture.anisotropy = 8;
  return tvPicture;
}

function Television({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const stand = (p.params.tvMount ?? "stand") === "stand";
  const on = !!p.params.tvOn;
  const house = useHouseRoom();
  const realistic = useUIStore((s) => s.settings.realisticLighting);
  const panelT = Math.min(4, d);
  const panelY0 = stand ? Math.min(7, h * 0.15) : 0;
  const bezel = 1;
  const screen = React.useMemo(() => {
    const pic = on ? tvPictureTexture() : null;
    return on
      ? new THREE.MeshStandardMaterial({ color: "#000000", emissive: new THREE.Color("#ffffff"), emissiveMap: pic, emissiveIntensity: tvScreenIntensity(realistic), roughness: 0.25, toneMapped: true })
      : new THREE.MeshStandardMaterial({ color: "#07080a", roughness: 0.12, metalness: 0.4 });
  }, [on, realistic]);
  React.useEffect(() => () => screen.dispose(), [screen]);
  const zBack = stand ? -panelT / 2 : d / 2 - panelT;
  return (
    <group>
      {/* panel and screen */}
      <B x0={-w / 2} x1={w / 2} y0={panelY0} y1={h} z0={zBack} z1={zBack + panelT} m={m.accent} r={0.6} />
      <mesh position={[0, (panelY0 + h) / 2, zBack + panelT + 0.05]} material={screen}>
        <planeGeometry args={[w - 2 * bezel, h - panelY0 - 2 * bezel]} />
      </mesh>
      {/* a lit screen is a soft panel of light facing the room (area lights face -Z, so turn it round) */}
      {(on || !house) && <rectAreaLight position={[0, (panelY0 + h) / 2, zBack + panelT + 1]} rotation={[0, Math.PI, 0]} width={(w - 2) / 100} height={(h - panelY0 - 2) / 100} intensity={on ? TV_NITS * CANDELA_TO_SCENE : 0} color="#dfe8ff" />}
      {stand ? (
        <>
          <B x0={-w * 0.12} x1={w * 0.12} y0={0} y1={1.2} z0={-d / 2} z1={d / 2} m={m.accent} r={0.5} />
          <B x0={-2} x1={2} y0={1.2} y1={panelY0 + 4} z0={-2} z1={1} m={m.accent} />
        </>
      ) : (
        <B x0={-w * 0.15} x1={w * 0.15} y0={h * 0.3} y1={h * 0.7} z0={-d / 2} z1={zBack} m={m.metal} />
      )}
    </group>
  );
}

function Plant({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const h = p.heightCm;
  const potH = Math.min(40, h * 0.32);
  const potR = Math.min(w * 0.3, 22);
  const blobs = React.useMemo(() => {
    const rand = mulberry32(Math.round(w * 13 + h * 7));
    return Array.from({ length: 14 }, () => {
      const a = rand() * Math.PI * 2;
      const rr = rand() * w * 0.3;
      const y = potH + 8 + rand() * (h - potH - 14);
      const s = 7 + rand() * Math.min(14, w * 0.18);
      return { x: Math.cos(a) * rr, z: Math.sin(a) * rr, y, s };
    });
  }, [w, h, potH]);
  return (
    <group>
      <mesh position={[0, potH / 2, 0]} material={m.accent} castShadow receiveShadow>
        <cylinderGeometry args={[potR, potR * 0.8, potH, 24]} />
      </mesh>
      <mesh position={[0, potH - 1, 0]} material={m.soil}>
        <cylinderGeometry args={[potR - 1, potR - 1, 1, 24]} />
      </mesh>
      <mesh position={[0, potH + (h - potH) * 0.35, 0]} material={m.soil}>
        <cylinderGeometry args={[0.8, 1.2, (h - potH) * 0.7, 6]} />
      </mesh>
      {blobs.map((b, i) => (
        <mesh key={i} position={[b.x, Math.min(b.y, h - b.s * 0.6), b.z]} material={m.leaf} castShadow>
          <icosahedronGeometry args={[b.s, 0]} />
        </mesh>
      ))}
    </group>
  );
}

/** A framed print or picture: the product photo on the front face. */
function Print({ p, m, photo }: { p: FurniturePlacement; m: Mats; photo: THREE.Texture }) {
  const w = p.widthCm;
  const d = Math.max(1, p.depthCm);
  const h = p.heightCm;
  const f = Math.min(3, w * 0.05, h * 0.05);
  const face = React.useMemo(() => new THREE.MeshStandardMaterial({ map: photo, roughness: 0.7 }), [photo]);
  React.useEffect(() => () => face.dispose(), [face]);
  return (
    <group>
      <B x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={-d / 2} z1={d / 2} m={m.accent} />
      <mesh position={[0, h / 2, d / 2 + 0.06]} material={face}>
        <planeGeometry args={[w - 2 * f, h - 2 * f]} />
      </mesh>
    </group>
  );
}

/**
 * The generated model for a placement. `photo`, when given, is the product
 * photo: laid across a rug's top, or shown on the face of a print.
 */
export function FurnitureModel({ p, ceilingCm, photo }: { p: FurniturePlacement; ceilingCm: number; photo?: THREE.Texture | null }) {
  const m = useMats(p, p.category === "rug" || p.category === "doormat" ? photo : null);
  if (photo && p.category === "decoration") return <Print p={p} m={m} photo={photo} />;
  switch (p.category) {
    case "person":
      return <PersonBody p={p} />;
    case "sofa":
      return <Sofa p={p} m={m} />;
    case "armchair":
      return <Sofa p={p} m={m} />;
    case "diningChair":
      return <DiningChair p={p} m={m} />;
    case "coffeeTable":
    case "diningTable":
    case "sideTable":
      return <Table p={p} m={m} />;
    case "tv":
      return <Television p={p} m={m} />;
    case "barStool":
      return <BarStool p={p} m={m} />;
    case "mirrorCabinet":
      return <MirrorCabinet p={p} m={m} />;
    case "tvUnit":
    case "sideboard":
    case "bedsideTable":
    case "chestOfDrawers":
      return <Cabinet p={p} m={m} />;
    case "wardrobe":
      return <WardrobeModel p={p} m={m} />;
    case "shelf":
    case "bookcase":
      return <ShelvingModel p={p} m={m} />;
    case "cabinet":
      return <CabinetModel p={p} m={m} />;
    case "dressingRoom":
      return <DressingModel p={p} m={m} />;
    case "bed":
      return <Bed p={p} m={m} />;
    case "rug":
      return <Rug p={p} m={m} photo={photo} />;
    case "curtains":
      return <Curtains p={p} m={m} />;
    case "lighting":
      return <Lamp p={p} m={m} ceilingCm={ceilingCm} />;
    case "mirror":
      return <Mirror p={p} m={m} />;
    case "wallArt":
      return p.params.pictureLight ? (
        <group>
          <WallArt p={p} m={m} />
          <PictureLight p={p} m={m} />
        </group>
      ) : (
        <WallArt p={p} m={m} />
      );
    case "plant":
      return p.params.plantSpecies ? <PlantModel p={p} pot={m.accent} soil={m.soil} /> : <Plant p={p} m={m} />;
    case "decoration":
      return <DecorModel p={p} m={m} />;
    case "desk":
    case "dressingTable":
      return <Desk p={p} m={m} />;
    case "officeChair":
      return <OfficeChair p={p} m={m} />;
    case "footstool":
      return <Footstool p={p} m={m} />;
    case "bench":
      return <Bench p={p} m={m} />;
    case "bin":
      return <Bin p={p} m={m} />;
    case "doormat":
      return <Rug p={{ ...p, params: { ...p.params, rugPattern: p.params.rugPattern ?? "border" } }} m={m} photo={photo} />;
    case "cushion":
      return <Cushion p={p} m={m} />;
    case "monitor":
      return <Screen p={p} m={m} />;
    case "laptop":
      return <Laptop p={p} m={m} />;
    case "appliance":
      return <Appliance p={p} m={m} />;
    case "bathroomSink":
    case "toilet":
    case "bath":
    case "shower":
      return <BathroomModel p={p} m={m} />;
    case "kitchenBase":
    case "kitchenWall":
    case "kitchenTall":
      return <KitchenUnit p={p} m={m} />;
    case "mediaWall":
      return <MediaWall p={p} m={m} />;
    case "tvPanel":
      return <TvPanelModel p={p} m={m} ceilingCm={ceilingCm} />;
    case "staircase":
      return <Staircase p={p} m={m} />;
    case "garden":
      return <KitModel id={JSON.stringify([p.params.garden, p.widthCm, p.depthCm, p.heightCm, p.color, p.accentColor])} build={() => buildItem(p)} />;
    case "gardenArea":
      return <AreaModel p={p} />;
    case "gardenWall":
      return (
        <group position={[-p.widthCm / 2, 0, p.depthCm / 2]}>
          <KitModel id={JSON.stringify([p.params.boundary, p.widthCm, p.depthCm, p.heightCm, p.color])} build={() => buildBoundary({ style: p.params.boundary ?? "closeboard", lengthCm: p.widthCm, heightCm: p.heightCm, thicknessCm: p.depthCm, color: p.color })} />
        </group>
      );
    case "worktop":
      return <B x0={-p.widthCm / 2} x1={p.widthCm / 2} y0={0} y1={p.heightCm} z0={-p.depthCm / 2} z1={p.depthCm / 2} m={m.main} r={0.3} />;
    default:
      return <B x0={-p.widthCm / 2} x1={p.widthCm / 2} y0={0} y1={p.heightCm} z0={-p.depthCm / 2} z1={p.depthCm / 2} m={m.main} r={2} />;
  }
}

/* ------------------------------ Work and dressing ----------------------------- */

/** Desk or dressing table: a top on legs, an optional bank of drawers, and a mirror for a dressing table. */
function Desk({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const dressing = p.category === "dressingTable";
  const mirror = dressingMirror(p);
  // a dressing table's quoted height includes its mirror
  const h = dressingTop(p);
  const top = 2.5;
  const ped = p.params.pedestal ?? "none";
  const pedW = Math.min(42, w * 0.35);
  const legStyle = p.params.legs ?? "tapered";
  const drawerH = dressing ? 12 : 0;
  const banks = ped === "both" ? [-w / 2, w / 2 - pedW] : ped === "left" ? [-w / 2] : ped === "right" ? [w / 2 - pedW] : [];
  const fronts = m.part("fronts", m.main);
  return (
    <group>
      <B x0={-w / 2} x1={w / 2} y0={h - top} y1={h} z0={-d / 2} z1={d / 2} m={m.wood} r={0.5} />
      {dressing && (
        <group>
          <B x0={-w / 2 + 2} x1={w / 2 - 2} y0={h - top - drawerH} y1={h - top} z0={-d / 2 + 1} z1={d / 2 - 1} m={fronts} />
          {[-1, 1].map((sd) => (
            <B key={sd} x0={sd * w * 0.25 - 6} x1={sd * w * 0.25 + 6} y0={h - top - drawerH / 2 - 0.6} y1={h - top - drawerH / 2 + 0.6} z0={d / 2 - 1} z1={d / 2 + 1} m={m.metal} />
          ))}
        </group>
      )}
      {ped !== "none" ? (
        <group>
          {banks.map((pedX0) => (
            <group key={pedX0}>
          <B x0={pedX0} x1={pedX0 + pedW} y0={0} y1={h - top} z0={-d / 2 + 2} z1={d / 2 - 2} m={m.main} />
          {[0, 1, 2].map((i) => {
            const dh = (h - top - 4) / 3;
            const y0 = 2 + i * dh;
            return (
              <group key={i}>
                <B x0={pedX0 + 0.8} x1={pedX0 + pedW - 0.8} y0={y0 + 0.4} y1={y0 + dh - 0.4} z0={d / 2 - 2} z1={d / 2 - 0.6} m={fronts} />
                <B x0={pedX0 + pedW / 2 - 6} x1={pedX0 + pedW / 2 + 6} y0={y0 + dh / 2 - 0.6} y1={y0 + dh / 2 + 0.6} z0={d / 2 - 0.6} z1={d / 2 + 1} m={m.metal} />
              </group>
            );
          })}
            </group>
          ))}
          {/* legs at the open end */}
          {ped !== "both" && [-1, 1].map((sd) => {
            const x = ped === "left" ? w / 2 - 4 : -w / 2 + 4;
            return <B key={sd} x0={x - 2} x1={x + 2} y0={0} y1={h - top} z0={sd * (d / 2 - 4) - 2} z1={sd * (d / 2 - 4) + 2} m={legStyle === "metal" ? m.metal : m.accent} />;
          })}
        </group>
      ) : (
        <Legs w={w} d={d} h={h - top - drawerH} style={legStyle === "plinth" ? "block" : legStyle} m={legStyle === "metal" ? m.metal : m.accent} inset={4} size={4} />
      )}
      {mirror && (
        <group position={[0, mirror.y, mirror.z]}>
          <MirrorBody w={mirror.w} h={mirror.h} d={mirror.d} shape="rect" m={m} band={mirror.band} />
        </group>
      )}
      {hasMirrorLights(p) && <DressingMirrorLights p={p} m={m} />}
    </group>
  );
}

function OfficeChair({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const seatH = Math.min(p.params.seatHeightCm ?? 48, h - 20);
  const r = Math.min(w, d) / 2;
  const seatW = Math.min(w - 8, 52);
  const seatD = Math.min(d - 8, 50);
  // a headrest takes the top of the chair's height
  const headrest = p.params.headrest ? Math.min(14, (h - seatH) * 0.25) : 0;
  const backTop = headrest ? h - headrest - 3 : h;
  const back = m.part("back", m.fabric);
  return (
    <group>
      {/* five-star base on castors */}
      {[0, 72, 144, 216, 288].map((a) => {
        const rad = (a * Math.PI) / 180;
        return (
          <group key={a}>
            <mesh position={[Math.sin(rad) * r * 0.45, 6, Math.cos(rad) * r * 0.45]} rotation={[0, rad, 0]} material={m.accent} castShadow>
              <boxGeometry args={[3, 2.5, r * 0.9]} />
            </mesh>
            <mesh position={[Math.sin(rad) * (r - 3), 2.5, Math.cos(rad) * (r - 3)]} rotation={[0, 0, Math.PI / 2]} material={m.accent}>
              <cylinderGeometry args={[2.5, 2.5, 2.5, 12]} />
            </mesh>
          </group>
        );
      })}
      <mesh position={[0, (seatH - 6) / 2 + 4, 0]} material={m.metal} castShadow>
        <cylinderGeometry args={[1.6, 2.2, seatH - 6, 12]} />
      </mesh>
      <B x0={-seatW / 2} x1={seatW / 2} y0={seatH - 7} y1={seatH} z0={-seatD / 2 + 2} z1={seatD / 2 + 2} m={m.fabric} r={2.5} />
      {/* curved back on a spine */}
      <B x0={-2} x1={2} y0={seatH - 5} y1={seatH + 10} z0={-seatD / 2 - 2} z1={-seatD / 2 + 2} m={m.accent} />
      <B x0={-seatW / 2 + 2} x1={seatW / 2 - 2} y0={seatH + 8} y1={backTop} z0={-d / 2 + 2} z1={-d / 2 + 8} m={back} r={3} />
      {headrest > 0 && (
        <group>
          <B x0={-1.5} x1={1.5} y0={backTop - 2} y1={h - headrest / 2} z0={-d / 2 + 3} z1={-d / 2 + 5} m={m.accent} />
          <B x0={-seatW * 0.27} x1={seatW * 0.27} y0={h - headrest} y1={h} z0={-d / 2 + 3} z1={-d / 2 + 10} m={back} r={3} />
        </group>
      )}
      {(p.params.arms ?? "both") !== "none" && [-1, 1].map((sd) => (
        <group key={sd}>
          <B x0={sd * (seatW / 2 + 1) - 1.2} x1={sd * (seatW / 2 + 1) + 1.2} y0={seatH - 4} y1={seatH + 20} z0={-4} z1={0} m={m.accent} />
          <B x0={sd * (seatW / 2 + 1) - 3} x1={sd * (seatW / 2 + 1) + 3} y0={seatH + 20} y1={seatH + 23} z0={-12} z1={12} m={m.accent} r={1.2} />
        </group>
      ))}
    </group>
  );
}

function Footstool({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const round = (p.params.shape ?? "rect") !== "rect";
  const legs = p.params.legs ?? "tapered";
  const legH = legs === "none" || legs === "plinth" ? 0 : Math.min(14, h * 0.35);
  const f = round ? 0.72 : 1;
  const buttons = p.params.buttoned && (
    <group position={[0, h, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <Buttons w={w * f} h={d * f} m={m.accentFabric} />
    </group>
  );
  if (round) {
    return (
      <group>
        <mesh position={[0, legH + (h - legH) / 2, 0]} scale={[w / 2, 1, d / 2]} material={m.fabric} castShadow receiveShadow>
          <cylinderGeometry args={[0.96, 1, h - legH, 40]} />
        </mesh>
        <Legs w={w * 0.7} d={d * 0.7} h={legH} style={legs} m={m.accent} inset={3} size={3.5} />
        {buttons}
      </group>
    );
  }
  return (
    <group>
      <B x0={-w / 2} x1={w / 2} y0={legH} y1={h} z0={-d / 2} z1={d / 2} m={m.fabric} r={4} />
      <Legs w={w} d={d} h={legH} style={legs} m={m.accent} inset={5} size={4} />
      {buttons}
    </group>
  );
}

function Bench({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const cushion = p.params.upholstered ? Math.min(6, h * 0.15) : 0;
  const top = 4;
  const legs = p.params.legs ?? "block";
  return (
    <group>
      <B x0={-w / 2} x1={w / 2} y0={h - cushion - top} y1={h - cushion} z0={-d / 2} z1={d / 2} m={m.wood} r={0.6} />
      {cushion > 0 && <B x0={-w / 2 + 1} x1={w / 2 - 1} y0={h - cushion} y1={h} z0={-d / 2 + 1} z1={d / 2 - 1} m={m.accent} r={2} />}
      {legs === "plinth" ? (
        <B x0={-w / 2 + 3} x1={w / 2 - 3} y0={0} y1={h - cushion - top} z0={-d / 2 + 3} z1={d / 2 - 3} m={m.wood} />
      ) : (
        <Legs w={w} d={d} h={h - cushion - top} style={legs} m={m.part("legs", legs === "metal" ? m.metal : m.wood)} inset={4} size={4.5} />
      )}
    </group>
  );
}

function Bin({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const round = (p.params.shape ?? "round") !== "rect";
  const lid = Math.min(4, h * 0.1);
  if (round) {
    return (
      <group>
        <mesh position={[0, (h - lid) / 2, 0]} scale={[w / 2, 1, d / 2]} material={m.main} castShadow receiveShadow>
          <cylinderGeometry args={[1, 0.92, h - lid, 32]} />
        </mesh>
        <mesh position={[0, h - lid / 2, 0]} scale={[w / 2, 1, d / 2]} material={m.accent} castShadow>
          <cylinderGeometry args={[1.01, 1.01, lid, 32]} />
        </mesh>
        {h > 35 && <B x0={-5} x1={5} y0={0} y1={2} z0={d / 2 - 1} z1={d / 2 + 4} m={m.accent} />}
      </group>
    );
  }
  return (
    <group>
      <B x0={-w / 2} x1={w / 2} y0={0} y1={h - lid} z0={-d / 2} z1={d / 2} m={m.main} r={2} />
      <B x0={-w / 2} x1={w / 2} y0={h - lid} y1={h} z0={-d / 2} z1={d / 2} m={m.accent} r={1.5} />
      <B x0={-w / 4} x1={w / 4} y0={0} y1={2} z0={d / 2} z1={d / 2 + 5} m={m.accent} />
    </group>
  );
}

function Cushion({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  // upright scatter cushion: plump in the middle, thin at the seams
  const shape = p.params.cushionShape ?? "square";
  if (shape === "bolster") {
    const r = Math.min(d, h) / 2;
    return (
      <group position={[0, h / 2, 0]} scale={[1, h / 2 / r, d / 2 / r]}>
        <mesh rotation={[0, 0, Math.PI / 2]} material={m.fabric} castShadow receiveShadow>
          <cylinderGeometry args={[r, r, w - 1, 32]} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * (w / 2 - 0.5), 0, 0]} rotation={[0, 0, Math.PI / 2]} material={p.params.piping ? m.accent : m.accentFabric}>
            <cylinderGeometry args={[r * (p.params.piping ? 1.02 : 0.4), r * (p.params.piping ? 1.02 : 0.4), 1, 32]} />
          </mesh>
        ))}
      </group>
    );
  }
  if (shape === "round")
    return (
      <group position={[0, h / 2, 0]}>
        <mesh scale={[w / 2, h / 2, d / 2]} material={m.fabric} castShadow receiveShadow>
          <sphereGeometry args={[1, 36, 20]} />
        </mesh>
        {p.params.piping && (
          <mesh scale={[w / 2, h / 2, 1]} material={m.accent}>
            <torusGeometry args={[0.985, 0.03, 8, 48]} />
          </mesh>
        )}
      </group>
    );
  return (
    <group>
      <RoundedBox args={[w, h, d]} radius={Math.min(d / 2 - 0.1, 6)} smoothness={4} position={[0, h / 2, 0]} material={m.fabric} castShadow receiveShadow />
      {p.params.piping && <B x0={-w / 2 - 0.5} x1={w / 2 + 0.5} y0={-0.5} y1={h + 0.5} z0={-0.6} z1={0.6} m={m.accent} r={0.5} />}
    </group>
  );
}

function Screen({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const panelH = Math.min(h - 8, w * 0.6);
  const glass = React.useMemo(() => new THREE.MeshStandardMaterial({ color: "#07080a", roughness: 0.15, metalness: 0.4 }), []);
  React.useEffect(() => () => glass.dispose(), [glass]);
  return (
    <group>
      <B x0={-w * 0.18} x1={w * 0.18} y0={0} y1={1.2} z0={-d / 2} z1={d / 2 - 2} m={m.accent} r={0.5} />
      <B x0={-2.5} x1={2.5} y0={1.2} y1={h - panelH / 2} z0={-3} z1={-1} m={m.accent} />
      <B x0={-w / 2} x1={w / 2} y0={h - panelH} y1={h} z0={-1} z1={1.5} m={m.main} r={0.4} />
      <mesh position={[0, h - panelH / 2, 1.55]} material={glass}>
        <planeGeometry args={[w - 1.6, panelH - 1.6]} />
      </mesh>
    </group>
  );
}

function Laptop({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const base = 1.6;
  const lidLen = Math.min(d, w * 0.7);
  const open = (110 * Math.PI) / 180;
  const glass = React.useMemo(() => new THREE.MeshStandardMaterial({ color: "#0b0c0e", roughness: 0.2, metalness: 0.3 }), []);
  React.useEffect(() => () => glass.dispose(), [glass]);
  return (
    <group>
      <B x0={-w / 2} x1={w / 2} y0={0} y1={base} z0={-d / 2} z1={d / 2} m={m.main} r={0.4} />
      <B x0={-w / 2 + 2} x1={w / 2 - 2} y0={base} y1={base + 0.1} z0={-d / 2 + 2} z1={d / 2 - 8} m={m.accent} />
      <group position={[0, base, -d / 2]} rotation={[open - Math.PI / 2, 0, 0]}>
        <B x0={-w / 2} x1={w / 2} y0={0} y1={lidLen} z0={-0.8} z1={0} m={m.main} r={0.3} />
        <mesh position={[0, lidLen / 2, 0.05]} material={glass}>
          <planeGeometry args={[w - 2, lidLen - 2]} />
        </mesh>
      </group>
    </group>
  );
}

/* --------------------------------- Appliances -------------------------------- */

/* ------------------------------ Fitted kitchen ----------------------------- */

const GAP = 0.3;
const DOOR_T = 1.9;

/** One cabinet front (a door or drawer face) with its handle. */
function KFront({ x0, x1, y0, y1, z, m, handle, at }: { x0: number; x1: number; y0: number; y1: number; z: number; m: Mats; handle: "bar" | "knob" | "none"; at: "top" | "left" | "right" | "bottom" }) {
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const hx = at === "left" ? x0 + 4 : at === "right" ? x1 - 4 : cx;
  const hy = at === "top" ? y1 - 5 : at === "bottom" ? y0 + 5 : cy;
  const horizontal = at === "top" || at === "bottom";
  const len = horizontal ? Math.min(32, (x1 - x0) * 0.5) : Math.min(28, (y1 - y0) * 0.4);
  return (
    <group>
      <B x0={x0 + GAP} x1={x1 - GAP} y0={y0 + GAP} y1={y1 - GAP} z0={z} z1={z + DOOR_T} m={m.main} r={0.25} />
      {handle === "bar" && (
        <B x0={horizontal ? hx - len / 2 : hx - 0.6} x1={horizontal ? hx + len / 2 : hx + 0.6} y0={horizontal ? hy - 0.6 : hy - len / 2} y1={horizontal ? hy + 0.6 : hy + len / 2} z0={z + DOOR_T + 1.6} z1={z + DOOR_T + 2.8} m={m.metal} r={0.4} />
      )}
      {handle === "bar" &&
        (horizontal ? [hx - len / 2 + 1.5, hx + len / 2 - 1.5] : [hy - len / 2 + 1.5, hy + len / 2 - 1.5]).map((v, i) => (
          <B key={i} x0={horizontal ? v - 0.5 : hx - 0.5} x1={horizontal ? v + 0.5 : hx + 0.5} y0={horizontal ? hy - 0.5 : v - 0.5} y1={horizontal ? hy + 0.5 : v + 0.5} z0={z + DOOR_T} z1={z + DOOR_T + 1.7} m={m.metal} />
        ))}
      {handle === "knob" && (
        <mesh position={[hx, hy, z + DOOR_T + 1.3]} rotation={[Math.PI / 2, 0, 0]} material={m.metal}>
          <cylinderGeometry args={[1.4, 1.1, 2.6, 16]} />
        </mesh>
      )}
    </group>
  );
}

/** A built-in oven (or microwave) front: steel fascia, dark glass, handle bar. */
function KOven({ x0, x1, y0, y1, z, m, glass, steel }: { x0: number; x1: number; y0: number; y1: number; z: number; m: Mats; glass: THREE.Material; steel: THREE.Material }) {
  const h = y1 - y0;
  return (
    <group>
      <B x0={x0 + GAP} x1={x1 - GAP} y0={y0 + GAP} y1={y1 - GAP} z0={z} z1={z + DOOR_T} m={steel} />
      <B x0={x0 + 4} x1={x1 - 4} y0={y0 + 4} y1={y1 - Math.min(12, h * 0.22)} z0={z + DOOR_T} z1={z + DOOR_T + 0.3} m={glass} />
      <B x0={x0 + 8} x1={x1 - 8} y0={y1 - Math.min(16, h * 0.3)} y1={y1 - Math.min(14, h * 0.27)} z0={z + DOOR_T + 1.5} z1={z + DOOR_T + 3} m={m.metal} r={0.5} />
      {/* control strip */}
      <B x0={x0 + 4} x1={x1 - 4} y0={y1 - Math.min(9, h * 0.16)} y1={y1 - 2} z0={z + DOOR_T} z1={z + DOOR_T + 0.3} m={glass} />
    </group>
  );
}

/**
 * Fitted kitchen units: base units on a 15 cm plinth, wall units, and tall
 * units, with doors, drawers, open shelves or a built-in appliance.
 */
function KitchenUnit({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const kind = p.category;
  const chosen = p.params.handle ?? "bar";
  const handle = chosen === "knob" || chosen === "none" ? chosen : "bar";
  const built = p.params.builtIn ?? "none";
  const fronts = p.params.fronts ?? (kind === "kitchenBase" ? "mixed" : "doors");
  const sections = Math.max(1, Math.round(p.params.sections ?? (w > 70 ? 2 : 1)));
  const glass = React.useMemo(() => new THREE.MeshStandardMaterial({ color: "#16191c", roughness: 0.08, metalness: 0.4 }), []);
  const steel = React.useMemo(() => new THREE.MeshStandardMaterial({ color: "#a9adb0", roughness: 0.35, metalness: 0.8 }), []);
  const dark = React.useMemo(() => new THREE.MeshStandardMaterial({ color: "#3a3631", roughness: 0.9 }), []);
  React.useEffect(() => () => [glass, steel, dark].forEach((x) => x.dispose()), [glass, steel, dark]);
  const plinth = kind === "kitchenWall" ? 0 : Math.min(15, h * 0.2);
  const zf = d / 2 - DOOR_T; // the face of the carcass; fronts sit in front of it
  const x0 = -w / 2;
  const x1 = w / 2;
  const doorsAcross = (y0: number, y1: number, n: number, hAt: "top" | "bottom" | "side") =>
    Array.from({ length: n }, (_, i) => {
      const a = x0 + (w * i) / n;
      const b = x0 + (w * (i + 1)) / n;
      // a pair of doors has handles at the meeting edges
      const at = hAt === "side" ? (n === 1 ? "right" : i % 2 === 0 ? "right" : "left") : hAt;
      return <KFront key={`${y0}-${i}`} x0={a} x1={b} y0={y0} y1={y1} z={zf} m={m} handle={handle} at={at} />;
    });

  let faces: React.ReactNode = null;
  if (kind === "kitchenBase") {
    const top = h;
    if (built === "oven") {
      faces = (
        <>
          <KFront x0={x0} x1={x1} y0={top - 14} y1={top} z={zf} m={m} handle={handle} at="top" />
          <KOven x0={x0} x1={x1} y0={plinth} y1={top - 14} z={zf} m={m} glass={glass} steel={steel} />
        </>
      );
    } else if (built !== "none") {
      // integrated appliance behind a full-height door
      faces = <KFront x0={x0} x1={x1} y0={plinth} y1={top} z={zf} m={m} handle={handle} at="top" />;
    } else if (fronts === "drawers") {
      const n = Math.max(2, Math.min(4, sections));
      const span = top - plinth;
      faces = Array.from({ length: n }, (_, i) => {
        const a = plinth + (span * i) / n;
        return <KFront key={i} x0={x0} x1={x1} y0={a} y1={a + span / n} z={zf} m={m} handle={handle} at="top" />;
      });
    } else if (fronts === "open") {
      faces = null;
    } else if (fronts === "mixed") {
      faces = (
        <>
          <KFront x0={x0} x1={x1} y0={top - 16} y1={top} z={zf} m={m} handle={handle} at="top" />
          {doorsAcross(plinth, top - 16, sections, "top")}
        </>
      );
    } else faces = doorsAcross(plinth, top, sections, "top");
  } else if (kind === "kitchenWall") {
    faces = fronts === "open" ? null : doorsAcross(0, h, sections, "bottom");
  } else {
    // tall units
    const span = h - plinth;
    if (built === "oven" || built === "doubleOven" || built === "ovenMicrowave") {
      const ovenTop = plinth + Math.min(span, 150);
      const ovenBottom = ovenTop - (built === "oven" ? 60 : 98);
      faces = (
        <>
          <KFront x0={x0} x1={x1} y0={plinth} y1={ovenBottom} z={zf} m={m} handle={handle} at="top" />
          {built === "oven" ? (
            <KOven x0={x0} x1={x1} y0={ovenBottom} y1={ovenTop} z={zf} m={m} glass={glass} steel={steel} />
          ) : (
            <>
              <KOven x0={x0} x1={x1} y0={ovenBottom} y1={ovenBottom + 60} z={zf} m={m} glass={glass} steel={steel} />
              <KOven x0={x0} x1={x1} y0={ovenBottom + 60} y1={ovenTop} z={zf} m={m} glass={glass} steel={steel} />
            </>
          )}
          <KFront x0={x0} x1={x1} y0={ovenTop} y1={h} z={zf} m={m} handle={handle} at="bottom" />
        </>
      );
    } else if (built === "fridgeFreezer") {
      const split = plinth + span * 0.42;
      faces = (
        <>
          <KFront x0={x0} x1={x1} y0={plinth} y1={split} z={zf} m={m} handle={handle} at="top" />
          <KFront x0={x0} x1={x1} y0={split} y1={h} z={zf} m={m} handle={handle} at="bottom" />
        </>
      );
    } else if (built === "fridge") {
      faces = <KFront x0={x0} x1={x1} y0={plinth} y1={h} z={zf} m={m} handle={handle} at={sections > 1 ? "top" : "right"} />;
    } else {
      const split = plinth + span * 0.4;
      faces = (
        <>
          {doorsAcross(plinth, split, sections, "top")}
          {doorsAcross(split, h, sections, "bottom")}
        </>
      );
    }
  }

  const open = (kind !== "kitchenTall" && fronts === "open" && built === "none") || (kind === "kitchenWall" && fronts === "open");
  const shelves = open ? [1, 2].map((i) => plinth + ((h - plinth) * i) / 3) : [];
  return (
    <group>
      {/* plinth, set back from the fronts */}
      {plinth > 0 && <B x0={x0} x1={x1} y0={0} y1={plinth} z0={-d / 2} z1={zf - 5} m={dark} />}
      {open ? (
        <>
          <B x0={x0} x1={x1} y0={plinth} y1={h} z0={-d / 2} z1={-d / 2 + 1.6} m={m.main} />
          <B x0={x0} x1={x0 + 1.8} y0={plinth} y1={h} z0={-d / 2} z1={d / 2} m={m.main} />
          <B x0={x1 - 1.8} x1={x1} y0={plinth} y1={h} z0={-d / 2} z1={d / 2} m={m.main} />
          <B x0={x0} x1={x1} y0={plinth} y1={plinth + 1.8} z0={-d / 2} z1={d / 2} m={m.main} />
          <B x0={x0} x1={x1} y0={h - 1.8} y1={h} z0={-d / 2} z1={d / 2} m={m.main} />
          {shelves.map((y) => (
            <B key={y} x0={x0 + 1.8} x1={x1 - 1.8} y0={y - 0.9} y1={y + 0.9} z0={-d / 2 + 1.6} z1={d / 2 - 1} m={m.main} />
          ))}
        </>
      ) : (
        <B x0={x0} x1={x1} y0={plinth} y1={h} z0={-d / 2} z1={zf} m={m.main} />
      )}
      {faces}
    </group>
  );
}

function Appliance({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const kind = p.params.appliance ?? "washer";
  const glass = React.useMemo(() => new THREE.MeshStandardMaterial({ color: "#1d2226", roughness: 0.1, metalness: 0.5, transparent: true, opacity: 0.85 }), []);
  React.useEffect(() => () => glass.dispose(), [glass]);
  const front = d / 2;
  switch (kind) {
    case "washer":
    case "dryer": {
      const r = Math.min(w, h) * 0.24;
      return (
        <group>
          <B x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={-d / 2} z1={front} m={m.main} r={1} />
          <B x0={-w / 2 + 2} x1={w / 2 - 2} y0={h - 14} y1={h - 2} z0={front} z1={front + 0.4} m={m.white} />
          <mesh position={[w / 2 - 12, h - 8, front + 1]} rotation={[Math.PI / 2, 0, 0]} material={m.accent}>
            <cylinderGeometry args={[3, 3, 2, 20]} />
          </mesh>
          <mesh position={[0, h * 0.45, front + 1]} rotation={[Math.PI / 2, 0, 0]} material={m.accent}>
            <torusGeometry args={[r, 2.2, 12, 40]} />
          </mesh>
          <mesh position={[0, h * 0.45, front + 0.5]} rotation={[Math.PI / 2, 0, 0]} material={kind === "washer" ? glass : m.accent}>
            <cylinderGeometry args={[r, r, 0.6, 40]} />
          </mesh>
        </group>
      );
    }
    case "dishwasher":
      return (
        <group>
          <B x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={-d / 2} z1={front} m={m.main} r={0.8} />
          <B x0={-w / 2 + 1} x1={w / 2 - 1} y0={h - 10} y1={h - 1} z0={front} z1={front + 0.5} m={m.accent} />
          <B x0={-w / 2 + 6} x1={w / 2 - 6} y0={h - 15} y1={h - 13} z0={front} z1={front + 2.5} m={m.metal} />
        </group>
      );
    case "fridgeFreezer": {
      const split = h * 0.6;
      return (
        <group>
          <B x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={-d / 2} z1={front - 4} m={m.main} r={1.5} />
          <B x0={-w / 2} x1={w / 2} y0={split + 0.4} y1={h} z0={front - 4} z1={front} m={m.main} r={1} />
          <B x0={-w / 2} x1={w / 2} y0={0} y1={split - 0.4} z0={front - 4} z1={front} m={m.main} r={1} />
          <B x0={w / 2 - 5} x1={w / 2 - 3} y0={split + 6} y1={split + 40} z0={front} z1={front + 3} m={m.metal} />
          <B x0={w / 2 - 5} x1={w / 2 - 3} y0={split - 34} y1={split - 6} z0={front} z1={front + 3} m={m.metal} />
        </group>
      );
    }
    case "microwave":
      return (
        <group>
          <B x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={-d / 2} z1={front} m={m.main} r={1.2} />
          <mesh position={[-w * 0.12, h / 2, front + 0.05]} material={glass}>
            <planeGeometry args={[w * 0.62, h * 0.7]} />
          </mesh>
          <B x0={w / 2 - w * 0.2} x1={w / 2 - 2} y0={3} y1={h - 3} z0={front} z1={front + 0.4} m={m.accent} />
        </group>
      );
    case "coffeeMachine":
      return (
        <group>
          <B x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={-d / 2} z1={d / 2 - 12} m={m.main} r={2} />
          <B x0={-w / 2} x1={w / 2} y0={h - 10} y1={h} z0={d / 2 - 12} z1={d / 2} m={m.main} r={2} />
          <B x0={-w / 2} x1={w / 2} y0={0} y1={2} z0={d / 2 - 12} z1={d / 2} m={m.accent} r={0.6} />
          <B x0={-3} x1={3} y0={h - 14} y1={h - 10} z0={d / 2 - 8} z1={d / 2 - 4} m={m.metal} />
        </group>
      );
    case "kettle":
      return (
        <group>
          <mesh position={[0, 1, 0]} material={m.accent}>
            <cylinderGeometry args={[w * 0.42, w * 0.42, 2, 24]} />
          </mesh>
          <mesh position={[0, 2 + (h - 6) / 2, 0]} material={m.main} castShadow>
            <cylinderGeometry args={[w * 0.32, w * 0.4, h - 6, 24]} />
          </mesh>
          <B x0={-2} x1={2} y0={h * 0.3} y1={h} z0={-d / 2} z1={-d / 2 + 3} m={m.accent} r={1} />
          <B x0={-2} x1={2} y0={h - 4} y1={h} z0={-d / 2} z1={0} m={m.accent} r={1} />
        </group>
      );
    case "hob": {
      const rings: Array<[number, number, number]> = [
        [-w * 0.24, -d * 0.2, 9],
        [w * 0.24, -d * 0.2, 7],
        [-w * 0.24, d * 0.22, 7],
        [w * 0.24, d * 0.22, 9],
      ];
      return (
        <group>
          <B x0={-w / 2} x1={w / 2} y0={0} y1={Math.max(0.6, h)} z0={-d / 2} z1={d / 2} m={glass} r={0.2} />
          {rings.map(([x, z, r], i) => (
            <mesh key={i} position={[x, Math.max(0.6, h) + 0.02, z]} rotation={[-Math.PI / 2, 0, 0]} material={m.accent}>
              <ringGeometry args={[r - 0.35, r, 40]} />
            </mesh>
          ))}
        </group>
      );
    }
    case "sink": {
      const two = (p.params.bowls ?? 1) === 2;
      const rim = 1;
      const tapH = Math.max(18, h - 2);
      const bowls = two ? [[-w / 2 + 3, w * 0.1], [w * 0.1 + 3, w / 2 - 3]] : [[-w / 2 + 3, w / 2 - 3]];
      return (
        <group>
          <B x0={-w / 2} x1={w / 2} y0={0} y1={rim} z0={-d / 2} z1={d / 2} m={m.metal} r={0.4} />
          {bowls.map(([a, b], i) => (
            <B key={i} x0={a} x1={b} y0={rim} y1={rim + 0.05} z0={-d / 2 + 9} z1={d / 2 - 3} m={glass} />
          ))}
          {/* mixer tap at the back */}
          <mesh position={[two ? -w * 0.2 : 0, rim + tapH / 2, -d / 2 + 4.5]} material={m.metal} castShadow>
            <cylinderGeometry args={[1.4, 1.8, tapH, 16]} />
          </mesh>
          <B x0={(two ? -w * 0.2 : 0) - 1} x1={(two ? -w * 0.2 : 0) + 1} y0={rim + tapH - 2} y1={rim + tapH} z0={-d / 2 + 4.5} z1={-d / 2 + 20} m={m.metal} r={0.8} />
        </group>
      );
    }
    case "extractor": {
      const canopy = Math.min(14, h * 0.3);
      const cw = Math.min(26, w * 0.45);
      return (
        <group>
          <B x0={-w / 2} x1={w / 2} y0={0} y1={canopy} z0={-d / 2} z1={d / 2} m={m.main} r={0.6} />
          <B x0={-w / 2 + 3} x1={w / 2 - 3} y0={-0.2} y1={0.2} z0={-d / 2 + 3} z1={d / 2 - 3} m={m.accent} />
          <B x0={-cw / 2} x1={cw / 2} y0={canopy} y1={h} z0={-d / 2} z1={-d / 2 + Math.min(26, d * 0.55)} m={m.main} />
        </group>
      );
    }
    case "toaster":
      return (
        <group>
          <B x0={-w / 2} x1={w / 2} y0={0} y1={h} z0={-d / 2} z1={d / 2} m={m.main} r={3} />
          {[-1, 1].map((sd) => (
            <B key={sd} x0={-w / 2 + 4} x1={w / 2 - 4} y0={h - 0.2} y1={h + 0.05} z0={sd * 3 - 1.2} z1={sd * 3 + 1.2} m={m.accent} />
          ))}
          <B x0={w / 2} x1={w / 2 + 1.5} y0={h - 6} y1={h - 3} z0={-2} z1={2} m={m.accent} />
        </group>
      );
  }
}

/* ------------------------------- Wall design -------------------------------- */

/**
 * A built-out media wall: a false wall with a TV recess, an optional electric
 * fire below it, and open shelves or plain panels either side. Main colour is
 * the plaster, accent the shelves and fire surround.
 */
function MediaWall({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const L = mediaWallLayout(p);
  const d = p.depthCm;
  const back = -d / 2;
  const front = d / 2;
  const holes = [L.tv, L.fire, ...L.shelves].filter(Boolean) as NonNullable<typeof L.tv>[];
  const led = React.useMemo(() => new THREE.MeshStandardMaterial({ color: "#fff4dc", emissive: new THREE.Color("#ffd9a0"), emissiveIntensity: p.params.led === false ? 0 : 1.6 }), [p.params.led]);
  const flame = React.useMemo(() => new THREE.MeshStandardMaterial({ color: "#2a1408", emissive: new THREE.Color("#ff8a2a"), emissiveIntensity: 1.8, roughness: 0.8 }), []);
  React.useEffect(() => () => { led.dispose(); flame.dispose(); }, [led, flame]);
  // the front face as vertical strips around the openings, so each opening is a real recess
  const xs = [...new Set([-p.widthCm / 2, p.widthCm / 2, ...holes.flatMap((h) => [h.x0, h.x1])])].sort((a, b) => a - b);
  const front3D: React.ReactNode[] = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i];
    const x1 = xs[i + 1];
    const mid = (x0 + x1) / 2;
    const cuts = holes.filter((h) => h.x0 <= mid && h.x1 >= mid).sort((a, b) => a.y0 - b.y0);
    let y = 0;
    for (const c of cuts) {
      front3D.push(<B key={`${i}-${c.y0}`} x0={x0} x1={x1} y0={y} y1={c.y0} z0={back + c.depth} z1={front} m={m.main} />);
      y = c.y1;
    }
    front3D.push(<B key={`${i}-top`} x0={x0} x1={x1} y0={y} y1={p.heightCm} z0={back + (cuts.length ? Math.min(...cuts.map((c) => c.depth)) : 0)} z1={front} m={m.main} />);
  }
  return (
    <group>
      {/* the back of every recess */}
      <B x0={-p.widthCm / 2} x1={p.widthCm / 2} y0={0} y1={p.heightCm} z0={back} z1={back + Math.min(...holes.map((h) => h.depth), d)} m={m.main} />
      {front3D}
      {L.shelves.map((s, i) => (
        <group key={i}>
          {s.boards.map((y) => (
            <B key={y} x0={s.x0 + 0.5} x1={s.x1 - 0.5} y0={y - 2.5} y1={y} z0={back + s.depth} z1={front - 1} m={m.accent} />
          ))}
          {p.params.led !== false && <B x0={s.x0 + 1} x1={s.x1 - 1} y0={s.y1 - 0.8} y1={s.y1} z0={front - 3} z1={front - 2} m={led} />}
        </group>
      ))}
      {L.tv && p.params.led !== false && (
        <>
          <B x0={L.tv.x0 + 0.5} x1={L.tv.x1 - 0.5} y0={L.tv.y1 - 0.8} y1={L.tv.y1} z0={back + L.tv.depth} z1={back + L.tv.depth + 1} m={led} />
        </>
      )}
      {L.fire && (
        <group>
          {/* fire: black glass, a glowing fuel bed and a thin surround */}
          <B x0={L.fire.x0} x1={L.fire.x1} y0={L.fire.y0} y1={L.fire.y1} z0={back + L.fire.depth - 0.5} z1={back + L.fire.depth} m={m.accent} />
          <B x0={L.fire.x0 + 4} x1={L.fire.x1 - 4} y0={L.fire.y0 + 3} y1={L.fire.y0 + 11} z0={back + L.fire.depth} z1={back + L.fire.depth + 6} m={flame} />
          <B x0={L.fire.x0 - 1.5} x1={L.fire.x1 + 1.5} y0={L.fire.y0 - 1.5} y1={L.fire.y1 + 1.5} z0={front - 0.1} z1={front + 0.3} m={m.accent} />
        </group>
      )}
    </group>
  );
}

/** A staircase from treads, risers, strings and a banister with spindles. */
function Staircase({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const L = stairLayout(p);
  const open = !!p.params.openRisers;
  const nose = 2;
  const t = 3.5; // tread thickness
  const side = p.params.banister ?? "right";
  const parts: React.ReactNode[] = [];
  const cupboard = p.params.understairs === "cupboard";
  L.treads.forEach((tr, i) => {
    parts.push(<B key={`t${i}`} x0={tr.x0} x1={tr.x1} y0={tr.top - t} y1={tr.top} z0={tr.z0} z1={tr.z1} m={m.wood} />);
    if (!open || (cupboard && L.flights[0]?.treads.includes(tr))) {
      // closed risers fill the space under each tread down to the floor
      parts.push(<B key={`r${i}`} x0={tr.x0 + 0.1} x1={tr.x1 - 0.1} y0={0} y1={tr.top - t} z0={tr.z0 + 0.1} z1={tr.z1 - 0.1} m={m.white} />);
    }
  });
  if (open) {
    // two stringers under each flight
    L.flights.forEach((f, fi) => {
      for (const [a, b] of [f.left, f.right]) {
        const along = f.dir.x !== 0;
        const len = along ? Math.abs(b.x - a.x) : Math.abs(b.z - a.z);
        const rise = f.y1 - f.y0 + L.riseCm;
        const ang = Math.atan2(rise, len);
        const cx = (a.x + b.x) / 2;
        const cz = (a.z + b.z) / 2;
        const inX = along ? 0 : Math.sign(-a.x || 1) * 3;
        const inZ = along ? Math.sign(-a.z || 1) * 3 : 0;
        parts.push(
          <mesh key={`s${fi}${a.x}${a.z}`} position={[cx + inX, (f.y0 + f.y1) / 2 - 8, cz + inZ]} rotation={along ? [0, 0, f.dir.x > 0 ? ang : -ang] : [f.dir.z < 0 ? ang : -ang, 0, 0]} material={m.accent} castShadow>
            <boxGeometry args={along ? [Math.hypot(len, rise), 22, 4] : [4, 22, Math.hypot(len, rise)]} />
          </mesh>,
        );
      }
    });
  }
  // banisters: a handrail 90 cm above the pitch line, on spindles from each tread
  L.flights.forEach((f, fi) => {
    const sides = side === "both" ? [f.left, f.right] : side === "left" ? [f.left] : side === "right" ? [f.right] : [];
    for (const edge of sides) {
      const [a, b] = edge;
      const toward = { x: f.treads[0] ? ((f.treads[0].x0 + f.treads[0].x1) / 2 - a.x) : 0, z: f.treads[0] ? ((f.treads[0].z0 + f.treads[0].z1) / 2 - a.z) : 0 };
      const off = (v: number) => (Math.abs(v) < 1 ? 0 : Math.sign(v) * 3);
      const ox = f.dir.x === 0 ? off(toward.x) : 0;
      const oz = f.dir.z === 0 ? off(toward.z) : 0;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const y0 = f.y0 + 90;
      const y1 = f.y1 + 90;
      const mid = { x: (a.x + b.x) / 2 + ox, z: (a.z + b.z) / 2 + oz };
      const ang = Math.atan2(y1 - y0, len);
      parts.push(
        <mesh key={`rail${fi}${a.x}${a.z}`} position={[mid.x, (y0 + y1) / 2, mid.z]} rotation={f.dir.x !== 0 ? [0, 0, f.dir.x > 0 ? ang : -ang] : [f.dir.z < 0 ? ang : -ang, 0, 0]} material={m.accent} castShadow>
          <boxGeometry args={f.dir.x !== 0 ? [Math.hypot(len, y1 - y0), 5, 6] : [6, 5, Math.hypot(len, y1 - y0)]} />
        </mesh>,
      );
      f.treads.forEach((tr, i) => {
        const c = f.dir.x !== 0 ? { x: (tr.x0 + tr.x1) / 2, z: a.z + oz } : { x: a.x + ox, z: (tr.z0 + tr.z1) / 2 };
        const frac = f.treads.length > 1 ? i / (f.treads.length - 1) : 0;
        const top = y0 + (y1 - y0) * frac;
        parts.push(<B key={`sp${fi}${i}${a.x}${a.z}`} x0={c.x - 1.6} x1={c.x + 1.6} y0={tr.top} y1={top} z0={c.z - 1.6} z1={c.z + 1.6} m={m.accent} />);
      });
      // newel posts at both ends
      for (const [q, yb, yt] of [[a, f.y0 - L.riseCm, y0 + 8], [b, f.y1, y1 + 8]] as const) {
        parts.push(<B key={`n${fi}${q.x}${q.z}`} x0={q.x + ox - 4.5} x1={q.x + ox + 4.5} y0={Math.max(0, yb)} y1={yt} z0={q.z + oz - 4.5} z1={q.z + oz + 4.5} m={m.accent} />);
      }
    }
  });
  // under-stairs cupboard door on the open side of the first flight
  const door = cupboard ? cupboardDoor(p) : null;
  if (door) {
    const n = { x: Math.sin(door.rotY), z: Math.cos(door.rotY) }; // the door's local +Z in plan
    // push the door just proud of the side face, away from the stair's centre line
    const out = Math.sign(n.x * door.x + n.z * door.z) || 1;
    parts.push(
      <group key="cupboard" position={[door.x + n.x * out * 0.8, 0, door.z + n.z * out * 0.8]} rotation={[0, door.rotY, 0]}>
        <mesh material={m.white} position={[0, door.height / 2 + 0.5, 0]} castShadow>
          <boxGeometry args={[door.width - 4, door.height - 1, 1.6]} />
        </mesh>
        {/* two recessed panel lines so the door reads against the white side */}
        {[0.28, 0.72].map((fy) => (
          <mesh key={fy} material={m.wood} position={[0, door.height * fy, out * 0.9]}>
            <boxGeometry args={[door.width - 18, door.height * 0.36, 0.3]} />
          </mesh>
        ))}
        {/* frame and a small knob */}
        <mesh material={m.wood} position={[0, door.height + 1, 0]}><boxGeometry args={[door.width + 2, 3, 2]} /></mesh>
        <mesh material={m.wood} position={[-door.width / 2, door.height / 2 + 1, 0]}><boxGeometry args={[3, door.height + 2, 2]} /></mesh>
        <mesh material={m.wood} position={[door.width / 2, door.height / 2 + 1, 0]}><boxGeometry args={[3, door.height + 2, 2]} /></mesh>
        <mesh material={m.metal} position={[door.width / 2 - 9, Math.min(95, door.height * 0.55), out * 1.8]}><sphereGeometry args={[1.8, 12, 8]} /></mesh>
      </group>,
    );
  }
  return <group>{parts}</group>;
}
