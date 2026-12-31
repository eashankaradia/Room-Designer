"use client";

import * as React from "react";
import * as THREE from "three";
import type { FurniturePlacement } from "@/lib/types";
import { styledSources, type LightSource } from "@/lib/furniture/lights";
import { CANDELA_TO_SCENE, areaLuminance, effectiveLevel, kelvinToHex, lightOf, pointCandela, spotCandela } from "@/lib/lighting";
import { useSceneLighting } from "../lightingContext";
import { useHouseRoom, useWholeFloor } from "../houseContext";
import { endFade, fade } from "../motion";
import { useUIStore } from "@/lib/store/uiStore";

const BAR_M = 0.02;
/** Marks a fitting's own light, among the lights that only stand in for bounced light (see photo/photoScene). */
const BULB = { bulb: true };
const FORWARD = new THREE.Vector3(0, 0, -1);

/**
 * One real light source of a fitting, sized and coloured from its bulb settings.
 *
 * Off, a light stays in the scene at no brightness: when the number of lights
 * changes, every shader in the room is built again, which froze a phone for
 * seconds. (Rooms seen from outside leave theirs out: they can't be switched there.)
 */
export function Bulb({ p, source }: { p: FurniturePlacement; source: LightSource }) {
  const { room, shadowIds } = useSceneLighting();
  const house = useHouseRoom();
  const floor = useWholeFloor();
  const live = useUIStore((s) => s.live);
  const light = lightOf(p);
  const set = effectiveLevel(p, room);
  const level = house?.away ? 0 : set;
  const color = kelvinToHex(light.kelvin);
  const targetRef = React.useRef<THREE.Object3D>(null);
  const spotRef = React.useRef<THREE.SpotLight>(null);
  React.useLayoutEffect(() => {
    if (spotRef.current && targetRef.current) spotRef.current.target = targetRef.current;
  });
  // and so has a whole floor
  if (floor) return null;
  // while the day plays, the whole house has a few lights of its own (HouseLamps)
  if (house && live && !house.lit) return null;
  if (house && !live && (set <= 0 || light.lumens <= 0)) return null;
  const shadows = shadowIds.has(p.id) && !source.soft;
  const lumens = light.lumens * source.share;
  const { at, dir } = source;
  if (source.kind === "spot") {
    const beamDeg = source.beamDeg ?? light.beamDeg ?? 40;
    return (
      <>
        <object3D ref={targetRef} position={[at[0] + 100 * dir[0], at[1] + 100 * dir[1], at[2] + 100 * dir[2]]} />
        <spotLight
          userData={BULB}
          ref={spotRef}
          position={at}
          color={color}
          intensity={level * spotCandela(lumens, beamDeg) * CANDELA_TO_SCENE}
          angle={(beamDeg * Math.PI) / 360}
          penumbra={0.45}
          distance={0}
          decay={2}
          castShadow={shadows}
          shadow-mapSize={[512, 512]}
          shadow-bias={-0.0005}
        />
      </>
    );
  }
  if (source.kind === "bar") {
    const wM = Math.max(0.05, (source.widthCm ?? 100) / 100);
    return (
      <rectAreaLight
        userData={BULB}
        position={at}
        quaternion={new THREE.Quaternion().setFromUnitVectors(FORWARD, new THREE.Vector3(...dir))}
        width={wM}
        height={BAR_M}
        color={color}
        intensity={level * areaLuminance(lumens, wM * BAR_M) * CANDELA_TO_SCENE}
      />
    );
  }
  return (
    <pointLight
      userData={BULB}
      position={at}
      color={color}
      intensity={level * pointCandela(lumens) * CANDELA_TO_SCENE}
      distance={0}
      decay={2}
      castShadow={shadows}
      shadow-mapSize={[512, 512]}
      shadow-bias={-0.001}
      shadow-camera-near={0.05}
    />
  );
}

/** Every light source of a styled fitting, a pendant or a lit picture. */
export function StyledBulbs({ p }: { p: FurniturePlacement }) {
  return <>{styledSources(p)?.map((s, i) => <Bulb key={i} p={p} source={s} />)}</>;
}

/** Makes the shade and bulb glow with the light's colour while it is on. */
export function useGlow(p: FurniturePlacement, m: { glow: THREE.MeshStandardMaterial; bulb: THREE.MeshStandardMaterial }) {
  const { room } = useSceneLighting();
  const light = lightOf(p);
  const level = effectiveLevel(p, room);
  React.useEffect(() => {
    m.glow.emissive.set(kelvinToHex(light.kelvin));
    const to = (mat: THREE.MeshStandardMaterial, v: number) => fade(mat, mat.emissiveIntensity, v, (now) => void (mat.emissiveIntensity = now));
    to(m.glow, level > 0 && light.lumens > 0 ? 0.25 + 0.5 * Math.min(1.5, level * (light.lumens / 800)) : 0);
    m.bulb.emissive.set(kelvinToHex(light.kelvin));
    to(m.bulb, level > 0 && light.lumens > 0 ? 2.5 * Math.min(1.5, level) : 0);
  }, [m, light.kelvin, light.lumens, level]);
  React.useEffect(
    () => () => {
      endFade(m.glow);
      endFade(m.bulb);
    },
    [m],
  );
}
