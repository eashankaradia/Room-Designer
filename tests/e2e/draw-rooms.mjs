// Drawing rooms on the house plan and joining them up, with a mouse or by touch.
// Usage: node tests/e2e/draw-rooms.mjs [baseUrl] [shotsDir] [desktop|phone]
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
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await kitchenHome(page, base);
// a Hallway, and a Study east of it with no door between them
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const k = raw.state.rooms[0];
  const room = (id, lengthCm, widthCm, xCm, zCm) => ({ ...structuredClone(k), id, name: id, features: [], lengthCm, widthCm, house: { ...k.house, xCm, zCm } });
  raw.state.rooms = [room("Hallway", 400, 200, 0, 0), room("Study", 300, 200, 412, 0)];
  raw.state.activeRoomId = "Hallway";
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").first().waitFor();
await openPanel(page, "home");
await page.getByRole("button", { name: "Open the house view" }).click();
const plan = page.getByTestId("house-plan");
await plan.waitFor();
await page.waitForTimeout(500);

const state = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms);
const room = async (name) => (await state()).find((r) => r.name === name);
const joined = async (a, b) => {
  const [x, y] = [await room(a), await room(b)];
  return x.features.filter((f) => f.sharedId && y.features.some((g) => g.sharedId === f.sharedId)).length;
};
const at = (x, z) => plan.evaluate((el, p) => { const q = new DOMPoint(p.x, p.z).matrixTransform(el.getScreenCTM()); return { x: q.x, y: q.y }; }, { x, z });
const cdp = phone ? await context.newCDPSession(page) : null;
const lerp = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
/** Drag between two plan points; `during` runs before letting go. */
async function drag(from, to, during) {
  const [a, b] = [await at(...from), await at(...to)];
  if (phone) {
    const send = (type, k) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ ...lerp(a, b, k), id: 0 }] });
    await send("touchStart", 0);
    for (let i = 1; i <= 8; i++) await send("touchMove", i / 8);
    await page.waitForTimeout(150);
    await during?.();
    await send("touchEnd");
  } else {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 8 });
    await during?.();
    await page.mouse.up();
  }
  await page.waitForTimeout(300);
}
const tap = async (x, z) => {
  const p = await at(x, z);
  await (phone ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y));
  await page.waitForTimeout(phone ? 350 : 150);
};
const shot = (name) => page.screenshot({ path: `${shots}/${phone ? "phone" : "computer"}-${name}.png` });
const press = (name, scope = page) => scope.getByRole("button", { name }).click();

// 1. what's joined up already
const connections = page.getByTestId("connections-button");
check((await connections.textContent()).includes("1 thing"), "the plan says one thing isn't joined up");
await connections.click();
const panel = page.getByTestId("connections-panel");
check((await panel.textContent()).includes("Study has no door"), "and that it's the Study");
await page.waitForTimeout(200);
await shot("1-not-connected");
await press("Add a door to Hallway", panel);
await page.waitForTimeout(500);
check((await joined("Hallway", "Study")) === 1, "one tap puts a door between them, in both rooms");
check((await connections.textContent()).includes("All connected"), "and then everything is connected");
await press("Close", panel);

// 2. drag out a room under the Hallway
await press("Draw rooms");
await page.waitForTimeout(400);
const draw = page.getByTestId("draw-panel");
await shot("2-start");
await drag([8, 225], [262, 506], () => shot("3-dragging"));
check((await page.getByTestId("room-draft").count()) === 1, "dragging draws a room");
check((await state()).length === 2, "which isn't added until you say so");
check(await draw.getByRole("switch", { name: "Door to Hallway" }).isChecked(), "with a door to the Hallway suggested");
await press("Kitchen", draw);
await draw.getByLabel("Down").fill("333");
await draw.getByLabel("Down").press("Enter");
await page.waitForTimeout(200);
await shot("4-new-room");
await press("Add this room", draw);
await page.waitForTimeout(500);
let k = await room("Kitchen");
check(k.house.xCm === 0 && k.house.zCm === 212 && k.widthCm === 333, "it shares the Hallway's wall, lined up with its corner, at the size typed");
check(k.floorMaterial && k.wallThicknessCm === 12 && (await joined("Kitchen", "Hallway")) === 1, "and its door opens into the Hallway");

// 3. an L-shaped room round the Kitchen and under the Study, corner by corner
const right = k.lengthCm + 12;
for (const p of [[right + 4, 208], [715, 216], [709, 460], [560, 455], [556, 540], [right - 6, 548]]) await tap(...p);
await shot("5-corners");
await tap(right + 3, 214);
check((await page.getByTestId("room-draft").count()) === 1, "tapping the first corner closes the room");
await draw.getByLabel("Room name").fill("Family room");
await shot("6-l-shape");
await press("Add this room", draw);
await page.waitForTimeout(500);
const family = await room("Family room");
check(family.shape?.points.length === 6 && family.house.xCm === right && family.house.zCm === 212, `the L-shape sits exactly one wall from the rooms round it (${family.house.xCm}, ${family.house.zCm})`);
check((await draw.textContent()).includes("Family room added"), "the panel says what was added and is ready for the next");

// 4. too small, and Escape / Draw again
await drag([900, 0], [930, 20]);
check((await draw.textContent()).includes("too small"), "a slip of the finger isn't a room");
await drag([900, 0], [1100, 200]);
check((await draw.textContent()).includes("Not touching another room"), "a room on its own says so");
await press("Draw again", draw);
check((await page.getByTestId("room-draft").count()) === 0 && (await state()).length === 4, "Draw again throws the outline away");

// 5. upstairs, over the walls below
await page.getByRole("radio", { name: "+ Floor" }).click();
await page.waitForTimeout(300);
await drag([9, -8], [408, 205]);
await press("Landing", draw);
await press("Add this room", draw);
await page.waitForTimeout(400);
const landing = await room("Landing");
check(landing.house.level === 1 && landing.house.xCm === 0 && landing.house.zCm === 0 && landing.lengthCm === 400 && landing.widthCm === 200, "a room drawn upstairs lands on that floor, over the walls below");
await press("Done", draw);
await page.waitForTimeout(400);
check((await page.getByTestId("connections-panel").textContent()).includes("no stairs"), "finishing shows how the floor joins up, and that there are no stairs yet");
await page.getByRole("radio", { name: "Ground floor" }).click();
await page.waitForTimeout(400);
await shot("7-all-connected");
check((await page.getByTestId("connection-marks").locator("[data-link]").count()) === 3, "each door between rooms is marked on the plan");
check((await connections.textContent()).includes("All connected"), "and the ground floor is all connected");

// 6. the plan goes back to normal
await press("Close", page.getByTestId("connections-panel"));
await tap(200, 100);
check((await page.getByTestId("house-room-card").textContent()).includes("Hallway"), "afterwards a tap picks a room again");
await page.getByRole("radio", { name: "All rooms in 3D" }).click();
await page.waitForTimeout(5000);
await shot("8-3d");
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
