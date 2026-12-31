"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { FurniturePlacement } from "@/lib/types";
import { effectiveLevel, kelvinToHex, lightOf } from "@/lib/lighting";
import { bulbHeightCm } from "@/lib/lightMap";
import { useSceneLighting } from "../lightingContext";
import { gardenLampSources, stringLayout } from "@/lib/garden/lamps";
import { StyledBulbs } from "../furniture/Bulb";
import { Kit } from "./kit";
import { tint } from "./plantForms";
import { KitModel } from "./KitModel";

/** Garden light fittings. `light` is the fitting's real light source, placed at the bulb. */
export function OutdoorLamp({ p, light }: { p: FurniturePlacement; light: (at: [number, number, number]) => React.ReactNode }) {
  const { room } = useSceneLighting();
  const settings = lightOf(p);
  const on = effectiveLevel(p, room) > 0 && settings.lumens > 0;
  const glow = on ? kelvinToHex(settings.kelvin) : "#8d8a82";
  const { widthCm: w, depthCm: d, heightCm: h, color: c } = p;
  const kind = p.params.lamp;
  const own = gardenLampSources(p);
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
    } else if (kind === "fenceLight") {
      k.box("metal", c, -w / 2, w / 2, 0, h, -d / 2, -d / 2 + 1.5);
      k.panel("metal", c, [[-w / 2, h * 0.45, d / 2], [w / 2, h * 0.45, d / 2], [w / 2, h, -d / 2 + 1.5], [-w / 2, h, -d / 2 + 1.5]]);
      k.box("metal", c, -w / 2, w / 2, h * 0.4, h * 0.48, -d / 2 + 1, d / 2);
      k.box("glow", glow, -w / 2 + 1, w / 2 - 1, h * 0.36, h * 0.4, -d / 2 + 2, d / 2 - 0.8);
    } else if (kind === "pathLight") {
      k.rod("metal", c, [0, 0, 0], [0, h - 4, 0], 1.1, 1.1, 12);
      k.turned("metal", c, [0, h - 6, 0], [[r, 0], [r * 0.96, 0.8], [r * 0.6, 4], [1.2, 6], [0.1, 6]], 32);
      k.drum("metal", c, [0, h - 6.2, 0], r * 0.98, 0.3, 32);
      k.drum("glow", glow, [0, h - 6.6, 0], r * 0.55, 0.8, 24);
    } else if (kind === "uplight") {
      const t = ((settings.tiltDeg ?? 0) * Math.PI) / 180;
      const mid: [number, number, number] = [0, h * 0.72, 0];
      const to = (n: number): [number, number, number] => [0, mid[1] + n * Math.cos(t), n * Math.sin(t)];
      k.rod("metal", c, [0, 0, 0], [0, h * 0.5, 0], 0.5, 1, 10);
      for (const x of [-1, 1]) k.box("metal", c, x * r - 0.3, x * r + 0.3, h * 0.48, h * 0.76, -1, 1);
      k.box("metal", c, -r, r, h * 0.47, h * 0.5, -1, 1);
      k.rod("metal", c, to(-h * 0.22), to(h * 0.22), r * 0.72, r * 0.86, 24);
      k.rod("glow", glow, to(h * 0.22), to(h * 0.22 + 0.3), r * 0.7, r * 0.7, 24);
    } else if (kind === "plantLight") {
      k.rod("metal", c, [0, 0, 0], [0, h - w * 0.9, 0], 0.8, 0.8, 10);
      k.drum("metal", c, [0, h - w * 0.98, 0], w * 0.26, 2, 20);
      k.ball(on ? "glow" : "plastic", glow, [0, h - w / 2, 0], w / 2, 24);
    } else if (kind === "pergolaLight") {
      // a woven shade on a cord
      const s = h * 0.55;
      k.rod("rubber", "#1d1e20", [0, s, 0], [0, h, 0], 0.4, 0.4, 6);
      k.turned("wicker", c, [0, 0, 0], [[r * 0.78, 0], [r, s * 0.3], [r * 0.92, s * 0.62], [r * 0.4, s * 0.94], [1, s]], 30);
      // and its inside, seen from the seats under it
      k.turned("wicker", tint(c, 0.12), [0, 0, 0], [[r * 0.38, s * 0.92], [r * 0.9, s * 0.6], [r * 0.97, s * 0.3], [r * 0.75, 0.1]], 30);
      k.ball("glow", glow, [0, h * 0.24, 0], [r * 0.24, r * 0.3, r * 0.24], 14);
    } else if (kind === "floodlight") {
      const t = ((settings.tiltDeg ?? 0) * Math.PI) / 180;
      k.box("metal", c, -w * 0.22, w * 0.22, h * 0.3, h * 0.86, -d / 2, -d / 2 + 2);
      k.rod("metal", c, [0, h * 0.66, -d / 2 + 1], [0, h * 0.66, d * 0.02], 1.3, 1.3, 14);
      // the head, tipped the way it shines
      const head = new Kit(6);
      head.pad("metal", c, -w / 2, w / 2, -1.4, 1.6, -h * 0.2, h * 0.2, 0.8);
      head.box("glow", glow, -w * 0.43, w * 0.43, -1.6, -1.3, -h * 0.16, h * 0.16);
      for (let i = 0; i < 6; i++) head.box("metal", c, -w * 0.4 + i * w * 0.155, -w * 0.37 + i * w * 0.155, 1.4, 2.8, -h * 0.17, h * 0.17);
      k.absorb(head, new THREE.Matrix4().makeTranslation(0, h * 0.66, d * 0.1).multiply(new THREE.Matrix4().makeRotationX(-t)));
      // the sensor under it
      k.rod("metal", c, [0, h * 0.32, -d / 2 + 1.5], [0, h * 0.2, -d / 2 + 4], 1, 1, 12);
      k.ball("plastic", p.accentColor, [0, h * 0.13, -d / 2 + 5], [w * 0.17, h * 0.12, w * 0.17], 18);
    } else if (kind === "coachLight" || kind === "lampPost") {
      const post = kind === "lampPost";
      const R = w / 2;
      const z = post ? 0 : d / 2 - R;
      const y0 = post ? h - w * 1.32 : h * 0.1;
      const tall = post ? w * 1.32 : h * 0.72;
      if (post) {
        k.turned("metal", c, [0, 0, 0], [[0, 0], [R * 0.62, 0], [R * 0.62, 3], [R * 0.42, 6], [R * 0.36, 26], [R * 0.44, 28], [R * 0.2, 32], [R * 0.16, y0 - 12], [R * 0.3, y0 - 10], [R * 0.16, y0 - 7], [R * 0.4, y0], [0, y0]], 28);
        k.rod("metal", c, [-R * 0.8, y0 - 22, 0], [R * 0.8, y0 - 22, 0], 0.8, 0.8, 12);
      } else {
        k.box("metal", c, -R * 0.5, R * 0.5, h * 0.3, h * 0.86, -d / 2, -d / 2 + 1.4);
        k.ring("metal", c, [0, h * 0.8, -d / 2 + 1 + (z + d / 2) / 2], (z + d / 2) / 2, 0.7, { rot: [0, Math.PI / 2, 0], arc: Math.PI, seg: 24 });
      }
      // four panes, wider at the top, between thin bars, under a pitched roof
      const [a, b] = [R * 0.5, R * 0.8];
      const [g0, g1] = [y0 + tall * 0.06, y0 + tall * 0.66];
      k.box("metal", c, -a - 0.5, a + 0.5, y0, g0, z - a - 0.5, z + a + 0.5);
      const corner = (i: number, r: number, y: number): [number, number, number] => [(i === 0 || i === 3 ? -1 : 1) * r, y, z + (i < 2 ? -1 : 1) * r];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        k.beam("metal", c, corner(i, a, g0), corner(i, b, g1), 0.9, 0.9);
        k.beam("metal", c, corner(i, b, g1), corner(j, b, g1), 1, 1);
        k.panel("glass", "#ffffff", [corner(i, a, g0), corner(j, a, g0), corner(j, b, g1), corner(i, b, g1)]);
      }
      const roof = new THREE.CylinderGeometry(R * 0.22, R * 1.36, tall * 0.2, 4, 1);
      roof.rotateY(Math.PI / 4);
      roof.translate(0, g1 + tall * 0.1, z);
      k.add("metal", c, roof);
      k.drum("metal", c, [0, g1 + tall * 0.19, z], R * 0.2, tall * 0.07, 16);
      k.ball("metal", c, [0, g1 + tall * 0.29, z], R * 0.15, 12);
      k.drum("plastic", "#efe6d2", [0, g0, z], R * 0.14, tall * 0.18, 14);
      k.ball("glow", glow, [0, g0 + tall * 0.3, z], [R * 0.24, tall * 0.13, R * 0.24], 16);
    } else if (kind === "stepLight") {
      k.box("metal", c, -w / 2, w / 2, 0, h, -d / 2, d / 2 - 1);
      k.box("glow", glow, -w * 0.44, w * 0.44, h * 0.16, h * 0.62, d / 2 - 1.1, d / 2 - 0.8);
      k.box("metal", c, -w / 2, w / 2, 0, h * 0.14, d / 2 - 1, d / 2);
      for (const x of [-1, 1]) k.box("metal", c, x * w * 0.47 - w * 0.03, x * w * 0.47 + w * 0.03, 0, h, d / 2 - 1, d / 2);
      // the hood that keeps it out of your eyes
      k.panel("metal", c, [[-w / 2, h, d / 2 - 1], [w / 2, h, d / 2 - 1], [w / 2, h * 0.62, d / 2 + 0], [-w / 2, h * 0.62, d / 2 + 0]]);
    } else if (kind === "deckLight") {
      k.turned("metal", c, [0, 0, 0], [[r * 0.98, 0], [r, h * 0.5], [r * 0.92, h], [r * 0.7, h], [r * 0.68, h * 0.7]], 36);
      k.drum("glow", glow, [0, 0, 0], r * 0.7, h * 0.8, 32);
    } else if (kind === "canopy") {
      k.drum("metal", c, [0, 0, 0], r, h, 32);
      k.drum("glow", glow, [0, -0.3, 0], r * 0.78, 0.4, 28);
    } else if (kind === "stringLights") {
      const s = stringLayout(p);
      const n = s.bulbs.length * 2;
      for (let i = 0; i < n; i++) k.rod("rubber", "#1d1e20", [s.at(i / n).x, s.at(i / n).y, 0], [s.at((i + 1) / n).x, s.at((i + 1) / n).y, 0], 0.3, 0.3, 5);
      for (const b of s.bulbs) {
        k.rod("rubber", "#1d1e20", [b.x, b.y, 0], [b.x, b.y - 3.4, 0], 0.9, 0.9, 8);
        k.ball("glow", glow, [b.x, b.y - 5.6, 0], [1.9, 2.6, 1.9], 10);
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
      <KitModel id={JSON.stringify([kind, w, d, h, c, glow, on, kind === "uplight" || kind === "floodlight" ? settings.tiltDeg : 0, p.accentColor])} build={build} />
      {kind === "firePit" && on && <Flames r={Math.min(w, d) / 2} y={h * 0.78} />}
      {own ? <StyledBulbs p={p} /> : light([0, y, 0])}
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
