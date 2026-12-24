// The 3D view stays smooth: it rests when nothing changes, and switching lights, turning the room and
// one broken piece never freeze or blank it.
// Usage: node tests/e2e/smooth.mjs [baseUrl] [shotsDir]
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
page.setDefaultTimeout(120000);
// count what the page asks of the graphics chip
await page.addInitScript(() => {
  const s = (window.__gpu = { shaders: 0, draws: 0, frames: 0 });
  const P = WebGL2RenderingContext.prototype;
  const count = (name, key) => {
    const was = P[name];
    P[name] = function (...a) {
      s[key]++;
      return was.apply(this, a);
    };
  };
  count("linkProgram", "shaders");
  for (const n of ["drawElements", "drawArrays", "drawElementsInstanced"]) count(n, "draws");
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) =>
    raf((t) => {
      const before = s.draws;
      f(t);
      if (s.draws > before) s.frames++;
    });
});
const gpu = () => page.evaluate(() => ({ ...window.__gpu }));
const during = async (act, ms = 2500) => {
  const a = await gpu();
  await act();
  await page.waitForTimeout(ms);
  const b = await gpu();
  return { shaders: b.shaders - a.shaders, frames: b.frames - a.frames };
};
/** Wait until the view has stopped drawing (the backstop draws one frame every two seconds). */
const settled = async () => {
  for (let i = 0; i < 40; i++) if ((await during(async () => {}, 1500)).frames <= 1) return;
  throw new Error("FAILED: the view never stops drawing");
};

await page.goto(base);
await page.getByLabel("Room name").fill("Living");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  Object.assign(r, { lengthCm: 500, widthCm: 320, ceilingHeightCm: 228, house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 0 } });
  r.features = [{ id: "win-1", type: "window", label: "Window", wall: "west", offsetCm: 74, elevationCm: 60, widthCm: 171, heightCm: 143, paneRows: 2, paneColumns: 3, frameColor: "#f6f4ef", sillDepthCm: 4 }];
  const b = { modelKind: "procedural", locked: false, owned: false, rotationDeg: 0, color: "#c9b48d", accentColor: "#5a3a22", params: {} };
  const lamp = (name, kind, x, z, y, h, on) => ({ ...b, id: name, name, category: "lighting", xCm: x, zCm: z, elevationCm: y, widthCm: 40, depthCm: 40, heightCm: h, color: "#f1ece3", params: { lamp: kind, shade: "drum" }, light: { on, kelvin: 2700, lumens: 1500 } });
  r.furniture = [
    { ...b, id: "mirror", name: "Wall mirror", category: "mirror", xCm: 330, zCm: 1.5, elevationCm: 95, widthCm: 160, depthCm: 3, heightCm: 80, params: { shape: "rect" } },
    lamp("Ceiling light", "ceiling", 250, 160, 206, 22, true),
    // tall lamps by opposite walls: one or the other is cut away with its wall as the room turns
    lamp("North lamp", "floor", 100, 22, 0, 150, true),
    lamp("South lamp", "floor", 400, 298, 0, 150, true),
    { ...b, id: "tv", name: "TV", category: "tv", xCm: 250, zCm: 295, elevationCm: 50, widthCm: 145, depthCm: 20, heightCm: 85, rotationDeg: 180, params: { tvOn: true } },
    // a plant kind this version doesn't know: it can't be drawn
    { ...b, id: "odd", name: "Odd plant", category: "plant", xCm: 460, zCm: 160, elevationCm: 0, widthCm: 50, depthCm: 50, heightCm: 90, color: "#3d6b3a", params: { plantSpecies: "notAPlant" } },
  ];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  const ui = JSON.parse(localStorage.getItem("room-designer:ui"));
  Object.assign(ui.state, { projection: "orthographic", viewMode: "orbit", hintDismissed: true });
  ui.state.settings = { ...ui.state.settings, realisticLighting: true, sky: "sunny" };
  localStorage.setItem("room-designer:ui", JSON.stringify(ui));
});
await page.reload();
await page.locator("canvas").waitFor();
await page.waitForFunction(() => window.__gpu.frames > 3);
await settled();
await page.screenshot({ path: `${shots}/smooth-1.png` });
check((await page.getByTestId("view-crashed").count()) === 0 && (await page.locator("canvas").count()) > 0, "a piece that can't be drawn doesn't blank the room");

const idle = await during(async () => {}, 4000);
check(idle.frames <= 4, `a still room rests (${idle.frames} frames in 4 s)`);

const drag = async (dx) => {
  await page.mouse.move(206, 720);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(206 + (dx * i) / 10, 720);
  await page.mouse.up();
};
// half a turn: the south wall goes and the north wall comes back, with their lamps, the TV and the mirror
const turn = await during(async () => {
  for (let i = 0; i < 3; i++) await drag(190);
}, 1000);
await settled();
await page.screenshot({ path: `${shots}/smooth-2.png` });
check(turn.frames > 5, `turning the room redraws it (${turn.frames} frames)`);
check(turn.shaders <= 2, `lamps going out of view with their wall rebuild nothing (${turn.shaders} shaders)`);

await page.getByRole("button", { name: "Lights and curtains" }).click();
await page.waitForTimeout(500);
for (const name of [/^Floor lamp 1/, /^Ceiling light/]) {
  const s = page.getByRole("switch", { name }).first();
  const off = await during(() => s.click());
  const on = await during(() => s.click());
  check(off.shaders + on.shaders === 0, `switching ${name.source.slice(1)} rebuilds nothing (${off.shaders} + ${on.shaders} shaders)`);
  check(off.frames > 0 && on.frames > 0, "and the room is drawn with the change");
}
await browser.close();
