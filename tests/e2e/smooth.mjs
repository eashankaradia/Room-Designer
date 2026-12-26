// The 3D view stays smooth: it rests when nothing changes, and switching lights, turning the room and
// one broken piece never freeze or blank it. Mirrors facing each other don't draw the room over and over,
// and a percentage shows while the view gets ready.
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
    // off: a TV that is on keeps moving (see room-controls.mjs)
    { ...b, id: "tv", name: "TV", category: "tv", xCm: 250, zCm: 295, elevationCm: 50, widthCm: 145, depthCm: 20, heightCm: 85, rotationDeg: 180, params: { tvOn: false } },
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
await page.keyboard.press("Escape");

// a dressing room: a dressing table's mirror facing a corner wardrobe with three mirrored doors
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  const b = { modelKind: "procedural", locked: false, owned: false, rotationDeg: 0, color: "#e3ddd2", accentColor: "#b8934f", elevationCm: 0 };
  Object.assign(r, { lengthCm: 375, widthCm: 280 });
  r.features = [{ id: "win-1", type: "window", label: "Window", wall: "north", offsetCm: 140, elevationCm: 90, widthCm: 160, heightCm: 120, paneRows: 1, paneColumns: 2, frameColor: "#f6f4ef", sillDepthCm: 4 }];
  r.furniture = [
    { ...b, id: "ward", name: "Corner wardrobe", category: "wardrobe", xCm: 275, zCm: 140, widthCm: 200, depthCm: 280, heightCm: 230, rotationDeg: 180, params: { legs: "plinth", corner: "left", handle: "long", doorStyle: "shaker", armDepthCm: 60, mirrorDoors: [1, 4, 5], wardrobeDoors: "hinged" } },
    { ...b, id: "table", name: "Dressing table", category: "dressingTable", xCm: 217, zCm: 22.5, widthCm: 150, depthCm: 45, heightCm: 140, params: { legs: "tapered", pedestal: "none", withMirror: true } },
  ];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
// like a phone, which builds shaders in the background and says when each is done
await page.addInitScript(() => {
  const P = WebGL2RenderingContext.prototype;
  const ext = P.getExtension;
  P.getExtension = function (name) {
    return name === "KHR_parallel_shader_compile" ? { COMPLETION_STATUS_KHR: 0x91b1 } : ext.call(this, name);
  };
  const linked = new WeakMap();
  let free = 0;
  const link = P.linkProgram;
  P.linkProgram = function (p) {
    free = Math.max(free, performance.now()) + 120;
    linked.set(p, free);
    return link.call(this, p);
  };
  const param = P.getProgramParameter;
  P.getProgramParameter = function (p, what) {
    return what === 0x91b1 ? performance.now() >= linked.get(p) : param.call(this, p, what);
  };
  // every percentage the sign shows, and how often the whole room is drawn (each drawing starts by clearing)
  window.__signs = [];
  setInterval(() => {
    const e = document.querySelector('[data-testid="view-progress"]');
    if (e && e.getAttribute("aria-hidden") !== "true" && window.__signs.at(-1) !== e.textContent) window.__signs.push(e.textContent);
  }, 30);
  window.__clears = 0;
  const clear = P.clear;
  P.clear = function (...a) {
    window.__clears++;
    return clear.apply(this, a);
  };
});
await page.reload();
await page.locator("canvas").waitFor();
await page.waitForFunction(() => window.__gpu.frames > 3);
await settled();
// each material is built once, for the view and its reflections alike (a mirror used to double them)
const built = (await gpu()).shaders;
check(built <= 18, `mirrors need no second set of shaders (${built} shaders)`);
const signs = (label) => page.evaluate((label) => window.__signs.filter((s) => s.startsWith(label)).map((s) => parseInt(s.slice(label.length))), label);
const rises = (n) => n.length >= 3 && n.every((v, i) => i === 0 || v >= n[i - 1]);
const opening = await signs("Loading 3D");
check(rises(opening), `opening the room counts up (${opening.join(", ")}%)`);

const clears = () => page.evaluate(() => window.__clears);
const perFrame = [];
for (let i = 0; i < 6; i++) {
  const was = await clears();
  const t = await during(() => drag(75), 400);
  perFrame.push(((await clears()) - was) / Math.max(1, t.frames));
}
await settled();
await page.screenshot({ path: `${shots}/smooth-3-mirrors.png` });
// the view, one reflection, and the odd shadow
check(Math.max(...perFrame) < 3.5, `mirrors facing each other don't draw the room again and again (${perFrame.map((n) => n.toFixed(1)).join(", ")} drawings a frame)`);

// another kind of lighting needs other shaders; the sign says how far they are
await page.evaluate(() => void (window.__signs.length = 0));
await page.getByRole("button", { name: "Lights and curtains" }).click();
await page.getByRole("dialog", { name: "Lights and curtains" }).getByRole("switch", { name: "Realistic lighting" }).click();
await page.waitForFunction(() => window.__signs.some((s) => s.startsWith("Rendering")));
await page.waitForTimeout(350);
await page.screenshot({ path: `${shots}/smooth-4-percentage.png` });
const sign = await page.getByTestId("view-progress").boundingBox();
const panel = await page.getByRole("dialog", { name: "Lights and curtains" }).boundingBox();
check(sign.y + sign.height < panel.y, "the sign is clear of the open panel");
await settled();
const change = await signs("Rendering");
check(rises(change), `so does a change that takes a while (${change.join(", ")}%)`);
check((await page.getByTestId("view-progress").getAttribute("aria-hidden")) === "true", "and the sign goes once the room is drawn");
await browser.close();
