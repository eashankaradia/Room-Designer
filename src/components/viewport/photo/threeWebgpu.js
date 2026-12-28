// three/webgpu as the path tracer expects it. The path tracer looks for GPUTimer, which three.js only has
// from 0.188, and copes without it; the bundler does not, so it is given one that is empty.
// (next.config.ts points "three/webgpu" here. Delete this and the alias when three.js is upgraded.)
export * from "../../../../node_modules/three/build/three.webgpu.js";
export const GPUTimer = undefined;
