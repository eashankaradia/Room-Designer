"use client";

import * as React from "react";
import * as THREE from "three";
import type {
  AlcoveFeature,
  ArchitecturalFeature,
  BayWindowFeature,
  ChimneyBreastFeature,
  CupboardFeature,
  DoorFeature,
  DoorFittings,
  GlassLines,
  RadiatorFeature,
  Room,
  SocketFeature,
  StructuralFeature,
  WindowFeature,
  WindowOpening,
} from "@/lib/types";
import { decomposeWall, finishParts } from "@/lib/geometry/walls";
import { alcoveOf, BOX_CM, FRAME_CM, SILL_PROUD_CM, SILL_THICK_CM, wallBackAt } from "@/lib/windowAlcove";
import { floorMaterial, floorTexture } from "@/lib/materials/floors";
import { Box, Part, useStandardMaterial } from "../primitives";
import { Balcony } from "./WallRail";
import { GarageDoorMesh } from "./GarageDoor";
import { WindowDressingMesh } from "./WindowDressing";
import { useHouseRoom } from "../houseContext";
import { useDoorMotion } from "./doorMotion";
import { fittingsOnWall } from "./doorFittings";
import { surfaceMaterial, useFloorPicture } from "../surfaceMaterials";
import { architraveSection, DOOR_FRAME, hinge, hingeHeights, insetGlass, kits, LEAF_SASH, leafPanes, leafParts, movingSashes, nosed, plateLever, sash, useParts, windowParts, withGrain, type LeafShape, type MovingSash, type WindowShape } from "./joinery";
import { useFittings, useGlass, useStrips, useTimber } from "./timber";
import { clearOf, facesOutdoors, onWall } from "@/lib/doorFittings";
import { isGarden } from "@/lib/garden/boundaries";
import { linesOf } from "@/lib/glassLines";
import { heftOf } from "@/lib/joineryChoices";
import { WINDOW_OPEN, windowOpenness, windowOpens } from "@/lib/doorSwing";
import { END_STRIP, type RoomMaterials, type WallMaterials } from "../materials";

/**
 * All feature components render in their wall's local frame, in centimetres:
 *  x: along the wall from its left interior corner
 *  y: up from the finished floor
 *  z: into the room; the wall body occupies z in [-thickness, 0]
 */
export interface FeatureProps<F extends ArchitecturalFeature> {
  feature: F;
  room: Room;
  mats: RoomMaterials;
}

export function FeatureMesh(props: FeatureProps<ArchitecturalFeature>) {
  const { feature } = props;
  switch (feature.type) {
    case "door":
      if (feature.garage) return <GarageDoorMesh {...(props as FeatureProps<DoorFeature>)} />;
      return <Door {...(props as FeatureProps<DoorFeature>)} />;
    case "window":
      return (
        <>
          <group name={`pane-${feature.id}`}><Window {...(props as FeatureProps<WindowFeature>)} /></group>
          <WindowDressingMesh feature={feature} room={props.room} />
        </>
      );
    case "bayWindow":
      return (
        <>
          <group name={`pane-${feature.id}`}><BayWindow {...(props as FeatureProps<BayWindowFeature>)} /></group>
          <WindowDressingMesh feature={feature} room={props.room} />
        </>
      );
    case "radiator":
      return (
        <>
          <Radiator {...(props as FeatureProps<RadiatorFeature>)} />
          {feature.cover && <RadiatorCoverMesh feature={feature} />}
        </>
      );
    case "cupboard":
      return <Cupboard {...(props as FeatureProps<CupboardFeature>)} />;
    case "chimneyBreast":
      return <ChimneyBreast {...(props as FeatureProps<ChimneyBreastFeature>)} />;
    case "alcove":
      return <Alcove {...(props as FeatureProps<AlcoveFeature>)} />;
    case "structural":
      return <Structural {...(props as FeatureProps<StructuralFeature>)} />;
    case "socket":
      return <Socket {...(props as FeatureProps<SocketFeature>)} />;
    case "railing":
      // drawn with its wall (RoomScene): it stays when a wall in front of you is cut away
      return null;
    case "balcony":
      return <Balcony feature={feature} t={props.room.wallThicknessCm} />;
  }
}

/* ---------------------------------- Door ---------------------------------- */

function Door({ feature: f, room, mats }: FeatureProps<DoorFeature>) {
  const t = room.wallThicknessCm;
  const leafMat = useTimber(f.color, f.finish, 0.38);
  const metal = useFittings(f.handleFinish, mats.metal);
  const glass = useGlass(f.glass, mats.glass);
  const lead = useStrips(f, mats.slot);
  const lining = 2;
  const arch = 7;
  const x0 = f.offsetCm;
  const x1 = f.offsetCm + f.widthCm;
  const h = f.heightCm;
  const clearW = f.widthCm - 2 * lining;
  const leafH = h - lining - 1; // 1 cm floor gap
  const leafT = 4;
  const angle = THREE.MathUtils.degToRad(Math.min(110, Math.max(0, f.openAngleDeg)));
  // it swings open and shut, and someone in the room may be opening or closing it
  const swung = React.useRef<Array<{ g: THREE.Group; way: number } | null>>([]);
  const beyond = React.useRef<THREE.Mesh>(null);
  useDoorMotion(f, angle / (Math.PI / 2), (open, someone) => {
    for (const l of swung.current) if (l) l.g.rotation.y = (l.way * open * Math.PI) / 2;
    if (beyond.current) beyond.current.visible = someone && open > 0 && f.openAngleDeg <= 0;
  });
  // a door shared with the room next door is drawn by both rooms: in the whole-house
  // view only the side it swings into draws the leaf, so it isn't drawn twice
  const otherDrawsLeaf = !!useHouseRoom() && !!f.sharedId && f.swing === "outward";
  const leaves = otherDrawsLeaf
    ? []
    : f.leaves === 2
      ? [{ hinge: "left" as const, width: clearW / 2 }, { hinge: "right" as const, width: clearW / 2 }]
      : [{ hinge: f.hinge, width: clearW }];

  // things on its outdoor side: seen from a garden, that is the side it shares with it
  const out = isGarden(room) ? 1 : -1;
  const fittings = facesOutdoors(f) ? f.fittings : undefined;
  const mainLeaf = out === 1 ? leaves.length - 1 : 0;
  const hinged = leaves.map((l) => l.hinge).join();
  const inwards = f.swing === "inward";
  const surround = useParts(() => {
    const k = kits("oak", "paint", "metal");
    // threshold through the wall thickness
    k.oak.bar("x", [[-t, -2], [-t, 0.1], [-t + 1.5, 0.6], [-1.5, 0.6], [0, 0.1], [0, -2]], x0, x1);
    // lining in the reveal, and the stop the leaf shuts against
    k.paint.box(x0, x0 + lining, 0, h, -t, 0).box(x1 - lining, x1, 0, h, -t, 0).box(x0, x1, h - lining, h, -t, 0);
    const [s0, s1] = inwards ? [-leafT - 3.6, -leafT - 0.2] : [-t + leafT + 0.2, -t + leafT + 3.6];
    const stop = lining + 1.2;
    k.paint.box(x0 + lining - 0.2, x0 + stop, 0, h - lining, s0, s1).box(x1 - stop, x1 - lining + 0.2, 0, h - lining, s0, s1).box(x0 + lining, x1 - lining, h - stop, h - lining + 0.2, s0, s1);
    // architrave on the room side, mitred at the corners
    k.paint.round(x0 - arch + lining, x1 + arch - lining, 0, h + arch - lining, architraveSection(arch), { foot: true });
    for (const side of hinged ? hinged.split(",") : []) for (const y of hingeHeights(leafH)) hinge(k.metal, side === "left" ? x0 + lining : x1 - lining, 1 + y, inwards ? 0.5 : -t - 0.5);
    return k;
  }, [x0, x1, h, t, inwards, hinged]);

  return (
    <group>
      <Part g={surround.oak} m={mats.oak} cast={false} />
      <Part g={surround.paint} m={mats.skirting} />
      <Part g={surround.metal} m={metal} />
      {/* what's beyond a shut door while someone opens it: a dim hall */}
      <mesh ref={beyond} visible={false} position={[(x0 + x1) / 2, h / 2, -t + 0.1]} raycast={() => null}>
        <planeGeometry args={[clearW, h - lining]} />
        <meshBasicMaterial color="#5d564d" />
      </mesh>
      {leaves.map((leaf, i) => {
        const left = leaf.hinge === "left";
        const pivotX = left ? x0 + lining : x1 - lining;
        const inward = f.swing === "inward";
        const pivotZ = inward ? 0 : -t;
        const dir = left ? 1 : -1;
        // rotate the free edge into (inward) or out of (outward) the room
        const way = (inward ? -1 : 1) * dir;
        const zc = inward ? -leafT / 2 : leafT / 2;
        return (
          <group key={i} ref={(g) => { swung.current[i] = g && { g, way }; }} position={[pivotX, 1, pivotZ]} rotation={[0, way * angle, 0]}>
            <group position={[(dir * leaf.width) / 2, leafH / 2, zc]}>
              <DoorLeaf width={leaf.width - 0.3} height={leafH} depth={leafT} dir={dir} f={f} out={out} fittings={i === mainLeaf ? fittings : fittings?.kickPlate ? KICK_ONLY : undefined} leafMat={leafMat} metal={metal} glass={glass} lead={lead} />
            </group>
          </group>
        );
      })}
      {fittings && out === -1 && <BesideDoor f={f} room={room} metal={metal} />}
    </group>
  );
}

/** The other half of a pair has only the plate along its foot. */
const KICK_ONLY = { kickPlate: true };
const DARK = new THREE.MeshStandardMaterial({ color: "#191b1e", roughness: 0.28 });
const WHITE = new THREE.MeshStandardMaterial({ color: "#f4f3ef", roughness: 0.4 });
const LIT = new THREE.MeshBasicMaterial({ color: "#8fd3ff" });

/** Bell, letter box and number on the wall outside. */
function BesideDoor({ f, room, metal }: { f: DoorFeature; room: Room; metal: THREE.Material }) {
  const { at } = onWall(f, clearOf(room, f));
  const parts = useParts(() => {
    const k = kits("metal", "dark", "white", "lit");
    fittingsOnWall(k, at, f.fittings!, -room.wallThicknessCm);
    return k;
  }, [JSON.stringify([at, f.fittings, room.wallThicknessCm])]);
  return <FittingParts parts={parts} metal={metal} />;
}

function FittingParts({ parts, metal }: { parts: Record<"metal" | "dark" | "white" | "lit", THREE.BufferGeometry | null>; metal: THREE.Material }) {
  return (
    <>
      <Part g={parts.metal} m={metal} />
      <Part g={parts.dark} m={DARK} />
      <Part g={parts.white} m={WHITE} cast={false} />
      <Part g={parts.lit} m={LIT} cast={false} />
    </>
  );
}

/** Upright and level parts, which share a material when painted. */
type Timber = { up: THREE.Material; across: THREE.Material };

/** A door leaf centred on the origin, its free edge the way `dir` points: panels, boards, or framed round a pane of glass, with a handle on both sides. */
function DoorLeaf({ width, height, depth, dir, f, out, fittings, leafMat, metal, glass, lead }: { width: number; height: number; depth: number; dir: 1 | -1; f: DoorFeature; out: 1 | -1; fittings?: DoorFittings; leafMat: Timber; metal: THREE.Material; glass: THREE.Material; lead: THREE.Material }) {
  const { glazing = "none", design = "two", handle = "lever" } = f;
  const shape: LeafShape = { width, height, depth, dir, glazing, design, handle, wood: !!f.finish, lines: linesOf(f), fittings, out };
  const parts = useParts(() => leafParts(shape), [JSON.stringify(shape)]);
  return (
    <>
      <Part g={parts.up} m={leafMat.up} />
      <Part g={parts.across} m={leafMat.across} />
      <FittingParts parts={parts} metal={metal} />
      <Part g={parts.lead} m={lead} cast={false} />
      {/* the panes, facing both ways */}
      {leafPanes(shape).flatMap((g, i) =>
        [0, Math.PI].map((ry) => (
          <mesh key={`${i}/${ry}`} material={glass} position={[(g.x0 + g.x1) / 2, (g.y0 + g.y1) / 2, 0]} rotation={[0, ry, 0]} renderOrder={2}>
            <planeGeometry args={[g.x1 - g.x0, g.y1 - g.y0]} />
          </mesh>
        )),
      )}
    </>
  );
}

/* --------------------------------- Window --------------------------------- */

const FRAME_ROUGHNESS = 0.32;

/** What a window is made of. */
interface WindowMats {
  frame: Timber;
  metal: THREE.Material;
  seal: THREE.Material;
  /** Strips on the glass. */
  lead: THREE.Material;
  glass: THREE.Material;
}

function useWindowMats(f: Pick<WindowFeature, "frameColor" | "finish" | "metal" | "glass" | "lines" | "handleFinish">, mats: RoomMaterials): WindowMats {
  const frame = useTimber(f.frameColor, f.finish, FRAME_ROUGHNESS, f.metal);
  const metal = useFittings(f.handleFinish, mats.metal);
  const glass = useGlass(f.glass, mats.glass);
  const lead = useStrips(f, mats.slot);
  return { frame, metal, seal: mats.slot, lead, glass };
}

/** A window from edge to edge of its opening: frame, sashes, seals, handles and glass. `f`: whose sashes these are, when they can open; `of`: whose choices of frame and glass, when they can't. */
function WindowUnit({ m, wood, opens = "casement", f, of = f, ...size }: { x0: number; x1: number; y0: number; y1: number; z: number; depth: number; m: WindowMats; wood: boolean; columns: number; rows: number; opens?: WindowOpening; f?: WindowFeature | BayWindowFeature; of?: WindowFeature | BayWindowFeature }) {
  const [heft, lines] = [heftOf(of ?? {}), linesOf(of ?? {})];
  const shape: WindowShape = { ...size, opens, wood, heft, lines };
  const sizes = [...Object.values(size), opens, wood, heft, JSON.stringify(lines)];
  const how = f ? windowOpens(f) : null;
  const parts = useParts(() => windowParts(shape, how ? "still" : "all"), [...sizes, how ?? "shut"]);
  const key = sizes.join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { moving, still } = React.useMemo(() => movingSashes(shape), [key]);
  return (
    <group>
      <WindowParts parts={parts} m={m} />
      {how ? (
        <>
          {still.map((g, i) => <Glass key={i} {...g} m={m.glass} />)}
          <Sashes f={f!} shape={shape} sizes={sizes} moving={moving} m={m} />
        </>
      ) : (
        <Glass {...insetGlass(shape)} m={m.glass} />
      )}
    </group>
  );
}

function WindowParts({ parts, m }: { parts: Record<"up" | "across" | "seal" | "lead" | "metal", THREE.BufferGeometry | null>; m: WindowMats }) {
  return (
    <>
      <Part g={parts.up} m={m.frame.up} />
      <Part g={parts.across} m={m.frame.across} />
      <Part g={parts.seal} m={m.seal} cast={false} />
      <Part g={parts.lead} m={m.lead} cast={false} />
      <Part g={parts.metal} m={m.metal} />
    </>
  );
}

/** The sashes that open: out on their hinges, or up. */
function Sashes({ f, shape, sizes, moving, m }: { f: WindowFeature | BayWindowFeature; shape: WindowShape; sizes: Array<string | number | boolean | undefined>; moving: MovingSash[]; m: WindowMats }) {
  const groups = React.useRef<Array<THREE.Group | null>>([]);
  useDoorMotion(f, windowOpenness(f), (open) => {
    moving.forEach((s, i) => {
      const g = groups.current[i];
      if (!g) return;
      if (s.hinge) g.rotation.y = ((s.hinge === "left" ? 1 : -1) * open * WINDOW_OPEN.casement * Math.PI) / 180;
      else g.position.y = open * s.lift;
    });
  });
  return (
    <>
      {moving.map((s, i) => {
        // it turns about its outer edge, so it clears the frame it closes against
        const at: [number, number, number] = s.hinge ? [s.hinge === "left" ? s.x0 : s.x1, 0, s.z] : [0, 0, 0];
        return (
          <group key={i} ref={(g) => { groups.current[i] = g; }} position={at}>
            <group position={[-at[0], 0, -at[2]]}>
              <SashParts shape={shape} sizes={sizes} nth={i} m={m} />
              <Glass {...s.glass} m={m.glass} />
            </group>
          </group>
        );
      })}
    </>
  );
}

function SashParts({ shape, sizes, nth, m }: { shape: WindowShape; sizes: Array<string | number | boolean | undefined>; nth: number; m: WindowMats }) {
  return <WindowParts parts={useParts(() => windowParts(shape, nth), [...sizes, nth])} m={m} />;
}

function Glass({ x0, x1, y0, y1, z, m }: { x0: number; x1: number; y0: number; y1: number; z: number; m: THREE.Material }) {
  return (
    <mesh position={[(x0 + x1) / 2, (y0 + y1) / 2, z]} material={m} renderOrder={2}>
      <planeGeometry args={[Math.max(0.1, x1 - x0), Math.max(0.1, y1 - y0)]} />
    </mesh>
  );
}

/** The board under a window, with its rounded nose. */
function Sill({ x0, x1, y0, y1, z0, z1, m }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; m: THREE.Material }) {
  const parts = useParts(() => {
    const k = kits("sill");
    k.sill.bar("x", nosed(z0, z1, y0, y1), x0, x1);
    return k;
  }, [x0, x1, y0, y1, z0, z1]);
  return <Part g={parts.sill} m={m} />;
}

/** The stone sill outside: it slopes away from the window, with a groove under its edge for the rain to drip from. */
function OuterSill({ x0, x1, y0, y1, z0, z1, m }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; m: THREE.Material }) {
  const parts = useParts(() => {
    const k = kits("sill");
    k.sill.bar("x", [[z1, y0], [z1, y1], [z0 + 0.4, y1 - 0.9], [z0, y1 - 1.3], [z0, y0], [z0 + 1, y0], [z0 + 1.2, y0 + 0.6], [z0 + 1.8, y0 + 0.6], [z0 + 2, y0]], x0, x1);
    return k;
  }, [x0, x1, y0, y1, z0, z1]);
  return <Part g={parts.sill} m={m} />;
}

function Window({ feature: f, room, mats }: FeatureProps<WindowFeature>) {
  const t = room.wallThicknessCm;
  const m = useWindowMats(f, mats);
  const x0 = f.offsetCm;
  const x1 = x0 + f.widthCm;
  const y0 = f.elevationCm;
  const y1 = y0 + f.heightCm;
  if (f.style === "frenchDoors") return <FrenchDoors f={f} t={t} m={m} mats={mats} />;
  if (f.style === "slidingDoors") return <SlidingDoors f={f} t={t} m={m} mats={mats} />;
  if (alcoveOf(f)) return <AlcoveWindow f={f} t={t} m={m} mats={mats} />;
  return (
    <group>
      <WindowUnit x0={x0} x1={x1} y0={y0} y1={y1} z={-t * 0.6} depth={7} m={m} wood={!!f.finish} columns={f.paneColumns} rows={f.paneRows} opens={f.style === "glassWall" ? "fixed" : f.opens} f={f} />
      {/* interior window board */}
      {f.sillDepthCm > 0 && y0 > 3 && (
        <Sill x0={x0 - 4} x1={x1 + 4} y0={y0 - 2.5} y1={y0} z0={-t * 0.6 + 3.5} z1={f.sillDepthCm} m={mats.skirting} />
      )}
      {/* external sill (not under glazing that runs to the floor) */}
      {y0 > 3 && <OuterSill x0={x0 - 3} x1={x1 + 3} y0={y0 - 4} y1={y0 - 0.2} z0={-t - 5} z1={-t * 0.6 - 3.5} m={mats.stone} />}
    </group>
  );
}

/** A window pushed back into an alcove, with a windowsill across it. Deeper than the wall, the alcove is boxed out behind it. */
function AlcoveWindow({ f, t, m, mats }: { f: WindowFeature; t: number; m: WindowMats; mats: RoomMaterials }) {
  const a = alcoveOf(f);
  const back = wallBackAt(f, t);
  const x0 = f.offsetCm;
  const x1 = x0 + f.widthCm;
  const y0 = f.elevationCm;
  const y1 = y0 + f.heightCm;
  // a skim of plaster from the window to the wall's face, over the joint between wall and box
  const skim = 1.2;
  const wall = mats.walls[f.wall];
  const out = mats.exterior;
  const sill = f.sillFinish === "oak" ? mats.oak : f.sillFinish === "stone" ? mats.stone : mats.skirting;
  const sillY = { y0: y0 + SILL_PROUD_CM - SILL_THICK_CM, y1: y0 + SILL_PROUD_CM };
  return (
    <group>
      {back > t && (
        <>
          {/* the sides carry on the wall's finish, wherever it changes on the way up */}
          <WallBox wall={wall} x0={x0 - BOX_CM} x1={x0} y0={y0} y1={y1} z0={-back} z1={-t} faces={(paint) => [paint, out, out, out, out, out]} />
          <WallBox wall={wall} x0={x1} x1={x1 + BOX_CM} y0={y0} y1={y1} z0={-back} z1={-t} faces={(paint) => [out, paint, out, out, out, out]} />
          {[x0, x1 - skim].map((x) => (
            <WallBox key={x} wall={wall} x0={x} x1={x + skim} y0={y0} y1={y1} z0={-back} z1={0} faces={(paint) => [paint, paint, paint, paint, paint, paint]} />
          ))}
          <WallBox wall={wall} x0={x0 - BOX_CM} x1={x1 + BOX_CM} y0={y1} y1={y1 + BOX_CM} z0={-back} z1={-t} faces={(paint) => [out, out, out, paint, out, out]} />
          <WallBox wall={wall} x0={x0} x1={x1} y0={y1 - skim} y1={y1} z0={-back} z1={0} faces={(paint) => [paint, paint, paint, paint, paint, paint]} castShadow={false} />
          <Box uvCm x0={x0 - BOX_CM} x1={x1 + BOX_CM} y0={y0 - BOX_CM} y1={y0} z0={-back} z1={-t} material={out} />
        </>
      )}
      <WindowUnit x0={x0} x1={x1} y0={y0} y1={y1} z={-a - FRAME_CM / 2} depth={FRAME_CM} m={m} wood={!!f.finish} columns={f.paneColumns} rows={f.paneRows} opens={f.opens} f={f} />
      {/* the windowsill: across the alcove, then out over the wall with a little either side */}
      <Box x0={x0} x1={x1} {...sillY} z0={-a} z1={0} material={sill} />
      {f.sillDepthCm > 0 && <Sill x0={x0 - 4} x1={x1 + 4} {...sillY} z0={0} z1={f.sillDepthCm} m={sill} />}
      {y0 > 3 && <OuterSill x0={x0 - 3} x1={x1 + 3} y0={y0 - 4} y1={y0 + 0.2} z0={-back - 5} z1={-a - FRAME_CM} m={mats.stone} />}
    </group>
  );
}

/** Outer frame and threshold of glazed doors, with the hinges of French ones. */
function DoorFrame({ f, t, m, mats }: { f: WindowFeature; t: number; m: WindowMats; mats: RoomMaterials }) {
  const x0 = f.offsetCm;
  const x1 = x0 + f.widthCm;
  const y0 = f.elevationCm;
  const y1 = y0 + f.heightCm;
  const slides = f.style === "slidingDoors";
  const inward = f.swing === "inward";
  const heft = heftOf(f);
  const parts = useParts(() => withGrain(!!f.finish, kits("up", "across", "metal", "strip"), (k) => {
    const z = -t * 0.6;
    const fw = DOOR_FRAME * heft;
    k.up.round(x0, x1, y0, y1, [[0, -5], [0, 4.7], [0.3, 5], [fw - 1, 5], [fw - 0.4, 4.6], [fw, 4], [fw, -4.6], [fw - 0.4, -5]], { foot: true, z, across: k.across });
    // threshold: a sloped metal strip, ribbed or with the tracks the panels run in
    const ribs = slides ? [-2.6, 2.6] : [-1.5, 0, 1.5];
    const top: Array<[number, number]> = ribs.flatMap((r): Array<[number, number]> => [[z + r - 0.35, 1.2], [z + r - 0.25, 1.5], [z + r + 0.25, 1.5], [z + r + 0.35, 1.2]]);
    k.strip.bar("x", ([[-t - 2, 0], [-t - 2, 0.3], [-t - 0.5, 0.9], [z - 5, 1.2], ...top, [z + 5, 1.2], [-1, 0.9], [0, 0.4], [0, 0]] as Array<[number, number]>).map(([a, b]) => [a, y0 + b]), x0, x1);
    if (!slides) for (const x of f.leaves === 1 ? [x0 + fw] : [x0 + fw, x1 - fw]) for (const y of hingeHeights(f.heightCm - fw)) hinge(k.metal, x, y0 + y, z + (inward ? 3 : -3));
  }), [x0, x1, y0, y1, t, slides, inward, f.leaves, !!f.finish, heft]);
  return (
    <group>
      <Part g={parts.up} m={m.frame.up} />
      <Part g={parts.across} m={m.frame.across} />
      <Part g={parts.metal} m={m.metal} />
      <Part g={parts.strip} m={mats.metal} />
    </group>
  );
}

/** One glazed leaf or panel. `latch`: the way its handle points along x, a pull for a panel that slides. */
function GlazedLeaf({ x0, x1, y0, y1, z, depth, wide, m, wood, columns, rows, heft, lines, latch, handleY }: { x0: number; x1: number; y0: number; y1: number; z: number; depth: number; wide: number; m: WindowMats; wood: boolean; columns: number; rows: number; heft: number; lines?: GlassLines; latch?: 1 | -1 | "pull"; handleY: number }) {
  const parts = useParts(() => withGrain(wood, kits("up", "across", "seal", "lead", "metal"), (k) => {
    sash(k, x0, x1, y0, y1, z, depth, { columns: Math.max(1, Math.round(columns)), rows: Math.max(1, Math.round(rows)), heft, lines }, wide);
    const front = z + depth / 2;
    if (latch === "pull") {
      const x = x1 - wide / 2;
      for (const y of [handleY - 14, handleY + 14]) k.metal.rod([x, y, front - 0.1], [x, y, front + 3.4], 0.8);
      k.metal.bent([[x, handleY - 19, front + 3.4], [x, handleY, front + 3.4], [x, handleY + 19, front + 3.4]], 1);
    } else if (latch) {
      const x = latch === -1 ? x1 - wide / 2 : x0 + wide / 2;
      for (const side of [-1, 1] as const) plateLever(k.metal, x, handleY, z + (side * depth) / 2, side, latch);
    }
  }), [x0, x1, y0, y1, z, depth, wide, columns, rows, latch, handleY, wood, heft, JSON.stringify(lines)]);
  return (
    <>
      <Part g={parts.up} m={m.frame.up} />
      <Part g={parts.across} m={m.frame.across} />
      <Part g={parts.seal} m={m.seal} cast={false} />
      <Part g={parts.lead} m={m.lead} cast={false} />
      <Part g={parts.metal} m={m.metal} />
      <Glass x0={x0 + wide} x1={x1 - wide} y0={y0 + wide} y1={y1 - wide} z={z} m={m.glass} />
    </>
  );
}

/** French doors: one or two glazed leaves on hinges at the outer edges. */
function FrenchDoors({ f, t, m, mats }: { f: WindowFeature; t: number; m: WindowMats; mats: RoomMaterials }) {
  const heft = heftOf(f);
  const fw = DOOR_FRAME * heft;
  const n = f.leaves === 1 ? 1 : 2;
  const x0 = f.offsetCm + fw;
  const x1 = f.offsetCm + f.widthCm - fw;
  const leafW = (x1 - x0) / n;
  const y0 = f.elevationCm + 1.5;
  const leafH = f.heightCm - fw - 1.5;
  const inward = f.swing === "inward";
  const angle = THREE.MathUtils.degToRad(Math.min(100, Math.max(0, f.openAngleDeg ?? 0)));
  const swung = React.useRef<Array<{ g: THREE.Group; way: number } | null>>([]);
  useDoorMotion(f, angle / (Math.PI / 2), (open) => {
    for (const l of swung.current) if (l) l.g.rotation.y = (l.way * open * Math.PI) / 2;
  });
  const zc = -t * 0.6;
  return (
    <group>
      <DoorFrame f={f} t={t} m={m} mats={mats} />
      {Array.from({ length: n }, (_, i) => {
        const left = i === 0;
        const dir = left ? 1 : -1;
        const pivotX = left ? x0 : x1;
        const way = (inward ? -1 : 1) * dir;
        return (
          <group key={i} ref={(g) => { swung.current[i] = g && { g, way }; }} position={[pivotX, y0, zc]} rotation={[0, way * angle, 0]}>
            <GlazedLeaf x0={left ? 0.15 : -leafW + 0.15} x1={left ? leafW - 0.15 : -0.15} y0={0.2} y1={leafH - 0.2} z={0} depth={5} heft={heft} lines={linesOf(f)} wide={LEAF_SASH.frenchDoors * heft} m={m} wood={!!f.finish} columns={f.paneColumns} rows={f.paneRows} latch={left ? -1 : 1} handleY={100 - y0} />
          </group>
        );
      })}
    </group>
  );
}

/** Sliding patio doors: panels in two tracks; the first slides behind the next as it opens. */
function SlidingDoors({ f, t, m, mats }: { f: WindowFeature; t: number; m: WindowMats; mats: RoomMaterials }) {
  const heft = heftOf(f);
  const fw = DOOR_FRAME * heft;
  const n = Math.max(2, Math.min(4, Math.round(f.leaves ?? 2)));
  const x0 = f.offsetCm + fw;
  const x1 = f.offsetCm + f.widthCm - fw;
  const lap = 4;
  const panelW = (x1 - x0 + lap * (n - 1)) / n;
  const y0 = f.elevationCm + 1.5;
  const y1 = f.elevationCm + f.heightCm - fw;
  const open = Math.min(100, Math.max(0, f.openAngleDeg ?? 0)) / 100;
  const zc = -t * 0.6;
  const slid = React.useRef<THREE.Group>(null);
  useDoorMotion(f, open, (now) => {
    const by = (now - open) * (panelW - lap);
    if (slid.current) slid.current.position.x = by;
  });
  return (
    <group>
      <DoorFrame f={f} t={t} m={m} mats={mats} />
      {Array.from({ length: n }, (_, i) => {
        const px0 = x0 + i * (panelW - lap) + (i === 0 ? open * (panelW - lap) : 0);
        return (
          <group key={i} ref={i === 0 ? slid : undefined}>
            <GlazedLeaf x0={px0} x1={px0 + panelW} y0={y0} y1={y1} z={zc + (i % 2 === 0 ? 2.6 : -2.6)} depth={4.5} heft={heft} lines={linesOf(f)} wide={LEAF_SASH.slidingDoors * heft} m={m} wood={!!f.finish} columns={f.paneColumns} rows={f.paneRows} latch={i === 0 ? "pull" : undefined} handleY={100} />
          </group>
        );
      })}
    </group>
  );
}

/* ------------------------------- Bay window ------------------------------- */

function BayWindow({ feature: f, room, mats }: FeatureProps<BayWindowFeature>) {
  const t = room.wallThicknessCm;
  const m = useWindowMats(f, mats);
  const tb = Math.max(10, t * 0.75);
  const d = Math.max(1, f.projectionCm);
  const o = f.offsetCm;
  const w = f.widthCm;
  const sill = f.elevationCm;
  const top = f.elevationCm + f.heightCm;
  // Plan polygon in wall-local (x, z): z negative is outside the room.
  const pts: Array<[number, number]> = [
    [o, 0],
    [o + d, -d],
    [o + w - d, -d],
    [o + w, 0],
  ];
  const valid = w - 2 * d >= 10;

  const floorTex = React.useMemo(() => {
    const def = floorMaterial(room.floorMaterial);
    const tex = floorTexture(room.floorMaterial).clone();
    tex.repeat.set(1 / def.tileCm, 1 / def.tileCm);
    tex.rotation = def.rotation ?? 0;
    tex.needsUpdate = true;
    return tex;
  }, [room.floorMaterial]);
  useFloorPicture(room.floorMaterial, floorTex);
  const floorMat = useStandardMaterial({ map: floorTex, roughness: floorMaterial(room.floorMaterial).roughness }, floorTex.uuid);

  // Shapes live in XY. Rotating by -90° about X maps shape (x, y) to wall-local (x, z = -y)
  // with the face pointing up; +90° maps (x, y) to (x, z = y) with the face pointing down.
  const [floorShape, ceilingShape] = React.useMemo(() => {
    const make = (sign: 1 | -1) => {
      const s = new THREE.Shape();
      pts.forEach(([x, z], i) => (i === 0 ? s.moveTo(x, sign * z) : s.lineTo(x, sign * z)));
      s.closePath();
      return s;
    };
    return [make(-1), make(1)];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o, w, d]);

  const outerShape = React.useMemo(() => {
    // Roof footprint, starting just inside the wall body so no face is coplanar
    // with the wall's interior face (which would z-fight).
    const e = tb + 3;
    const back = Math.min(t * 0.5, d);
    const s = new THREE.Shape();
    s.moveTo(o - e, back);
    s.lineTo(o + d - e * 0.41, d + e);
    s.lineTo(o + w - d + e * 0.41, d + e);
    s.lineTo(o + w + e, back);
    s.closePath();
    return s;
  }, [o, w, d, tb, t]);

  if (!valid) return null;

  const panels = pts.slice(0, 3).map((p, i) => ({ a: p, b: pts[i + 1] }));
  return (
    <group>
      {/* bay floor and ceiling */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]} material={floorMat} receiveShadow>
        <shapeGeometry args={[floorShape]} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, top, 0]} material={mats.ceiling}>
        <shapeGeometry args={[ceilingShape]} />
      </mesh>
      {/* roof over the bay */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, top, 0]} material={mats.roof} castShadow>
        <extrudeGeometry args={[outerShape, { depth: 14, bevelEnabled: false }]} />
      </mesh>
      {panels.map(({ a, b }, i) => {
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const len = Math.hypot(dx, dz);
        const rot = Math.atan2(-dz, dx);
        return (
          <group key={i} position={[a[0], 0, a[1]]} rotation={[0, rot, 0]}>
            {/* knee wall below the sill: wall-coloured inside */}
            <WallBox wall={mats.walls[f.wall]} at={f.offsetCm + f.widthCm / 2} x0={0} x1={len} y0={0} y1={sill} z0={-tb} z1={0} faces={(paint) => [mats.exterior, mats.exterior, mats.skirting, mats.exterior, paint, mats.exterior]} />
            <Sill x0={-1} x1={len + 1} y0={sill} y1={sill + 2.5} z0={-tb} z1={4} m={mats.skirting} />
            <WindowUnit x0={0} x1={len} y0={sill + 2.5} y1={top} z={-tb / 2} depth={7} m={m} wood={!!f.finish} columns={len > 110 ? 2 : 1} rows={f.opens === "sash" ? 2 : 1} opens={f.opens} f={i === 1 ? undefined : f} of={f} />
          </group>
        );
      })}
    </group>
  );
}

/* -------------------------------- Radiator -------------------------------- */

function Radiator({ feature: f, mats }: FeatureProps<RadiatorFeature>) {
  const mat = useStandardMaterial({ color: f.color, roughness: 0.35, metalness: 0.15 }, String(f.color));
  const x0 = f.offsetCm;
  const x1 = x0 + f.widthCm;
  const y0 = f.elevationCm;
  const y1 = y0 + f.heightCm;
  const gap = 4; // clearance from the wall
  const z0 = gap;
  const z1 = gap + f.depthCm;
  const pitch = f.style === "column" ? 6.5 : 5;
  const count = Math.max(1, Math.floor(f.widthCm / pitch));
  const step = f.widthCm / count;
  return (
    <group>
      {f.style === "panel" ? (
        <>
          <Box x0={x0} x1={x1} y0={y0} y1={y1} z0={z0} z1={z0 + f.depthCm * 0.35} material={mat} />
          <Box x0={x0} x1={x1} y0={y0} y1={y1} z0={z1 - f.depthCm * 0.35} z1={z1} material={mat} />
          {Array.from({ length: count }, (_, i) => (
            <Box key={i} x0={x0 + i * step + step * 0.3} x1={x0 + i * step + step * 0.7} y0={y0 + 1} y1={y1 - 1} z0={z1} z1={z1 + 0.7} material={mat} />
          ))}
          <Box x0={x0} x1={x1} y0={y1 - 0.8} y1={y1} z0={z0} z1={z1} material={mat} />
        </>
      ) : (
        <>
          {Array.from({ length: count }, (_, i) => (
            <mesh key={i} position={[x0 + (i + 0.5) * step, (y0 + y1) / 2, (z0 + z1) / 2]} material={mat} castShadow receiveShadow>
              <capsuleGeometry args={[Math.min(step * 0.38, f.depthCm / 2.4), f.heightCm - 6, 4, 12]} />
            </mesh>
          ))}
          <Box x0={x0} x1={x1} y0={y0 + 4} y1={y0 + 8} z0={z0 + 1} z1={z1 - 1} material={mat} />
          <Box x0={x0} x1={x1} y0={y1 - 8} y1={y1 - 4} z0={z0 + 1} z1={z1 - 1} material={mat} />
        </>
      )}
      {/* pipes and valves */}
      {[x0 - 3, x1 + 3].map((px, i) =>
        y0 > 2 ? (
          <group key={i}>
            <mesh position={[px, y0 / 2 + 3, z0 + 3]} material={mats.metal}>
              <cylinderGeometry args={[0.75, 0.75, y0 + 6, 10]} />
            </mesh>
            <mesh position={[px, y0 + 4, z0 + 3]} material={mats.whiteSatin}>
              <cylinderGeometry args={[1.6, 1.6, 6, 14]} />
            </mesh>
          </group>
        ) : null,
      )}
    </group>
  );
}

/* -------------------------------- Cupboard -------------------------------- */

function Cupboard({ feature: f, mats }: FeatureProps<CupboardFeature>) {
  const mat = useStandardMaterial({ color: f.color, roughness: 0.5 }, String(f.color));
  const x0 = f.offsetCm;
  const x1 = x0 + f.widthCm;
  const y0 = f.elevationCm;
  const y1 = y0 + f.heightCm;
  const d = f.depthCm;
  const plinth = y0 === 0 ? Math.min(8, f.heightCm * 0.1) : 0;
  const doors = Math.max(1, Math.round(f.doors));
  const gap = 0.3;
  const doorW = (f.widthCm - gap * (doors + 1)) / doors;
  return (
    <group>
      <Box x0={x0} x1={x1} y0={y0 + plinth} y1={y1} z0={0} z1={d - 2} material={mat} />
      {plinth > 0 && <Box x0={x0} x1={x1} y0={y0} y1={y0 + plinth} z0={0} z1={d - 6} material={mats.section} castShadow={false} />}
      {Array.from({ length: doors }, (_, i) => {
        const dx0 = x0 + gap + i * (doorW + gap);
        const handleX = i % 2 === 0 ? dx0 + doorW - 5 : dx0 + 5;
        const midY = Math.min(y1 - 20, y0 + plinth + 100);
        return (
          <group key={i}>
            <Box x0={dx0} x1={dx0 + doorW} y0={y0 + plinth + gap} y1={y1 - gap} z0={d - 2} z1={d} material={mat} />
            <Box x0={handleX - 0.6} x1={handleX + 0.6} y0={midY - 12} y1={midY + 12} z0={d} z1={d + 2.5} material={mats.metal} />
          </group>
        );
      })}
    </group>
  );
}

/* ------------------------ Parts in the wall's finish ----------------------- */

/**
 * A box in its wall's finish, changing to the paint above or beside where the finish stops.
 * `base` is the height of the parent's origin. x is measured along the wall, unless `at` gives
 * the one place on the wall that the whole box takes its finish from.
 */
function WallBox({ wall, base = 0, at, x0, x1, y0, y1, faces, ...box }: { wall: WallMaterials; base?: number; at?: number; x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; faces: (paint: THREE.Material) => THREE.Material[]; castShadow?: boolean }) {
  const [a, b] = wall.span ?? [-Infinity, Infinity];
  const y = wall.split === null ? Infinity : wall.split - base;
  const area = at === undefined ? { x0: a, x1: b, y1: y } : { x0: -Infinity, x1: Infinity, y1: at >= a && at <= b ? y : -Infinity };
  return (
    <>
      {finishParts([{ x0, x1, y0, y1 }], area).map(({ r, covered }, i) => (
        <Box key={i} uvCm {...box} {...r} material={faces(covered ? wall.lower : (wall.upper ?? wall.lower))} />
      ))}
    </>
  );
}

/** The finish's edging carried round the front and sides of something that stands out from the wall. `hole` is a fireplace and its surround, which edging stops either side of. */
function RailRound({ wall, x0, x1, y0, y1, depth, hole }: { wall: WallMaterials; x0: number; x1: number; y0: number; y1: number; depth: number; hole?: { x0: number; x1: number; y1: number } }) {
  const { rail, split } = wall;
  const [a, b] = wall.span ?? [-Infinity, Infinity];
  if (!rail || b <= x0 || a >= x1) return null;
  const onLeft = a <= x0 + 0.5;
  const onRight = b >= x1 - 0.5;
  const top = Math.min(y1, split ?? Infinity);
  const ends = [!onLeft && [a, a + END_STRIP.wide], !onRight && [b - END_STRIP.wide, b]].filter((s): s is number[] => !!s);
  return (
    <>
      {ends.map(([ax, bx]) => {
        const from = hole && bx > hole.x0 && ax < hole.x1 ? Math.max(y0, hole.y1) : y0;
        return top > from && <Box key={ax} x0={ax} x1={bx} y0={from} y1={top} z0={depth} z1={depth + END_STRIP.out} material={rail} castShadow={false} />;
      })}
      {split !== null &&
        split > y0 &&
        split < y1 &&
        wall.railBars.map((bar, i) => {
          const at = { y0: split - bar.below, y1: split + bar.above, material: rail, castShadow: bar.out > 2 };
          const l = onLeft ? x0 - bar.out : a;
          const r = onRight ? x1 + bar.out : b;
          const front = hole && split < hole.y1 ? [[l, Math.min(r, hole.x0)], [Math.max(l, hole.x1), r]] : [[l, r]];
          return (
            <group key={i}>
              {onLeft && <Box {...at} x0={x0 - bar.out} x1={x0} z0={0} z1={depth} />}
              {onRight && <Box {...at} x0={x1} x1={x1 + bar.out} z0={0} z1={depth} />}
              {front.map(([p, q], k) => q > p && <Box key={k} {...at} x0={p} x1={q} z0={depth} z1={depth + bar.out} />)}
            </group>
          );
        })}
    </>
  );
}

/* ----------------------------- Chimney breast ----------------------------- */

function ChimneyBreast({ feature: f, room, mats }: FeatureProps<ChimneyBreastFeature>) {
  const wall = mats.walls[f.wall];
  const w = f.widthCm;
  const d = f.depthCm;
  const x0 = f.offsetCm;
  const y0 = f.elevationCm;
  const fire = f.hasFireplace && f.fireplaceWidthCm < w && f.fireplaceHeightCm < f.heightCm;
  const fx0 = (w - f.fireplaceWidthCm) / 2;
  const fx1 = fx0 + f.fireplaceWidthCm;
  const solids = decomposeWall(0, w, f.heightCm, fire ? [{ x0: fx0, x1: fx1, y0: 0, y1: f.fireplaceHeightCm }] : []);
  const H = room.ceilingHeightCm;
  return (
    <group position={[x0, y0, 0]}>
      {/* a pattern starts at the breast's own edge, except part-width panelling, which is set out along the wall */}
      <group position={[wall.span ? -x0 : 0, 0, 0]}>
        {solids.map((r, i) => (
          <WallBox
            wall={wall}
            base={y0}
            key={i}
            x0={r.x0 + (wall.span ? x0 : 0)}
            x1={r.x1 + (wall.span ? x0 : 0)}
            y0={r.y0}
            y1={r.y1}
            z0={0}
            z1={d}
            faces={(paint) => [paint, paint, y0 + r.y1 >= H - 0.01 ? mats.section : paint, paint, paint, paint]}
          />
        ))}
      </group>
      <group position={[-x0, -y0, 0]}>
        <RailRound wall={wall} x0={x0} x1={x0 + w} y0={y0} y1={y0 + f.heightCm} depth={d} hole={fire ? { x0: x0 + fx0 - 22, x1: x0 + fx1 + 22, y1: y0 + f.fireplaceHeightCm + 18 } : undefined} />
      </group>
      {fire && (
        <>
          {/* firebox lining, hearth and mantel */}
          <Box x0={fx0} x1={fx1} y0={0} y1={f.fireplaceHeightCm} z0={0} z1={1} material={mats.firebox} castShadow={false} />
          <Box x0={fx0} x1={fx1} y0={0} y1={1} z0={0} z1={d} material={mats.firebox} castShadow={false} />
          <Box x0={fx0 - 20} x1={fx1 + 20} y0={0} y1={2.5} z0={d} z1={d + 40} material={mats.stone} />
          <Box x0={fx0 - 16} x1={fx0} y0={2.5} y1={f.fireplaceHeightCm + 14} z0={d} z1={d + 2.5} material={mats.whiteSatin} />
          <Box x0={fx1} x1={fx1 + 16} y0={2.5} y1={f.fireplaceHeightCm + 14} z0={d} z1={d + 2.5} material={mats.whiteSatin} />
          <Box x0={fx0} x1={fx1} y0={f.fireplaceHeightCm} y1={f.fireplaceHeightCm + 14} z0={d} z1={d + 2.5} material={mats.whiteSatin} />
          <Box x0={fx0 - 22} x1={fx1 + 22} y0={f.fireplaceHeightCm + 14} y1={f.fireplaceHeightCm + 18} z0={d - 1} z1={d + 16} material={mats.whiteSatin} />
        </>
      )}
      {/* skirting around the breast */}
      {y0 === 0 && room.skirtingHeightCm > 0 && (
        <>
          <Box x0={-1.8} x1={0} y0={0} y1={room.skirtingHeightCm} z0={0} z1={d + 1.8} material={mats.skirting} />
          <Box x0={w} x1={w + 1.8} y0={0} y1={room.skirtingHeightCm} z0={0} z1={d + 1.8} material={mats.skirting} />
          {(fire ? [[-1.8, fx0], [fx1, w + 1.8]] : [[-1.8, w + 1.8]]).map(([a, b], i) => (
            <Box key={i} x0={a} x1={b} y0={0} y1={room.skirtingHeightCm} z0={d} z1={d + 1.8} material={mats.skirting} />
          ))}
        </>
      )}
    </group>
  );
}

/* --------------------------------- Alcove --------------------------------- */

function Alcove({ feature: f, room, mats }: FeatureProps<AlcoveFeature>) {
  const t = room.wallThicknessCm;
  const wall = mats.walls[f.wall];
  const x0 = f.offsetCm;
  const x1 = x0 + f.widthCm;
  const y0 = f.elevationCm;
  const y1 = y0 + f.heightCm;
  const d = Math.max(0.5, f.depthCm);
  const shell = 8;
  const out = mats.exterior;
  const back = (paint: THREE.Material) => [out, out, out, out, paint, out];
  return (
    <group>
      {d < t ? (
        // recess within the wall thickness: fill the wall behind the niche
        <WallBox wall={wall} x0={x0} x1={x1} y0={y0} y1={y1} z0={-t} z1={-d} faces={back} />
      ) : (
        <>
          <WallBox wall={wall} x0={x0 - shell} x1={x1 + shell} y0={y0 - (y0 > 0 ? shell : 0)} y1={y1 + shell} z0={-d - shell} z1={-d} faces={back} />
          <WallBox wall={wall} x0={x0 - shell} x1={x0} y0={y0} y1={y1} z0={-d} z1={-t} faces={(paint) => [paint, out, out, out, out, out]} />
          <WallBox wall={wall} x0={x1} x1={x1 + shell} y0={y0} y1={y1} z0={-d} z1={-t} faces={(paint) => [out, paint, out, out, out, out]} />
          {/* the head and base each show one level face, so they take the finish at that height */}
          <WallBox wall={wall} x0={x0 - shell} x1={x1 + shell} y0={y1} y1={y1 + shell} z0={-d} z1={-t} faces={(paint) => [out, out, out, paint, out, out]} />
          {y0 > 0 && <WallBox wall={wall} x0={x0 - shell} x1={x1 + shell} y0={y0 - shell} y1={y0} z0={-d} z1={-t} faces={(paint) => [out, out, paint, out, out, out]} />}
        </>
      )}
      {y0 === 0 && <Box x0={x0} x1={x1} y0={-2} y1={0} z0={-d} z1={0} material={mats.oak} castShadow={false} />}
    </group>
  );
}

/* ------------------------------- Structural ------------------------------- */

function Structural({ feature: f, room, mats }: FeatureProps<StructuralFeature>) {
  const wall = mats.walls[f.wall];
  const x0 = f.offsetCm;
  const x1 = x0 + f.widthCm;
  const y0 = f.elevationCm;
  const y1 = y0 + f.heightCm;
  const top = y1 >= room.ceilingHeightCm - 0.01 ? mats.section : null;
  return (
    <group>
      <WallBox wall={wall} x0={x0} x1={x1} y0={y0} y1={y1} z0={0} z1={f.depthCm} faces={(paint) => [paint, paint, top ?? paint, paint, paint, paint]} />
      <RailRound wall={wall} x0={x0} x1={x1} y0={y0} y1={y1} depth={f.depthCm} />
      {y0 === 0 && room.skirtingHeightCm > 0 && (
        <>
          <Box x0={x0 - 1.8} x1={x0} y0={0} y1={room.skirtingHeightCm} z0={0} z1={f.depthCm + 1.8} material={mats.skirting} />
          <Box x0={x1} x1={x1 + 1.8} y0={0} y1={room.skirtingHeightCm} z0={0} z1={f.depthCm + 1.8} material={mats.skirting} />
          <Box x0={x0 - 1.8} x1={x1 + 1.8} y0={0} y1={room.skirtingHeightCm} z0={f.depthCm} z1={f.depthCm + 1.8} material={mats.skirting} />
        </>
      )}
    </group>
  );
}

/* --------------------------------- Socket --------------------------------- */

function Socket({ feature: f, mats }: FeatureProps<SocketFeature>) {
  const x0 = f.offsetCm;
  const x1 = x0 + f.widthCm;
  const y0 = f.elevationCm;
  const y1 = y0 + f.heightCm;
  const cy = (y0 + y1) / 2;
  const gangs = f.gangs;
  const unitW = f.widthCm / gangs;
  return (
    <group>
      <Box x0={x0} x1={x1} y0={y0} y1={y1} z0={0} z1={0.9} material={mats.plastic} castShadow={false} />
      {Array.from({ length: gangs }, (_, g) => {
        const gx = x0 + unitW * (g + 0.5);
        if (f.kind === "switch") {
          return <Box key={g} x0={gx - 1.4} x1={gx + 1.4} y0={cy - 2.2} y1={cy + 2.2} z0={0.9} z1={1.6} material={mats.whiteSatin} castShadow={false} />;
        }
        if (f.kind === "data") {
          return <Box key={g} x0={gx - 0.9} x1={gx + 0.9} y0={cy - 0.8} y1={cy + 0.8} z0={0.85} z1={0.95} material={mats.slot} castShadow={false} />;
        }
        // UK BS1363 socket: earth pin slot at top, live/neutral below, and a rocker switch
        return (
          <group key={g}>
            <Box x0={gx - 1.6} x1={gx - 1.1} y0={cy + 0.6} y1={cy + 2} z0={0.85} z1={0.95} material={mats.slot} castShadow={false} />
            <Box x0={gx - 2.6} x1={gx - 1.8} y0={cy - 1.4} y1={cy - 0.9} z0={0.85} z1={0.95} material={mats.slot} castShadow={false} />
            <Box x0={gx - 0.9} x1={gx - 0.1} y0={cy - 1.4} y1={cy - 0.9} z0={0.85} z1={0.95} material={mats.slot} castShadow={false} />
            <Box x0={gx + 1.4} x1={gx + 2.6} y0={cy - 0.6} y1={cy + 1.2} z0={0.9} z1={1.3} material={mats.whiteSatin} castShadow={false} />
          </group>
        );
      })}
    </group>
  );
}

/** A cabinet boxed round a radiator: sides, a top shelf and a grille front that lets the heat out. */
function RadiatorCoverMesh({ feature: f }: { feature: RadiatorFeature }) {
  const c = f.cover!;
  const mat = React.useMemo(() => surfaceMaterial(c.color, c.finish, { roughness: 0.6 }), [c.color, c.finish]);
  React.useEffect(() => () => mat.dispose(), [mat]);
  const x0 = f.offsetCm + f.widthCm / 2 - c.widthCm / 2;
  const x1 = x0 + c.widthCm;
  const H = c.heightCm;
  const D = c.depthCm;
  const side = 1.8;
  const shelf = 2.2;
  const plinth = 8;
  const overhang = 2;
  const fz0 = D - 1.8;
  // the grille panel sits inside a frame of stiles and rails
  const frame = c.style === "shaker" ? 7 : 4.5;
  const gx0 = x0 + side + frame;
  const gx1 = x1 - side - frame;
  const gy0 = plinth + 2;
  const gy1 = H - shelf - frame;
  const gw = gx1 - gx0;
  const gh = gy1 - gy0;
  const bars: React.ReactNode[] = [];
  if (gw > 2 && gh > 2) {
    if (c.style === "slatted") {
      const n = Math.max(2, Math.floor(gw / 3.2));
      for (let i = 0; i <= n; i++) {
        const x = gx0 + (i / n) * gw;
        bars.push(<Box key={`s${i}`} x0={x - 0.6} x1={x + 0.6} y0={gy0} y1={gy1} z0={fz0} z1={fz0 + 1.2} material={mat} />);
      }
    } else {
      // lattice (and the shaker grille) as a square grid of thin bars
      const cell = c.style === "lattice" ? 6 : 4;
      const nx = Math.max(2, Math.round(gw / cell));
      const ny = Math.max(2, Math.round(gh / cell));
      for (let i = 0; i <= nx; i++) {
        const x = gx0 + (i / nx) * gw;
        bars.push(<Box key={`v${i}`} x0={x - 0.4} x1={x + 0.4} y0={gy0} y1={gy1} z0={fz0} z1={fz0 + 0.8} material={mat} />);
      }
      for (let j = 0; j <= ny; j++) {
        const y = gy0 + (j / ny) * gh;
        bars.push(<Box key={`h${j}`} x0={gx0} x1={gx1} y0={y - 0.4} y1={y + 0.4} z0={fz0 + 0.4} z1={fz0 + 1.2} material={mat} />);
      }
    }
  }
  return (
    <group>
      <Box x0={x0} x1={x0 + side} y0={0} y1={H - shelf} z0={0} z1={D} material={mat} />
      <Box x0={x1 - side} x1={x1} y0={0} y1={H - shelf} z0={0} z1={D} material={mat} />
      <Box x0={x0 - overhang} x1={x1 + overhang} y0={H - shelf} y1={H} z0={0} z1={D + overhang} material={mat} />
      <Box x0={x0 + side} x1={x1 - side} y0={0} y1={plinth} z0={fz0 - 0.5} z1={D} material={mat} />
      {/* frame round the grille */}
      <Box x0={x0 + side} x1={gx0} y0={plinth} y1={H - shelf} z0={fz0} z1={D} material={mat} />
      <Box x0={gx1} x1={x1 - side} y0={plinth} y1={H - shelf} z0={fz0} z1={D} material={mat} />
      <Box x0={gx0} x1={gx1} y0={gy1} y1={H - shelf} z0={fz0} z1={D} material={mat} />
      <Box x0={gx0} x1={gx1} y0={plinth} y1={gy0} z0={fz0} z1={D} material={mat} />
      {bars}
    </group>
  );
}
