// Levels in the garden (raised, sunken, sloping, corner by corner, banks, steps), what stands on them, and garden lights with beams, timers and times of day.
// Usage: node tests/e2e/garden-levels.mjs [baseUrl]   (PHONE=1 for a phone; SHOTS=folder for pictures)
import { chromium, devices } from "playwright-core";
import { kitchenHome, openPanel, openAddSection } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const phone = !!process.env.PHONE;
const tag = phone ? "phone" : "desktop";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const context = await browser.newContext(phone ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
page.setDefaultTimeout(12000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const state = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state);
const garden = async () => (await state()).rooms.find((r) => r.kind === "garden");
const area = async () => (await garden()).furniture.filter((f) => f.category === "gardenArea").at(-1);
const shot = (name) => page.screenshot({ path: `${shots}/levels-${tag}-${name}.png` });
const pick = async (scope, label, option) => {
  await scope.getByRole("combobox", { name: label }).first().click();
  await page.getByRole("option", { name: option, exact: true }).click();
  await page.waitForTimeout(200);
};
const type = async (scope, label, v) => {
  const box = scope.getByLabel(label, { exact: false }).first();
  await box.fill(String(v));
  await box.press("Enter");
  await page.waitForTimeout(200);
};
// on a phone the properties are a drawer, opened and closed from the top bar
let shown = !phone;
const drawer = async (open) => {
  if (!phone || shown === open) return;
  if (open) await page.getByRole("button", { name: "Toggle properties" }).click();
  else await page.mouse.click(8, 400);
  shown = open;
  await page.waitForTimeout(450);
};
const unfold = async (scope, name) => {
  const b = scope.getByRole("button", { name, exact: true });
  if (await b.count()) if (await b.locator("xpath=ancestor::*[@data-folded]").count()) await b.click();
};

await kitchenHome(page, base);
const kitchen = JSON.stringify((await state()).rooms.find((r) => r.kind !== "garden"));
await openPanel(page, "rooms");
await page.getByRole("button", { name: "Add outside" }).click();
await page.getByRole("menuitem", { name: /^Garden/ }).click();
await page.getByTestId("garden-form").waitFor();
await page.getByRole("button", { name: "Create garden" }).click();
await page.waitForFunction(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms.some((r) => r.kind === "garden"));
await page.waitForTimeout(800);
if (phone) await page.mouse.click(375, 400);

const last = async (c) => (await garden()).furniture.filter((f) => f.category === c).at(-1);
const byId = async (id) => (await garden()).furniture.find((f) => f.id === id);
const add = async (section, name) => {
  await drawer(false);
  await (await openAddSection(page, section)).getByRole("menuitem", { name }).first().click();
  await page.waitForTimeout(700);
};

/* Raised, with a chair on it */
await add("add-garden-areas", /^Raised patio/);
const patio = await area();
check(patio.heightCm === 45 && patio.params.sideWall === "stone", "a raised patio comes with its retaining wall");
await add("add-garden-seating", /^Garden dining chair|^Garden chair|^Outdoor armchair/);
const chair = await last("garden");
check(chair.elevationCm === 45, "a chair added over it stands on it");
// back to the patio, on the plan
const selectArea = async () => {
  const p = await byId(patio.id);
  await drawer(false);
  await page.locator('button[data-view="plan"]:visible').first().click();
  await page.waitForTimeout(900);
  const box = await page.locator(`[data-select="furniture:${p.id}"]`).first().boundingBox();
  await page.mouse.click(box.x + box.width * 0.15, box.y + box.height * 0.5);
  await page.waitForTimeout(500);
  await drawer(true);
};
await selectArea();
const terrain = page.locator("[data-testid=terrain]:visible").first();
await terrain.waitFor();
await type(terrain, "Height above the ground", 62.5);
check((await byId(patio.id)).heightCm === 62.5 && (await byId(chair.id)).elevationCm === 62.5, "an exact height, and the chair goes up with it");
await terrain.getByRole("radio", { name: "Sunken" }).click();
await page.waitForTimeout(300);
check((await byId(patio.id)).params.terrain.sunkCm === 45 && (await byId(chair.id)).elevationCm === -45, "sunken, and the chair stands on its floor");
await shot("sunken-plan");
await terrain.getByRole("radio", { name: "Sloping" }).click();
await type(terrain, "Rises by", 20);
await page.waitForTimeout(200);
check(Math.abs((await byId(chair.id)).elevationCm + 35) < 1.5, "half way up a slope it stands half way up");
await terrain.getByRole("radio", { name: "Raised" }).click();
await terrain.getByRole("radio", { name: "By corner" }).click();
await type(terrain, "Corner 1", 40);
let p = await byId(patio.id);
check(!p.params.terrain && p.params.outline.points[0].upCm === 40, "corner by corner");
const up = (await byId(chair.id)).elevationCm;
check(up > 46 && up < 85, `the chair stands on the ground between them (${up} cm)`);
await terrain.getByRole("radio", { name: "Level", exact: true }).click();
await pick(terrain, "Sides", "Grassy bank");
p = await byId(patio.id);
check(p.params.terrain.bankCm > 0 && !p.params.outline.points.some((q) => q.upCm), "level again, with a grassy bank");
await pick(terrain, "Sides", "Brick retaining wall");
check((await byId(patio.id)).params.sideWall === "brick", "or a brick wall");
await drawer(false);
await page.getByRole("button", { name: /^Undo/ }).first().click();
await page.waitForTimeout(300);
check((await byId(patio.id)).params.terrain?.bankCm > 0, "undo puts the bank back");
await page.getByRole("button", { name: /^Redo/ }).first().click();
await page.waitForTimeout(300);

/* Steps */
await add("add-garden-areas", /^Garden steps/);
await drawer(true);
const flight = page.locator("[data-testid=terrain]:visible").first();
await type(flight, "How many", 5);
check((await last("gardenArea")).params.stepCount === 5, "steps are counted out");
check(await flight.getByText(/Each step is/).isVisible(), "and their size is shown");

/* Lights */
await add("add-garden-lights", /^Tree uplight/);
await drawer(true);
const right = page.locator("[data-testid=light-timer]:visible").first();
await right.waitFor();
const props = right.locator("xpath=ancestor::*[contains(@class,'overflow-y-auto')][1]");
await type(props, "Beam angle", 22);
await type(props, "Tilt", 15);
let l = (await last("lighting")).light;
check(l.beamDeg === 22 && l.tiltDeg === 15, "an uplight's beam is aimed");
await pick(right, "Comes on", "From dusk until a set time");
await type(right, "Until", 22.5);
l = (await last("lighting")).light;
check(l.timer.from === "dusk" && l.timer.to === 22.5, "and comes on at dusk until its time");
await add("add-garden-lights", /^Mushroom path light/);
await drawer(true);
await page.locator("[data-testid=light-timer]:visible").first().waitFor();
await pick(page.locator("[data-testid=light-timer]:visible").first(), "Comes on", "From dusk until dawn");
await page.getByRole("button", { name: "Use this for every light in the garden" }).click();
await page.waitForTimeout(300);
check((await garden()).furniture.filter((f) => f.category === "lighting").every((f) => f.light.timer?.to === "dawn"), "one tap gives every light the same timer");

/* Saved, and drawn in 3D and on foot, at dusk */
await drawer(false);
const before = JSON.stringify((await garden()).furniture);
await page.reload();
await page.locator('button[data-view="orbit"]:visible').first().waitFor();
await page.waitForTimeout(2500);
shown = !phone;
check(JSON.stringify((await garden()).furniture) === before, "everything is there after opening it again");
await page.locator('button[data-view="orbit"]:visible').first().click();
await page.waitForTimeout(2500);
await drawer(true);
const moments = page.locator("[data-testid=day-moments]:visible").first();
if (await moments.count()) {
  await moments.getByRole("radio", { name: "Dusk" }).click();
  await page.waitForTimeout(800);
  const t = (await garden()).lighting;
  check(t.daylight < 0.15 && t.sunTime.hour > 20, "dusk is one tap");
}
await drawer(false);
await page.waitForTimeout(3000);
await shot("3d");
await page.locator('button[data-view="walk"]:visible').first().click();
await page.waitForTimeout(3000);
await shot("walk");
check(JSON.stringify((await state()).rooms.find((r) => r.kind !== "garden").furniture) === JSON.stringify(JSON.parse(kitchen).furniture), "the kitchen is as it was");
const real = errors.filter((e) => !/favicon|WebGL|GPU stall|404/.test(e));
check(!real.length, `no errors on the page ${real.slice(0, 2).join(" | ")}`);
await browser.close();
