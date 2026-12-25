"use client";

import * as THREE from "three";
import { useLive } from "@/lib/live/liveStore";
import { drawProgramme, programmeAt } from "@/lib/art/programme";

/** One picture for every TV in the home: they're all on the same channel, and a phone has only one to draw. */
const W = 384;
const H = 216;
const EVERY_MS = 110;

let canvas: HTMLCanvasElement | null = null;
let texture: THREE.CanvasTexture | null = null;
let last = 0;
let glow = 0.5;

export function programmeTexture() {
  if (texture || typeof document === "undefined") return texture;
  canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return texture;
}

/** Moves the programme on (about ten pictures a second, however many are asked for) and says how bright it is, 0 to 1. */
export function showProgramme(): number {
  const now = performance.now();
  if (!canvas || !texture || now - last < EVERY_MS) return glow;
  last = now;
  const { hour, vibe } = useLive.getState();
  const bright = drawProgramme(canvas.getContext("2d")!, W, H, programmeAt(hour, vibe), now / 1000);
  glow += (bright - glow) * 0.4;
  texture.needsUpdate = true;
  return glow;
}
