"use client";

import * as React from "react";
import * as THREE from "three";
import type { Room, WallFinish, WallId } from "@/lib/types";
import { wallsOf } from "@/lib/geometry/shape";
import { surfaceMaterial } from "./surfaceMaterials";
import { plasterTexture } from "@/lib/materials/floors";
import { DEFAULT_UPPER_COLOR, SHEENS, panelSpan, panelSplit, patternKey, patternOf, resolveWallFinish, tileSize } from "@/lib/materials/walls";

/** One bar along the top of a part-height finish: cm below and above the line, and how far it stands out. */
export interface RailBar {
  below: number;
  above: number;
  out: number;
}

/** A moulded dado rail for panelling, and a slim edging strip for tiles and brick. */
const DADO_RAIL: RailBar[] = [
  { below: 4, above: 0.5, out: 1.6 },
  { below: 1.2, above: 1.2, out: 2.6 },
];
const EDGING: RailBar[] = [{ below: 0.4, above: 0.8, out: 1.1 }];

/** The upright strip that ends part-width panelling: how wide it is and how far it stands out. */
export const END_STRIP = { wide: 4, out: 1.6 };

/** Materials of one wall: its finish (lower), and the paint above and beside a finish that stops short (upper). */
export interface WallMaterials {
  lower: THREE.MeshStandardMaterial;
  upper: THREE.MeshStandardMaterial | null;
  /** Height where the lower finish stops, or null for one finish floor to ceiling. */
  split: number | null;
  /** Where part-width panelling starts and stops along the wall, or null for the whole wall. */
  span: [number, number] | null;
  /** What finishes the edges of a finish that stops short; null for plaster, which just stops. */
  rail: THREE.MeshStandardMaterial | null;
  /** The bars that edge is made of. */
  railBars: RailBar[];
}

export interface RoomMaterials {
  walls: Record<WallId, WallMaterials>;
  section: THREE.MeshStandardMaterial;
  /** The outside of the house, and only that: see lib/outsideWalls. */
  exterior: THREE.MeshStandardMaterial;
  /** The outside of each wall, once the outside of the house has been designed (see garden/useExterior). */
  exteriors?: Record<WallId, THREE.MeshStandardMaterial>;
  /** The back of a wall that is inside the house. */
  inside: THREE.MeshStandardMaterial;
  skirting: THREE.MeshStandardMaterial;
  ceiling: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  whiteSatin: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  darkMetal: THREE.MeshStandardMaterial;
  firebox: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  oak: THREE.MeshStandardMaterial;
  roof: THREE.MeshStandardMaterial;
  plastic: THREE.MeshStandardMaterial;
  slot: THREE.MeshStandardMaterial;
}

export function wallColor(room: Room, side: WallId) {
  return resolveWallFinish(room, side).color;
}

/* ------------------------------ pattern textures ----------------------------- */

const patternCache = new Map<string, THREE.CanvasTexture>();

/**
 * Shared texture for a wall pattern. Wall UVs are in centimetres, so the
 * texture's repeat is 1 / tile size and the pattern keeps its real size.
 */
export function wallPatternTexture(f: WallFinish, bandHeightCm: number, span: [number, number] | null = null): THREE.CanvasTexture | null {
  const def = patternOf(f);
  if (!def || typeof document === "undefined") return null;
  // part-width panelling starts with a whole panel at its left end and fits a whole number of them
  const wide = span ? span[1] - span[0] : 0;
  const tileW = span ? wide / Math.max(1, Math.round(wide / def.tileWCm)) : def.tileWCm;
  const key = patternKey(f, bandHeightCm) + (span ? `|${tileW}|${span[0]}` : "");
  const cached = patternCache.get(key);
  if (cached) return cached;
  const size = tileSize(def, bandHeightCm, 1024, tileW);
  const canvas = document.createElement("canvas");
  canvas.width = size.wPx;
  canvas.height = size.hPx;
  const ctx = canvas.getContext("2d")!;
  // flipY (the default) puts the canvas top at the top of the wall.
  def.draw(ctx, size.wPx, size.hPx, size.ppc, { ...f, patternColor: f.patternColor ?? def.defaultPattern });
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1 / size.wCm, 1 / size.hCm);
  if (span) tex.offset.x = -((span[0] / size.wCm) % 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  if (patternCache.size > 64) patternCache.clear();
  patternCache.set(key, tex);
  return tex;
}

let paintTex: THREE.Texture | null = null;
function paintTexture() {
  if (paintTex) return paintTex;
  const t = plasterTexture().clone();
  t.repeat.set(1 / 100, 1 / 100);
  t.needsUpdate = true;
  paintTex = t;
  return t;
}

function finishMaterial(f: WallFinish, bandHeightCm: number, span: [number, number] | null = null): THREE.MeshStandardMaterial {
  const def = patternOf(f);
  if (!def) {
    return new THREE.MeshStandardMaterial({ color: f.color, map: paintTexture(), roughness: SHEENS[f.sheen ?? "matt"].roughness, metalness: 0, userData: { finish: "paint" } });
  }
  const map = wallPatternTexture(f, bandHeightCm, span);
  const sheen = f.kind === "panelling" ? SHEENS[f.sheen ?? "eggshell"].roughness : def.roughness;
  return new THREE.MeshStandardMaterial({
    map,
    bumpMap: def.bump > 0 ? map : null,
    bumpScale: def.bump,
    roughness: sheen,
    metalness: 0,
  });
}

/** Materials for one wall finish on a wall of the given ceiling height and length. */
export function wallMaterials(f: WallFinish, ceilingCm: number, wallCm: number): WallMaterials {
  const split = panelSplit(f, ceilingCm);
  const span = panelSpan(f, wallCm);
  if (split === null && !span) return { lower: finishMaterial(f, ceilingCm), upper: null, split, span, rail: null, railBars: [] };
  const panelled = f.kind === "panelling";
  const edged = panelled || f.decorative === "metroTile" || f.decorative === "brick";
  const upper: WallFinish = { kind: "paint", color: f.upperColor ?? DEFAULT_UPPER_COLOR, sheen: "matt" };
  return {
    lower: finishMaterial(f, split ?? ceilingCm, span),
    upper: finishMaterial(upper, ceilingCm),
    split,
    span,
    rail: edged ? new THREE.MeshStandardMaterial({ color: f.color, roughness: panelled ? SHEENS[f.sheen ?? "eggshell"].roughness : patternOf(f)!.roughness }) : null,
    railBars: panelled ? DADO_RAIL : EDGING,
  };
}

/** Window glass: clear when looked through straight on, and more and more of a mirror from the side. */
function paneMaterial(params: THREE.MeshPhysicalMaterialParameters) {
  const m = new THREE.MeshPhysicalMaterial(params);
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `vec3 paneView = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition);
      float paneEdge = pow(1.0 - abs(dot(normal, paneView)), 4.0);
      diffuseColor.a = mix(diffuseColor.a, 0.6, paneEdge);
      #include <opaque_fragment>`,
    );
  };
  m.customProgramCacheKey = () => "pane";
  return m;
}

/** Glass that isn't clear. */
export function glassOf(kind: "tinted" | "frosted") {
  const same = { metalness: 0, transparent: true, depthWrite: false };
  return kind === "tinted"
    ? paneMaterial({ ...same, color: "#2c3335", roughness: 0.04, opacity: 0.5, reflectivity: 0.6, userData: { pane: true, tint: 0.45 } })
    : new THREE.MeshPhysicalMaterial({ ...same, color: "#e9f0f1", roughness: 0.55, opacity: 0.8, userData: { pane: true } });
}

/** Shared materials for the room shell and fixtures. Recreated only when finishes change. */
export function useRoomMaterials(room: Room): RoomMaterials {
  const sides = wallsOf(room);
  const finishKey = JSON.stringify([room.wallFinish, room.wallFinishes, room.ceilingHeightCm, sides.map((w) => [w.id, w.length])]);
  const walls = React.useMemo(() => {
    return Object.fromEntries(sides.map((w) => [w.id, wallMaterials(resolveWallFinish(room, w.id), room.ceilingHeightCm, w.length)])) as Record<WallId, WallMaterials>;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finishKey]);
  React.useEffect(
    () => () => {
      for (const w of Object.values(walls)) [w.lower, w.upper, w.rail].forEach((m) => m?.dispose());
    },
    [walls],
  );

  const mats = React.useMemo(() => {
    return {
      section: new THREE.MeshStandardMaterial({ color: "#5a534c", roughness: 1 }),
      // outside, a house is brick (true size: wall faces carry their size in cm)
      exterior: finishMaterial({ kind: "decorative", color: "#a4553c", decorative: "brick" }, 240),
      inside: finishMaterial({ kind: "paint", color: "#e9e4da", sheen: "matt" }, 240),
      skirting: new THREE.MeshStandardMaterial({ color: room.skirtingColor, roughness: 0.45, userData: { finish: "brushmarks" } }),
      ceiling: new THREE.MeshStandardMaterial({ color: room.ceilingColor, roughness: 0.95, side: THREE.FrontSide, userData: { finish: "paint" } }),
      glass: paneMaterial({
        color: "#dfe8ec",
        roughness: 0.04,
        metalness: 0,
        transparent: true,
        opacity: 0.12,
        reflectivity: 0.6,
        depthWrite: false,
        userData: { pane: true },
      }),
      whiteSatin: new THREE.MeshStandardMaterial({ color: "#f6f4ef", roughness: 0.4, userData: { finish: "brushmarks" } }),
      metal: new THREE.MeshStandardMaterial({ color: "#c6c2ba", roughness: 0.3, metalness: 0.6 }),
      darkMetal: new THREE.MeshStandardMaterial({ color: "#2d2a27", roughness: 0.45, metalness: 0.6 }),
      firebox: new THREE.MeshStandardMaterial({ color: "#2f2a26", roughness: 0.95 }),
      stone: surfaceMaterial("#cfc6b8", "limestone", { roughness: 0.7 }),
      oak: surfaceMaterial("#b68e62", "oak", { roughness: 0.55 }),
      roof: new THREE.MeshStandardMaterial({ color: "#5f6266", roughness: 0.9 }),
      plastic: new THREE.MeshStandardMaterial({ color: "#f7f6f2", roughness: 0.35 }),
      slot: new THREE.MeshStandardMaterial({ color: "#2a2724", roughness: 0.8 }),
    };
  }, [room.skirtingColor, room.ceilingColor]);

  React.useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  return React.useMemo(() => ({ ...mats, walls }), [mats, walls]);
}

/** What the outside of a wall is made of. */
export const exteriorOf = (mats: RoomMaterials, wall: WallId) => mats.exteriors?.[wall] ?? mats.exterior;
