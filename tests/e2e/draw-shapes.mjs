// Drawing L-shaped and other rooms on the house plan, and pulling them into shape before adding them.
// Usage: node tests/e2e/draw-shapes.mjs [baseUrl] [shotsDir] [desktop|phone]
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
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const k = raw.state.rooms[0];
  raw.state.rooms = [{ ...structuredClone(k), id: "Hallway", name: "Hallway", features: [], lengthCm: 400, widthCm: 300, house: { ...k.house, xCm: 0, zCm: 0 } }];
  raw.state.activeRoomId = "Hallway";
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").first().waitFor();
await openPanel(page, "home");
await page.getByRole("button", { name: "Open the house view" }).click();
const plan = page.getByTestId("house-plan");
await plan.waitFor();
await page.waitForTimeout(400);

const state = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms);
const room = async (name) => (await state()).find((r) => r.name === name);
/** The drawn outline's corners, as [x, z] in house cm. */
const drawn = () => page.locator('[data-draw-part="room"]').getAttribute("points").then((s) => s.split(" ").map((p) => p.split(",").map(Number)));
const span = (c, k) => [Math.min(...c.map((p) => p[k])), Math.max(...c.map((p) => p[k]))];
const at = (x, z) => plan.evaluate((el, p) => { const q = new DOMPoint(p.x, p.z).matrixTransform(el.getScreenCTM()); return { x: q.x, y: q.y }; }, { x, z });
const cdp = phone ? await context.newCDPSession(page) : null;
const lerp = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
async function drag(from, to, during) {
  const [a, b] = [await at(...from), await at(...to)];
  if (phone) {
    const send = (type, k) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ ...lerp(a, b, k), id: 0 }] });
    await send("touchStart", 0);
    for (let i = 1; i <= 8; i++) await send("touchMove", i / 8);
    await page.waitForTimeout(100);
    await during?.();
    await send("touchEnd");
  } else {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 8 });
    await during?.();
    await page.mouse.up();
  }
  await page.waitForTimeout(250);
}
const tapAt = async (p) => {
  await (phone ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y));
  await page.waitForTimeout(phone ? 300 : 120);
};
const tap = async (x, z) => tapAt(await at(x, z));
const mid = (c, i) => [(c[i][0] + c[(i + 1) % c.length][0]) / 2, (c[i][1] + c[(i + 1) % c.length][1]) / 2];
const shot = (name) => page.screenshot({ path: `${shots}/${phone ? "phone" : "computer"}-${name}.png` });
const draw = page.getByTestId("draw-panel");
const press = (name) => draw.getByRole("button", { name }).click();
const pick = (name) => draw.getByRole("radio", { name }).click();
/** Tap side i's measurement and type a length. */
const type = async (i, cm) => {
  const box = await page.locator(`[data-draw-part="length:${i}"]`).boundingBox();
  await tapAt({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
  const input = page.getByTestId("wall-length").getByRole("textbox");
  await input.fill(String(cm));
  await input.press("Enter");
  await page.waitForTimeout(200);
};

// 1. an L dragged out in one go, beside the Hallway
await page.getByRole("button", { name: "Draw rooms" }).click();
await page.waitForTimeout(400);
await pick("L-shape");
await shot("1-shapes");
await drag([424, 6], [808, 405], () => shot("2-dragging-an-l"));
let c = await drawn();
check(c.length === 6 && span(c, 0)[0] === 412 && span(c, 1)[0] === 0, "one drag draws an L, one wall from the Hallway");
check(await draw.getByRole("switch", { name: "Door to Hallway" }).isChecked(), "with a door to the Hallway suggested");
await shot("3-l-shape");

// 2. pull it about
const before = c;
// a little off the middle, clear of the + (which can be dragged too)
const [mx, mz] = mid(c, 1);
await drag([mx, mz], [mx + 90, mz]);
c = await drawn();
check(span(c, 0)[1] === span(before, 0)[1] + 90 && c.length === 6, "pulling a wall makes that part of the room longer");
await press("Undo");
check(JSON.stringify(await drawn()) === JSON.stringify(before), "and Undo puts it back");
await type(1, 230);
c = await drawn();
check(c[2][1] - c[1][1] === 230 && span(c, 1)[1] === span(before, 1)[1], "tapping a measurement and typing sets that wall exactly");
await press("Mirror");
check((await drawn()).length === 6 && JSON.stringify(await drawn()) !== JSON.stringify(c), "Mirror flips it");
await press("Undo");
await draw.getByLabel("Room name").fill("Lounge");
await press("Add this room");
await page.waitForTimeout(400);
const lounge = await room("Lounge");
check(lounge.shape?.points.length === 6 && lounge.house.xCm === 412 && lounge.features.some((f) => f.sharedId), "it's added in that shape, joined to the Hallway");

// 3. a box over the corner of a room goes round it
await pick("Rectangle");
await drag([200, 200], [-250, 600]);
check((await draw.textContent()).includes("Overlaps Hallway"), "a room drawn over another says so");
await shot("4-overlapping");
await press("Fit it round Hallway");
c = await drawn();
check(c.length === 6 && c.some(([x, z]) => x === -12 && z === 312) && !(await draw.textContent()).includes("Overlaps"), "one tap cuts it to an L round the Hallway");
await shot("5-fitted-round");

// 4. a box becomes another shape: add a corner, pull half the wall, then slant a corner
await press("Draw again");
await drag([0, -290], [400, -80]);
c = await drawn();
await tap(...mid(c, 2));
c = await drawn();
check(c.length === 5, "tapping + adds a corner to a wall");
const [sx, sz] = mid(c, 2);
await drag([sx, sz], [sx, sz - 100]);
c = await drawn();
check(c.length === 6, "and pulling half of it makes a step");
await drag(c[0], [c[0][0] + 100, c[0][1]]);
const slanted = await drawn();
check(slanted.length === 6 && slanted[0][0] === c[0][0] + 100, "a corner can be pulled for a slanted wall");
await drag([145, -215], [145, -275]);
check(span(await drawn(), 1)[1] < span(slanted, 1)[1], "and the whole room can be moved");
await shot("6-own-shape");
await press("Draw again");

// 5. corner by corner, with a typed length on the way
await pick("Corner by corner");
for (const p of [[0, -290], [350, -290], [350, -80]]) await tap(...p);
await draw.getByLabel("Last wall").fill("222");
await draw.getByLabel("Last wall").press("Enter");
await page.waitForTimeout(200);
await shot("7-corner-by-corner");
await press("Close the room");
c = await drawn();
check(c.length === 3 && Math.round(span(c, 1)[1] - span(c, 1)[0]) === 222, "a wall can be given an exact length while drawing");
await press("Draw again");
await pick("U-shape");
await drag([0, -290], [350, -80]);
check((await drawn()).length === 8, "a U can be dragged out too");
await shot("8-u-shape");
await press("Turn");
await press("Add this room");
await page.waitForTimeout(400);
await press("Done");
await page.waitForTimeout(400);
await page.getByRole("button", { name: "Close", exact: true }).click().catch(() => {});
await page.getByRole("radio", { name: "All rooms in 3D" }).click();
await page.waitForTimeout(5000);
await shot("9-3d");
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
