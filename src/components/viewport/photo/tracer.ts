import * as THREE from "three";

/** One picture's light, straight from the ray tracer. */
export interface Exposure {
  px: Float32Array;
  width: number;
  height: number;
  /** How far each pixel has got: paths traced through it. */
  samples: number;
  /** The last and finest one. */
  final: boolean;
}

export interface TraceJob {
  scene: THREE.Scene;
  camera: THREE.Camera;
  width: number;
  height: number;
  /** Paths for each pixel after which there is a clean picture to show; the last ends it. */
  passes: number[];
  small?: boolean;
  onProgress: (stage: "building" | "compiling" | "rendering" | "denoising", share: number, samples: number) => void;
  onPicture: (e: Exposure) => void;
  signal: AbortSignal;
}

/** Can this browser trace light on its graphics chip? */
export async function canTrace(): Promise<boolean> {
  try {
    const gpu = (navigator as { gpu?: { requestAdapter: () => Promise<{ limits: { maxStorageBuffersPerShaderStage: number } } | null> } }).gpu;
    const adapter = await gpu?.requestAdapter();
    return !!adapter && adapter.limits.maxStorageBuffersPerShaderStage >= 8;
  } catch {
    return false;
  }
}

const fromHalf = THREE.DataUtils.fromHalfFloat;

/**
 * Traces light through the room on the graphics chip (WebGPU), on a renderer of
 * its own: the editing view and its WebGL are left alone. Loaded only when a
 * photo is taken. Each pass is cleaned up by Open Image Denoise, which knows
 * the surfaces under the noise and so keeps their texture.
 */
export async function trace(job: TraceJob): Promise<void> {
  const [{ WebGPURenderer }, { WebGPUPathTracer, OIDNDenoiser }, { initUNetFromURL }, { GenerateMeshBVHWorker }] = await Promise.all([
    import("three/webgpu"),
    import("three-gpu-pathtracer/webgpu"),
    import("oidn-webgpu"),
    // not "three-mesh-bvh/worker": that also brings a worker that starts itself, on which a production build never ends
    import("three-mesh-bvh/src/workers/GenerateMeshBVHWorker.js"),
  ]);
  if (job.signal.aborted) return;
  const canvas = document.createElement("canvas");
  canvas.width = job.width;
  canvas.height = job.height;
  const renderer = new WebGPURenderer({ canvas, antialias: false, trackTimestamp: true } as ConstructorParameters<typeof WebGPURenderer>[0]);
  await renderer.init();
  renderer.setPixelRatio(1);
  renderer.setSize(job.width, job.height, false);
  const tracer = new WebGPUPathTracer(renderer);
  const denoiser = new OIDNDenoiser({ initUNetFromURL, auxWeightsUrl: `/denoise/rt_hdr_alb_nrm${job.small ? "_small" : ""}.tza` });
  const target = new THREE.RenderTarget(job.width, job.height, { type: THREE.HalfFloatType, depthBuffer: false });
  let pass = 0;
  try {
    tracer.setBVHWorker(GenerateMeshBVHWorker);
    tracer.renderToCanvas = false;
    tracer.dynamicLowRes = false;
    tracer.renderDelay = 0;
    tracer.maxBounces = 10;
    tracer.filterGlossyFactor = 0.6;
    tracer.setDenoiser(denoiser);
    tracer.maxSamples = job.passes[0];
    let samples = 0;
    const last = job.passes[job.passes.length - 1];
    tracer.addEventListener("progress", (e) => {
      if (e.samples) samples = e.samples.avg;
      job.onProgress(e.stage, e.stage === "rendering" ? Math.min(1, samples / last) : (e.progress ?? 0), samples);
    });
    await tracer.setScene(job.scene as never, job.camera as never);
    const { queue, lost } = (renderer.backend as unknown as { device: { lost: Promise<unknown>; queue: { onSubmittedWorkDone: () => Promise<void> } } }).device;
    let gone = false;
    void lost.then(() => (gone = true));
    const waiting: Promise<void>[] = [];
    while (!job.signal.aborted) {
      await new Promise(requestAnimationFrame);
      if (gone) throw new Error("The graphics chip stopped");
      tracer.renderSample();
      // never far ahead of the graphics chip, or a slow one would sit on minutes of queued work
      waiting.push(queue.onSubmittedWorkDone());
      if (waiting.length > 2) await waiting.shift();
      if (!tracer.complete) continue;
      tracer.renderTo(target as never, { output: "beauty" });
      const half = (await renderer.readRenderTargetPixelsAsync(target as never, 0, 0, job.width, job.height)) as Uint16Array;
      if (job.signal.aborted) return;
      job.onPicture({ px: unpad(half, job.width, job.height), width: job.width, height: job.height, samples: job.passes[pass], final: pass === job.passes.length - 1 });
      pass += 1;
      if (pass >= job.passes.length) return;
      tracer.maxSamples = job.passes[pass];
    }
  } finally {
    target.dispose();
    tracer.dispose();
    renderer.dispose();
  }
}

/** Rows come back from the graphics chip padded to whole blocks of 256 bytes. */
function unpad(half: Uint16Array, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h * 4);
  const stride = half.length >= w * h * 4 && half.length % h === 0 ? half.length / h : (Math.ceil((w * 8) / 256) * 256) / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w * 4; x++) out[y * w * 4 + x] = fromHalf(half[y * stride + x]);
  return out;
}
