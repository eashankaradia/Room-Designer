// What is seen through a window stays put in its frame as you turn: the room and the outdoors are drawn
// from the same place in every picture. Also takes pictures of the view on a wide screen, by day and night.
// Usage: node tests/e2e/window-view.mjs [baseUrl]   (PHONE=1 for phone size)
import { chromium } from "playwright-core";
import { kitchenHome, openPanel } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const phone = process.env.PHONE === "1";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const page = await browser.newPage({ viewport: phone ? { width: 390, height: 780 } : { width: 1700, height: 620 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
// note the camera every scene of a picture is drawn from
await page.addInitScript(() => {
  const P = WebGL2RenderingContext.prototype;
  const { getUniformLocation: find, uniformMatrix4fv: put } = P;
  const views = new WeakSet();
  P.getUniformLocation = function (p, n) {
    const l = find.call(this, p, n);
    if (l && n === "viewMatrix") views.add(l);
    return l;
  };
  let now = [];
  window.pictures = [];
  P.uniformMatrix4fv = function (l, t, v, ...rest) {
    if (window.noting && l && views.has(l)) now.push(Array.from(v));
    return put.call(this, l, t, v, ...rest);
  };
  const next = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) =>
    next((t) => {
      now = [];
      f(t);
      if (now.length) window.pictures.push(now);
    });
});
await kitchenHome(page, base);
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const k = raw.state.rooms[0];
  const view = (name, position, target, mode = "walk", more = {}) => ({ id: name, name, mode, projection: "perspective", position, target, createdAt: new Date().toISOString(), ...more });
  const win = (id, wall, offsetCm, widthCm, elevationCm, heightCm, paneColumns) => ({ type: "window", id, wall, label: id, offsetCm, widthCm, elevationCm, heightCm, paneColumns, paneRows: 1, sillDepthCm: 4, frameColor: "#3a3d3f" });
  const room = (o) => ({ ...structuredClone(k), shape: undefined, furniture: [], designs: [], activeDesignId: "", wallThicknessCm: 12, ceilingHeightCm: 240, ...o });
  const lounge = room({ id: "lounge", name: "Lounge", lengthCm: 460, widthCm: 360, house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 0 }, features: [win("wide", "east", 20, 320, 0, 225, 3)], views: [view("Looking out", [-1.2, 1.6, 0.3], [2.3, 1.5, 0.2]), view("Before turning", [-1.2, 1.6, 0.3], [1, 1.5, -1.7]), view("Squared up", [-12, 5, 0.6], [2, 1, 0], "orbit", { projection: "orthographic", zoom: 110 })] });
  const bed = room({ id: "bed", name: "Bedroom", lengthCm: 460, widthCm: 360, house: { xCm: 0, zCm: 0, rotationDeg: 0, level: 1 }, features: [win("north", "north", 150, 160, 70, 140, 2)], views: [view("Over the fields", [0, 1.6, 1], [0, 1.1, -2])] });
  const it = (garden, w, h, x, z, color, accentColor) => ({ modelKind: "procedural", rotationDeg: 0, locked: false, owned: false, elevationCm: 0, id: garden, name: garden, category: "garden", widthCm: w, depthCm: w, heightCm: h, xCm: x, zCm: z, color, accentColor, params: { garden, shape: "round" } });
  const garden = room({ id: "garden", name: "Garden", kind: "garden", lengthCm: 900, widthCm: 800, wallThicknessCm: 10, skirtingHeightCm: 0, floorMaterial: "lawn", house: { xCm: 490, zCm: -220, rotationDeg: 0, level: 0 }, features: [], views: [], boundary: { style: "closeboard", heightCm: 180, color: "#a87d52" }, boundaries: { west: { style: "open", heightCm: 0, color: "#a87d52" }, north: { style: "brick", heightCm: 180, color: "#a4553c" } }, furniture: [it("tree", 320, 420, 700, 200, "#5f8238", "#6b5442"), it("acer", 170, 180, 330, 560, "#9c3524", "#5d4a40")] });
  raw.state.rooms = [lounge, bed, garden];
  raw.state.activeRoomId = "lounge";
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
const look = async (name, file) => {
  await openPanel(page, "settings");
  await page.getByRole("button", { name: "Saved views" }).click();
  await page.getByRole("menuitem", { name: new RegExp(name) }).click();
  const close = page.getByRole("button", { name: /close/i }).first();
  if (phone && (await close.isVisible().catch(() => false))) await close.click();
  const side = page.getByRole("button", { name: "Fold the side vision away" });
  if (await side.isVisible().catch(() => false)) await side.click();
  await page.waitForTimeout(3000);
  if (file) await page.screenshot({ path: `${shots}/${file}.png` });
};
await look("Looking out", "wv-1-looking-out");
await look("Squared up", "wv-2-orthographic");
await look("Before turning");
await page.evaluate(() => (window.noting = true));
await page.keyboard.down("KeyE");
await page.waitForTimeout(500);
await page.screenshot({ path: `${shots}/wv-3-turning.png` });
await page.waitForTimeout(1500);
await page.keyboard.up("KeyE");
const turned = await page.evaluate(() => {
  window.noting = false;
  const height = (v) => -(v[4] * v[12] + v[5] * v[13] + v[6] * v[14]);
  const all = window.pictures.map((p) => p.filter((v) => Math.abs(height(v) - 1.6) < 0.02).map((v) => (Math.atan2(v[8], v[0]) * 180) / Math.PI)).filter((p) => p.length);
  const spread = all.map((p) => Math.max(...p) - Math.min(...p)).filter((d) => d < 180);
  return { pictures: all.length, round: Math.abs(all.at(-1)[0] - all[0][0]), apart: Math.max(...spread) };
});
console.log(turned);
check(turned.pictures > 5 && turned.round > 20, "the view was turned");
check(turned.apart < 0.01 || process.env.LOOK === "1", "in every picture on the way, outdoors is seen from the same place as the room");
await page.getByRole("button", { name: "Switch room" }).click();
await page.getByRole("menuitem", { name: /^Bedroom/ }).first().click();
await look("Over the fields", "wv-4-upstairs");
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  for (const r of raw.state.rooms) r.lighting = { ...r.lighting, daylight: 0.02, sunElevationDeg: 0 };
  raw.state.activeRoomId = "lounge";
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
await look("Looking out", "wv-5-night");
check(errors.length === 0, `no errors on the page${errors.length ? `: ${errors[0].slice(0, 300)}` : ""}`);
await browser.close();
