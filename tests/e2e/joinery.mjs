// Windows, doors, curtains and blinds up close, for looking at.
// Usage: node tests/e2e/joinery.mjs [baseUrl] [outDir]   (ONLY=windows,doors,curtains,blinds,more picks; PHONE=1 for phone size, SHOTS=1 for sharp pictures, UI=1 for choosing in the panel, SUN=200 for sun from outside, DAY=0 for evening, REAL=1 for realistic light)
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
  doorKinds: [door("four oak", 20, { design: "four", finish: "oak", color: "#c19a6b", handle: "knob", handleFinish: "brass" }), door("six", 130, { design: "six" }), door("shaker walnut", 240, { design: "shaker", finish: "walnut", color: "#5d3d29", handleFinish: "blackMetal" }), door("ladder", 350, { design: "ladder", color: "#5f6f66" }), door("boards", 460, { design: "boarded", color: "#2f4a5c", handleFinish: "blackMetal" })],
  windowKinds: [win("sash", 30, { opens: "sash", paneColumns: 1, paneRows: 2, widthCm: 90, heightCm: 150, elevationCm: 70, handleFinish: "brass" }), win("georgian sash", 160, { opens: "sash", paneColumns: 3, paneRows: 4, widthCm: 90, heightCm: 150, elevationCm: 70 }), win("oak", 290, { finish: "oak", frameColor: "#c19a6b", handleFinish: "blackMetal" }), win("fixed", 440, { opens: "fixed", paneColumns: 1, widthCm: 130, frameColor: "#3a3d3f" })],
  glass: [win("slim aluminium", 30, { frame: "slim", metal: true, frameColor: "#383e42" }), win("wide oak frosted", 170, { frame: "wide", finish: "oak", frameColor: "#c19a6b", glass: "frosted" }), win("leaded", 310, { glass: "leaded" }), win("tinted sash", 450, { opens: "sash", paneRows: 2, paneColumns: 1, glass: "tinted" })],
  lines: [win("top", 10, { widthCm: 90, lines: { pattern: "top" } }), win("border", 112, { widthCm: 90, paneColumns: 1, lines: { pattern: "border" } }), win("diamond", 214, { widthCm: 90, lines: { pattern: "diamond" } }), win("sunburst", 316, { widthCm: 90, paneColumns: 1, lines: { pattern: "sunburst", weight: "thick", color: "#b08d57" } }), win("level", 418, { widthCm: 90, opens: "sash", paneColumns: 1, paneRows: 2, lines: { pattern: "level", down: 3 } }), win("grid", 520, { widthCm: 85, paneColumns: 1, frameColor: "#383e42", lines: { pattern: "grid", across: 3, down: 5, weight: "thin" } })],
  headings: [win("eyelet", 40, { widthCm: 90, dressing: dress("curtains", { heading: "eyelet", hardwareColor: "#c9c6c0", closedPct: 70 }) }), win("pencil", 185, { widthCm: 90, dressing: dress("curtains", { heading: "pencil", finish: "velvet", color: "#3f5a73", closedPct: 70, extendCm: 15 }) }), win("wave", 330, { widthCm: 90, dressing: dress("curtains", { heading: "wave", hanging: "track", hardwareColor: "#f2f0eb", aboveCm: 1000, color: "#e2d8c8", closedPct: 70, fullness: 2.5 }) }), win("wooden", 475, { dressing: dress("venetian", { wooden: true, finish: "oak", color: "#c19a6b", hardwareColor: "#e6dccb", closedPct: 70 }) })],
};
const names = process.env.ONLY?.split(",") ?? Object.keys(SCENES);
const errors = [];
const shoot = async (name) => {
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
    const page = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1500, height: 900 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
    page.setDefaultTimeout(120_000);
    page.on("pageerror", (e) => errors.push(`${name}: ${e}`));
    await kitchenHome(page, base);
    await page.evaluate(({ features, realistic, az, day }) => {
      const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
      const r = raw.state.rooms[0];
      r.lengthCm = 610;
      r.compass = { wall: "north", bearingDeg: 180 };
      r.features = features;
      r.furniture = [];
      r.lighting = { ...r.lighting, daylight: day, sunElevationDeg: 40, sunAzimuthDeg: az, sunKelvin: 5500 };
      const look = { realisticLighting: realistic, sky: "sunny", showDimensions: false };
      raw.state.settings = { ...raw.state.settings, ...look };
      localStorage.setItem("room-designer:v1", JSON.stringify(raw));
      const ui = JSON.parse(localStorage.getItem("room-designer:ui") ?? "null");
      if (ui?.state?.settings) {
        Object.assign(ui.state.settings, look);
        localStorage.setItem("room-designer:ui", JSON.stringify(ui));
      }
    }, { features: SCENES[name], realistic: !!process.env.REAL, az: Number(process.env.SUN ?? 40), day: Number(process.env.DAY ?? 1) });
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
/** Choosing designs in the panel, and finding them again after a reload. */
const choose = async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
  const page = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1400, height: 900 } });
  page.setDefaultTimeout(60_000);
  page.on("pageerror", (e) => errors.push(`choose: ${e}`));
  await kitchenHome(page, base);
  await page.evaluate((features) => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    Object.assign(raw.state.rooms[0], { lengthCm: 610, features, furniture: [] });
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  }, [door("My door", 30), win("My window", 200), win("Other window", 400)]);
  await page.reload();
  await page.locator("canvas").waitFor();
  const panel = page.getByRole("complementary", { name: "Properties" });
  const open = async (name) => {
    // a fresh start shows the room's list, once what was chosen has been saved
    await page.waitForTimeout(1000);
    await page.reload();
    await page.locator("canvas").waitFor();
    if (phone) await page.getByRole("button", { name: "Toggle properties" }).click();
    await panel.getByRole("button", { name: new RegExp(`^${name}`) }).first().click();
  };
  const pick = async (label, option) => {
    const list = panel.getByRole("combobox", { name: label, exact: true });
    await list.scrollIntoViewIfNeeded();
    await list.click();
    await page.getByRole("option", { name: option, exact: true }).click();
  };
  await open("My door");
  await pick("Design", "Six panels");
  await pick("Material", "Oak");
  await pick("Handles and hinges", "Brushed brass");
  await panel.getByRole("radiogroup", { name: "Door handle" }).getByRole("radio", { name: "Knob" }).click();
  await page.screenshot({ path: `${out}/${phone ? "phone-" : ""}panel-door.png` });
  await open("My window");
  await pick("Style", "Georgian sash");
  await pick("Material", "Walnut");
  const lines = panel.getByRole("group", { name: "Lines on the glass" });
  if ((await lines.getByRole("button", { name: "Georgian" }).getAttribute("aria-pressed")) !== "true") errors.push("the bars of a Georgian sash are not shown as chosen");
  await lines.getByRole("button", { name: "Border" }).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${phone ? "phone-" : ""}panel-lines.png` });
  await pick("Curtains or blind", "Curtains");
  await pick("Heading", "Wave");
  await pick("Fabric type", "Velvet");
  await panel.getByRole("radiogroup", { name: "Curtain fullness" }).getByRole("radio", { name: "Full" }).click();
  await panel.getByRole("combobox", { name: "Heading", exact: true }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${phone ? "phone-" : ""}panel-curtains.png` });
  await open("Other window");
  await pick("Curtains or blind", "Wooden blind");
  await pick("Wood", "Walnut");
  await page.waitForTimeout(1000);
  await page.reload();
  await page.locator("canvas").waitFor();
  const [d, w, o] = await page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].features);
  const same = (got, want) => Object.entries(want).forEach(([k, v]) => got[k] !== v && errors.push(`${k} is ${got[k]}, not ${v}`));
  same(d, { design: "six", finish: "oak", handle: "knob", handleFinish: "brass", widthCm: 80, heightCm: 205, offsetCm: 30 });
  same(w, { opens: "sash", paneColumns: 1, paneRows: 2, finish: "walnut", widthCm: 110, heightCm: 120, offsetCm: 200 });
  same(w.lines, { pattern: "border" });
  same(w.dressing, { kind: "curtains", heading: "wave", finish: "velvet", fullness: 2.5 });
  same(o.dressing, { kind: "venetian", wooden: true, finish: "walnut" });
  await browser.close();
  console.log("ok - choices are kept");
};
// two at a time: each draws with the processor
const queue = process.env.UI ? [] : [...names];
if (process.env.UI) await choose();
await Promise.all([0, 1].map(async () => {
  while (queue.length) await shoot(queue.shift());
}));
if (errors.length) throw new Error(errors.join("; "));
