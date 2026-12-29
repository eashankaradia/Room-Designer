// Curtains falling over a radiator, its cover and a low unit, on a window and as a separate pair.
// Usage: node tests/e2e/curtain-drape.mjs [baseUrl] [outDir]   (PHONE=1 for phone size)
import { chromium } from "playwright-core";
import fs from "node:fs";
import { kitchenHome } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "test-results/curtain-drape";
const phone = !!process.env.PHONE;
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const page = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));

await kitchenHome(page, base);
/** Curtains on the far wall, with whatever this case puts under the window. */
const only = process.env.ONLY?.split(",");
const show = async (name, { closedPct = 0, cover, unit, pair, bare }) => {
  if (only && !only.includes(name[0])) return;
  await page.evaluate(({ closedPct, cover, unit, pair, bare }) => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const r = raw.state.rooms[0];
    const w = r.features.find((f) => f.id === "w1");
    Object.assign(w, { wall: "north", offsetCm: 150, dressing: pair ? undefined : { kind: "curtains", color: "#8fa39a", length: "floor", closedPct, extendCm: 30, openWidthCm: 45, hardwareColor: "#2d2a27" } });
    r.features = [w];
    if (!unit && !bare) r.features.push({ id: "rad", type: "radiator", label: "Radiator", wall: "north", widthCm: 130, heightCm: 60, offsetCm: 140, elevationCm: 15, depthCm: 10, style: "panel", color: "#f4f3ef", ...(cover ? { cover: { style: "slatted", color: "#b58d62", finish: "oak", widthCm: 140, heightCm: 83, depthCm: 22 } } : {}) });
    const piece = { roomId: r.id, elevationCm: 0, rotationDeg: 0, accentColor: "#2d2a27", params: {}, model: "procedural", xCm: 205 };
    r.furniture = [];
    if (unit) r.furniture.push({ ...piece, id: "unit", name: "Sideboard", category: "sideboard", widthCm: 150, depthCm: 40, heightCm: 70, zCm: 20, color: "#b58d62" });
    if (pair) r.furniture.push({ ...piece, id: "pair", name: "Pair of curtains", category: "curtains", widthCm: 180, depthCm: 12, heightCm: 220, elevationCm: 2, zCm: 6, color: "#d9cfbf", params: { drawn: pair } });
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  }, { closedPct, cover, unit, pair, bare });
  await page.reload();
  await page.locator("canvas").waitFor();
  await page.waitForTimeout(3000);
  // closer in, and more from the side, where the depth shows
  const box = await page.locator("canvas").first().boundingBox();
  const at = [box.x + box.width / 2, box.y + box.height / 2];
  if (!phone) {
    await page.mouse.move(...at);
    await page.mouse.down();
    await page.mouse.move(at[0] - 50, at[1] - 25, { steps: 4 });
    await page.mouse.up();
    for (let i = 0; i < 12; i++) {
      await page.mouse.wheel(0, -240);
      await page.waitForTimeout(60);
    }
  }
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${out}/${phone ? "phone-" : ""}${name}.png`, ...(phone ? {} : { clip: box }) });
  console.log("ok -", name);
};
await show("0-nothing", { closedPct: 100, bare: true });
await show("1-radiator-open", {});
await show("2-radiator-half", { closedPct: 60 });
await show("3-radiator-closed", { closedPct: 100 });
await show("4-cover-half", { closedPct: 60, cover: true });
await show("5-unit-closed", { closedPct: 100, unit: true });
await show("6-pair-open", { pair: "open" });
await show("7-pair-closed", { pair: "closed" });
await browser.close();
if (errors.length) throw new Error(errors.join("; "));
