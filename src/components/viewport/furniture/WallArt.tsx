"use client";

import * as React from "react";
import * as THREE from "three";
import type { ArtDesign, FurniturePlacement } from "@/lib/types";
import { drawArt } from "@/lib/art/designs";
import { borderCm, cornerCm, frameCm, frameDef, frameDepthCm, hasJoints, isBareCanvas, mountCm, type FrameDef } from "@/lib/furniture/frames";
import { getImageUrl } from "@/lib/images";
import { Board, Frame, useRuns } from "./frame/Frame";

type Mats = { main: THREE.Material; accent: THREE.Material };

/** Thickness of mount card, cm: its opening is cut at a slope that shows as a thin line round the picture. */
const CARD = 0.3;
const MOUNT: FrameDef = { ...frameDef("plain"), height: ({ u, f }) => Math.min(1, ((1 - u) * f) / CARD), steps: (f) => [0, 1 - CARD / f, 1] };

const SLIP = frameDef("rounded");

/**
 * Wall art facing +Z, standing on y = 0, centred on x and z: a picture (a
 * ready-made design or your own photo, cropped to fill) in a frame of any
 * design behind glass, with an optional mount, or as a canvas with bare edges
 * or floating inside a frame. The main colour is the frame (or a bare canvas's
 * edges), the accent colour the mount.
 */
export function WallArt({ p, m }: { p: FurniturePlacement; m: Mats }) {
  return (
    <group position={[0, p.heightCm / 2, 0]}>
      <FramedPicture p={p} m={m} w={p.widthCm} h={p.heightCm} d={frameDepthCm(p)} design={p.params.artDesign ?? "abstract"} />
    </group>
  );
}

/** A picture in its frame, w × h × d cm, centred on the origin. */
export function FramedPicture({ p, m, w, h, d, design }: { p: FurniturePlacement; m: Mats; w: number; h: number; d: number; design: ArtDesign }) {
  const canvas = p.category === "wallArt" && p.params.artFrame === "canvas";
  const floating = canvas && !isBareCanvas(p);
  const f = frameCm(p);
  const mount = mountCm(p);
  const back = -d / 2;
  const front = d / 2;
  const gap = floating ? 0.8 : 0;
  const iw = w - 2 * (f + gap);
  const ih = h - 2 * (f + gap);
  const slip = borderCm(p);
  const mw = iw - 2 * slip;
  const mh = ih - 2 * slip;
  const pw = Math.max(1, mw - 2 * mount);
  const ph = Math.max(1, mh - 2 * mount);
  const gold = p.params.innerBorder;
  const slipMaterial = React.useMemo(() => new THREE.MeshStandardMaterial({ color: gold ?? "#d9b25a", roughness: 0.38, metalness: 0.4, userData: { finish: "plain" } }), [gold]);
  React.useEffect(() => () => slipMaterial.dispose(), [slipMaterial]);
  const picture = usePictureMaterial(p.params.artImageKey, design, pw / ph, canvas ? "canvas" : p.params.pictureGlass ?? "clear", pw, ph);
  const inner = back + d * frameDef(p.params.frameDesign).height({ u: 1, s: 0, f: Math.max(f, 0.1), repeat: 1, corners: true });
  const set = p.params.artFrame === "box" ? Math.min(2.5, d * 0.55) : Math.min(0.7, d * 0.25);
  // a floating canvas stands a touch below its frame's front edge
  const z = canvas ? (floating ? front - 0.7 : front) : f > 0 ? Math.max(back + 0.3, inner - set) : front;
  const border = useRuns("rect", mw, mh, MOUNT, mount, z, z + CARD, z, mount > CARD * 1.5);
  const lining = useRuns("rect", iw, ih, SLIP, Math.max(slip, 0.1), z, z + 0.6, z, slip > 0);
  return (
    <group>
      {/* the stretched canvas, or the board behind a picture */}
      <Board shape="rect" w={floating || !f ? iw : iw + 0.1} h={floating || !f ? ih : ih + 0.1} z0={floating ? back + 0.6 : back} z1={z - 0.04} m={canvas && !floating ? m.main : m.accent} />
      {floating && <Board shape="rect" w={w - 0.2} h={h - 0.2} z0={back} z1={back + 0.6} m={m.main} />}
      {f > 0 && <Frame design={p.params.frameDesign} w={w} h={h} f={f} back={back} front={front} glass={floating ? back + 0.6 : z} m={m.main} radius={cornerCm(p)} joint={hasJoints(p) ? p.params.frameJoint : undefined} />}
      {border.map((r, i) => (
        <mesh key={i} geometry={r.geometry} rotation={[0, 0, r.turn]} material={m.accent} receiveShadow />
      ))}
      {lining.map((r, i) => (
        <mesh key={`l${i}`} geometry={r.geometry} rotation={[0, 0, r.turn]} material={slipMaterial} castShadow receiveShadow />
      ))}
      <mesh position={[0, 0, z]} material={picture} receiveShadow>
        <planeGeometry args={[pw, ph]} />
      </mesh>
    </group>
  );
}

/* ---------------------------------- Pictures --------------------------------- */

const designCache = new Map<string, THREE.CanvasTexture>();

/** A ready-made design drawn at the picture's shape (cached, shared between pieces). */
function designTexture(design: ArtDesign, aspect: number) {
  const a = Math.round(aspect * 20) / 20;
  const key = `${design}:${a}`;
  let t = designCache.get(key);
  if (!t) {
    t = new THREE.CanvasTexture(drawArt(design, a, undefined, 1280));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    designCache.set(key, t);
  }
  return t;
}

/** Fit a photo to the picture by cropping it (like "cover"): centred, nothing stretched. */
function coverCrop(tex: THREE.Texture, aspect: number) {
  const img = tex.image as { width: number; height: number } | undefined;
  if (!img?.width || !img?.height) return;
  const ia = img.width / img.height;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  if (ia > aspect) {
    tex.repeat.set(aspect / ia, 1);
    tex.offset.set((1 - aspect / ia) / 2, 0);
  } else {
    tex.repeat.set(1, ia / aspect);
    tex.offset.set(0, (1 - ia / aspect) / 2);
  }
  tex.needsUpdate = true;
}

/** What a picture is: a print behind clear or non-reflective glass, a bare print, or paint on canvas. */
type Surface = "clear" | "soft" | "none" | "canvas";

let weave: THREE.DataTexture | null = null;
/** The threads of artist's canvas, 2.4 cm of it. */
function canvasWeave() {
  if (weave) return weave;
  const n = 128;
  const threads = 16;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const a = (x / n) * threads;
      const b = (y / n) * threads;
      // threads pass over and under by turns
      const over = (Math.floor(a) + Math.floor(b)) % 2 === 0;
      const i = (y * n + x) * 4;
      data[i] = 128 + (over ? 1 : 0.35) * 70 * Math.cos(Math.PI * (a % 1));
      data[i + 1] = 128 + (over ? 0.35 : 1) * 70 * Math.cos(Math.PI * (b % 1));
      data[i + 2] = 235;
      data[i + 3] = 255;
    }
  weave = new THREE.DataTexture(data, n, n);
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
  weave.generateMipmaps = true;
  weave.minFilter = THREE.LinearMipmapLinearFilter;
  weave.magFilter = THREE.LinearFilter;
  weave.anisotropy = 4;
  weave.needsUpdate = true;
  return weave;
}

function usePictureMaterial(imageKey: string | undefined, design: ArtDesign, aspect: number, on: Surface, w: number, h: number) {
  const [photo, setPhoto] = React.useState<THREE.Texture | null>(null);
  React.useEffect(() => {
    setPhoto(null);
    if (!imageKey) return;
    let live = true;
    let loaded: THREE.Texture | null = null;
    getImageUrl(imageKey).then((url) => {
      if (!live || !url) return;
      new THREE.TextureLoader().load(url, (tex) => {
        if (!live) return tex.dispose();
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        loaded = tex;
        setPhoto(tex);
      });
    });
    return () => {
      live = false;
      loaded?.dispose();
    };
  }, [imageKey]);
  React.useEffect(() => {
    if (photo) coverCrop(photo, aspect);
  }, [photo, aspect]);
  const material = React.useMemo(() => {
    const map = photo ?? designTexture(design, aspect);
    // glass over a picture is a clear, shiny coat; the photo says so too, or it would be papered over
    if (on === "clear" || on === "soft") return new THREE.MeshPhysicalMaterial({ map, roughness: 0.7, clearcoat: on === "clear" ? 1 : 0.35, clearcoatRoughness: on === "clear" ? 0.03 : 0.45, userData: { finish: "print" } });
    if (on === "none") return new THREE.MeshStandardMaterial({ map, roughness: 0.42, userData: { finish: "print" } });
    const weave = canvasWeave().clone();
    weave.repeat.set(w / 2.4, h / 2.4);
    return new THREE.MeshStandardMaterial({ map, roughness: 0.82, normalMap: weave, normalScale: new THREE.Vector2(0.35, 0.35), userData: { finish: "print" } });
  }, [photo, design, aspect, on, w, h]);
  React.useEffect(() => () => material.dispose(), [material]);
  return material;
}
