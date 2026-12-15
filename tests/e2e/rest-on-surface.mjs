// Moved pieces rest on something: a lamp dragged off the sideboard drops to the
// floor, dragged back over it climbs on top; moving the sideboard takes the
// lamp with it; with "Let things float" on in Settings a piece keeps its height.
// Run at phone size, in the plan.
// Usage: node tests/e2e/rest-on-surface.mjs [baseUrl]
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3000";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const piece = (id) => page.evaluate((id) => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture.find((f) => f.id === id), id);

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Lounge");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  r.features = [];
  r.furniture = [
    { id: "sb", name: "Sideboard", category: "sideboard", modelKind: "procedural", rotationDeg: 0, color: "#6b4a33", accentColor: "#2d2a27", params: { fronts: "doors", sections: 3, legs: "tapered" }, xCm: 250, zCm: 120, elevationCm: 0, widthCm: 160, depthCm: 45, heightCm: 80 },
    { id: "lamp", name: "Table lamp", category: "lighting", modelKind: "procedural", rotationDeg: 0, color: "#efe4d0", accentColor: "#c7a27a", params: { lamp: "table", shade: "drum" }, light: { on: false, lumens: 450, kelvin: 2700 }, xCm: 210, zCm: 260, elevationCm: 0, widthCm: 30, depthCm: 30, heightCm: 50 },
    // a tall plant left in mid-air (from before, or with floating on)
    { id: "plant", name: "Plant", category: "plant", modelKind: "procedural", rotationDeg: 0, color: "#4a7a45", accentColor: "#b9a58c", params: {}, xCm: 100, zCm: 300, elevationCm: 40, widthCm: 50, depthCm: 50, heightCm: 90 },
  ];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
await page.keyboard.press("5");

/** Drag a piece in the plan by (dx, dy) screen pixels. */
async function drag(id, dx, dy, at = 0.5) {
  const el = page.locator(`[data-select="furniture:${id}"]`).first();
  const b0 = await el.boundingBox();
  await page.mouse.click(b0.x + b0.width * at, b0.y + b0.height / 2);
  await page.waitForTimeout(150);
  const b = await el.boundingBox();
  const x = b.x + b.width * at;
  const y = b.y + b.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(250);
}

// how many screen px is a cm in the plan
const sbBox = await page.locator('[data-select="furniture:sb"]').first().boundingBox();
const pxPerCm = sbBox.width / 160;

await drag("lamp", 0, -140 * pxPerCm);
let l = await piece("lamp");
check(l.elevationCm === 80, `a lamp dragged over the sideboard climbs on top (${l.xCm}, ${l.zCm}, ${l.elevationCm})`);
await drag("lamp", 0, 150 * pxPerCm);
l = await piece("lamp");
check(l.elevationCm === 0 && l.zCm > 200, `dragged off the sideboard it drops to the floor (${l.xCm}, ${l.zCm}, ${l.elevationCm})`);
await page.screenshot({ path: "/tmp/rest-1-off.png" });
await drag("lamp", 40 * pxPerCm, -150 * pxPerCm);
l = await piece("lamp");
check(l.elevationCm === 80, `dragged back it stands on top again (${l.xCm}, ${l.zCm}, ${l.elevationCm})`);

const before = { ...l };
await drag("sb", 0, 100 * pxPerCm, 0.1);
const sb = await piece("sb");
l = await piece("lamp");
check(Math.abs(l.zCm - before.zCm - (sb.zCm - 120)) < 0.5 && l.elevationCm === 80, `moving the sideboard takes the lamp with it (sideboard z ${sb.zCm}, lamp z ${before.zCm} -> ${l.zCm})`);
await page.locator('[data-select="furniture:lamp"]').first().waitFor({ state: "attached" }).catch(() => {});
await page.screenshot({ path: "/tmp/rest-2-carried.png" });

await drag("plant", 30 * pxPerCm, 0);
let pl = await piece("plant");
check(pl.elevationCm === 0, `a plant left in mid-air drops to the floor when moved (${pl.elevationCm})`);

// Settings > Let things float: now a piece keeps its height
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:ui"));
  raw.state.settings = { ...(raw.state.settings ?? {}), floating: true };
  localStorage.setItem("room-designer:ui", JSON.stringify(raw));
  const d = JSON.parse(localStorage.getItem("room-designer:v1"));
  d.state.rooms[0].furniture.find((f) => f.id === "plant").elevationCm = 40;
  localStorage.setItem("room-designer:v1", JSON.stringify(d));
});
await page.reload();
await page.locator('[data-select="furniture:plant"]').first().waitFor();
await drag("plant", -30 * pxPerCm, 0);
pl = await piece("plant");
check(pl.elevationCm === 40, `with floating on, the plant keeps its height (${pl.elevationCm})`);

check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
console.log("rest-on-surface e2e passed");
