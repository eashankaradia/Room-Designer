"use client";

import { isViewOnly } from "./share/viewOnly";
import { sharedFileUrl } from "./share/shares";
import { del, get, set } from "idb-keyval";
import { nanoid } from "nanoid";

/**
 * Reference images (room photos, floor plans) are stored as Blobs in IndexedDB.
 * localStorage is too small for photos. In Phase 5 these move to Supabase Storage
 * and imageKey becomes the storage object path.
 */
const PREFIX = "img:";
const urlCache = new Map<string, string>();

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

export async function saveImage(file: Blob): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("That file isn't an image.");
  if (file.size > MAX_IMAGE_BYTES) throw new Error("Images must be under 15 MB.");
  const key = nanoid();
  await set(PREFIX + key, file);
  return key;
}

export async function getImageUrl(key: string): Promise<string | null> {
  const cached = urlCache.get(key);
  if (cached) return cached;
  // a read-only link reads the sharer's files, never this device's
  if (isViewOnly()) return sharedFileUrl("img", key);
  const blob = await get<Blob>(PREFIX + key);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urlCache.set(key, url);
  return url;
}

export async function deleteImage(key: string): Promise<void> {
  const url = urlCache.get(key);
  if (url) URL.revokeObjectURL(url);
  urlCache.delete(key);
  await del(PREFIX + key);
}

export function readImageSize(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error("Could not read the image."));
    img.src = url;
  });
}
