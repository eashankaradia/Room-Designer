import * as THREE from "three";
import { BELLS, FIGURE, FIGURES, KEYPAD, KICK_CM, LETTERS, PLAQUE_CM, POST_BOX, WALL_FIGURE, numberOf, type OnLeaf, type OnWall } from "@/lib/doorFittings";
import type { DoorFittings } from "@/lib/types";
import type { Kit } from "./joinery";

/** Everything here is one of these: the metal of the handles, black glass or plastic, white, or the lit ring of a bell. */
export type FittingKits = Record<"metal" | "dark" | "white" | "lit", Kit>;

/** How far below the face of a door its panels are: things start here, so they reach whatever is behind them. */
const DEEP = 1.2;

/** Figures `high` tall round (x, y), read from the side `out` points to. */
function figures(k: Kit, text: string, x: number, y: number, z: number, out: 1 | -1, high = FIGURE.high, r = 0.5) {
  const s = high / FIGURE.high;
  [...text].forEach((c, i) => {
    const from = (i - (text.length - 1) / 2) * FIGURE.step * s - (FIGURE.wide * s) / 2;
    for (const stroke of FIGURES[c] ?? []) {
      const pts = stroke.map(([u, v]) => [x + out * (from + u * FIGURE.wide * s), y + (v - 0.5) * high, z] as const);
      if (pts.length > 2) k.bent(pts, r, 8);
      else {
        k.rod(pts[0], pts[1], r, 8);
        for (const p of pts) k.add(new THREE.SphereGeometry(r, 8, 6), ...p);
      }
    }
  });
}

/** What is on one leaf, centred on the origin. `dir`: the way its free edge points; `out`: the way outdoors is along z. */
export function fittingsOnLeaf(k: FittingKits, at: OnLeaf, f: DoorFittings, { width, height, depth, dir, out }: { width: number; height: number; depth: number; dir: 1 | -1; out: 1 | -1 }) {
  const face = (out * depth) / 2;
  const back = -face;
  const y = (v: number) => v - height / 2;
  /** A box standing `a` to `b` proud of the face, outdoors or indoors. */
  const on = (kit: Kit, x0: number, x1: number, y0: number, y1: number, a: number, b: number, ease?: number, inside = false) => kit.box(x0, x1, y0, y1, inside ? back - out * a : face + out * a, inside ? back - out * b : face + out * b, ease);
  const edge = dir * (width / 2 - 6);
  if (at.post) {
    const [hx, hy] = at.post.upright ? [LETTERS.high / 2 - 0.3, LETTERS.long / 2] : [LETTERS.long / 2, LETTERS.high / 2];
    const [cx, cy] = [at.post.upright ? edge : 0, y(at.post.y)];
    for (const inside of [false, true]) {
      on(k.metal, cx - hx, cx + hx, cy - hy, cy + hy, 0, 0.4, 0.15, inside);
      // the flap, with a dark line of shadow round it
      on(k.dark, cx - hx + 1.1, cx + hx - 1.1, cy - hy + 1.1, cy + hy - 1.1, 0.3, 0.45, 0, inside);
      on(k.metal, cx - hx + 1.35, cx + hx - 1.35, cy - hy + 1.35, cy + hy - 1.35, 0.3, 0.85, 0.25, inside);
    }
  }
  if (at.kickPlate !== undefined) on(k.metal, -width / 2 + 3, width / 2 - 3, y(at.kickPlate), y(at.kickPlate + KICK_CM), 0, 0.45, 0.1);
  if (at.peephole !== undefined) {
    const v = y(at.peephole);
    for (const [z, s] of [[face, out], [back, -out]]) {
      k.metal.rod([0, v, z - s * DEEP], [0, v, z + s * 0.45], 1.3, 24, 1.15);
      k.dark.rod([0, v, z], [0, v, z + s * 0.52], 0.75, 20);
    }
  }
  if (at.knocker !== undefined) knocker(k.metal, f.knocker!, y(at.knocker), face, out);
  if (at.number !== undefined) {
    figures(k.metal, numberOf(f), 0, y(at.number), face + out * 0.35, out);
    // pins that hold the figures off a panel, which is lower than the face
    [...numberOf(f)].forEach((c, i, all) => {
      const [u, v] = FIGURES[c][0][0];
      const px = out * ((i - (all.length - 1) / 2) * FIGURE.step + (u - 0.5) * FIGURE.wide);
      k.metal.rod([px, y(at.number!) + (v - 0.5) * FIGURE.high, face - out * DEEP], [px, y(at.number!) + (v - 0.5) * FIGURE.high, face + out * 0.35], 0.3, 6);
    });
  }
  if (at.lock !== undefined && f.lock === "latch") {
    // by the edge, clear of a long bar
    const [x, v] = [dir * (width / 2 - 3.6), y(at.lock)];
    k.metal.rod([x, v, face], [x, v, face + out * 0.7], 2.1, 28, 1.9);
    k.dark.box(x - 0.12, x + 0.12, v - 0.7, v + 0.7, face + out * 0.6, face + out * 0.76, 0);
    // the case it is worked by indoors
    on(k.metal, x - 2.6, x + 2.6, v - 4, v + 4, 0, 2.4, 0.4, true);
    k.metal.rod([x, v, back - out * 2.3], [x, v, back - out * 3.4], 1.4, 20);
  }
  if (at.lock !== undefined && f.lock === "keypad") {
    const [w, h] = [KEYPAD.wide / 2, KEYPAD.high / 2];
    const v = y(at.lock);
    on(k.metal, edge - w, edge + w, v - h, v + h, 0, 1.6, 0.5);
    on(k.dark, edge - w + 0.4, edge + w - 0.4, v - h + 0.4, v + h - 0.4, 1.4, 1.8, 0.1);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) k.white.rod([edge + (c - 1) * 1.7, v + 4.6 - r * 2.7, face + out * 1.7], [edge + (c - 1) * 1.7, v + 4.6 - r * 2.7, face + out * 1.86], 0.36, 10);
    on(k.dark, edge - w, edge + w, v - h, v + h, 0, 2.6, 0.5, true);
    k.metal.box(edge - 0.6, edge + 0.6, v - 1.8, v + 1.8, back - out * 2.5, back - out * 4, 0.25);
  }
}

function knocker(k: Kit, kind: NonNullable<DoorFittings["knocker"]>, y: number, face: number, out: 1 | -1) {
  const z = (d: number) => face + out * d;
  const boss = (v: number, r: number, d: number) => k.rod([0, v, z(-DEEP)], [0, v, z(d)], r, 24, r * 0.88);
  if (kind === "ring") {
    boss(y + 5.6, 2.6, 0.8);
    k.add(new THREE.SphereGeometry(1.5, 18, 12), 0, y + 5.6, z(1));
    k.add(new THREE.TorusGeometry(3.4, 0.6, 12, 32), 0, y + 1.6, z(1.5));
    boss(y - 2.4, 1.1, 0.95);
  } else if (kind === "bar") {
    boss(y + 6, 1.9, 0.6);
    boss(y - 6, 1.5, 0.6);
    k.rod([0, y + 6, z(0.4)], [0, y + 6, z(2.6)], 0.9, 16);
    k.box(-1.3, 1.3, y - 7.6, y + 7.6, z(1.7), z(2.8), 0.35);
    k.rod([0, y - 6, z(0.6)], [0, y - 6, z(1.8)], 1.1, 16);
  } else {
    // a scrolled handle like the letter S, hanging from an urn
    const urn = new THREE.LatheGeometry([[0, -3], [0.9, -2.8], [0.6, -2.1], [2, -0.8], [2.5, 0.8], [2.1, 1.7], [1.2, 2], [1.5, 2.4], [0.5, 2.9], [0, 3.6]].map(([r, v]) => new THREE.Vector2(r, v)), 28);
    urn.scale(1, 1, 0.55);
    k.add(urn, 0, y + 4.6, z(0.7));
    boss(y + 4.6, 1.2, 0.6);
    for (const s of [-1, 1]) k.bent([[s * 1.9, y + 5, z(1.2)], [s * 3.4, y + 2.6, z(1.6)], [s * 3.1, y - 1.2, z(1.9)], [s * 1.7, y - 4, z(2)], [0, y - 5.6, z(2)]], 0.55, 10);
    k.add(new THREE.SphereGeometry(1.35, 18, 12), 0, y - 5.8, z(2));
    boss(y - 5.8, 1.6, 0.9);
  }
}

/** What is on the wall beside a door, on its outdoor face at `face`. Outdoors is towards lower z. */
export function fittingsOnWall(k: FittingKits, at: OnWall, f: DoorFittings, face: number) {
  const box = (kit: Kit, x: number, y: number, w: number, h: number, a: number, b: number, ease?: number) => kit.box(x - w / 2, x + w / 2, y - h / 2, y + h / 2, face - a, face - b, ease);
  const disc = (kit: Kit, x: number, y: number, r: number, a: number, b: number, r1 = r) => kit.rod([x, y, face - a], [x, y, face - b], r, 28, r1);
  if (at.bell) {
    const { x, y } = at.bell;
    const { wide, high } = BELLS[f.bell!];
    if (f.bell === "push") {
      disc(k.metal, x, y, wide / 2, -0.5, 0.7, wide / 2 - 0.3);
      disc(k.metal, x, y, wide / 2 - 0.9, 0.6, 1.2, wide / 2 - 1.2);
      disc(k.white, x, y, 1.05, 1.1, 1.75, 0.95);
    } else {
      const slim = f.bell === "videoSlim";
      box(k.dark, x, y, wide, high, -0.5, 2.4, 0.5);
      // the lower half has a plate in the metal of the handles
      if (!slim) box(k.metal, x, y - high * 0.22, wide - 0.5, high * 0.5, 2.2, 2.6, 0.2);
      const eye = y + high * (slim ? 0.32 : 0.27);
      disc(k.metal, x, eye, slim ? 1.45 : 1.7, 2.3, 2.75);
      disc(k.dark, x, eye, slim ? 1.15 : 1.35, 2.6, 2.95, 0.9);
      const push = y - high * (slim ? 0.26 : 0.22);
      k.lit.add(new THREE.TorusGeometry(slim ? 1.25 : 1.6, 0.2, 8, 32), x, push, face - (slim ? 2.45 : 2.65));
      disc(k.dark, x, push, slim ? 1.05 : 1.4, 2.3, slim ? 2.6 : 2.85);
    }
  }
  if (at.box) {
    const { x, y } = at.box;
    const { wide, high, deep } = POST_BOX;
    box(k.dark, x, y - 1, wide, high - 2, -0.5, deep, 0.5);
    // a lid that sheds the rain, over the slot
    k.dark.bar("x", [[face + 0.5, y + high / 2 - 2.2], [face + 0.5, y + high / 2 + 1.2], [face - deep - 1.4, y + high / 2 - 2.4], [face - deep - 1.4, y + high / 2 - 3.6], [face - deep, y + high / 2 - 3]], x - wide / 2 - 0.7, x + wide / 2 + 0.7);
    box(k.metal, x, y + high * 0.27, wide - 6, 3.4, deep - 0.1, deep + 0.35, 0.15);
    disc(k.metal, x, y - high * 0.12, 1.1, deep - 0.1, deep + 0.4);
  }
  if (at.number) {
    const { x, y, wide } = at.number;
    const plaque = f.numberAt === "plaque";
    if (plaque) {
      box(k.dark, x, y, wide, PLAQUE_CM, -0.5, 1.2, 0.3);
      for (const s of [-1, 1]) disc(k.metal, x + s * (wide / 2 - 1.5), y, 0.55, 1.1, 1.5);
    }
    figures(plaque ? k.white : k.metal, numberOf(f), x, y, face - (plaque ? 1.3 : 0.45), -1, plaque ? 6.6 : FIGURE.high * WALL_FIGURE, plaque ? 0.42 : 0.85);
  }
}

/** The long bar a modern front door is pulled by, between two heights from the leaf's foot. */
export function longBar(k: Kit, x: number, [from, to]: [number, number], height: number, face: number, out: 1 | -1) {
  const [a, b] = [from - height / 2, to - height / 2];
  for (const v of [a + 10, b - 10]) k.rod([x, v, face], [x, v, face + out * 5], 0.9, 16);
  k.rod([x, a, face + out * 5.4], [x, b, face + out * 5.4], 1.4, 20);
}
