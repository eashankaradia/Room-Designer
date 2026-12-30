// Changing rooms already on the house plan from Draw rooms: walls, corners, lengths and moving.
// Usage: node tests/e2e/draw-edit.mjs [baseUrl] [shotsDir] [desktop|phone]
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
  const room = (id, xCm) => ({ ...structuredClone(k), id, name: id, features: [], lengthCm: 400, widthCm: 300, house: { ...k.house, xCm, zCm: 0 } });
  const lounge = room("Lounge", 412);
  // a window in the middle of the north wall
  lounge.features = [{ ...k.features.find((f) => f.type === "window" && f.style !== "frenchDoors"), id: "win", wall: "north", offsetCm: 150, widthCm: 100 }];
  raw.state.rooms = [room("Hallway", 0), lounge];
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
/** Tap side i's measurement and type a length. */
const type = async (i, cm) => {
  const box = await page.locator(`[data-draw-part="length:${i}"]`).boundingBox();
  await tapAt({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
  const input = page.getByTestId("wall-length").getByRole("textbox");
  await input.fill(String(cm));
  await input.press("Enter");
  await page.waitForTimeout(200);
};

// 1. tap a room to change it
await page.getByRole("button", { name: "Draw rooms" }).click();
await page.waitForTimeout(400);
await shot("e1-choose");
await tap(560, 200);
check((await draw.textContent()).includes("Change Lounge"), "tapping a room on the plan takes it up to change");
let c = await drawn();
const [ex, ez] = mid(c, 1);
await drag([ex, ez - 40], [ex + 60, ez - 40], () => shot("e2-pulling-a-wall"));
c = await drawn();
check(span(c, 0)[1] === 872, "pulling its wall makes it longer");
await type(1, 350);
check(span(await drawn(), 1)[1] === 350, "a measurement can be typed");
check((await room("Lounge")).widthCm === 300, "nothing is saved until you say so");
await press("Undo");
await press("Undo");
c = await drawn();
check(span(c, 0)[1] === 812 && span(c, 1)[1] === 300, "each change can be undone");

// 2. a plain room becomes an L, keeping its window, and joins the Hallway
await tap(...mid(c, 2));
c = await drawn();
const [hx, hz] = mid(c, 3);
await drag([hx, hz], [hx, hz + 150]);
await draw.getByRole("switch", { name: "Door to Hallway" }).click();
await draw.getByLabel("Room name").fill("Big lounge");
await page.waitForTimeout(200);
await shot("e3-made-an-l");
await press("Save changes");
await page.waitForTimeout(400);
let l = await room("Big lounge");
check((await state()).length === 2 && l.shape?.points.length === 6 && l.widthCm === 450, "a rectangle already there becomes an L, with a new name");
check(l.features.find((f) => f.id === "win").offsetCm === 150 && l.house.xCm === 412, "its window and place in the house stay put");
check(l.features.some((f) => f.sharedId && f.type === "door"), "and it can be given a door to the room beside it");
await shot("e4-saved");

// 3. from the list, move the whole room away: it says the door is lost; Cancel puts it back
await page.getByTestId("edit-rooms").getByRole("button", { name: "Big lounge" }).click();
await page.waitForTimeout(300);
await drag([470, 110], [600, 110]);
check((await draw.getByTestId("reshape-upset").textContent()).includes("door to Hallway"), "moving it off its neighbour says the door is lost");
await shot("e5-door-lost");
await press("Cancel");
check((await room("Big lounge")).house.xCm === 412 && (await page.locator('[data-draw-part="room"]').count()) === 0, "Cancel leaves the room as it was");

// 4. locked in place
await press("Done");
await page.waitForTimeout(300);
await page.getByRole("button", { name: "Close", exact: true }).click().catch(() => {});
await page.getByRole("button", { name: "Lock the rooms in place" }).click();
await page.getByRole("button", { name: "Draw rooms" }).click();
await page.waitForTimeout(400);
await tap(130, 220);
check((await draw.textContent()).includes("locked in place") && (await page.locator('[data-draw-part="room"]').count()) === 0, "locked rooms can't be changed");
await press("Unlock");
await tap(130, 220);
check((await draw.textContent()).includes("Change Hallway"), "until they're unlocked, right there");
await press("Cancel");
await press("Done");
await page.waitForTimeout(300);
await page.getByRole("radio", { name: "All rooms in 3D" }).click();
await page.waitForTimeout(5000);
await shot("e6-3d");
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
