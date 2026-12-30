"use client";

import * as React from "react";
import * as THREE from "three";
import { barrelRadius } from "@/lib/furniture/projection";
import { usePieceOn } from "./Powered";
import { Shape, block, drum, moulded, smooth, tube, turned, type Level, type P2 } from "./shaping";
import { dish, facing, type Props } from "./techModels";

/**
 * The mantel clock, the router, projectors, the robot vacuum, the air purifier
 * and the fan, made up of the parts real ones have. Each fills exactly
 * width x depth x height, its front towards +Z.
 */

/** A moulded case with generous upright corners and eased edges: `edge` round the top, `under` round the bottom. */
function shell(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, corner: number, edge: number, under = edge) {
  const [rx, rz] = [(x1 - x0) / 2, (z1 - z0) / 2];
  const fit = (e: number) => Math.min(e, (y1 - y0) / 2 - 0.01, rx * 0.9, rz * 0.9);
  const [e, u] = [fit(edge), fit(under)];
  const at = (i: number, y: number): Level => {
    const c = Math.max(0.02, Math.min(corner, rx, rz) - i);
    return { y, x: (x0 + x1) / 2, z: (z0 + z1) / 2, rx: rx - i, rz: rz - i, cx: c, back: c, front: c };
  };
  const steps = [0, 1, 2, 3, 4].map((i) => (i / 4) * (Math.PI / 2));
  return moulded([...steps.map((a) => at(u * (1 - Math.sin(a)), y0 + u * (1 - Math.cos(a)))), ...steps.map((a) => at(e * (1 - Math.cos(a)), y1 - e * (1 - Math.sin(a))))], { seg: 40, bottom: true, top: true });
}

/** An outline seen from the front, `thick` deep with eased edges, its back at z. */
function cut(outline: THREE.Shape, thick: number, z: number, bevel = 0.3) {
  const b = Math.min(bevel, thick / 2 - 0.01);
  return new THREE.ExtrudeGeometry(outline, { depth: thick - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 3, curveSegments: 28 }).translate(0, 0, z + b);
}

function roundedRect(x0: number, x1: number, y0: number, y1: number, r: number) {
  const s = new THREE.Shape();
  s.moveTo(x0 + r, y0);
  s.lineTo(x1 - r, y0).absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x1, y1 - r).absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
  s.lineTo(x0 + r, y1).absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x0, y0 + r).absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** Part of the way round an upright axis, `half` either side of the front left open; the outline is a closed loop. */
const sweep = (loop: P2[], from: number, angle: number, seg: number) => new THREE.LatheGeometry(loop.map(([r, y]) => new THREE.Vector2(r, y)), seg, from, angle);

/* ---------------------------------- Clock --------------------------------- */

let dialMap: THREE.CanvasTexture | null = null;
/** The printing on a clock face: Roman numerals, a minute track and the maker's line, on nothing, so the face keeps its colour. */
function dialPrint() {
  if (dialMap || typeof document === "undefined") return dialMap;
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.translate(256, 256);
  g.fillStyle = g.strokeStyle = "#1d1a17";
  for (const r of [246, 226]) {
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0, 0, r, 0, 7);
    g.stroke();
  }
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "600 46px Georgia, 'Times New Roman', serif";
  const numerals = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
  for (let i = 0; i < 60; i++) {
    g.save();
    g.rotate((i / 60) * Math.PI * 2);
    const five = i % 5 === 0;
    g.fillRect(five ? -4 : -1.5, -246, five ? 8 : 3, 20);
    if (five) g.fillText(numerals[i / 5], 0, -188);
    g.restore();
  }
  g.font = "italic 22px Georgia, 'Times New Roman', serif";
  g.fillText("Quartz", 0, 78);
  dialMap = new THREE.CanvasTexture(c);
  dialMap.colorSpace = THREE.SRGBColorSpace;
  dialMap.anisotropy = 8;
  return dialMap;
}

/** A clock hand pointing up from the middle: a slim leaf with a tail. */
function hand(len: number, wide: number, z: number, turn: number, at: [number, number]) {
  const s = new THREE.Shape([[-wide * 0.3, -len * 0.18], [wide * 0.3, -len * 0.18], [wide * 0.22, len * 0.12], [wide * 0.5, len * 0.55], [wide * 0.12, len * 0.86], [0, len], [-wide * 0.12, len * 0.86], [-wide * 0.5, len * 0.55], [-wide * 0.22, len * 0.12]].map(([a, b]) => new THREE.Vector2(a, b)));
  return new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }).rotateZ(turn).translate(at[0], at[1], z);
}

export function MantelClock({ w, d, h, m, x }: Props) {
  const id = `${w},${d},${h}`;
  const plinth = Math.min(2.4, h * 0.13);
  const a = w / 2 - Math.min(1.2, w * 0.06);
  const spring = plinth + (h - plinth) * 0.52;
  const R = Math.min(a * 0.78, (h - plinth) * 0.38);
  const cy = plinth + (h - plinth) * 0.5;
  const face = d / 2 - 1.5;
  const print = React.useMemo(() => new THREE.MeshStandardMaterial({ map: dialPrint(), transparent: true, roughness: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), []);
  React.useEffect(() => () => print.dispose(), [print]);
  return (
    <group>
      <Shape
        id={`case${id}`}
        make={() => {
          // sides rise to a low arch
          const s = new THREE.Shape();
          s.moveTo(-a, plinth - 0.1);
          s.lineTo(a, plinth - 0.1);
          s.lineTo(a, spring);
          s.absellipse(0, spring, a, h - spring, 0, Math.PI, false);
          s.lineTo(-a, plinth - 0.1);
          return [cut(s, d - 2.2, -d / 2 + 0.5, 0.45), block(-w / 2, w / 2, 0.5, plinth * 0.62, -d / 2, d / 2, 0.25), block(-w / 2 + 0.5, w / 2 - 0.5, plinth * 0.6, plinth, -d / 2 + 0.25, d / 2 - 0.4, 0.3)];
        }}
        m={m.main}
      />
      <Shape id={`feet${id}`} make={() => [-1, 1].flatMap((sx) => [-1, 1].map((sz) => drum(0.9, 0, 0.6, { x: sx * (w / 2 - 1.6), z: sz * (d / 2 - 1.5), seg: 20 })))} m={m.metal} />
      <Shape id={`bezel${id}`} make={() => dish(smooth([[R * 0.99, -0.3], [R * 1, 0.55], [R * 1.05, 0.85], [R * 1.11, 0.5], [R * 1.13, -0.4]], 18), 0, cy, face, 64)} m={m.metal} />
      <Shape id={`face${id}`} make={() => dish([[0, 0.1], [R, 0.1], [R, -0.2]], 0, cy, face, 56)} m={m.accent} />
      <mesh position={[0, cy, face + 0.12]} material={print}>
        <circleGeometry args={[R * 0.98, 56]} />
      </mesh>
      {/* ten past ten */}
      <Shape id={`hands${id}`} make={() => [hand(R * 0.5, R * 0.1, face + 0.2, Math.PI * 0.306, [0, cy]), hand(R * 0.78, R * 0.075, face + 0.3, -Math.PI / 3, [0, cy]), dish([[0, 0.24], [R * 0.05, 0.2], [R * 0.065, 0]], 0, cy, face + 0.25, 20)]} m={x.dark} shadow={false} />
      {/* domed glass over it, and the door for the movement behind */}
      <Shape id={`glass${id}`} make={() => dish(smooth([[0, 0.95], [R * 0.6, 0.8], [R * 1.0, 0.5]], 12), 0, cy, face, 48)} m={x.jar} shadow={false} />
      <Shape id={`door${id}`} make={() => [dish([[0, 0.3], [R * 0.8, 0.3], [R * 0.84, 0]], 0, cy, 0, 40).rotateY(Math.PI).translate(0, 0, -d / 2 + 0.55)]} m={m.metal} />
    </group>
  );
}

/* --------------------------------- Router --------------------------------- */

export function WifiRouter({ w, d, h, m, x }: Props) {
  const id = `${w},${d},${h}`;
  const t = Math.min(d * 0.46, 4.2);
  const y0 = 1;
  const r = Math.min(2.4, h * 0.18);
  const ribs = Math.max(8, Math.round((w * 0.8) / 0.9));
  return (
    <group>
      <Shape
        id={`body${id}`}
        make={() => [
          cut(roundedRect(-w / 2, w / 2, y0, h - 0.04, r), t, -t / 2, 0.9),
          // the foot, waisted where the body sits into it
          moulded([[0, 1], [0, 1], [0.35, 1], [0.6, 0.97], [1.1, 0.72], [1.7, 0.58]].map(([y, k]) => ({ y, rx: w * 0.33 * (0.7 + 0.3 * k), rz: (d / 2) * k, cx: 2, back: 2 * k, front: 2 * k })), { bottom: true, top: true }),
        ]}
        m={m.main}
      />
      {/* cooling slots along the top and behind */}
      <Shape
        id={`slots${id}`}
        make={() => [
          ...Array.from({ length: ribs }, (_, i) => block(-w * 0.4 + (i * w * 0.8) / (ribs - 1) - 0.16, -w * 0.4 + (i * w * 0.8) / (ribs - 1) + 0.16, h - 0.3, h, -t * 0.22, t * 0.22, 0.05)),
          ...Array.from({ length: 6 }, (_, i) => block(-w * 0.36, w * 0.36, h * 0.62 + i * h * 0.045, h * 0.62 + i * h * 0.045 + 0.3, -t / 2 - 0.02, -t / 2 + 0.2, 0.05)),
          // sockets: power, four for cables, and the reset pinhole
          ...[0, 1, 2, 3].map((i) => block(-w * 0.12 + i * 1.75, -w * 0.12 + i * 1.75 + 1.35, h * 0.24, h * 0.24 + 1.15, -t / 2 - 0.03, -t / 2 + 0.2, 0.05)),
          dish([[0, 0.05], [0.5, 0.05], [0.5, -0.1]], w * 0.3, h * 0.24 + 0.6, t / 2, 18).rotateY(Math.PI),
        ]}
        m={x.dark}
        shadow={false}
      />
      {/* the maker's line pressed into the front, and its lights */}
      <Shape id={`trim${id}`} make={() => [block(-w * 0.42, w * 0.42, h * 0.2, h * 0.2 + 0.09, t / 2 - 0.05, t / 2 + 0.02, 0.01)]} m={m.accent} shadow={false} />
      <Shape id={`marks${id}`} make={() => [0, 1, 2, 3].map((i) => dish([[0, 0.05], [0.17, 0.04], [0.2, 0]], -1.8 + i * 1.2, h * 0.36, t / 2 - 0.01, 14))} m={x.blue} shadow={false} />
      <Shape id={`waves${id}`} make={() => [0.7, 1.25, 1.8].map((q) => new THREE.TorusGeometry(q, 0.11, 6, 20, Math.PI / 2).rotateZ(Math.PI / 4).translate(0, h * 0.52, t / 2 + 0.02))} m={m.accent} shadow={false} />
    </group>
  );
}

/* -------------------------------- Projectors ------------------------------- */

export function ProjectorBox({ w, d, h, m, x }: Props) {
  const on = usePieceOn();
  const id = `${w},${d},${h}`;
  const r = h * 0.3;
  // the picture is thrown from here (see lensOf in lib/furniture/projection.ts)
  const [cx, cy] = [w * 0.22, h / 2 + 0.4];
  const f = d / 2 - 1;
  const seam = 0.9 + (h - 0.9) * 0.58;
  const slots = 8;
  return (
    <group>
      <Shape id={`case${id}`} make={() => [shell(-w / 2, w / 2, 0.9, seam - 0.06, -d / 2, f, 2.6, 0.15, 0.9), shell(-w / 2, w / 2, seam + 0.06, h, -d / 2, f, 2.6, 1.3, 0.15)]} m={m.main} />
      <Shape
        id={`dark${id}`}
        make={() => [
          shell(-w / 2 + 0.15, w / 2 - 0.15, seam - 0.4, seam + 0.4, -d / 2 + 0.15, f - 0.15, 2.45, 0.1),
          ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => drum(1.2, 0, 1, { x: sx * (w / 2 - 3.2), z: sz * (d / 2 - 3.6), seg: 20 }))),
          // warm air out of the front and both sides
          ...Array.from({ length: slots }, (_, i) => block(-w / 2 + 3, -w * 0.02, h * 0.2 + (i * (seam - 0.7 - h * 0.2)) / slots, h * 0.2 + (i * (seam - 0.7 - h * 0.2)) / slots + h * 0.022, f - 0.3, f + 0.03, 0.03)),
          ...[-1, 1].flatMap((s) => Array.from({ length: 12 }, (_, i) => block(s * (w / 2) - 0.03, s * (w / 2) + 0.03, h * 0.26, h * 0.5, -d * 0.3 + i * d * 0.045, -d * 0.3 + i * d * 0.045 + 0.5, 0.02))),
          // sockets behind
          block(-w * 0.32, -w * 0.32 + 1.9, h * 0.24, h * 0.24 + 0.7, -d / 2 - 0.02, -d / 2 + 0.2, 0.04),
          block(-w * 0.2, -w * 0.2 + 1.9, h * 0.24, h * 0.24 + 0.7, -d / 2 - 0.02, -d / 2 + 0.2, 0.04),
          block(w * 0.2, w * 0.2 + 2.8, h * 0.2, h * 0.2 + 2, -d / 2 - 0.02, -d / 2 + 0.2, 0.04),
          dish([[0, 0.05], [0.6, 0.04], [0.65, 0]], -w * 0.36, h * 0.77, f, 18),
        ]}
        m={x.dark}
      />
      {/* the lens: a deep hood, a ribbed focus ring, and glass set back inside it */}
      <Shape id={`hood${id}`} make={() => [dish([[r * 0.98, -0.5], [r * 1.02, 0.35], [r * 1.1, 0.95], [r * 1.18, 1], [r * 1.24, 0.85], [r * 1.26, -0.3]], cx, cy, f, 56), ...Array.from({ length: 36 }, (_, i) => block(-0.09, 0.09, r * 1.0, r * 1.05, -0.2, 0.4, 0.02).rotateZ((i / 36) * Math.PI * 2).translate(cx, cy, f))]} m={m.accent} />
      <Shape id={`rim${id}`} make={() => dish([[r * 0.9, 0], [r * 0.92, 0.3], [r * 0.99, 0.3], [r, 0]], cx, cy, f, 48)} m={x.steel} />
      <Shape id={`lens${id}`} make={() => dish(smooth([[0, 0.55], [r * 0.5, 0.42], [r * 0.92, 0]], 12), cx, cy, f + 0.05, 40)} m={on ? x.beam : x.lens} shadow={false} />
      {/* the buttons on top */}
      <Shape id={`keys${id}`} make={() => [new THREE.TorusGeometry(1.35, 0.2, 8, 32).rotateX(Math.PI / 2).translate(-w * 0.24, h - 0.08, -d * 0.12), drum(0.72, h - 0.12, 0.2, { x: -w * 0.24, z: -d * 0.12, seg: 24 }), ...[0, 1, 2].map((i) => drum(0.45, h - 0.12, 0.2, { x: -w * 0.08 + i * 1.7, z: -d * 0.12, seg: 18 }))]} m={x.steel} shadow={false} />
      <Shape id={`lamp${id}`} make={() => [drum(0.16, h - 0.02, 0.05, { x: -w * 0.38, z: -d * 0.12, seg: 12 })]} m={x.blue} shadow={false} />
    </group>
  );
}

/** A little drum on a cradle, tipped to any angle by hand: the kind you carry from room to room. */
export function PortableProjector({ w, d, h, m, x }: Props) {
  const on = usePieceOn();
  const id = `${w},${d},${h}`;
  const r = barrelRadius({ widthCm: w, heightCm: h });
  const y = h - r;
  const arm = Math.min(1.4, (w / 2 - r) * 0.8);
  const f = d / 2;
  const reach = Math.min(d * 0.17, r * 0.5);
  return (
    <group>
      <Shape
        id={`stand${id}`}
        make={() => [
          moulded([{ y: 0, k: 0.97 }, { y: 0, k: 0.97 }, { y: 0.3, k: 1 }, { y: 1.1, k: 1 }, { y: 1.5, k: 0.97 }, { y: 1.75, k: 0.88 }].map(({ y: yy, k }) => ({ y: yy, rx: (w / 2) * k, rz: (d / 2) * k })), { bottom: true, top: true }),
          block(-w / 2 + 0.3, w / 2 - 0.3, 1.4, 2.8, -reach * 0.9, reach * 0.9, 0.6),
          // arms with round heads, where the drum turns
          ...[-1, 1].map((s) => {
            const o = new THREE.Shape();
            o.moveTo(-reach, 1.6);
            o.lineTo(reach, 1.6);
            o.lineTo(reach, y);
            o.absarc(0, y, reach, 0, Math.PI, false);
            o.lineTo(-reach, 1.6);
            return cut(o, arm, 0, 0.35).rotateY(Math.PI / 2).translate(s > 0 ? w / 2 - arm - 0.14 : -w / 2 + 0.14, 0, 0);
          }),
        ]}
        m={m.main}
      />
      <Shape id={`pins${id}`} make={() => [tube([[-w / 2 + 0.6, y, 0], [w / 2 - 0.6, y, 0]], 0.8, { seg: 22 }), ...[-1, 1].map((s) => facing([[0, 0], [reach * 0.62, 0], [reach * 0.62, 0.12], [0, 0.12]], 0, 0, 0, 28).rotateY((s * Math.PI) / 2).translate(s * (w / 2 - 0.12), y, 0))]} m={x.steel} />
      <Shape id={`drum${id}`} make={() => facing([...smooth([[0, -f + 0.3], [r * 0.7, -f + 0.35], [r * 0.93, -f + 0.9], [r, -f + 2.2]], 16), [r, -d * 0.16], [r, -d * 0.16], [r * 0.985, -d * 0.155], [r * 0.985, -d * 0.145], [r, -d * 0.14], [r, -d * 0.14], ...smooth([[r, f - 1.6], [r * 0.985, f - 0.8], [r * 0.93, f - 0.45]], 8)] as P2[], 0, y, 0, 64)} m={m.main} />
      <Shape id={`front${id}`} make={() => dish(smooth([[r * 0.46, 0.05], [r * 0.7, 0.3], [r * 0.93, 0.5]], 10), 0, y, f - 0.95, 56)} m={m.accent} />
      <Shape id={`rim${id}`} make={() => dish([[r * 0.37, -0.1], [r * 0.39, 0.55], [r * 0.47, 0.6], [r * 0.5, 0]], 0, y, f - 0.95, 48)} m={x.steel} />
      <Shape id={`lens${id}`} make={() => dish(smooth([[0, 0.5], [r * 0.2, 0.42], [r * 0.385, 0.05]], 10), 0, y, f - 0.8, 40)} m={on ? x.beam : x.lens} shadow={false} />
      {/* the speaker's holes round the back */}
      <Shape
        id={`holes${id}`}
        make={() =>
          [0, 1, 2, 3, 4].flatMap((row) =>
            Array.from({ length: 40 }, (_, i) => {
              const a = ((i + (row % 2) / 2) / 40) * Math.PI * 2;
              return new THREE.CircleGeometry(0.2, 6).translate(0, 0, r * 1.002).rotateY(a).rotateX(Math.PI / 2).translate(0, y, -d * 0.2 - row * 0.62);
            }),
          )
        }
        m={x.dark}
        shadow={false}
      />
      <Shape id={`keys${id}`} make={() => [-1, 0, 1].map((i) => drum(0.38, h - 0.1, 0.1, { x: i * 1.3, z: d * 0.1, seg: 16 }).translate(0, i ? -(1.3 * 1.3) / (2 * r) : 0, 0))} m={x.steel} shadow={false} />
    </group>
  );
}

/* ------------------------------- Robot vacuum ------------------------------ */

export function RobotVacuum({ w, d, h, m, x }: Props) {
  const id = `${w},${d},${h}`;
  const dockD = d * 0.34;
  const r = Math.min(w / 2, (d - dockD * 0.55) / 2);
  const cz = d / 2 - r;
  const [a, back, front] = [w * 0.45, -d / 2, -d / 2 + dockD];
  const lid = h * 0.84;
  return (
    <group>
      {/* the dock: a bin tower over a bay the vacuum backs into, with a ramp to climb */}
      <Shape id={`dock${id}`} make={() => [shell(-a, a, h * 0.3, lid - 0.12, back, front, 3.2, 0.15, 0.8), shell(-a, a, lid + 0.12, h, back, front, 3.2, 1.6, 0.15), block(-a, a, 0, h * 0.34, back, back + dockD * 0.4, 0.6), ...[-1, 1].map((s) => block(s > 0 ? a - 1.4 : -a, s > 0 ? a : -a + 1.4, 0, h * 0.34, back + 0.4, front - 1.2, 0.6))]} m={m.main} />
      <Shape id={`seam${id}`} make={() => shell(-a + 0.2, a - 0.2, lid - 0.4, lid + 0.4, back + 0.2, front - 0.2, 3, 0.1)} m={x.dark} />
      <Shape id={`ramp${id}`} make={() => [
        moulded([[0, 0], [0, 0], [0.5, 0], [0.9, 0.6], [1, 1.4]].map(([y, i]) => ({ y, z: (back + cz) / 2, rx: a - i, rz: (cz - back) / 2 - i, cx: 2, back: 0.5, front: 2 })), { bottom: true, top: true }),
        ...Array.from({ length: 9 }, (_, i) => block(-a * 0.7, a * 0.7, 0.9, 1.15, back + dockD * 0.5 + i * 0.9, back + dockD * 0.5 + i * 0.9 + 0.35, 0.08)),
      ]} m={m.accent} />
      <Shape id={`strip${id}`} make={() => block(-w * 0.12, w * 0.12, h * 0.72, h * 0.72 + 0.35, front - 0.1, front + 0.03, 0.05)} m={x.blue} shadow={false} />
      {/* the vacuum: a sprung bumper round the front half, a lid with a seam, its turret and buttons */}
      <Shape id={`body${id}`} make={() => turned([[0, 1.4], [r * 0.9, 1.4], [r * 0.9, 1.4], ...smooth([[r * 0.955, 1.9], [r * 0.965, 4], [r * 0.965, 6.6], [r * 0.95, 7.4], [r * 0.9, 7.85]], 14), [r * 0.87, 7.9], [r * 0.87, 7.9], [r * 0.868, 7.7], [r * 0.862, 7.7], [r * 0.86, 7.95], [r * 0.86, 7.95], [r * 0.5, 8.12], [0, 8.18]] as P2[], 72, [0, 0, cz])} m={m.main} />
      <Shape id={`bumper${id}`} make={() => sweep([[r * 0.95, 1.9], [r * 0.99, 1.9], [r, 2.3], [r, 6], [r * 0.985, 6.4], [r * 0.95, 6.4], [r * 0.95, 1.9]], -1.75, 3.5, 64).translate(0, 0, cz)} m={m.accent} />
      <Shape id={`eye${id}`} make={() => sweep([[r * 0.99, 3.9], [r * 1.003, 3.9], [r * 1.003, 5.1], [r * 0.99, 5.1]], -0.22, 0.44, 12).translate(0, 0, cz)} m={x.lens} shadow={false} />
      <Shape id={`turret${id}`} make={() => [turned([[r * 0.25, 8], [r * 0.25, 8.4], [r * 0.2, 8.5], [r * 0.2, 9.35], [r * 0.24, 9.45], [r * 0.24, 9.8], [r * 0.225, 10], [r * 0.225, 10], [0, 10.05]], 40, [0, 0, cz - r * 0.25])]} m={m.accent} />
      <Shape id={`keys${id}`} make={() => [drum(r * 0.095, 8.0, 0.25, { z: cz + r * 0.42, seg: 26 }), drum(r * 0.055, 8.0, 0.22, { x: r * 0.2, z: cz + r * 0.42, seg: 20 })]} m={x.steel} shadow={false} />
      {/* wheels, and the little brush that sweeps the corners */}
      <Shape id={`under${id}`} make={() => [...[-1, 1].map((s) => drum(1.7, 0, 1.6, { seg: 24 }).rotateZ(Math.PI / 2).translate(s * r * 0.62 + 0.8, 1.9, cz)), ...[0, 1, 2].map((i) => { const q = (i / 3) * Math.PI * 2 + 0.4; const [bx, bz] = [r * 0.64, cz + r * 0.64]; return tube([[bx, 1.2, bz], [bx + Math.cos(q) * r * 0.3, 0.35, bz + Math.sin(q) * r * 0.3]], 0.14, { seg: 6 }); })]} m={x.cone} />
    </group>
  );
}

/* ------------------------------- Air purifier ------------------------------ */

export function AirPurifier({ w, d, h, m, x }: Props) {
  const id = `${w},${d},${h}`;
  const r = Math.min(w, d) / 2;
  const [y0, y1] = [h * 0.05, h * 0.63];
  const ribs = 64;
  return (
    <group scale={[w / (2 * r), 1, d / (2 * r)]}>
      <Shape id={`foot${id}`} make={() => [drum(r * 0.88, 0, h * 0.045), turned([[r * 0.9, y1 - 0.2], [r * 0.93, y1 - 0.2], [r * 0.93, y1 + 0.5], [r * 0.9, y1 + 0.5]], 56)]} m={x.dark} />
      <Shape id={`filter${id}`} make={() => turned([[r * 0.935, y0], [r * 0.935, y1]], 64)} m={m.accent} />
      {/* fine upright ribs that the air is drawn in between, held by a hoop top and bottom */}
      <Shape
        id={`body${id}`}
        make={() => [
          ...Array.from({ length: ribs }, (_, i) => block(-0.28, 0.28, y0 + 0.4, y1 - 0.4, r * 0.93, r * 0.985, 0.12).rotateY((i / ribs) * Math.PI * 2)),
          turned([[r * 0.9, y0 - 0.3], [r * 0.975, y0 - 0.3], [r * 0.99, y0], [r * 0.99, y0 + 0.7], [r * 0.93, y0 + 0.9]], 64),
          turned([[0, y1 + 0.3], [r * 0.985, y1 + 0.3], [r * 0.985, y1 + 0.3], ...smooth([[r, y1 + 0.8], [r, h * 0.9], [r * 0.99, h * 0.965], [r * 0.94, h * 0.992], [r * 0.86, h]], 18), [r * 0.8, h * 0.992], [r * 0.78, h * 0.965]] as P2[], 64),
        ]}
        m={m.main}
      />
      {/* the outlet: a well with blades across it, and the display in the middle */}
      <Shape id={`well${id}`} make={() => turned([[r * 0.79, h * 0.985], [r * 0.76, h * 0.955], [0, h * 0.95]].reverse() as P2[], 48)} m={x.cone} />
      <Shape id={`blades${id}`} make={() => Array.from({ length: 40 }, (_, i) => block(-0.1, 0.1, h * 0.958, h * 0.988, r * 0.32, r * 0.79, 0.04).rotateY((i / 40) * Math.PI * 2))} m={m.main} />
      <Shape id={`hub${id}`} make={() => turned([[r * 0.34, h * 0.955], [r * 0.34, h * 0.985], [r * 0.32, h * 0.995], [r * 0.32, h * 0.995], [0, h * 0.995]], 44)} m={x.vinyl} />
      <Shape id={`ring${id}`} make={() => [new THREE.TorusGeometry(r * 0.25, 0.11, 6, 44).rotateX(Math.PI / 2).translate(0, h * 0.995, 0), sweep([[r * 0.99, h * 0.8], [r * 1.003, h * 0.8], [r * 1.003, h * 0.8 + 0.35], [r * 0.99, h * 0.8 + 0.35]], -0.1, 0.2, 6)]} m={x.blue} shadow={false} />
    </group>
  );
}

/* ----------------------------------- Fan ---------------------------------- */

export function TowerFan({ w, d, h, m, x }: Props) {
  const id = `${w},${d},${h}`;
  const r = Math.min(w, d) / 2;
  const b = r * 0.5;
  const foot = 2.2;
  const base = foot + h * 0.05;
  const [y0, y1] = [h * 0.17, h * 0.88];
  // how far round the front the grille reaches either way
  const half = 0.85;
  const fins = Math.max(12, Math.round((y1 - y0) / 1.7));
  return (
    <group>
      <group scale={[w / (2 * r), 1, d / (2 * r)]}>
        <Shape id={`foot${id}`} make={() => turned([[0, 0], [r * 0.97, 0], [r * 0.97, 0], ...smooth([[r, 0.4], [r * 0.98, 1], [r * 0.8, 1.6], [r * 0.45, foot]], 18), [0, foot]] as P2[], 64)} m={m.main} />
      </group>
      <Shape id={`neck${id}`} make={() => [turned([[b * 0.72, foot - 0.4], [b * 0.66, foot + 0.5], [b * 0.66, base]], 36), turned([[0, h - 0.25], [b * 0.7, h - 0.25], [b * 0.7, h - 0.25], [b * 0.7, h - 0.05], [b * 0.66, h], [0, h]], 40)]} m={m.accent} />
      {/* the column: whole at the bottom and the top, open at the front between */}
      <Shape
        id={`column${id}`}
        make={() => [
          turned([[b * 0.6, base], [b * 0.94, base], [b * 0.94, base], ...smooth([[b * 0.98, base + 0.3], [b, base + 1]], 5), [b, y0], [b, y0], [0, y0]] as P2[], 48),
          sweep([[b * 0.88, y0 - 0.01], [b, y0 - 0.01], [b, y1 + 0.01], [b * 0.88, y1 + 0.01], [b * 0.88, y0 - 0.01]], half, Math.PI * 2 - half * 2, 44),
          turned([[0, y1], [b, y1], [b, y1], ...smooth([[b, h - 2.4], [b * 0.97, h - 0.9], [b * 0.86, h - 0.2], [b * 0.7, h - 0.12]], 14)] as P2[], 48),
          // the cut edges either side of the grille
          ...[-1, 1].map((s) => tube([[s * Math.sin(half) * b * 0.945, y0, Math.cos(half) * b * 0.945], [s * Math.sin(half) * b * 0.945, y1, Math.cos(half) * b * 0.945]], b * 0.05, { seg: 12 })),
        ]}
        m={m.main}
      />
      {/* the long blower behind the grille */}
      <Shape id={`dark${id}`} make={() => [sweep([[b * 0.87, y1], [b * 0.87, y0]], half, Math.PI * 2 - half * 2, 32), drum(b * 0.5, y0, y1 - y0, { seg: 24 })]} m={x.cone} shadow={false} />
      <Shape id={`blower${id}`} make={() => Array.from({ length: 16 }, (_, i) => block(-0.08, 0.08, y0 + 0.2, y1 - 0.2, b * 0.5, b * 0.68, 0.03).rotateY((i / 16) * Math.PI * 2))} m={x.driver} shadow={false} />
      <Shape
        id={`fins${id}`}
        make={() => [
          ...Array.from({ length: fins }, (_, i) => {
            const y = y0 + ((i + 0.5) * (y1 - y0)) / fins;
            return sweep([[b * 0.86, y - 0.14], [b * 0.97, y - 0.2], [b * 0.97, y + 0.06], [b * 0.86, y + 0.14], [b * 0.86, y - 0.14]], -half * 0.97, half * 1.94, 14);
          }),
          ...[-1, 0, 1].map((s) => tube([[Math.sin(s * half * 0.5) * b * 0.9, y0, Math.cos(s * half * 0.5) * b * 0.9], [Math.sin(s * half * 0.5) * b * 0.9, y1, Math.cos(s * half * 0.5) * b * 0.9]], 0.16, { seg: 8 })),
        ]}
        m={m.accent}
      />
      {/* its display, and the buttons on top */}
      <Shape id={`panel${id}`} make={() => sweep([[b * 0.99, h * 0.9], [b * 1.004, h * 0.9], [b * 1.004, h * 0.94], [b * 0.99, h * 0.94]], -0.5, 1, 14)} m={x.vinyl} shadow={false} />
      <Shape id={`digits${id}`} make={() => [-0.3, -0.12, 0.06, 0.24].map((q) => sweep([[b, h * 0.916], [b * 1.012, h * 0.916], [b * 1.012, h * 0.923], [b, h * 0.923]], q, 0.09, 3))} m={x.blue} shadow={false} />
    </group>
  );
}
