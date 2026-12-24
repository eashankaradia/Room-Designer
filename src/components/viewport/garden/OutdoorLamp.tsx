"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { FurniturePlacement } from "@/lib/types";
import { effectiveLevel, kelvinToHex, lightOf } from "@/lib/lighting";
import { bulbHeightCm } from "@/lib/lightMap";
import { useSceneLighting } from "../lightingContext";
import { Kit } from "./kit";
import { KitModel } from "./KitModel";

/** Garden light fittings. `light` is the fitting's real light source, placed at the bulb. */
export function OutdoorLamp({ p, light }: { p: FurniturePlacement; light: (at: [number, number, number]) => React.ReactNode }) {
  const { room } = useSceneLighting();
  const settings = lightOf(p);
  const on = effectiveLevel(p, room) > 0 && settings.lumens > 0;
  const glow = on ? kelvinToHex(settings.kelvin) : "#8d8a82";
  const { widthCm: w, depthCm: d, heightCm: h, color: c } = p;
  const kind = p.params.lamp;
  const y = bulbHeightCm(p) - p.elevationCm;
  const build = () => {
    const k = new Kit(5);
    const r = Math.min(w, d) / 2;
    if (kind === "bollard") {
      k.drum("metal", c, [0, 0, 0], r, h * 0.8, 24);
      k.drum("glow", glow, [0, h * 0.8, 0], r * 0.82, h * 0.13, 24);
      k.drum("metal", c, [0, h * 0.93, 0], r, h * 0.07, 24);
    } else if (kind === "lantern") {
      const [X, Z] = [w / 2 - 1, d / 2 - 1];
      k.box("metal", c, -X - 1, X + 1, 0, 2, -Z - 1, Z + 1);
      const top = h * 0.7;
      for (const x of [-1, 1]) for (const z of [-1, 1]) k.box("metal", c, x * X - 0.8, x * X + 0.8, 2, top, z * Z - 0.8, z * Z + 0.8);
      const roof = new THREE.CylinderGeometry(w * 0.16, w * 0.74, h * 0.16, 4, 1);
      roof.rotateY(Math.PI / 4);
      roof.scale(1, 1, d / w);
      roof.translate(0, top + h * 0.08, 0);
      k.add("metal", c, roof);
      k.ring("metal", c, [0, h - h * 0.07, 0], h * 0.062, 0.6, { seg: 20 });
      for (const x of [-1, 1]) k.box("glass", "#ffffff", x * X - 0.1, x * X + 0.1, 2, top, -Z, Z);
      for (const z of [-1, 1]) k.box("glass", "#ffffff", -X, X, 2, top, z * Z - 0.1, z * Z + 0.1);
      k.drum("fabric", "#efe6d2", [0, 2, 0], w * 0.17, h * 0.3, 20);
      if (on) k.ball("glow", "#ffc56b", [0, h * 0.4, 0], [0.9, 2.4, 0.9], 10);
    } else if (kind === "festoon") {
      const X = w / 2 - 3;
      for (const x of [-1, 1]) {
        k.rod("wood", "#8b6a4a", [x * X, 0, 0], [x * X, h, 0], 3, 2.6, 12);
        k.drum("render", "#8f8c85", [x * X, 0, 0], 11, 9, 20, 10);
      }
      // a sagging cable with a bulb every 40 cm
      const n = Math.max(4, Math.round(w / 40));
      const sag = Math.min(34, w * 0.07);
      const at = (t: number): [number, number, number] => [-X + 2 * X * t, h - 6 - sag * 4 * t * (1 - t), 0];
      for (let i = 0; i < n * 2; i++) k.rod("rubber", "#1d1e20", at(i / (n * 2)), at((i + 1) / (n * 2)), 0.45, 0.45, 5);
      for (let i = 0; i < n; i++) {
        const [x, by] = at((i + 0.5) / n);
        k.rod("rubber", "#1d1e20", [x, by, 0], [x, by - 5, 0], 1.4, 1.4, 8);
        k.ball("glow", glow, [x, by - 8.5, 0], [2.7, 3.8, 2.7], 12);
      }
    } else {
      // fire pit: a steel bowl on a ring of legs, with logs
      const R = r;
      k.turned("metal", c, [0, h * 0.3, 0], [[0.1, 0], [R * 0.55, h * 0.06], [R * 0.86, h * 0.34], [R * 0.98, h * 0.66], [R, h * 0.7], [R * 0.95, h * 0.7], [R * 0.8, h * 0.36], [0.1, h * 0.14]], 36);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        k.rod("metal", c, [Math.cos(a) * R * 0.72, 0, Math.sin(a) * R * 0.72], [Math.cos(a) * R * 0.62, h * 0.5, Math.sin(a) * R * 0.62], 1.6, 1.6, 8);
      }
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        k.rod("wood", "#3a2a20", [Math.cos(a) * R * 0.62, h * 0.72, Math.sin(a) * R * 0.62], [-Math.cos(a) * R * 0.1, h * 1.02, -Math.sin(a) * R * 0.1], 4, 3.4, 9);
      }
      if (on) k.drum("glow", "#d9480f", [0, h * 0.62, 0], R * 0.55, 1.5, 20);
    }
    return k.build();
  };
  return (
    <>
      <KitModel id={JSON.stringify([kind, w, d, h, c, glow, on])} build={build} />
      {kind === "firePit" && on && <Flames r={Math.min(w, d) / 2} y={h * 0.78} />}
      {light([0, y, 0])}
    </>
  );
}

let flameTex: THREE.CanvasTexture | null = null;
function flameTexture() {
  if (flameTex) return flameTex;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const lick = (x: number, w: number, top: number, colour: string) => {
    const g = ctx.createLinearGradient(0, 256, 0, top);
    g.addColorStop(0, colour);
    g.addColorStop(1, "rgba(255,90,10,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - w, 256);
    ctx.bezierCurveTo(x - w * 1.3, 170, x - w * 0.2, 130, x + w * 0.2, top);
    ctx.bezierCurveTo(x + w * 0.5, 140, x + w * 1.4, 170, x + w, 256);
    ctx.fill();
  };
  ctx.filter = "blur(4px)";
  lick(64, 42, 14, "rgba(255,110,20,0.75)");
  lick(44, 24, 84, "rgba(255,150,40,0.8)");
  lick(84, 24, 70, "rgba(255,150,40,0.8)");
  lick(64, 24, 96, "rgba(255,225,130,0.95)");
  flameTex = new THREE.CanvasTexture(c);
  flameTex.colorSpace = THREE.SRGBColorSpace;
  return flameTex;
}

function Flames({ r, y }: { r: number; y: number }) {
  const ref = React.useRef<THREE.Group>(null);
  useFrame(({ clock, invalidate }) => {
    invalidate();
    const t = clock.elapsedTime;
    ref.current?.children.forEach((m, i) => {
      m.scale.set(1 + 0.08 * Math.sin(t * 7 + i * 2), 1 + 0.14 * Math.sin(t * 9.3 + i * 1.7) + 0.07 * Math.sin(t * 17 + i), 1);
    });
  });
  const H = r * 1.25;
  return (
    <group ref={ref} position={[0, y, 0]}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} rotation={[0, (i * Math.PI) / 3, 0]} raycast={() => null}>
          <planeGeometry args={[r * 1.15, H]} onUpdate={(g) => g.attributes.position.getY(0) > H * 0.6 || g.translate(0, H / 2, 0)} />
          <meshBasicMaterial map={flameTexture()} transparent depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}
