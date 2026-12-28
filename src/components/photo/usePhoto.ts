"use client";

import * as React from "react";
import type { Room } from "@/lib/types";
import { useUIStore } from "@/lib/store/uiStore";
import { develop, meter, type DevelopSettings, type Meter } from "@/lib/photo/develop";
import type { Shot } from "@/lib/photo/cameras";
import type { Exposure } from "../viewport/photo/tracer";

export type PhotoSize = "standard" | "large" | "print";
/** Pixels along the longer side, and how many paths of light to follow through each pixel before showing a cleaned-up picture. */
export const SIZES: Record<PhotoSize, { label: string; long: number; passes: number[] }> = {
  standard: { label: "Standard", long: 1600, passes: [6, 32, 128] },
  large: { label: "Large", long: 2560, passes: [6, 32, 144] },
  print: { label: "Print", long: 3840, passes: [8, 48, 160] },
};

export interface PhotoState {
  /** "simple" is the fallback for devices that can't trace light. */
  status: "idle" | "working" | "done" | "failed" | "simple";
  stage: string;
  /** 0 to 1 over everything. */
  progress: number;
  /** A picture is on show; it may still be getting finer. */
  shown: boolean;
  /** Passes finished. */
  pass: number;
}
const IDLE: PhotoState = { status: "idle", stage: "", progress: 0, shown: false, pass: 0 };

/** For tests, on computers without a graphics chip: `<html data-photo="240x8">` asks for 240 pixels and 8 paths. */
const tryout = () => {
  const m = /^(\d+)x(\d+(?:,\d+)*)$/.exec(document.documentElement.dataset.photo ?? "");
  return m && { long: Number(m[1]), passes: m[2].split(",").map(Number) };
};

/** Phones and small tablets get smaller textures and a lighter clean-up. */
const small = () => window.matchMedia("(pointer: coarse)").matches || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4;

/** Takes photos and draws them on its `canvas`, finer and finer, until told to stop. */
export function usePhoto(look: DevelopSettings) {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const [state, setState] = React.useState<PhotoState>(IDLE);
  const job = React.useRef<AbortController | null>(null);
  const light = React.useRef<{ e: Exposure; read: Meter } | null>(null);
  const looks = React.useRef(look);

  const draw = React.useCallback(() => {
    const c = canvas.current;
    const l = light.current;
    if (!c || !l) return;
    const { px, width, height } = l.e;
    c.width = width;
    c.height = height;
    c.getContext("2d")!.putImageData(new ImageData(develop(px, width, height, looks.current, false, l.read), width, height), 0, 0);
  }, []);

  // brighter or warmer is only a matter of developing again
  React.useEffect(() => {
    looks.current = look;
    draw();
  }, [look, draw]);

  const stop = React.useCallback(() => {
    job.current?.abort();
    job.current = null;
    setState((s) => (s.status === "working" ? { ...s, status: s.shown ? "done" : "idle" } : s));
  }, []);
  React.useEffect(() => () => job.current?.abort(), []);

  const take = React.useCallback(
    async (room: Room, shot: Shot, ratio: number, size: PhotoSize) => {
      job.current?.abort();
      const mine = new AbortController();
      job.current = mine;
      const { long, passes } = tryout() ?? SIZES[size];
      const last = passes[passes.length - 1];
      setState({ ...IDLE, status: "working", stage: "Setting up" });
      const say = (p: Partial<PhotoState>) => !mine.signal.aborted && setState((s) => ({ ...s, ...p }));
      try {
        const [{ canTrace }, { takePhoto, pictureSize }, { sceneHandles }] = await Promise.all([import("../viewport/photo/tracer"), import("../viewport/photo/takePhoto"), import("../viewport/Viewport3D")]);
        if (mine.signal.aborted) return;
        if (!(await canTrace())) return say({ status: "simple" });
        if (!sceneHandles.scene) throw new Error("The 3D view isn't ready");
        await takePhoto(sceneHandles.scene, room, useUIStore.getState().settings.sky, shot, ratio, {
          ...pictureSize(long, ratio),
          passes,
          small: small(),
          signal: mine.signal,
          onProgress: (stage, share, samples) =>
            say(
              stage === "building" ? { stage: "Building the room", progress: 0.02 + share * 0.04 }
              : stage === "compiling" ? { stage: "Getting the camera ready", progress: 0.07 }
              : stage === "denoising" ? { stage: "Cleaning up" }
              : { stage: "Following the light", progress: 0.08 + 0.92 * Math.min(1, samples / last) },
            ),
          onPicture: (e) => {
            if (mine.signal.aborted) return;
            light.current = { e, read: meter(e.px, e.width, e.height) };
            draw();
            say({ shown: true, pass: passes.indexOf(e.samples) + 1, ...(e.final ? { status: "done", progress: 1 } : {}) });
          },
        });
      } catch (err) {
        console.warn("Photo failed", err);
        say({ status: "failed" });
      }
    },
    [draw],
  );
  return { canvas, state, take, stop };
}
