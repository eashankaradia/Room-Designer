// Making the driveway and the front garden one place, and drawing a driveway inside a front garden.
// Usage: node tests/e2e/combine-outside.mjs [baseUrl] [shotsDir] [desktop|phone]
import { chromium, devices } from "playwright-core";
import { kitchenHome, openPanel } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp";
const phone = process.argv[4] === "phone";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const context = await browser.newContext(phone ? { ...devices["Pixel 7"] } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const page = await context.newPage();
page.setDefaultTimeout(15000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await kitchenHome(page, base);

const rooms = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms);
const room = async (outside) => (await rooms()).find((r) => r.outside === outside);
const shot = (name) => page.screenshot({ path: `${shots}/${phone ? "phone" : "computer"}-${name}.png` });
const plan = page.getByTestId("house-plan");
const draw = page.getByTestId("draw-panel");
const card = page.getByTestId("house-room-card");
const at = (x, z) => plan.evaluate((el, p) => { const q = new DOMPoint(p.x, p.z).matrixTransform(el.getScreenCTM()); return { x: q.x, y: q.y }; }, { x, z });
async function drag(from, to) {
  const [a, b] = [await at(...from), await at(...to)];
  if (phone) {
    const cdp = await context.newCDPSession(page);
    const send = (type, k) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, id: 0 }] });
    await send("touchStart", 0);
    for (let i = 1; i <= 8; i++) await send("touchMove", i / 8);
    await send("touchEnd");
  } else {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 8 });
    await page.mouse.up();
  }
  await page.waitForTimeout(300);
}
/** The Outside page of the house plan, from wherever a reload has landed. */
async function outsidePlan() {
  await page.waitForTimeout(1000);
  if (!(await plan.isVisible())) {
    await openPanel(page, "home");
    await page.getByRole("button", { name: "Open the house view" }).click();
  }
  await page.getByRole("radiogroup", { name: "Storey" }).getByRole("radio", { name: "Outside" }).click();
  await page.waitForTimeout(400);
}

// 1. a driveway of its own, with a car on it, and an L-shaped garden that runs a little into it
await openPanel(page, "rooms");
await page.getByRole("button", { name: "Add outside" }).click();
await page.getByRole("menuitem", { name: /^Driveway/ }).click();
await page.getByRole("button", { name: "Draw it on the house plan" }).click();
await draw.waitFor();
await page.waitForTimeout(500);
await drag([-200, -540], [500, -200]);
await draw.getByRole("button", { name: "Add this driveway" }).click();
await page.waitForTimeout(300);
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const d = raw.state.rooms.find((r) => r.outside === "driveway");
  const side = { style: "open", heightCm: 0, color: "#888888" };
  Object.assign(d, { shape: undefined, lengthCm: 1100, widthCm: 300, boundary: side, boundaries: {}, street: { side: "north", pavementCm: 200, roadCm: 550, droppedKerb: true }, house: { xCm: -220, zCm: -810, rotationDeg: 0, level: 0 } });
  d.furniture = [{ id: "car", category: "car", name: "Our car", modelKind: "procedural", xCm: 780, zCm: 150, widthCm: 202, depthCm: 468, heightCm: 144, elevationCm: 0, rotationDeg: 90, color: "#16264d", accentColor: "#b4b8bc", params: { car: "golf" }, owned: true }];
  const points = [[0, 0], [800, 0], [800, 300], [450, 300], [450, 480], [0, 480]].map(([xCm, zCm]) => ({ xCm, zCm }));
  const g = { ...structuredClone(d), id: "fg", name: "Front garden", outside: "frontGarden", floorMaterial: "lawn", floorLaying: undefined, shape: { points, wallIds: ["north", "a", "b", "c", "d", "west"] }, features: [], street: undefined, boundary: { style: "brick", heightCm: 90, color: "#a4553c" }, boundaries: { north: side, b: side, c: side, d: side }, furniture: [], lengthCm: 800, widthCm: 480, house: { xCm: -200, zCm: -520, rotationDeg: 0, level: 0 } };
  g.designs = g.designs.map((x) => ({ ...x, id: `g-${x.id}` }));
  g.activeDesignId = `g-${g.activeDesignId}`;
  raw.state.rooms.push(g);
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await outsidePlan();
// the card of whichever of the two is chosen has it
await card.waitFor();
await shot("1-two-places");
check(/Combine with the (driveway|front garden)/.test(await card.textContent()), "the two can be combined");
await card.getByRole("button", { name: /^Combine with the/ }).click();
await page.waitForTimeout(500);
let garden = await room("frontGarden");
const drive = garden.furniture.find((f) => f.params?.drive);
const car = garden.furniture.find((f) => f.id === "car");
check(!(await room("driveway")) && drive, "they are one place, with the driveway laid in it");
check(Math.abs(garden.house.xCm + car.xCm - 560) < 1 && Math.abs(garden.house.zCm + car.zCm + 660) < 1, "the car is where it was");
check(garden.street?.droppedKerb, "the road is still there");
check(!(await page.getByTestId("combine-outside").isVisible()), "there is nothing left to combine");
await shot("2-one-place");

// 2. opened, it can be designed as one
await card.getByRole("button", { name: "Open" }).click();
await page.waitForTimeout(phone ? 5000 : 8000);
await shot("3-opened");

// 3. a driveway drawn by a front garden goes in it
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const g = raw.state.rooms.find((r) => r.outside === "frontGarden");
  Object.assign(g, { shape: undefined, lengthCm: 700, widthCm: 500, furniture: [], features: [], boundaries: {}, street: undefined, house: { xCm: -200, zCm: -512, rotationDeg: 0, level: 0 } });
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await outsidePlan();
await page.getByRole("button", { name: "Draw outside" }).click();
await page.waitForTimeout(400);
await drag([350, -508], [690, -16]);
check(await draw.getByRole("switch", { name: "Part of Front garden" }).isChecked(), "a driveway drawn over the front garden is part of it");
await shot("4-drawing");
await draw.getByRole("button", { name: "Add this driveway" }).click();
await page.waitForTimeout(400);
garden = await room("frontGarden");
check(!(await room("driveway")) && garden.furniture.some((f) => f.params?.drive) && garden.street?.droppedKerb, "it is added as part of the front garden, with its road");
await shot("5-added");
await draw.getByRole("button", { name: "Done" }).click();
if (!phone) {
  await page.getByRole("radio", { name: "All rooms in 3D" }).click();
  await page.waitForTimeout(8000);
  await shot("6-3d");
}
check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "nothing runs off the side");
check(errors.length === 0, `no errors on the page${errors.length ? `: ${errors[0].slice(0, 300)}` : ""}`);
await browser.close();
