"use client";

import * as THREE from "three";
import { useLive } from "@/lib/live/liveStore";
import { drawProgramme, programmeAt } from "@/lib/art/programme";
import { MENU_H, MENU_W, SLIDE_S, drawMenu, menuAt } from "@/lib/art/streamingMenu";

/** One picture for every TV in the home: they're all on the same channel, and a phone has only one to draw. */
const W = 384;
const H = 216;
const EVERY_MS = 110;
/** Between two pictures while the menu slides (ms): it is over quickly, and then nothing is drawn until the next. */
const SLIDE_MS = 33;

let canvas: HTMLCanvasElement | null = null;
let texture: THREE.CanvasTexture | null = null;
let last = 0;
let glow = 0.5;
/** What is on now, and for the menu, whereabouts in it. */
let showing: "menu" | "programme" | null = null;
let place = "";

export function programmeTexture() {
  if (texture || typeof document === "undefined") return texture;
  canvas = document.createElement("canvas");
  texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // something to show before the first tick
  showProgramme();
  return texture;
}

/** The menu has small writing, so it gets more dots than a programme: fewer on a phone, where each has to be sent to a slower chip. */
function setUp(what: "menu" | "programme") {
  const menu = what === "menu";
  const dots = window.matchMedia?.("(pointer: coarse)").matches ? 1 : 1.5;
  canvas!.width = menu ? MENU_W * dots : W;
  canvas!.height = menu ? MENU_H * dots : H;
  // writing seen from across the room glitters as it slides unless it is shrunk properly
  texture!.generateMipmaps = menu;
  texture!.minFilter = menu ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  texture!.anisotropy = menu ? 4 : 1;
  // another size: the graphics chip has to start it afresh
  texture!.dispose();
  showing = what;
  place = "";
}

/** Moves the picture on (the streaming menu, or what's on at this hour while the day plays; however many ask) and says how bright it is, 0 to 1. */
export function showProgramme(): number {
  if (!canvas || !texture) return glow;
  const now = performance.now();
  const { on, hour, vibe } = useLive.getState();
  const what = on ? "programme" : "menu";
  const fresh = what !== showing;
  if (fresh) setUp(what);
  else if (on && now - last < EVERY_MS) return glow;
  const c = canvas.getContext("2d")!;
  if (on) {
    const bright = drawProgramme(c, W, H, programmeAt(hour, vibe), now / 1000);
    glow += (bright - glow) * 0.4;
  } else {
    // the first picture may stay up (in the whole house, or with less movement asked for), so it is never one half way through a slide
    const t = now / 1000 + (fresh && menuAt(now / 1000).slide ? SLIDE_S : 0);
    // between two presses of the remote there is nothing new to draw
    const { row, along, slide } = menuAt(t);
    const at = `${row},${along},${slide}`;
    if (at === place) return glow;
    place = at;
    drawMenu(c, t);
    glow = 0.4;
  }
  last = now;
  texture.needsUpdate = true;
  return glow;
}

/** How long the picture on the TVs can be left as it is (ms). */
export function programmeRest(): number {
  if (useLive.getState().on) return EVERY_MS;
  // still showing something else, or not yet caught up with where the menu is
  if (showing !== "menu") return 0;
  const { row, along, slide, still } = menuAt(performance.now() / 1000);
  return still && place === `${row},${along},${slide}` ? still * 1000 + SLIDE_MS : SLIDE_MS;
}
