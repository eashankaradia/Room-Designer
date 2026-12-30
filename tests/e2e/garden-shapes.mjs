// Garden shapes: the garden's own outline to exact numbers, and patios, lawns, paths and ponds drawn to any shape.
// Usage: node tests/e2e/garden-shapes.mjs [baseUrl]   (PHONE=1 for a phone; SHOTS=folder for pictures)
import { chromium, devices } from "playwright-core";
import { kitchenHome, openMoreTools, openPanel, openAddSection } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const phone = !!process.env.PHONE;
const tag = phone ? "phone" : "desktop";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const context = await browser.newContext(phone ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
page.setDefaultTimeout(12000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const state = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state);
const garden = async () => (await state()).rooms.find((r) => r.kind === "garden");
const areas = async () => (await garden()).furniture.filter((f) => f.category === "gardenArea");
const near = (a, b, by = 0.3) => Math.abs(a - b) <= by;
const shot = (name) => page.screenshot({ path: `${shots}/shapes-${tag}-${name}.png` });
/** Plan centimetres -> the screen. */
const at = (x, z) =>
  page.evaluate(([x, z]) => {
    const p = new DOMPoint(x, z).matrixTransform(document.querySelector('[data-testid="floor-plan"]').getScreenCTM());
    return { x: p.x, y: p.y };
  }, [x, z]);
const tap = async (x, z) => {
  const p = await at(x, z);
  if (phone) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(120);
};
const drag = async (x0, z0, x1, z1) => {
  const [a, b] = [await at(x0, z0), await at(x1, z1)];
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) await page.mouse.move(a.x + ((b.x - a.x) * i) / 6, a.y + ((b.y - a.y) * i) / 6);
  await page.mouse.up();
  await page.waitForTimeout(150);
};
const type = async (label, v) => {
  const box = page.getByTestId("shape-toolbar").getByLabel(label, { exact: false }).first();
  await box.fill(String(v));
  await box.press("Enter");
  await page.waitForTimeout(150);
};
const undo = async () => {
  await page.keyboard.press("Control+z");
  await page.waitForTimeout(200);
};
const toolbar = page.getByTestId("shape-toolbar");

await kitchenHome(page, base);
await openPanel(page, "rooms");
await page.getByRole("button", { name: "Add outside" }).click();
await page.getByRole("menuitem", { name: /^Garden/ }).click();
await page.getByTestId("garden-form").waitFor();
await page.getByRole("button", { name: "Create garden" }).click();
await page.waitForFunction(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms.some((r) => r.kind === "garden"));
await page.waitForTimeout(800);
if (phone) await page.mouse.click(375, 400); // put the menu away
const first = await garden();
const kitchenBefore = JSON.stringify((await state()).rooms.find((r) => r.kind !== "garden"));
const [L, W] = [first.lengthCm, first.widthCm];

/* The garden's own outline */
const shape = async () => {
  await page.keyboard.press("Escape");
  await openMoreTools(page);
  await page.getByRole("button", { name: /^Shape the garden/ }).first().click();
  await toolbar.waitFor();
  await page.waitForTimeout(400);
};
await shape();
check((await page.getByTestId("shape-total").textContent()).startsWith(((L * W) / 10000).toFixed(2)), "the garden's area is shown while shaping it");
await tap(L, W);
await type("From the left", L + 200);
await type("Angle", 60);
let g = await garden();
check(g.shape && !near(g.shape.points[2].xCm, L), "a corner goes to typed numbers");
const p = g.shape.points;
const ang = (a, b, c) => { const d = ((Math.atan2(a.zCm - b.zCm, a.xCm - b.xCm) - Math.atan2(c.zCm - b.zCm, c.xCm - b.xCm)) * 180) / Math.PI; return (d + 360) % 360; };
check(near(ang(p[1], p[2], p[3]), 60, 0.2), "and to a typed angle");
check(JSON.stringify((await state()).rooms.find((r) => r.kind !== "garden").house) === JSON.stringify(JSON.parse(kitchenBefore).house) && (await state()).rooms.find((r) => r.kind !== "garden").lengthCm === JSON.parse(kitchenBefore).lengthCm, "the house hasn't moved or changed size");
await shot("1-garden");
await undo();
await undo();
g = await garden();
check(g.lengthCm === L && g.widthCm === W && !g.shape, "undo puts the garden back, a step at a time");
await toolbar.getByRole("button", { name: "Done" }).click();

/* Draw an L-shaped patio from the Add menu, against the house */
await (await openAddSection(page, "add-garden-areas")).getByTestId("draw-own-area").click();
await toolbar.waitFor();
await page.waitForTimeout(400);
for (const [x, z] of [[0, 0], [500, 0], [500, 200], [250, 200], [250, 400], [0, 400]]) await tap(x, z);
await tap(0, 0);
let [patio] = await areas();
check(patio?.params.outline?.points.length === 6, "tapping six corners draws a six-sided patio");
check(near(patio.widthCm, 500) && near(patio.depthCm, 400) && near(patio.xCm - 250, 0) && near(patio.zCm - 200, 0), "it lies exactly where it was drawn, up to the house");
check((await page.getByTestId("shape-total").textContent()).startsWith("15.00 m²"), "its area is right: 5 × 2 m and 2.5 × 2 m");

// exact length, a curve, a corner taken out, all undoable
await tap(0, 100);
await type("Length", 420);
[patio] = await areas();
check(near(patio.depthCm, 420) && patio.params.outline.points.length === 6, "a side takes a typed length");
await undo();
await drag(500, 100, 580, 100);
[patio] = await areas();
check(patio.params.outline.points.some((q) => near(q.bowCm ?? 0, 80, 6)), "pulling the + on a side curves it out");
await shot("2-patio-curved");
const before = JSON.stringify(patio);
await tap(125, 400);
[patio] = await areas();
check(patio.params.outline.points.length === 7, "tapping the + adds a corner");
await toolbar.getByRole("button", { name: "Remove this corner" }).click();
[patio] = await areas();
check(patio.params.outline.points.length === 6, "and it can be taken out again");
await undo();
await undo();
[patio] = await areas();
check(JSON.stringify(patio) === before, "undo steps back through each change");
await drag(250, 400, 320, 460);
[patio] = await areas();
check(near(patio.depthCm, 460), "a corner is dragged where you want it, on the grid");
await toolbar.getByRole("button", { name: "Done" }).click();

/* A path, along its middle */
const pickArea = async (name) => {
  await (await openAddSection(page, "add-garden-areas")).getByTestId("draw-own-area").click();
  await toolbar.waitFor();
  await toolbar.getByRole("combobox", { name: "What to draw" }).click();
  await page.getByRole("option", { name }).click();
  await page.waitForTimeout(250);
};
await pickArea("Draw: Path");
await tap(400, 600);
await tap(600, 480);
await tap(780, 640);
await toolbar.getByRole("button", { name: "Finish the shape" }).click();
let path = (await areas()).find((f) => f.name === "Path");
check(path?.params.outline.pathCm === 90 && path.params.outline.points.length === 3, "a path is drawn along its middle");
await toolbar.getByRole("button", { name: "Flowing curves" }).click();
path = (await areas()).find((f) => f.name === "Path");
check(path.params.outline.smooth, "and made to flow through its points");
await page.waitForTimeout(400);
await shot("3-path");
await toolbar.getByRole("button", { name: "Done" }).click();

/* A pond and a bed, then everything in 3D */
for (const [name, pts] of [["Draw: Pond", [[560, 60], [800, 60], [860, 240], [700, 330], [600, 250]]], ["Draw: Flower bed", [[20, 520], [300, 520], [300, 600], [110, 610], [110, 780], [20, 780]]]]) {
  await pickArea(name);
  for (const [x, z] of [...pts, pts[0]]) await tap(x, z);
  if (name.includes("Pond")) await toolbar.getByRole("button", { name: "Flowing curves" }).click();
  await toolbar.getByRole("button", { name: "Done" }).click();
}
check((await areas()).length === 4, "a pond and a flower bed are drawn too");
await shot("4-plan");
await page.locator('button[data-view="dollhouse"], button[data-view="top"]').first().click();
await page.waitForTimeout(3500);
await shot("5-3d");

/* Saved, and the kitchen untouched */
const saved = JSON.stringify(await areas());
await page.reload();
await page.locator("canvas").waitFor();
await page.waitForTimeout(1500);
check(JSON.stringify(await areas()) === saved, "it is all there after closing and opening the app");
check(JSON.stringify((await state()).rooms.find((r) => r.kind !== "garden").furniture) === JSON.stringify(JSON.parse(kitchenBefore).furniture), "the kitchen is as it was");
const bad = errors.filter((e) => !/favicon|WebGL|GPU stall|Failed to load resource/i.test(e));
check(!bad.length, "no errors" + (bad.length ? ": " + bad.join("\n") : ""));
await browser.close();
