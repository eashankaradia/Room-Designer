// A whole furnished floor has a few lights of its own, not one for every lamp, screen and mirror: how long it takes to appear,
// how many lights there are, and that opening another of its rooms builds next to no shaders.
// Usage: node tests/e2e/whole-floor-furnished.mjs [baseUrl]
import { chromium } from "playwright-core";
import { kitchenHome } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: { width: 390, height: 780 } });
await page.addInitScript(() => {
  window.made = 0;
  window.lights = 0;
  const P = WebGL2RenderingContext.prototype;
  const link = P.linkProgram;
  P.linkProgram = function (p) {
    window.made++;
    return link.call(this, p);
  };
  // three.js writes how many lights there are into each shader
  const source = P.shaderSource;
  P.shaderSource = function (s, text) {
    const n = (re) => Number(re.exec(text)?.[1] ?? 0);
    window.lights = Math.max(window.lights, n(/pointLights\[\s*(\d+)/) + n(/spotLights\[\s*(\d+)/) + n(/rectAreaLights\[\s*(\d+)/));
    return source.call(this, s, text);
  };
});
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await kitchenHome(page, base);
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const k = raw.state.rooms[0];
  const it = (id, category, w, d, h, x, z, extra = {}) => ({ modelKind: "procedural", rotationDeg: 0, locked: false, owned: false, elevationCm: 0, id, name: id, category, widthCm: w, depthCm: d, heightCm: h, xCm: x, zCm: z, color: "#999080", accentColor: "#d8cfc0", params: {}, ...extra });
  const light = { on: true, brightness: 1, lumens: 700, kelvin: 2700, beamDeg: 40 };
  raw.state.rooms = Array.from({ length: 9 }, (_, i) => ({
    ...structuredClone(k), features: [], designs: [], activeDesignId: "", views: [], wallThicknessCm: 12, ceilingHeightCm: 240, id: `r${i}`, name: `Room ${i}`, lengthCm: 400, widthCm: 350,
    house: { xCm: (i % 3) * 412, zCm: Math.floor(i / 3) * 362, rotationDeg: 0, level: 0 },
    furniture: [
      it(`sofa${i}`, "sofa", 200, 90, 80, 200, 290), it(`rug${i}`, "rug", 200, 140, 2, 200, 180),
      it(`tv${i}`, "tv", 120, 8, 70, 200, 6, { elevationCm: 90, params: { tvMount: "wall", tvOn: true } }),
      it(`mirror${i}`, "mirror", 70, 4, 110, 3, 150, { elevationCm: 60, rotationDeg: 270, params: { mount: "wall" } }),
      it(`floorlamp${i}`, "lighting", 35, 35, 150, 40, 40, { params: { lamp: "floor" }, light }), it(`pendant${i}`, "lighting", 40, 40, 40, 200, 175, { elevationCm: 180, params: { lamp: "pendant" }, light }),
    ],
  }));
  raw.state.activeRoomId = "r0";
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  const ui = JSON.parse(localStorage.getItem("room-designer:ui"));
  Object.assign(ui.state, { viewMode: "top", projection: "orthographic", wholeFloor: false });
  localStorage.setItem("room-designer:ui", JSON.stringify(ui));
});
await page.reload();
const canvas = page.getByTestId("viewport-canvas").locator("canvas");
await canvas.waitFor();
/** Until nothing has been built for two seconds (screens that are on keep the picture moving). */
const quiet = async (most = 60000) => {
  const from = Date.now();
  let last = -1;
  let since = Date.now();
  while (Date.now() - from < most) {
    const [made, busy] = await page.evaluate(() => [window.made, !!document.querySelector('[data-testid="view-progress"][aria-hidden="false"]')]);
    if (made !== last || busy) {
      last = made;
      since = Date.now();
    } else if (Date.now() - since > 2000) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  return (since - from) / 1000;
};
await quiet(30000);
await page.evaluate(() => void (window.lights = 0));
const asked = Date.now();
await page.getByRole("radio", { name: "Whole floor" }).click({ noWaitAfter: true });
// its own shaders are asked for first
await page.waitForFunction(() => window.lights > 0, null, { timeout: 60000 });
const took = (Date.now() - asked) / 1000 + (await quiet());
const { lights, made } = await page.evaluate(() => ({ lights: window.lights, made: window.made }));
console.log(`   ${took.toFixed(1)} s to appear, ${lights} lights, ${made} shaders`);
if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/furnished.png` });
check(lights <= 9, `nine furnished rooms are lit by a light each at most (${lights})`);
/** How long a picture takes, in ms. */
const pace = () =>
  page.evaluate(
    () =>
      new Promise((done) => {
        const from = performance.now();
        let n = 0;
        const tick = () => (++n === 12 ? done(Math.round((performance.now() - from) / 12)) : requestAnimationFrame(tick));
        requestAnimationFrame(tick);
      }),
  );
console.log(`   ${await pace()} ms a picture`);
const box = await canvas.boundingBox();
const active = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.activeRoomId);
const across = Math.min(box.width / 3, 120);
/** Taps a room by how many rooms it is from the middle one. */
const tap = async (dx) => {
  const before = await page.evaluate(() => window.made);
  await page.mouse.click(box.x + box.width / 2 + dx * across, box.y + box.height / 2);
  const s = await quiet();
  return { s, made: (await page.evaluate(() => window.made)) - before };
};
const first = await tap(0);
check((await active()) === "r4", `the middle room opens (${first.s.toFixed(1)} s, ${first.made} shaders)`);
const second = await tap(1);
check((await active()) === "r5", `so does the one beside it (${second.s.toFixed(1)} s)`);
check(second.made <= 4, `without building the shaders again (${second.made} new)`);
check(errors.length === 0, `no errors on the page${errors.length ? `: ${errors[0].slice(0, 300)}` : ""}`);
await browser.close();
