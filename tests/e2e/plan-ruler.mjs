// Zooming and measuring on the house plan, by touch on an Android phone and with a mouse.
// Usage: node tests/e2e/plan-ruler.mjs [baseUrl] [shotsDir]
import { chromium, devices } from "playwright-core";
import { kitchenHome, openPanel } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const errors = [];
const near = (a, b, by) => Math.abs(a - b) <= by;

/** Kitchen (420 or so long) with a Bedroom beside it, on the home page. */
async function home(page) {
  page.on("pageerror", (e) => errors.push(e.message));
  await kitchenHome(page, base);
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const k = raw.state.rooms[0];
    raw.state.rooms.push({ ...structuredClone(k), id: "bed", name: "Bedroom", features: [], house: { ...k.house, xCm: k.lengthCm + k.wallThicknessCm } });
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  });
  await page.reload();
  await page.locator("canvas").first().waitFor();
  await openPanel(page, "home");
}
const rooms = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms);
const view = (plan) => plan.evaluate((el) => { const v = el.viewBox.baseVal; return { x: v.x, z: v.y, w: v.width, h: v.height }; });
/** Where a plan point is on the page. */
const at = (plan, x, z) => plan.evaluate((el, p) => { const q = new DOMPoint(p.x, p.z).matrixTransform(el.getScreenCTM()); return { x: q.x, y: q.y }; }, { x, z });
const centre = async (loc) => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const length = (page) => page.getByTestId("ruler-length").textContent();
const lerp = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });

/** Real touches: each finger is [from, to]. */
async function touch(cdp, fingers, steps = 8) {
  const send = (type, k) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : fingers.map(([a, b], id) => ({ ...lerp(a, b, k), id })) });
  await send("touchStart", 0);
  for (let i = 1; i <= steps; i++) await send("touchMove", i / steps);
  // rest before lifting: Chrome swallows a tap made straight after a flick, on any page
  await new Promise((r) => setTimeout(r, 150));
  await send("touchMove", 1);
  await send("touchEnd");
}

async function onPhone() {
  const context = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await context.newPage();
  await home(page);
  const cdp = await context.newCDPSession(page);

  // the small plan on the home page
  const small = page.getByTestId("home-house-plan").getByTestId("house-plan");
  await small.scrollIntoViewIfNeeded();
  const c0 = await centre(small);
  const v0 = await view(small);
  await touch(cdp, [[{ x: c0.x - 30, y: c0.y }, { x: c0.x - 90, y: c0.y }], [{ x: c0.x + 30, y: c0.y }, { x: c0.x + 90, y: c0.y }]]);
  await page.waitForTimeout(200);
  check((await view(small)).w < v0.w * 0.5, "pinching zooms the home page's plan and doesn't open a room");
  await page.screenshot({ path: `${shots}/phone-home-page.png` });

  await page.getByRole("button", { name: "Open the house view" }).click();
  const plan = page.getByTestId("house-plan");
  await page.waitForTimeout(500);
  const whole = await view(plan);
  const placed = JSON.stringify((await rooms(page)).map((r) => r.house));
  await page.screenshot({ path: `${shots}/phone-whole.png` });

  const mid = await centre(plan);
  await touch(cdp, [[{ x: mid.x - 40, y: mid.y }, { x: mid.x - 100, y: mid.y }], [{ x: mid.x + 40, y: mid.y }, { x: mid.x + 100, y: mid.y }]]);
  await page.waitForTimeout(200);
  const zoomed = await view(plan);
  check(near(whole.w / zoomed.w, 2.5, 0.15), `pinching out 2.5 times zooms ${(whole.w / zoomed.w).toFixed(2)} times`);
  await touch(cdp, [[mid, { x: mid.x - 80, y: mid.y }]]);
  await page.waitForTimeout(200);
  check((await view(plan)).x > zoomed.x + 20, "one finger then looks around");
  check(JSON.stringify((await rooms(page)).map((r) => r.house)) === placed, "and no room moved");
  await page.getByRole("button", { name: "Show the whole plan" }).tap();
  check(near((await view(plan)).w, whole.w, 1), "one tap shows the whole plan again");

  await page.getByRole("button", { name: "Measure with a ruler" }).tap();
  const k = (await rooms(page))[0];
  const z = k.house.zCm + k.widthCm / 2;
  const grip = (name) => page.getByRole("button", { name }).locator("circle").last();
  const dragEnd = async (name, x, z1) => {
    const g = await centre(grip(name));
    const ruler = page.getByTestId("plan-ruler");
    const end = await ruler.evaluate((el, start) => {
      const l = el.querySelector(`[data-ruler="${start ? "a" : "b"}"] line`);
      const q = new DOMPoint(+l.getAttribute("x1"), 0).matrixTransform(l.getScreenCTM());
      return { x: q.x, y: q.y };
    }, name.startsWith("Start"));
    const to = await at(plan, x, z1);
    await touch(cdp, [[g, { x: g.x + to.x - end.x, y: g.y + to.y - end.y }]]);
    await page.waitForTimeout(150);
  };
  await dragEnd("Start of the ruler", k.house.xCm + 6, z);
  await dragEnd("End of the ruler", k.house.xCm + k.lengthCm - 6, z + 3);
  await page.screenshot({ path: `${shots}/phone-ruler.png` });
  check((await length(page)) === `${k.lengthCm} cm`, `the ruler reads ${await length(page)} across a ${k.lengthCm} cm room`);
  await touch(cdp, [[{ x: mid.x - 40, y: mid.y }, { x: mid.x - 80, y: mid.y }], [{ x: mid.x + 40, y: mid.y }, { x: mid.x + 80, y: mid.y }]]);
  await page.waitForTimeout(200);
  check((await length(page)) === `${k.lengthCm} cm`, "zooming in doesn't change what it reads");
  await page.screenshot({ path: `${shots}/phone-ruler-zoomed.png` });
  await page.getByRole("button", { name: "Show the whole plan" }).tap();
  await dragEnd("End of the ruler", k.house.xCm + 4, k.house.zCm + k.widthCm - 4);
  await page.screenshot({ path: `${shots}/phone-ruler-upright.png` });
  await page.getByRole("button", { name: "Put the ruler away" }).tap();
  await page.waitForTimeout(200);
  check((await page.getByTestId("plan-ruler").count()) === 0, "the ruler can be put away");
  const bed = await at(plan, k.house.xCm + k.lengthCm * 1.6, z);
  await page.touchscreen.tap(bed.x, bed.y);
  await page.waitForTimeout(100);
  await page.touchscreen.tap(bed.x, bed.y);
  await plan.waitFor({ state: "detached" });
  check(true, "double-tapping a room still opens it");
  await context.close();
}

async function onComputer() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  await home(page);
  await page.getByRole("button", { name: "Open the house view" }).click();
  const plan = page.getByTestId("house-plan");
  await page.waitForTimeout(500);
  const whole = await view(plan);
  const k = (await rooms(page))[0];
  const spot = await at(plan, k.house.xCm + 60, k.house.zCm + 60);
  await page.mouse.move(spot.x, spot.y);
  await page.mouse.wheel(0, -500);
  await page.waitForTimeout(200);
  const after = await at(plan, k.house.xCm + 60, k.house.zCm + 60);
  check((await view(plan)).w < whole.w * 0.8 && near(after.x, spot.x, 1) && near(after.y, spot.y, 1), "the wheel zooms in on the pointer");
  await page.getByRole("button", { name: "Measure with a ruler" }).click();
  await page.getByRole("button", { name: "End of the ruler" }).focus();
  const before = parseFloat((await length(page)).replace(",", ""));
  await page.keyboard.press("Shift+ArrowRight");
  check(parseFloat((await length(page)).replace(",", "")) === before + 10, "arrow keys move an end by a set amount");
  await page.screenshot({ path: `${shots}/computer-ruler.png` });
  await page.getByRole("button", { name: "Put the ruler away" }).click();
  await page.getByRole("button", { name: "Show the whole plan" }).click();
  const from = await at(plan, k.house.xCm + k.lengthCm * 1.5, k.house.zCm + 60);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 60, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(600);
  check((await rooms(page))[1].house.zCm > 20, "dragging a room still arranges the house");
  await page.close();
}

const done = await Promise.allSettled([onPhone(), onComputer()]);
await browser.close();
for (const d of done) if (d.status === "rejected") throw d.reason;
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
