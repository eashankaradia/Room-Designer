import * as THREE from "three";
import type { Room } from "@/lib/types";
import type { SkyKind } from "@/lib/realisticLight";
import { halfAngles, lensFor, type Shot } from "@/lib/photo/cameras";
import { buildPhotoScene } from "./photoScene";
import { trace, type TraceJob } from "./tracer";

/** The camera standing at a shot: held level, its lens shifted, focused and stopped down. */
export async function photoCamera(room: Pick<Room, "lengthCm" | "widthCm">, shot: Shot, ratio: number) {
  const { PhysicalCamera } = await import("three-gpu-pathtracer/src/objects/PhysicalCamera.js");
  const lens = lensFor(shot, ratio);
  // a shifted lens draws part of a taller picture
  const tall = 1 + 2 * Math.abs(lens.shift);
  const cam: THREE.PerspectiveCamera & { bokehSize: number; focusDistance: number } = new PhysicalCamera(THREE.MathUtils.radToDeg(2 * Math.atan(lens.up * tall)), ratio / tall, 0.02, 100);
  const h = 1000;
  cam.setViewOffset(h * ratio, h * tall, 0, lens.shift > 0 ? 0 : (tall - 1) * h, h * ratio, h);
  if (shot.behindCm) cam.near = shot.behindCm / 100 + 0.01;
  cam.updateProjectionMatrix();
  const at = (p: { x: number; y: number; z: number }) => new THREE.Vector3((p.x - room.lengthCm / 2) / 100, p.y / 100, (p.z - room.widthCm / 2) / 100);
  cam.position.copy(at(shot.eye));
  const flat = at(shot.target).setY(cam.position.y);
  cam.lookAt(flat);
  cam.rotateX(lens.tiltRad);
  cam.updateMatrixWorld(true);
  cam.bokehSize = shot.focalMm / shot.fStop;
  cam.focusDistance = (shot.focusCm ?? lens.away) / 100;
  return cam;
}

/**
 * Pixels across and up for a picture with this many along its longer side. Both
 * are multiples of 16, the block the denoiser works in: it leaves noise along
 * the edge of any other size.
 */
export function pictureSize(long: number, ratio: number) {
  const { across, up } = halfAngles(36, ratio);
  const k = long / Math.max(across, up);
  const blocks = (v: number) => Math.max(1, Math.round(v / 16)) * 16;
  return { width: blocks(across * k), height: blocks(up * k) };
}

/** Takes a photo of the room as it is drawn in `live`. */
export async function takePhoto(live: THREE.Scene, room: Room, sky: SkyKind, shot: Shot, job: Omit<TraceJob, "scene" | "camera">) {
  const camera = await photoCamera(room, shot, job.width / job.height);
  if (job.signal.aborted) return;
  const photo = await buildPhotoScene(live, room, sky, job.small);
  if (job.signal.aborted) return photo.dispose();
  try {
    await trace({ ...job, scene: photo.scene, camera });
  } finally {
    photo.dispose();
  }
}
