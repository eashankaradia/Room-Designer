// Windows, doors, curtains and blinds up close, for looking at.
// Usage: node tests/e2e/joinery.mjs [baseUrl] [outDir]   (ONLY=windows,doors,curtains,blinds,more picks; PHONE=1 for phone size, SHOTS=1 for sharp pictures, SUN=220 for sun from outside)
import { chromium } from "playwright-core";
import fs from "node:fs";
import { kitchenHome } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "test-results/joinery";
const phone = !!process.env.PHONE;
fs.mkdirSync(out, { recursive: true });

const win = (id, offsetCm, more = {}) => ({ id, type: "window", label: id, wall: "north", widthCm: 110, heightCm: 120, offsetCm, elevationCm: 90, paneColumns: 2, paneRows: 1, sillDepthCm: 6, frameColor: "#ffffff", ...more });
const door = (id, offsetCm, more = {}) => ({ id, type: "door", label: id, wall: "north", widthCm: 80, heightCm: 205, offsetCm, elevationCm: 0, leaves: 1, hinge: "left", swing: "inward", openAngleDeg: 0, color: "#f4f3ef", ...more });
const dress = (kind, more = {}) => ({ kind, color: "#a9b3a6", length: "floor", closedPct: 60, extendCm: 20, hardwareColor: "#b08d57", ...more });
const SCENES = {
  windows: [win("plain", 40), win("georgian", 215, { paneColumns: 4, paneRows: 3 }), win("alcove", 400, { alcoveCm: 25, sillFinish: "oak", frameColor: "#3a3d3f" })],
  doors: [door("solid", 30), door("ajar", 140, { openAngleDeg: 35, glazing: "half" }), win("french", 260, { style: "frenchDoors", widthCm: 150, heightCm: 210, elevationCm: 0, openAngleDeg: 25, swing: "inward", frameColor: "#3a3d3f" }), win("sliding", 430, { style: "slidingDoors", widthCm: 165, heightCm: 210, elevationCm: 0, openAngleDeg: 20 })],
  curtains: [win("pole", 50, { dressing: dress("curtains") }), win("sheer", 245, { dressing: dress("sheers", { color: "#f7f3ea", hanging: "track", hardwareColor: "#f2f0eb", closedPct: 100 }) }), win("sill", 440, { dressing: dress("curtains", { color: "#7c3f3a", length: "sill", closedPct: 20 }) })],
  blinds: [win("roller", 50, { dressing: dress("roller") }), win("roman", 245, { dressing: dress("roman", { color: "#d9cdb8" }) }), win("venetian", 440, { dressing: dress("venetian", { color: "#f4f1ea" }) })],
  more: [win("vertical", 50, { dressing: dress("vertical", { color: "#e8e2d5", length: "sill" }) }), win("pleated", 245, { dressing: dress("pleated") }), win("shutters", 440, { dressing: dress("shutters", { color: "#ffffff", closedPct: 30 }) })],
};
const names = process.env.ONLY?.split(",") ?? Object.keys(SCENES);
const errors = [];
const shoot = async (name) => {
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
    const page = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1500, height: 900 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
    page.setDefaultTimeout(120_000);
    page.on("pageerror", (e) => errors.push(`${name}: ${e}`));
    await kitchenHome(page, base);
    await page.evaluate(({ features, realistic, az }) => {
      const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
      const r = raw.state.rooms[0];
      r.lengthCm = 610;
      r.compass = { wall: "north", bearingDeg: 180 };
      r.features = features;
      r.furniture = [];
      r.lighting = { ...r.lighting, daylight: 1, sunElevationDeg: 40, sunAzimuthDeg: az, sunKelvin: 5500 };
      const look = { realisticLighting: realistic, sky: "sunny", showDimensions: false };
      raw.state.settings = { ...raw.state.settings, ...look };
      localStorage.setItem("room-designer:v1", JSON.stringify(raw));
      const ui = JSON.parse(localStorage.getItem("room-designer:ui") ?? "null");
      if (ui?.state?.settings) {
        Object.assign(ui.state.settings, look);
        localStorage.setItem("room-designer:ui", JSON.stringify(ui));
      }
    }, { features: SCENES[name], realistic: !!process.env.REAL, az: Number(process.env.SUN ?? 40) });
    await page.reload();
    await page.locator("canvas").waitFor();
    await page.waitForTimeout(5000);
    const box = await page.locator("canvas").first().boundingBox();
    const at = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(...at);
    await page.mouse.down();
    await page.mouse.move(at[0] + Number(process.env.DX ?? 60), at[1] - 60, { steps: 4 });
    await page.mouse.up();
    for (let i = 0; i < Number(process.env.ZOOM ?? 17); i++) {
      await page.mouse.wheel(0, -240);
      await page.waitForTimeout(60);
    }
    await page.waitForTimeout(6000);
    await page.screenshot({ path: `${out}/${phone ? "phone-" : ""}${name}.png`, clip: box });
    const pixels = await page.locator("canvas").first().evaluate((c) => c.width * c.height);
    if (!pixels) errors.push(`${name}: nothing drawn`);
    await browser.close();
    console.log("ok -", name);
};
// two at a time: each draws with the processor
const queue = [...names];
await Promise.all([0, 1].map(async () => {
  while (queue.length) await shoot(queue.shift());
}));
if (errors.length) throw new Error(errors.join("; "));
