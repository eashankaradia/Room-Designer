"use client";

import * as React from "react";
import * as THREE from "three";
import type { ArtDesign, FurniturePlacement } from "@/lib/types";
import { drawArt } from "@/lib/art/designs";
import { getImageUrl } from "@/lib/images";

type Mats = { main: THREE.Material; accent: THREE.Material };

/** Mount (card border) width for a picture of this size, in cm. */
export function mountWidth(w: number, h: number) {
  return Math.max(3, Math.round(Math.min(w, h) * 0.14));
}

/**
 * Wall art facing +Z, standing on y = 0, centred on x and z: a picture (a
 * ready-made design or your own photo, cropped to fill) in a thin or box
 * frame, with an optional white mount, or as an unframed canvas. The main
 * colour is the frame (or a canvas's edges), the accent colour the mount.
 */
export function WallArt({ p, m }: { p: FurniturePlacement; m: Mats }) {
  const w = p.widthCm;
  const h = p.heightCm;
  const d = Math.max(1.5, p.depthCm);
  const style = p.params.artFrame ?? "thin";
  const wide = { none: 0, slim: 0.5, standard: 1, wide: 2.6 }[p.params.frameWidth ?? "standard"];
  const frame = style === "canvas" ? 0 : wide * (style === "box" ? Math.min(3.5, w * 0.08, h * 0.08) : Math.min(2.2, w * 0.06, h * 0.06));
  const mount = style !== "canvas" && p.params.artMount ? Math.min(mountWidth(w, h), (w - 2 * frame) * 0.3, (h - 2 * frame) * 0.3) : 0;
  const pw = Math.max(1, w - 2 * frame - 2 * mount);
  const ph = Math.max(1, h - 2 * frame - 2 * mount);
  const picture = usePictureMaterial(p.params.artImageKey, p.params.artDesign ?? "abstract", pw / ph);
  const front = d / 2;
  // a box frame sets the picture back from its front edge
  const recess = style === "box" ? Math.min(1.5, d * 0.4) : style === "thin" ? 0.4 : 0;
  return (
    <group>
      {/* backing board (a canvas: the stretched canvas itself, edges in the main colour) */}
      <Box x0={-w / 2 + frame} x1={w / 2 - frame} y0={frame} y1={h - frame} z0={-d / 2} z1={front - recess - 0.1} m={style === "canvas" ? m.main : m.accent} />
      {frame > 0 && (
        <>
          <Box x0={-w / 2} x1={w / 2} y0={h - frame} y1={h} z0={-d / 2} z1={front} m={m.main} />
          <Box x0={-w / 2} x1={w / 2} y0={0} y1={frame} z0={-d / 2} z1={front} m={m.main} />
          <Box x0={-w / 2} x1={-w / 2 + frame} y0={frame} y1={h - frame} z0={-d / 2} z1={front} m={m.main} />
          <Box x0={w / 2 - frame} x1={w / 2} y0={frame} y1={h - frame} z0={-d / 2} z1={front} m={m.main} />
        </>
      )}
      <mesh position={[0, h / 2, front - recess + 0.02]} material={picture}>
        <planeGeometry args={[pw, ph]} />
      </mesh>
    </group>
  );
}

function Box({ x0, x1, y0, y1, z0, z1, m }: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; m: THREE.Material }) {
  if (x1 - x0 <= 0.01 || y1 - y0 <= 0.01 || z1 - z0 <= 0.01) return null;
  return (
    <mesh position={[(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]} material={m} castShadow receiveShadow>
      <boxGeometry args={[x1 - x0, y1 - y0, z1 - z0]} />
    </mesh>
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
    t = new THREE.CanvasTexture(drawArt(design, a));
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

function usePictureMaterial(imageKey: string | undefined, design: ArtDesign, aspect: number) {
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
  const material = React.useMemo(
    () => new THREE.MeshStandardMaterial({ map: photo ?? designTexture(design, aspect), roughness: 0.75 }),
    [photo, design, aspect],
  );
  React.useEffect(() => () => material.dispose(), [material]);
  return material;
}
