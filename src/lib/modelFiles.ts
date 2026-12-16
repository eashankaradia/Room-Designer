"use client";

import { isViewOnly } from "./share/viewOnly";
import { sharedFileUrl } from "./share/shares";
import { get, set } from "idb-keyval";
import { nanoid } from "nanoid";

/** Uploaded GLB/glTF files live in IndexedDB until Supabase Storage arrives (Phase 5). */
const PREFIX = "model:";
const urlCache = new Map<string, string>();
export const MAX_MODEL_BYTES = 60 * 1024 * 1024;

export async function saveModelFile(file: File): Promise<string> {
  if (!/\.glb$/i.test(file.name)) throw new Error("Upload a .glb file (binary glTF). A .gltf with separate files can't be stored in one piece.");
  if (file.size > MAX_MODEL_BYTES) throw new Error("3D files must be under 60 MB.");
  const key = nanoid();
  await set(PREFIX + key, file);
  return key;
}

export async function getModelUrl(key: string): Promise<string | null> {
  const cached = urlCache.get(key);
  if (cached) return cached;
  // a read-only link reads the sharer's files, never this device's
  if (isViewOnly()) return sharedFileUrl("model", key);
  const blob = await get<Blob>(PREFIX + key);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urlCache.set(key, url);
  return url;
}
