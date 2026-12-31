"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import type { FurniturePlacement } from "@/lib/types";
import { glowIds, glowOf, isOn, powerOf, type GlowSource } from "@/lib/furniture/switches";
import { shutIn } from "@/lib/geometry/shelves";
import { CANDELA_TO_SCENE, areaLuminance, kelvinToHex, pointCandela, spotCandela } from "@/lib/lighting";
import { flicker } from "@/lib/furniture/flicker";
import { lessMotion } from "../motion";
import { useUIStore } from "@/lib/store/uiStore";
import { SceneRoomContext, useHouseRoom, useWholeFloor } from "../houseContext";

/** Whether the piece being drawn is switched on. True for anything without a switch. */
const PieceOn = React.createContext(true);
export const usePieceOn = () => React.useContext(PieceOn);

/** With realistic lighting the picture is exposed for a real room, so what glows has to be drawn this much brighter to look lit. */
const REAL_BOOST = 6;
export const useGlowBoost = () => (useUIStore((s) => s.settings.realisticLighting) ? REAL_BOOST : 1);

/** Shut behind a cupboard's doors: its light stays in there. */
export function useShutIn(p: FurniturePlacement): boolean {
  const room = React.useContext(SceneRoomContext);
  return React.useMemo(() => !!room && shutIn(p, room.furniture), [p, room]);
}

/** A piece with its screen or light on or off, and the light that gives the room. */
export function Powered({ p, children }: { p: FurniturePlacement; children: React.ReactNode }) {
  const power = p.category === "tv" ? null : powerOf(p);
  const on = power ? isOn(p) : true;
  const invalidate = useThree((s) => s.invalidate);
  // materials changed in place don't ask for a new picture by themselves
  React.useEffect(() => invalidate(), [on, invalidate]);
  const room = React.useContext(SceneRoomContext);
  const source = power ? glowOf(p, room ?? undefined) : null;
  return (
    <PieceOn.Provider value={on}>
      {children}
      {source && <Glow p={p} source={source} on={on} />}
    </PieceOn.Provider>
  );
}

const FORWARD = new THREE.Vector3(0, 0, -1);

function Glow({ p, source: g, on }: { p: FurniturePlacement; source: GlowSource; on: boolean }) {
  const room = React.useContext(SceneRoomContext);
  const house = useHouseRoom();
  const floor = useWholeFloor();
  const live = useUIStore((s) => s.live);
  const realistic = useUIStore((s) => s.settings.realisticLighting);
  const furniture = room?.furniture;
  const cast = React.useMemo(() => !furniture || glowIds(furniture).has(p.id), [furniture, p.id]);
  const shut = useShutIn(p);
  const target = React.useRef<THREE.Object3D>(null);
  const spot = React.useRef<THREE.SpotLight>(null);
  React.useLayoutEffect(() => {
    if (spot.current && target.current) spot.current.target = target.current;
  });
  // a whole floor has a few lights of its own
  if (floor) return null;
  // off, it stays at no brightness, as every light does (see Bulb.tsx)
  if (!cast || !(live ? !house || house.lit : on || !house)) return null;
  const level = on && !shut && !house?.away ? CANDELA_TO_SCENE : 0;
  const color = kelvinToHex(g.kelvin);
  if (g.kind === "panel") {
    const [w, h] = [g.widthCm / 100, g.heightCm / 100];
    return <rectAreaLight position={g.at} quaternion={new THREE.Quaternion().setFromUnitVectors(FORWARD, new THREE.Vector3(...g.dir))} width={w} height={h} color={color} intensity={level * areaLuminance(g.lumens, w * h)} />;
  }
  if (p.params.decor === "candles") return <CandleLight at={g.at} color={color} intensity={level * pointCandela(g.lumens) * (realistic ? 1 : PLAIN_CANDLE)} />;
  if (g.kind === "point") return <pointLight position={g.at} color={color} intensity={level * pointCandela(g.lumens)} distance={0} decay={2} />;
  const beam = g.beamDeg ?? 40;
  return (
    <>
      <object3D ref={target} position={[g.at[0] + 100 * g.dir[0], g.at[1] + 100 * g.dir[1], g.at[2] + 100 * g.dir[2]]} />
      <spotLight ref={spot} position={g.at} color={color} intensity={level * spotCandela(g.lumens, beam)} angle={(beam * Math.PI) / 360} penumbra={0.2} distance={0} decay={2} />
    </>
  );
}

/** Sets its own brightness from picture to picture, so the easing between hours leaves it alone. */
const FLICKERS = { noEase: true };
/** The plain view isn't exposed for the dark, so there a candle shines this much brighter to light what is round it. */
const PLAIN_CANDLE = 2.5;
/** How much a candle's light comes and goes. */
const WAVER = 0.16;

/** Candlelight wavers with the flame (see CandleFlame). */
function CandleLight({ at, color, intensity }: { at: [number, number, number]; color: string; intensity: number }) {
  const ref = React.useRef<THREE.PointLight>(null);
  useFrame(() => {
    const l = ref.current;
    if (!l) return;
    const e = l.matrixWorld.elements;
    l.intensity = intensity && !lessMotion() ? intensity * (1 + WAVER * flicker((performance.now() / 1000) % 3600, 37 * e[12] + 11 * e[13] + 23 * e[14])) : intensity;
  });
  return <pointLight ref={ref} userData={FLICKERS} position={at} color={color} intensity={intensity} distance={0} decay={2} />;
}
