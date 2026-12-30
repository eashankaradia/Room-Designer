// With the buttons hidden the room can still be worked: lights, curtains, doors, screens and the time of day.
// Curtains and doors take a moment to move, and screens that are on move a few times a second, only while in view.
// Usage: node tests/e2e/room-controls.mjs [baseUrl] [outDir]   (PHONE=1 for phone size, REAL=1 for realistic lighting)
import { chromium } from "playwright-core";
import fs from "node:fs";
import { kitchenHome } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "test-results/room-controls";
const phone = !!process.env.PHONE;
const real = !!process.env.REAL;
const tag = `${phone ? "phone" : "desktop"}${real ? "-real" : ""}`;
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { viewport: { width: 1100, height: 720 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(90000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
// count the pictures drawn and the shaders built
await page.addInitScript(() => {
  const s = (window.__gpu = { draws: 0, frames: 0, shaders: 0 });
  const P = WebGL2RenderingContext.prototype;
  for (const [n, key] of [["drawElements", "draws"], ["drawArrays", "draws"], ["linkProgram", "shaders"]]) {
    const was = P[n];
    P[n] = function (...a) {
      s[key]++;
      return was.apply(this, a);
    };
  }
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => raf((t) => {
    const before = s.draws;
    f(t);
    if (s.draws > before) s.frames++;
  });
});
const gpu = () => page.evaluate(() => ({ ...window.__gpu }));
const during = async (ms) => {
  const a = await gpu();
  await page.waitForTimeout(ms);
  const b = await gpu();
  return { frames: b.frames - a.frames, shaders: b.shaders - a.shaders };
};
const settled = async (most = 1) => {
  for (let i = 0; i < 40; i++) if ((await during(1000)).frames <= most) return;
  throw new Error("FAILED: the view never stops drawing");
};
const rooms = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms);
const room = async () => (await rooms())[0];

await kitchenHome(page, base);
await page.evaluate((real) => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  const house = (x) => ({ xCm: x, zCm: 0, rotationDeg: 0, level: 0 });
  Object.assign(r, { lengthCm: 440, widthCm: 360, house: house(0) });
  const door = { type: "door", label: "Door", elevationCm: 0, widthCm: 80, heightCm: 200, hinge: "left", swing: "inward", leaves: 1, color: "#f4f1ea", glazing: "none", sharedId: "s1" };
  r.features = [
    { id: "w1", type: "window", label: "Window", wall: "north", offsetCm: 170, elevationCm: 90, widthCm: 170, heightCm: 115, paneRows: 1, paneColumns: 2, frameColor: "#fff", sillDepthCm: 4, dressing: { kind: "curtains", color: "#8fa39a", length: "floor", closedPct: 0, extendCm: 20, hardwareColor: "#2d2a27" } },
    { ...door, id: "d1", wall: "west", offsetCm: 60, openAngleDeg: 0 },
  ];
  const b = { modelKind: "procedural", locked: false, owned: false, rotationDeg: 0, color: "#c9b48d", accentColor: "#26231f", elevationCm: 0, params: {} };
  r.furniture = [
    { ...b, id: "tv", name: "TV", category: "tv", xCm: 90, zCm: 25, widthCm: 125, depthCm: 24, heightCm: 78, params: { tvMount: "stand", tvOn: false } },
    { ...b, id: "pc", name: "Monitor", category: "monitor", xCm: 200, zCm: 110, widthCm: 62, depthCm: 20, heightCm: 48, color: "#222" },
    { ...b, id: "lamp", name: "Lamp", category: "lighting", xCm: 390, zCm: 40, widthCm: 40, depthCm: 40, heightCm: 150, color: "#f1ece3", params: { lamp: "floor", shade: "drum" }, light: { on: false, kelvin: 2700, lumens: 1500 } },
  ];
  const next = structuredClone(r);
  Object.assign(next, { id: "next", name: "Hall", house: house(-452), furniture: [], designs: [], activeDesignId: undefined });
  next.features = [{ ...door, id: "d2", wall: "east", offsetCm: 220, swing: "outward", hinge: "right", openAngleDeg: 0 }];
  raw.state.rooms = [r, next];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  const ui = JSON.parse(localStorage.getItem("room-designer:ui"));
  Object.assign(ui.state, { projection: "orthographic", viewMode: "orbit", hintDismissed: true });
  ui.state.settings = { ...ui.state.settings, realisticLighting: real, sky: "sunny" };
  localStorage.setItem("room-designer:ui", JSON.stringify(ui));
}, real);
await page.reload();
await page.locator("canvas").waitFor();
await settled();

check((await page.getByTestId("room-controls").count()) === 0, "the room's own switches wait until the buttons are hidden");
await page.getByRole("button", { name: "Hide buttons (just the room)" }).click();
const bar = page.getByTestId("room-controls");
await bar.waitFor();
check((await page.getByTestId("toolbar-row").count()) === 0, "the other buttons are hidden");
const [b, eye] = [await bar.boundingBox(), await page.getByRole("button", { name: "Show buttons" }).boundingBox()];
check(b.x >= 0 && b.x + b.width < eye.x, "the switches fit beside the button that brings the rest back");
const tap = (name) => bar.getByRole("button", { name }).click();
const shot = (n) => page.screenshot({ path: `${out}/${tag}-${n}.png` });
await page.waitForTimeout(600);
await settled();
await shot("1-start");

await tap("Choose the lights");
await page.getByRole("menuitemradio", { name: "All lights" }).click();
await page.waitForTimeout(500);
check((await room()).furniture.find((f) => f.id === "lamp").light.on, "the Lights button switches them all on");
await settled();

/** Tap, and count the different pictures on the way: something that jumps gives one or two. */
const moves = async (name, n) => {
  const before = await gpu();
  await tap(name);
  await page.waitForTimeout(700);
  await shot(`${n}-on-the-way`);
  await settled();
  await shot(`${n}-done`);
  const after = await gpu();
  return { frames: after.frames - before.frames, shaders: after.shaders - before.shaders };
};
let m = await moves("Close the curtains", "2-curtains");
check((await room()).features[0].dressing.closedPct === 100, "the curtains close");
console.log("   curtains:", JSON.stringify(m));
check(m.shaders === 0, "with nothing new to build");
m = await moves("Open the curtains", "3-curtains-open");
m = await moves("Open the doors", "4-door");
console.log("   door open:", JSON.stringify(m));
let all = await rooms();
check(all[0].features[1].openAngleDeg === 90 && all[1].features[0].openAngleDeg === 90, "the door opens, on both sides of it");
m = await moves("Close the doors", "5-door-shut");
console.log("   door shut:", JSON.stringify(m));
all = await rooms();
check(all[0].features[1].openAngleDeg === 0 && all[1].features[0].openAngleDeg === 0, "and shuts");

check((await during(2500)).frames <= 3, "with the screens off the view rests");
await tap("Screens on");
await page.waitForTimeout(1500);
await shot("6-screens-a");
const lit = await during(4000);
console.log("   screens on:", JSON.stringify(lit));
check(lit.frames >= 4 && lit.frames <= 40, "screens that are on move a few times a second");
check(lit.shaders === 0, "without building anything");
await shot("6-screens-b");
await tap("Screens off");
await settled();
check(true, "and rest again when off");

const was = (await room()).lighting.sunTime?.hour;
await tap(/^Change the time of day/);
await page.waitForTimeout(2500);
check((await room()).lighting.sunTime.hour !== was, "the time of day moves on");
await shot("7-evening");
await tap("Each light, curtain and door");
const list = page.getByRole("dialog", { name: "Lights and curtains" });
await list.waitFor();
const lb = await list.boundingBox();
check(lb.y >= 0 && lb.y + lb.height <= page.viewportSize().height, "the list of each one fits on the screen");
await shot("8-list");
check(errors.length === 0, `no page errors ${errors.join("; ")}`);
await browser.close();
