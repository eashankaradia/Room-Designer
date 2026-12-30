"use client";

import { AreaModel } from "../garden/AreaModel";
import { buildBoundary } from "../garden/buildBoundary";
import { buildItem } from "../garden/buildItem";
import { gardenItemOf, hangsOnFence } from "@/lib/garden/items";
import { growthFactor, seasonFor } from "@/lib/garden/seasons";
import { KitModel } from "../garden/KitModel";
import { OutdoorLamp } from "../garden/OutdoorLamp";
import { PersonBody } from "../people/Person";

import * as React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { DoorHandle, DoorStyle, FurniturePlacement, PartId, SurfaceFinishId } from "@/lib/types";
import { HEADBOARD_OAK, LINEN_WHITE } from "@/lib/furniture/parts";
import { bedFrame, linenLook } from "@/lib/furniture/bedding";
import { BedLinen, useCloth } from "./bedding/BedLinen";
import { mulberry32 } from "@/lib/materials/patterns";
import { KITCHEN_DOOR_T, unitLayout, type UnitCell } from "@/lib/furniture/units";
import { MediaWall } from "./MediaWallModel";
import { UnitBody } from "./UnitBody";
import { StyledFront, frontStyle } from "./StyledFront";
import { TV_PANEL_CM, armLines, tvOnArm, tvPose } from "@/lib/furniture/tvArm";
import { cupboardDoor, stairLayout } from "@/lib/furniture/stairs";
import { archOutline, mirrorShape, type MirrorShape } from "@/lib/furniture/mirrorShape";
import { MirrorGlass } from "./MirrorGlass";
import { RugModel } from "./RugModel";
import { PlantModel } from "./PlantModel";
import { useFoldPlanes } from "./foldWalls";
import { foldGeometry, foldPoint } from "@/lib/furniture/plantFold";
import { WallArt } from "./WallArt";
import { Bulb, StyledBulbs, useGlow } from "./Bulb";
import { CASE_CM, TABLE_TOP_CM, dressingMirror, dressingTop, hasMirrorLights, tableDef } from "@/lib/furniture/dressingTable";
import { DressingMirrorLights, PictureLight, StyledLamp } from "./StyledLamp";
import { DecorModel } from "./DecorModel";
import { LaptopModel, MonitorModel } from "./ComputerModel";
import { Powered, useGlowBoost, usePieceOn, useShutIn } from "./Powered";
import { BathroomModel } from "./BathroomModel";
import { StairRail } from "./StairRail";
import { TvPanelModel } from "./TvPanelModel";
import { WardrobeModel } from "./WardrobeModel";
import { ShelvingModel } from "./ShelvingModel";
import { SeatingModel } from "./seating/SeatingModel";
import { CabinetModel } from "./CabinetModel";
import { Stuffed } from "./cushion";
import { SofaModel, ScatterCushion } from "./SofaModel";
import { BarStool, Bench, DiningChair, Footstool, OfficeChair } from "./SeatModels";
import { B, Buttons, Legs, Slab, TableBase } from "./primitives";
import { DressingTableBody, MirrorFoot, MirrorWings } from "./dressing/DressingTableModel";
import { DressingModel } from "./dressing/DressingModel";
import { OUTDOOR_LAMPS } from "@/lib/garden/lamps";
import { CurtainRail } from "../CurtainRail";
import { GarageModel } from "./garage/GarageModel";
import { KitchenModel, WorktopModel } from "./kitchen/KitchenModel";
import { CarModel } from "../car/CarModel";
import { HouseholdModel } from "./household/HouseholdModel";
import { programmeTexture, showProgramme } from "./programme";
import { inView } from "./screens";
import { useGlide } from "../motion";
import { kitchenDesign } from "@/lib/furniture/kitchenware";
import { showsLikely } from "@/lib/materials/likely";
import { naturalMaterial, surfaceMaterial } from "../surfaceMaterials";
import { SceneRoomContext, useHouseRoom } from "../houseContext";
import { drapeAt, drapeRows, drapedByPiece, touching, type DrapedBox, type Hang } from "@/lib/drape";
import { useUIStore } from "@/lib/store/uiStore";
import { CANDELA_TO_SCENE, TV_NITS, TV_PEAK_NITS, tvScreenIntensity, lightOf } from "@/lib/lighting";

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
  /** A throw nobody has chosen a colour for. */
  throwCloth: THREE.MeshStandardMaterial;
  /** The second colour as cloth. */
  accentCloth: THREE.MeshStandardMaterial;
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

/** Parts that are cloth rather than board. */
const clothPart = (id: string, category: FurniturePlacement["category"]) => ["cushions", "scatter", "throw"].includes(id) || (id === "back" && ["diningChair", "barStool", "officeChair"].includes(category));

function useMats(p: FurniturePlacement, photo?: THREE.Texture | null): Mats {
  const mainId = p.finish?.main;
  const accentId = p.finish?.accent;
  const mainPolish = p.finish?.mainPolish;
  const accentPolish = p.finish?.accentPolish;
  const own = p.params.parts;
  const { category } = p;
  // with no finish chosen, seats and storage look like what they are most likely made of
  const likely = showsLikely(p.category) || p.params.decor === "throw";
  const parts = React.useMemo(() => {
    const out: Partial<Record<PartId, THREE.MeshStandardMaterial>> = {};
    for (const [id, look] of Object.entries(own ?? {})) {
      const plain = { roughness: id === "handles" ? 0.35 : clothPart(id, category) ? 0.95 : 0.7, metalness: id === "handles" ? 0.8 : 0 };
      const made = likely && !look.finish ? naturalMaterial(look.color, plain, id === "throw" ? "wool" : undefined, look.polish) : surfaceMaterial(look.color, look.finish, plain, look.polish);
      if (id === "throw") made.side = THREE.DoubleSide;
      out[id as PartId] = made;
    }
    return out;
  }, [own, likely, category]);
  React.useEffect(() => () => Object.values(parts).forEach((x) => x.dispose()), [parts]);
  const mats = React.useMemo<Omit<Mats, "part">>(() => {
    const main = new THREE.Color(p.color);
    const make = (color: string, id: SurfaceFinishId | undefined, look: { roughness: number; metalness?: number }, polish = mainPolish) =>
      likely && !id ? naturalMaterial(color, look, undefined, polish) : surfaceMaterial(color, id, look, polish);
    const throwCloth = naturalMaterial(LINEN_WHITE, { roughness: 0.95 }, "wool");
    throwCloth.side = THREE.DoubleSide;
    const fabric = photo
      ? new THREE.MeshStandardMaterial({ map: photo, roughness: 0.95 })
      : make(p.color, mainId, { roughness: 0.95 });
    const softColor = "#" + main.clone().offsetHSL(0, -0.03, 0.05).getHexString();
    const darker = "#" + main.clone().offsetHSL(0, 0, -0.08).getHexString();
    const accentPlain = { roughness: 0.45, metalness: isDark(p.accentColor) ? 0.3 : 0.05 };
    return {
      main: make(p.color, mainId, { roughness: 0.6 }),
      accent: make(p.accentColor, accentId, accentPlain, accentPolish),
      fabric,
      soft: photo ? fabric : make(softColor, mainId, { roughness: 0.95 }),
      accentFabric: make(darker, mainId, { roughness: 0.95 }),
      throwCloth,
      accentCloth: make(p.accentColor, accentId, { roughness: 0.95 }, accentPolish),
      wood: make(p.color, mainId, { roughness: 0.55 }),
      metal: make(p.accentColor, accentId, { roughness: 0.35, metalness: 0.8 }, accentPolish),
      white: new THREE.MeshStandardMaterial({ color: "#f3f0ea", roughness: 0.85 }),
      glow: shadeMaterial(p.color, mainId, { emissive: new THREE.Color("#ffd9a0"), emissiveIntensity: 0, side: THREE.DoubleSide }),
      bulb: new THREE.MeshStandardMaterial({ color: "#fffaf0", roughness: 0.3, emissive: new THREE.Color("#ffe2b8"), emissiveIntensity: 0, userData: { bulb: true } }),
      mirror: new THREE.MeshStandardMaterial({ color: "#dfe5e6", roughness: 0.03, metalness: 1 }),
      soil: new THREE.MeshStandardMaterial({ color: "#3b2f26", roughness: 1 }),
      leaf: new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.75, flatShading: true }),
    };
  }, [p.color, p.accentColor, photo, mainId, accentId, mainPolish, accentPolish, likely]);
  React.useEffect(() => () => new Set(Object.values(mats)).forEach((m) => m.dispose()), [mats]);
  // handles are drawn in `metal` by every model, so theirs is swapped here
  return React.useMemo(() => ({ ...mats, metal: parts.handles ?? mats.metal, part: (id, fallback) => parts[id] ?? fallback }), [mats, parts]);
}

/** A lamp shade: plain, or in the weave of the chosen finish, and lit from inside by its bulb. */
function shadeMaterial(color: string, id: SurfaceFinishId | undefined, glow: THREE.MeshStandardMaterialParameters) {
  const m = surfaceMaterial(color, id, { roughness: 0.9 });
  m.setValues(glow);
  m.userData.shade = true;
  return m;
}

function isDark(hex: string) {
  const c = new THREE.Color(hex);
  return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 < 0.3;
}

/* ---------------------------------- Seating --------------------------------- */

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
        <TableBase kind={base} w={w} d={d} fit={f} h={h - top} m={m.accent} />
      )}
    </group>
  );
}

/* --------------------------------- Storage ---------------------------------- */

/** Handle and face of one front of a TV unit, sideboard, bedside table or chest, with its back at z = 0. */
function UnitFront({ c, m, style, handle }: { c: UnitCell; m: Mats; style?: DoorStyle; handle?: DoorHandle }) {
  return <StyledFront c={c} gap={0.2} style={frontStyle(style, c)} handle={handle ?? "bar"} at={c.handleAt} m={m} />;
}

function Cabinet({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const style = p.params.legs ?? "plinth";
  const lay = unitLayout(p);
  const legH = lay.y0;
  const fm = { ...m, main: m.part("fronts", m.main) };
  const topStyle = p.params.topStyle ?? "flush";
  // how far the top reaches past the sides
  const out = topStyle === "overhang" ? 1.5 : 0.05;
  return (
    <group>
      {style === "plinth" && legH > 0 && <B x0={-w / 2 + 3} x1={w / 2 - 3} y0={0} y1={legH} z0={-d / 2 + 3} z1={d / 2 - 4} m={m.part("legs", m.accent)} />}
      {style !== "plinth" && <Legs w={w} d={d} h={legH} style={style} m={m.part("legs", style === "metal" ? m.metal : m.accent)} inset={5} size={4.5} />}
      <UnitBody p={p} lay={lay} m={m} front={(c) => <UnitFront c={c} m={fm} style={p.params.doorStyle} handle={p.params.handle} />} />
      {(topStyle !== "flush" || p.params.parts?.top) && <B x0={-w / 2 - out} x1={w / 2 + out} y0={lay.y1 - 1} y1={p.heightCm + 0.05} z0={-d / 2 - 0.05} z1={d / 2 + (out > 1 ? out + 1.6 : out)} m={m.part("top", m.main)} r={0.4} />}
    </group>
  );
}

/* ----------------------------------- Bed ------------------------------------ */

function Bed({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const { style, base, legH, frameTop, head, mw, md, mz0, mTop } = bedFrame(p);
  const posts = style === "fourPoster";
  // the headboard's height: a four-poster's posts are the full height, its headboard lower
  const headTop = posts ? Math.min(h, mTop + 60) : h;
  const postR = 3;
  // wooden headboards and posts are oak until given their own look, so the accent stays the bedding
  const oak = React.useMemo(() => new THREE.MeshStandardMaterial({ color: HEADBOARD_OAK, roughness: 0.55 }), []);
  React.useEffect(() => () => oak.dispose(), [oak]);
  const wood = m.part("headboard", oak);
  const padded = m.part("headboard", m.fabric);
  const sheet = useCloth(linenLook(p, "sheet"), 0.6);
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
      <Stuffed x0={-mw / 2} x1={mw / 2} y0={frameTop} y1={mTop} z0={mz0} z1={mz0 + md} m={sheet} crown={0.08} />
      <BedLinen p={p} />
    </group>
  );
}

/* ---------------------------------- Soft ----------------------------------- */

/** How much of the width each curtain of a pair covers. */
const DRAWN = { open: 0.28, half: 0.38, closed: 0.5 };

function Curtains({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const panelW = w * useGlide(DRAWN[p.params.drawn ?? "open"], { seconds: 1.6, whole: DRAWN.closed - DRAWN.open });
  // thin fabric lets the view and the light through
  const net = React.useMemo(() => new THREE.MeshStandardMaterial({ color: p.color, roughness: 1, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }), [p.color]);
  React.useEffect(() => () => net.dispose(), [net]);
  const fabric = p.params.sheer ? net : m.fabric;
  // the same folds however far they are drawn
  const folds = Math.max(3, Math.round((w * DRAWN.closed) / 9));
  const r = Math.min(d * 0.35, panelW / folds / 1.6);
  const z = -d / 2 + 4 + r;
  const room = React.useContext(SceneRoomContext);
  // as text, so moving something elsewhere in the room doesn't make the fabric again
  const boxes = JSON.stringify(room ? drapedByPiece(room, p) : []);
  // over a radiator or anything else in the way, all the folds of a curtain are one shape that bends over it
  const draped = React.useMemo(() => {
    const hang: Hang = { z: 4 + r, foldCm: r * 1.75, top: h - 4, bottom: 0 };
    const over = touching(JSON.parse(boxes) as DrapedBox[], hang);
    if (!over.length) return null;
    const rows = drapeRows(over, hang);
    return [-1, 1].map((side) => {
      const mid = side * (w / 2 - panelW / 2);
      const parts = Array.from({ length: folds }, (_, i) => {
        const g = new THREE.CylinderGeometry(r, r * 1.15, h - 4, 10, rows.length - 1, true);
        const x = mid - panelW / 2 + (i + 0.5) * (panelW / folds);
        const pos = g.attributes.position;
        const perRow = pos.count / rows.length;
        for (let j = 0; j < pos.count; j++) {
          const y = rows[Math.floor(j / perRow)];
          const wide = (r * (1 + 0.15 * (1 - y / (h - 4)))) / Math.hypot(pos.getX(j), pos.getZ(j));
          const px = x + pos.getX(j) * wide;
          const lie = drapeAt(over, hang, px, y);
          pos.setXYZ(j, px, y, z + (pos.getZ(j) * wide + (i % 2) * r * 0.6) * lie.folds + lie.out);
          g.attributes.uv.setY(j, y / (h - 4));
        }
        return g;
      });
      const all = mergeGeometries(parts);
      parts.forEach((g) => g.dispose());
      all.computeVertexNormals();
      return all;
    });
  }, [boxes, w, h, r, z, panelW, folds]);
  React.useEffect(() => () => draped?.forEach((g) => g.dispose()), [draped]);
  return (
    <group>
      <CurtainRail
        hanging={p.params.curtainRail ?? "pole"}
        x0={-w / 2}
        x1={w / 2}
        min={-w / 2}
        max={w / 2}
        y={h - 2}
        z={z}
        wallZ={-d / 2}
        panels={[-w / 2, w / 2 - panelW]}
        panelW={panelW}
        folds={folds}
        material={p.params.curtainRail === "track" ? m.accent : m.metal}
      />
      {draped?.map((g, i) => <mesh key={i} geometry={g} material={fabric} castShadow={!p.params.sheer} receiveShadow />)}
      {!draped && [-1, 1].map((side) => (
        <group key={side} position={[side * (w / 2 - panelW / 2), 0, z]}>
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

  if (OUTDOOR_LAMPS.has(kind)) return <OutdoorLamp p={p} light={(at) => <Bulb p={p} source={{ kind: "point", at, dir: DOWN, share: 1 }} />} />;
  if (p.params.lampStyle || kind === "picture") return <StyledLamp p={p} m={m} ceilingCm={ceilingCm} />;
  if (kind === "spot") {
    const r = Math.min(w, d) / 2;
    return (
      <group>
        <mesh position={[0, h - 0.4, 0]} material={m.accent}>
          <cylinderGeometry args={[r, r, 0.8, 32]} />
        </mesh>
        <mesh position={[0, h / 2, 0]} material={m.metal}>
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
        {kind === "pendant" ? <StyledBulbs p={p} /> : <Bulb p={p} source={{ kind: "point", at: bulbAt(shadeH * 0.35), dir: DOWN, share: 1 }} />}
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
        <mesh scale={[w / 2, 1, h / 2]} material={m.main} castShadow receiveShadow>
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

/** Its brightness follows the picture, so it isn't eased from hour to hour with the other lights. */
const NO_EASE = { noEase: true };
/** A TV's screen, showing a programme when it is on. One material, on or off: switching it builds nothing. While the day plays its light flickers with the picture. */
function useTvScreen(light: React.RefObject<THREE.RectAreaLight | null>, on: boolean, rest: number, live: boolean, realistic: boolean) {
  const screen = React.useMemo(() => new THREE.MeshStandardMaterial({ color: "#07080a", emissive: new THREE.Color("#ffffff"), emissiveMap: programmeTexture(), emissiveIntensity: 0, roughness: 0.2, metalness: 0.2, userData: { nits: TV_PEAK_NITS } }), []);
  React.useEffect(() => () => screen.dispose(), [screen]);
  React.useLayoutEffect(() => {
    screen.emissiveIntensity = on ? tvScreenIntensity(realistic) : 0;
  }, [screen, on, realistic]);
  // steady again once the day has stopped playing
  React.useLayoutEffect(() => {
    if (!live && light.current) light.current.intensity = rest;
  }, [light, live, rest]);
  useFrame(() => {
    if (!live) return;
    const glow = on ? showProgramme() : 0;
    if (light.current) light.current.intensity = rest ? TV_NITS * CANDELA_TO_SCENE * (0.55 + 0.9 * glow) : 0;
  });
  return screen;
}

/** A pull-out bracket: a plate on the wall, two folding arms, and the rails on the back of the TV. */
function TvArms({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const pose = tvPose(p);
  const y = p.heightCm / 2;
  const back = -p.depthCm / 2;
  const plate = Math.min(11, p.heightCm * 0.2);
  const rail = Math.min(21, p.heightCm * 0.32);
  const reach = Math.min(20, p.widthCm * 0.2);
  return (
    <group>
      <B x0={-12} x1={12} y0={y - plate} y1={y + plate} z0={back} z1={back + 1.2} m={m.metal} />
      {armLines(p, pose).map((pts, i) => (
        <group key={i}>
          {pts.slice(1).map((b, j) => {
            const a = pts[j];
            const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
            return (
              // the outer half sits just above the inner one, so they fold past each other
              <mesh key={j} position={[(a[0] + b[0]) / 2, y + (i ? 5 : -5) + (j ? 1.6 : -1.6), (a[1] + b[1]) / 2]} rotation={[0, -Math.atan2(b[1] - a[1], b[0] - a[0]), 0]} material={m.metal} castShadow receiveShadow>
                <boxGeometry args={[len + 2, 3, 1.8]} />
              </mesh>
            );
          })}
          {pts.map(([x, z], j) => (
            <mesh key={`p${j}`} position={[x, y + (i ? 5 : -5), z]} material={m.metal} castShadow>
              <cylinderGeometry args={[1.4, 1.4, 7.4, 12]} />
            </mesh>
          ))}
        </group>
      ))}
      <group position={[0, 0, pose?.backZ ?? p.depthCm / 2 - TV_PANEL_CM]} rotation={[0, -THREE.MathUtils.degToRad(pose?.turnDeg ?? 0), 0]}>
        <B x0={-reach} x1={reach} y0={y - 4} y1={y + 4} z0={-1} z1={0} m={m.metal} />
        {[-1, 1].map((s) => (
          <B key={s} x0={s * reach - 1.5} x1={s * reach + 1.5} y0={y - rail} y1={y + rail} z0={-1.5} z1={0} m={m.metal} />
        ))}
      </group>
    </group>
  );
}

function Television({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const stand = (p.params.tvMount ?? "stand") === "stand";
  const on = !!p.params.tvOn;
  const house = useHouseRoom();
  const realistic = useUIStore((s) => s.settings.realisticLighting);
  const live = useUIStore((s) => s.live);
  const light = React.useRef<THREE.RectAreaLight>(null);
  const shut = useShutIn(p);
  const rest = on && !shut && !house?.away ? TV_NITS * CANDELA_TO_SCENE : 0;
  const screen = useTvScreen(light, on, rest, live, realistic);
  const arm = tvOnArm(p);
  const pose = tvPose(p);
  const panelT = Math.min(TV_PANEL_CM, d);
  const panelY0 = stand ? Math.min(7, h * 0.15) : 0;
  const bezel = 1;
  // pulled out on its bracket, the screen is drawn round the middle of its back
  const zBack = pose ? 0 : stand ? -panelT / 2 : d / 2 - panelT;
  return (
    <group>
      <group position={[0, 0, pose?.backZ ?? 0]} rotation={[0, -THREE.MathUtils.degToRad(pose?.turnDeg ?? 0), 0]}>
      {/* panel and screen */}
      <B x0={-w / 2} x1={w / 2} y0={panelY0} y1={h} z0={zBack} z1={zBack + panelT} m={m.accent} r={0.6} />
      <mesh position={[0, (panelY0 + h) / 2, zBack + panelT + 0.05]} material={screen} onBeforeRender={inView("tv", on && !house)}>
        <planeGeometry args={[w - 2 * bezel, h - panelY0 - 2 * bezel]} />
      </mesh>
      {/* a lit screen is a soft panel of light facing the room (area lights face -Z, so turn it round) */}
      {(live ? !house || house.lit : on || !house) && <rectAreaLight ref={light} userData={NO_EASE} position={[0, (panelY0 + h) / 2, zBack + panelT + 1]} rotation={[0, Math.PI, 0]} width={(w - 2) / 100} height={(h - panelY0 - 2) / 100} intensity={rest} color="#dfe8ff" />}
      </group>
      {arm ? (
        <TvArms p={p} m={m} />
      ) : stand ? (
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
  const planes = useFoldPlanes();
  const blobs = React.useMemo(() => {
    const rand = mulberry32(Math.round(w * 13 + h * 7));
    return Array.from({ length: 14 }, () => {
      const a = rand() * Math.PI * 2;
      const rr = rand() * w * 0.3;
      const y = potH + 8 + rand() * (h - potH - 14);
      const s = 7 + rand() * Math.min(14, w * 0.18);
      const at = new THREE.Vector3(Math.cos(a) * rr, Math.min(y, h - s * 0.6), Math.sin(a) * rr);
      if (planes.length) foldPoint(at, planes, { x: 0, z: 0, heightCm: h - s * 0.6 }, s + 0.5);
      return { x: at.x, y: at.y, z: at.z, s };
    });
  }, [w, h, potH, planes]);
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
        <mesh key={i} position={[b.x, b.y, b.z]} material={m.leaf} castShadow>
          <icosahedronGeometry args={[b.s, 0]} />
        </mesh>
      ))}
    </group>
  );
}

/** A garden piece. Shrubs and flowers against a wall or fence fold back from it. */
function GardenPiece({ p }: { p: FurniturePlacement }) {
  const planes = useFoldPlanes();
  const room = React.useContext(SceneRoomContext);
  const view = room?.plantView;
  const plant = !!gardenItemOf(p)?.heading;
  const season = plant ? seasonFor(view, room?.lighting.sunTime?.season) : undefined;
  // seen as it will be: the model itself grows, whatever its size is set to
  const k = plant && view?.growth ? growthFactor(p, view.growth) : 1;
  const wall = hangsOnFence(p);
  const model = (
    <KitModel
      // planted many at once, those that look alike share one model
      shared={p.params.seed !== undefined && !planes.length}
      id={JSON.stringify([p.params.garden, p.params.seed, p.widthCm, p.depthCm, p.heightCm, p.color, p.accentColor, p.params.look, season, planes])}
      build={() => {
        const parts = buildItem(p, season);
        if (planes.length) for (const part of parts) foldGeometry(part.geometry, planes, p.heightCm, !!part.leaves);
        return parts;
      }}
    />
  );
  if (k === 1) return model;
  // what grows on a wall spreads out over it, but stays on it
  return (
    <group scale={[k, k, wall ? 1 : k]}>{model}</group>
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
interface ModelProps {
  p: FurniturePlacement;
  ceilingCm: number;
  photo?: THREE.Texture | null;
}

/** A piece of furniture, with its screen or light on or off if it has one. */
export function FurnitureModel(props: ModelProps) {
  return (
    <Powered p={props.p}>
      <PieceShape {...props} />
    </Powered>
  );
}

function PieceShape({ p, ceilingCm, photo }: ModelProps) {
  const m = useMats(p, p.category === "rug" || p.category === "doormat" ? photo : null);
  if (photo && p.category === "decoration") return <Print p={p} m={m} photo={photo} />;
  switch (p.category) {
    case "person":
      return <PersonBody p={p} />;
    case "sofa":
      return <SofaModel p={p} m={m} />;
    case "armchair":
      return <SofaModel p={p} m={m} />;
    case "diningChair":
      return p.params.seating ? <SeatingModel p={p} m={m} /> : <DiningChair p={p} m={m} />;
    case "coffeeTable":
    case "diningTable":
    case "sideTable":
      return <Table p={p} m={m} />;
    case "tv":
      return <Television p={p} m={m} />;
    case "barStool":
      return p.params.seating ? <SeatingModel p={p} m={m} /> : <BarStool p={p} m={m} />;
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
    case "garageStorage":
      return <GarageModel p={p} m={m} />;
    case "car":
      return <CarModel p={p} />;
    case "household":
      return <HouseholdModel p={p} m={m} />;
    case "bed":
      return <Bed p={p} m={m} />;
    case "rug":
      return <RugModel p={p} m={{ cloth: m.fabric, accentCloth: m.accentCloth }} photo={photo} />;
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
      return <Desk p={p} m={m} />;
    case "dressingTable":
      return p.params.tableDesign ? <DressingTable p={p} m={m} /> : <Desk p={p} m={m} />;
    case "officeChair":
      return <OfficeChair p={p} m={m} />;
    case "footstool":
      return <Footstool p={p} m={m} />;
    case "bench":
      return <Bench p={p} m={m} />;
    case "bin":
      return <Bin p={p} m={m} />;
    case "doormat":
      return <RugModel p={{ ...p, params: { ...p.params, rugPattern: p.params.rugPattern ?? "border" } }} m={{ cloth: m.fabric, accentCloth: m.accentCloth }} photo={photo} />;
    case "cushion":
      return <Cushion p={p} m={m} />;
    case "monitor":
      return <MonitorModel p={p} m={m} />;
    case "laptop":
      return <LaptopModel p={p} m={m} />;
    case "appliance":
      return kitchenDesign(p) ? <KitchenModel p={p} m={m} /> : <Appliance p={p} m={m} />;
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
      return <GardenPiece p={p} />;
    case "gardenArea":
      return <AreaModel p={p} />;
    case "gardenWall":
      return (
        <group position={[-p.widthCm / 2, 0, p.depthCm / 2]}>
          <KitModel id={JSON.stringify([p.params.boundary, p.widthCm, p.depthCm, p.heightCm, p.color, p.params.boundaryFinish, p.params.endHeightCm])} build={() => buildBoundary({ finish: p.params.boundaryFinish, endHeightCm: p.params.endHeightCm, style: p.params.boundary ?? "closeboard", lengthCm: p.widthCm, heightCm: p.heightCm, thicknessCm: p.depthCm, color: p.color })} />
        </group>
      );
    case "worktop":
      return <WorktopModel p={p} m={m} />;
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
      <TableMirror p={p} m={m} />
    </group>
  );
}

/** The mirror standing on a dressing table, with its wings, foot and lights if it has them. */
function TableMirror({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const mirror = dressingMirror(p);
  if (!mirror) return null;
  return (
    <group>
      <group position={[0, mirror.y, mirror.z]}>
        <MirrorBody w={mirror.w} h={mirror.h} d={mirror.d} shape={mirror.shape === "triple" ? "rect" : mirror.shape} m={m} band={mirror.band} />
        {mirror.shape === "triple" && <MirrorWings mirror={mirror} m={m.main} />}
        {mirror.shape === "round" && <MirrorFoot w={mirror.w} m={m.metal} />}
      </group>
      {hasMirrorLights(p) && <DressingMirrorLights p={p} m={m} />}
    </group>
  );
}

/** A dressing table in one of the designs in lib/furniture/dressingTable.ts. */
function DressingTable({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const def = tableDef(p);
  const style = p.params.legs ?? def.legs;
  return (
    <group>
      <DressingTableBody p={p} m={m} fronts={m.part("fronts", m.main)} />
      {def.legs && <Legs w={p.widthCm} d={p.depthCm} h={dressingTop(p) - TABLE_TOP_CM - CASE_CM} style={style === "plinth" || style === "none" ? "block" : style} m={["metal", "hairpin", "sled"].includes(style ?? "") ? m.metal : m.accent} inset={5} size={4.2} />}
      <TableMirror p={p} m={m} />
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
  return <ScatterCushion shape={p.params.cushionShape ?? "square"} w={w} h={h} d={d} m={m.fabric} cord={p.params.piping ? m.accentCloth : undefined} />;
}

/* --------------------------------- Appliances -------------------------------- */

/* ------------------------------ Fitted kitchen ----------------------------- */

const GAP = 0.3;
const DOOR_T = KITCHEN_DOOR_T;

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
  const handle = p.params.handle ?? "bar";
  const style = p.params.doorStyle;
  const fm = { ...m, main: m.part("fronts", m.main) };
  const glass = React.useMemo(() => new THREE.MeshStandardMaterial({ color: "#16191c", roughness: 0.08, metalness: 0.4 }), []);
  const steel = React.useMemo(() => new THREE.MeshStandardMaterial({ color: "#a9adb0", roughness: 0.35, metalness: 0.8 }), []);
  const dark = React.useMemo(() => new THREE.MeshStandardMaterial({ color: "#3a3631", roughness: 0.9 }), []);
  React.useEffect(() => () => [glass, steel, dark].forEach((x) => x.dispose()), [glass, steel, dark]);
  const lay = unitLayout(p);
  const front = (c: UnitCell) =>
    c.appliance === "oven" ? (
      <KOven x0={c.x0} x1={c.x1} y0={c.y0} y1={c.y1} z={0} m={m} glass={glass} steel={steel} />
    ) : (style && style !== "flat") || (handle !== "bar" && handle !== "knob" && handle !== "none") ? (
      <StyledFront c={c} gap={GAP} style={frontStyle(style, c)} handle={handle} at={c.handleAt} m={fm} />
    ) : (
      <KFront x0={c.x0} x1={c.x1} y0={c.y0} y1={c.y1} z={0} m={fm} handle={handle} at={c.handleAt === "middle" ? "top" : c.handleAt} />
    );
  return (
    <group>
      {/* plinth, set back from the fronts */}
      {lay.y0 > 0 && <B x0={-p.widthCm / 2} x1={p.widthCm / 2} y0={0} y1={lay.y0} z0={lay.zB} z1={p.depthCm / 2 - KITCHEN_DOOR_T - 5} m={dark} />}
      <UnitBody p={p} lay={lay} m={m} front={front} />
    </group>
  );
}

/** The two lamps under a plain cooker hood. */
function HoodLamps({ w, z }: { w: number; z: number }) {
  const on = usePieceOn();
  const boost = useGlowBoost();
  const lamp = React.useMemo(() => new THREE.MeshStandardMaterial({ color: "#d9d6cf", roughness: 0.3, emissive: "#ffdfae", emissiveIntensity: 0 }), []);
  React.useEffect(() => () => lamp.dispose(), [lamp]);
  React.useLayoutEffect(() => {
    lamp.emissiveIntensity = on ? boost : 0;
  }, [lamp, on, boost]);
  return [-1, 1].map((s) => (
    <mesh key={s} position={[s * w * 0.25, -0.25, z]} material={lamp}>
      <cylinderGeometry args={[2, 2, 0.3, 20]} />
    </mesh>
  ));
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
          <HoodLamps w={w} z={d / 2 - 7} />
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

/** A staircase from treads, risers, strings and its rail. */
function Staircase({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const L = stairLayout(p);
  const open = !!p.params.openRisers;
  const nose = 2;
  const t = 3.5; // tread thickness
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
        // in from the edge, under the treads
        const t0 = f.treads[0];
        const inX = along ? 0 : Math.sign((t0.x0 + t0.x1) / 2 - a.x) * 3;
        const inZ = along ? Math.sign((t0.z0 + t0.z1) / 2 - a.z) * 3 : 0;
        parts.push(
          <mesh key={`s${fi}${a.x}${a.z}`} position={[cx + inX, (f.y0 + f.y1) / 2 - 8, cz + inZ]} rotation={along ? [0, 0, f.dir.x > 0 ? ang : -ang] : [f.dir.z < 0 ? ang : -ang, 0, 0]} material={m.accent} castShadow>
            <boxGeometry args={along ? [Math.hypot(len, rise), 22, 4] : [4, 22, Math.hypot(len, rise)]} />
          </mesh>,
        );
      }
    });
  }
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
  return (
    <group>
      {parts}
      <StairRail p={p} posts={m.accent} />
    </group>
  );
}
