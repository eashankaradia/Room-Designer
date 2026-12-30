"use client";

import * as React from "react";
import * as THREE from "three";
import { mulberry32 } from "@/lib/materials/patterns";
import { joined } from "./shaping";

/**
 * Books that look like books: two boards, a rounded spine with its title, and
 * a block of pages set in from the edges. However many there are, they are a
 * mesh of covers, one of pages and one of lettering.
 */

export interface Book {
  /** The middle of its base. */
  at: [number, number, number];
  /** Thickness, height and depth, standing up. */
  size: [number, number, number];
  color: string;
  /** Lying flat with its front cover up, its spine to the front (its height then runs along X). */
  flat?: boolean;
  /** Turned about the upright axis, radians. */
  turn?: number;
  /** Leaning over sideways, radians, on the bottom corner it leans towards. */
  lean?: number;
  /** Showing its front cover to the room instead of its spine. */
  faceOut?: boolean;
  /** Covered in the piece's own material. */
  own?: "main" | "accent";
}

const TITLES = ["THE LONG GARDEN", "NORTH LIGHT", "Salt & Stone", "A HOUSE BY THE SEA", "Small Hours", "THE ORCHARD", "MAPS OF HOME", "Winter Kitchen"];
const NAMES = ["E. MARLOW", "J. HALE", "R. Winslow", "A. FENN", "T. Ashby", "M. CORRAN", "L. PRYCE", "S. Holt"];
const COVERS = 4;

let ink: THREE.CanvasTexture | null = null;
/** Lettering, white on nothing: eight spines side by side on the left, four front covers on the right. */
function lettering() {
  if (ink || typeof document === "undefined") return ink;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#fff";
  c.textBaseline = "middle";
  c.textAlign = "center";
  TITLES.forEach((t, i) => {
    c.save();
    c.translate(i * 64 + 32, 0);
    for (const y of i % 2 ? [26, 36, 470, 480] : [30, 474]) c.fillRect(-32, y, 64, i % 2 ? 4 : 8);
    if (i % 3 === 0) c.fillRect(-10, 488, 20, 8);
    c.rotate(Math.PI / 2);
    c.font = `${i % 3 === 1 ? "bold " : ""}${t.length > 15 ? 28 : 36}px Georgia, "Times New Roman", serif`;
    c.fillText(t, 205, 0, 300);
    c.font = "22px Georgia, serif";
    c.fillText(NAMES[i], 410, 0, 100);
    c.restore();
  });
  for (let i = 0; i < COVERS; i++) {
    c.save();
    c.translate(512 + (i % 2) * 256, Math.floor(i / 2) * 256);
    c.strokeStyle = "#fff";
    c.lineWidth = 5;
    if (i % 2 === 0) c.strokeRect(22, 22, 212, 212);
    const words = TITLES[i * 2 + 1].split(" ");
    c.font = "bold 36px Georgia, serif";
    words.forEach((w, k) => c.fillText(w, 128, 74 + k * 38, 180));
    if (i % 2) {
      c.beginPath();
      c.arc(128, 176, 24, 0, 7);
      c.fill();
    }
    c.font = "19px Georgia, serif";
    c.fillText(NAMES[i], 128, 216);
    c.restore();
  }
  ink = new THREE.CanvasTexture(canvas);
  ink.colorSpace = THREE.SRGBColorSpace;
  ink.anisotropy = 8;
  return ink;
}

let paper: THREE.CanvasTexture | null = null;
/** The edges of a few hundred pages. */
function pageEdges() {
  if (paper || typeof document === "undefined") return paper;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 8;
  const c = canvas.getContext("2d")!;
  const r = mulberry32(4);
  for (let x = 0; x < 128; x++) {
    const v = 190 + Math.floor(r() * 65);
    c.fillStyle = `rgb(${v},${v},${v})`;
    c.fillRect(x, 0, 1, 8);
  }
  paper = new THREE.CanvasTexture(canvas);
  paper.colorSpace = THREE.SRGBColorSpace;
  paper.wrapS = paper.wrapT = THREE.RepeatWrapping;
  paper.anisotropy = 8;
  return paper;
}

let mats: { cover: THREE.MeshStandardMaterial; pages: THREE.MeshStandardMaterial; ink: THREE.MeshStandardMaterial } | null = null;
const bookMats = () =>
  (mats ??= {
    cover: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }),
    pages: new THREE.MeshStandardMaterial({ color: "#f3ecdc", map: pageEdges(), roughness: 0.95 }),
    ink: new THREE.MeshStandardMaterial({ vertexColors: true, map: lettering(), alphaTest: 0.4, roughness: 0.45 }),
  });

const ARC = 6;

/** One standing book, its spine to +Z, the middle of its base at the origin. */
function parts(t: number, h: number, d: number, style: number, cover: number) {
  const board = Math.min(0.28, t * 0.16);
  const swell = Math.min(0.6, t * 0.16);
  const zs = d / 2 - swell;
  const lip = Math.min(0.35, h * 0.02);
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  // the spine is a shallow curve from board to board, with thickness
  const curve = (out: number, reach = t / 2) => Array.from({ length: ARC + 1 }, (_, i) => {
    const a = -1 + (2 * i) / ARC;
    return new THREE.Vector2(a * reach, zs + (swell + out) * (1 - a * a));
  });
  const s = new THREE.Shape([...curve(0), ...curve(-board, t / 2 - 0.02).reverse()].map((p) => new THREE.Vector2(p.x, -p.y)));
  const spine = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2);
  const covers = joined([box(-t / 2, -t / 2 + board, 0, h, -d / 2, zs + 0.05), box(t / 2 - board, t / 2, 0, h, -d / 2, zs + 0.05), spine]);
  const pages = box(-t / 2 + board, t / 2 - board, lip, h - lip, -d / 2 + lip, zs);
  {
    // leaves run up the book: lines across its thickness, wherever they are seen from
    const [p, uv] = [pages.attributes.position, pages.attributes.uv];
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 2.2, p.getY(i) * 0.02);
  }
  // lettering a hair in front of the spine
  const letters: THREE.BufferGeometry[] = [];
  if (style >= 0 && t > 1.3) {
    const across = t / 2 - 0.12;
    const g = new THREE.PlaneGeometry(1, h * 0.96, ARC, 1);
    const [p, uv] = [g.attributes.position, g.attributes.uv];
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i) * 2;
      const x = a * across;
      p.setXYZ(i, x, p.getY(i) + h / 2, zs + swell * (1 - (x / (t / 2)) ** 2) + 0.04);
      // thick books keep their letters in proportion
      const wide = Math.min(1, t / 3.4);
      uv.setX(i, (style + 0.5 + (uv.getX(i) - 0.5) * Math.max(0.55, wide) * 0.96) / 16);
    }
    letters.push(g);
  }
  if (cover >= 0) {
    const g = new THREE.PlaneGeometry(d * 0.86, h * 0.86).rotateY(Math.PI / 2).translate(t / 2 + 0.03, h / 2, -swell / 2);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + ((cover % 2) + uv.getX(i)) / 4, 0.5 - Math.floor(cover / 2) / 2 + uv.getY(i) / 2);
    letters.push(g);
  }
  return { covers, pages, letters };
}

const INKS = ["#d9b566", "#f1e8d2", "#d9b566", "#efe9dc"];

export function buildBooks(books: Book[], seed = 1) {
  const r = mulberry32(seed);
  const out = { cover: [] as THREE.BufferGeometry[], main: [] as THREE.BufferGeometry[], accent: [] as THREE.BufferGeometry[], pages: [] as THREE.BufferGeometry[], ink: [] as THREE.BufferGeometry[] };
  const paints: Record<"cover" | "ink", THREE.Color[]> = { cover: [], ink: [] };
  const topOf = new Map<string, number>();
  books.forEach((b, i) => {
    if (b.flat) topOf.set(`${Math.round(b.at[0] / 6)},${Math.round(b.at[2] / 6)}`, i);
  });
  const tops = new Set(topOf.values());
  // never the same title twice running
  let title = 0;
  books.forEach((b, i) => {
    const [t, h, d] = b.size;
    // a book now and then has nothing on its spine
    title = (title + 1 + Math.floor(r() * (TITLES.length - 2))) % TITLES.length;
    const style = r() < 0.12 ? -1 : title;
    const design = Math.floor(r() * COVERS);
    const made = parts(t, h, d, style, b.faceOut || tops.has(i) ? design : -1);
    const m = new THREE.Matrix4().makeTranslation(...b.at);
    if (b.turn) m.multiply(new THREE.Matrix4().makeRotationY(b.turn));
    if (b.lean) {
      const foot = (-Math.sign(b.lean) * t) / 2;
      m.multiply(new THREE.Matrix4().makeTranslation(foot, 0, 0)).multiply(new THREE.Matrix4().makeRotationZ(b.lean)).multiply(new THREE.Matrix4().makeTranslation(-foot, 0, 0));
    }
    if (b.flat) m.multiply(new THREE.Matrix4().makeTranslation(h / 2, t / 2, 0)).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2));
    if (b.faceOut) m.multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2));
    const color = new THREE.Color(b.color);
    const hsl = color.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
    const letter = new THREE.Color(hsl.l > 0.5 ? "#4a4038" : INKS[Math.floor(r() * INKS.length)]);
    out[b.own ?? "cover"].push(made.covers.applyMatrix4(m));
    if (!b.own) paints.cover.push(color);
    out.pages.push(made.pages.toNonIndexed().applyMatrix4(m));
    made.pages.dispose();
    for (const g of made.letters) {
      out.ink.push(g.applyMatrix4(m));
      paints.ink.push(letter);
    }
  });
  const join = (list: THREE.BufferGeometry[], colors?: THREE.Color[]) => {
    if (!list.length) return null;
    const counts = list.map((g) => (g.index ? g.index.count : g.attributes.position.count));
    const g = joined(list);
    if (colors) {
      const c = new Float32Array(g.attributes.position.count * 3);
      let at = 0;
      counts.forEach((n, i) => {
        for (let k = 0; k < n; k++, at++) c.set([colors[i].r, colors[i].g, colors[i].b], at * 3);
      });
      g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    }
    return g;
  };
  return { cover: join(out.cover, paints.cover), main: join(out.main), accent: join(out.accent), pages: join(out.pages), ink: join(out.ink, paints.ink) };
}

export function Books({ books, seed, main, accent }: { books: Book[]; seed?: number; main?: THREE.Material; accent?: THREE.Material }) {
  const key = JSON.stringify(books);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `books` is rebuilt every render; its contents are the key
  const g = React.useMemo(() => buildBooks(books, seed), [key, seed]);
  React.useEffect(() => () => Object.values(g).forEach((x) => x?.dispose()), [g]);
  const m = bookMats();
  return (
    <group>
      {g.cover && <mesh geometry={g.cover} material={m.cover} castShadow receiveShadow />}
      {g.main && main && <mesh geometry={g.main} material={main} castShadow receiveShadow />}
      {g.accent && accent && <mesh geometry={g.accent} material={accent} castShadow receiveShadow />}
      {g.pages && <mesh geometry={g.pages} material={m.pages} receiveShadow />}
      {g.ink && <mesh geometry={g.ink} material={m.ink} receiveShadow />}
    </group>
  );
}
