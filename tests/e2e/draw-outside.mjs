// Drawing a driveway and a garage straight onto the outside of the house plan, and changing their shape after.
// Usage: node tests/e2e/draw-outside.mjs [baseUrl] [shotsDir] [desktop|phone]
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
const plan = page.getByTestId("house-plan");
const draw = page.getByTestId("draw-panel");
const press = (name) => draw.getByRole("button", { name }).click();
const pick = (name) => draw.getByRole("radio", { name, exact: true }).click();
const at = (x, z) => plan.evaluate((el, p) => { const q = new DOMPoint(p.x, p.z).matrixTransform(el.getScreenCTM()); return { x: q.x, y: q.y }; }, { x, z });
const cdp = phone ? await context.newCDPSession(page) : null;
async function drag(from, to, during) {
  const [a, b] = [await at(...from), await at(...to)];
  if (phone) {
    const send = (type, k) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, id: 0 }] });
    await send("touchStart", 0);
    for (let i = 1; i <= 8; i++) await send("touchMove", i / 8);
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
  await page.waitForTimeout(300);
};
const shot = (name) => page.screenshot({ path: `${shots}/${phone ? "phone" : "computer"}-${name}.png` });
const drawn = () => page.locator('[data-draw-part="room"]').getAttribute("points").then((s) => s.split(" ").map((p) => p.split(",").map(Number)));

const kitchen = (await rooms())[0];
const [W, T] = [kitchen.lengthCm, kitchen.wallThicknessCm];

// 1. from the Outside menu, straight to the plan
await openPanel(page, "rooms");
await page.getByRole("button", { name: "Add outside" }).click();
await page.getByRole("menuitem", { name: /^Driveway/ }).click();
await shot("1-form");
await page.getByRole("button", { name: "Draw it on the house plan" }).click();
await draw.waitFor();
await page.waitForTimeout(500);
check(await draw.getByRole("radio", { name: "Driveway" }).isChecked(), "the driveway form leads to drawing one on the plan");
await shot("2-ready");

// 2. an L-shaped driveway in front of the house
await pick("L-shape");
await drag([W - 200, -540], [W + 350, -T - 4], () => shot("3-dragging"));
check((await draw.textContent()).includes("New driveway"), "dragging out a shape makes a driveway");
check((await draw.getByRole("radiogroup", { name: "Side the road is on" }).getByRole("radio", { name: "Top" }).isChecked()), "the road is put across from the house");
check(Math.max(...(await drawn()).map((p) => p[1])) === -T, "it catches on the front of the house");
await press("Mirror");
await shot("4-driveway-drawn");
await press("Add this driveway");
await page.waitForTimeout(300);
let drive = await room("driveway");
check(drive.shape?.points.length === 6 && drive.street, "the L-shaped driveway is added with its road");
check(drive.name === "Driveway", "it has a name without typing one");

// 3. a garage at the end of it, beside the house
await pick("Garage");
await pick("Rectangle");
const right = drive.house.xCm + drive.lengthCm;
await drag([W + T + 6, 5], [right - 10, 560]);
await shot("5-garage-drawn");
check((await page.getByTestId("opens-onto").textContent()).includes("opens onto Driveway"), "the garage door goes on the driveway's side");
await draw.getByRole("radiogroup", { name: "Side its door is on" }).getByRole("radio", { name: "Bottom" }).click();
check((await page.getByTestId("opens-onto").textContent()).includes("doesn't open"), "the door can be put on another side");
await draw.getByRole("radiogroup", { name: "Side its door is on" }).getByRole("radio", { name: "Top" }).click();
await press("Add this garage");
await page.waitForTimeout(300);
const garage = await room("garage");
drive = await room("driveway");
check(garage.features[0].sharedId && drive.features.some((f) => f.sharedId === garage.features[0].sharedId), "its door opens onto the driveway");
await shot("6-both");

// 4. change the driveway: corner by corner is there too, and its sides pull
await draw.getByRole("button", { name: "Driveway", exact: true }).click();
// the plan makes room for the panel first
await page.waitForTimeout(500);
check((await draw.textContent()).includes("Change Driveway"), "a driveway already there can be changed");
const c = await drawn();
const top = Math.min(...c.map((p) => p[1]));
const i = c.findIndex((p, k) => p[1] === top && c[(k + 1) % c.length][1] === top);
const mx = c[i][0] + (c[(i + 1) % c.length][0] - c[i][0]) * 0.35;
// moving it off the garage brings up a warning, which mustn't shift the plan under the finger
const inside = [Math.max(...c.map((p) => p[0])) - 60, top + 130];
await drag(inside, [inside[0], inside[1] - 100]);
check(Math.min(...(await drawn()).map((p) => p[1])) === top - 100, "the whole driveway can be moved, and stays where it's let go");
check(await page.getByTestId("reshape-upset").isVisible(), "it says the garage door no longer meets it");
await press("Undo");
await page.waitForTimeout(500);
await drag([mx, top], [mx, top - 100]);
await shot("7-changing");
const pulledTo = Math.min(...(await drawn()).map((p) => p[1]));
check(pulledTo === top - 100, `pulling its side makes it longer (${top} to ${pulledTo})`);
await shot("7-changing");
await press("Save changes");
await page.waitForTimeout(300);
const after = await room("driveway");
check(after.street && after.house.zCm === top - 100 && after.features.some((f) => f.garage && f.sharedId), "it keeps its road and the garage door");

// 5. corner by corner
await pick("Driveway");
await pick("Corner by corner");
for (const p of [[-60, 100], [-60, 500], [-300, 500], [-300, 200]]) await tap(...p);
await shot("8-corners");
await press("Close the driveway");
check((await draw.textContent()).includes("New driveway"), "tapping corners draws one with slanted sides");
await press("Draw again");
await press("Done");
check(await page.getByRole("button", { name: "Draw outside" }).isVisible(), "Draw outside is on the Outside page of the plan");

// 6. over a front garden, which gives way
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const d = raw.state.rooms.find((r) => r.outside === "driveway");
  raw.state.rooms = raw.state.rooms.filter((r) => !r.outside).concat({ ...structuredClone(d), id: "fg", name: "Front garden", outside: "frontGarden", shape: undefined, features: [], furniture: [], boundaries: {}, street: { ...d.street, side: "north" }, lengthCm: 800, widthCm: 500, house: { xCm: -20, zCm: -512, rotationDeg: 0, level: 0 } });
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.waitForTimeout(1000);
if (!(await plan.isVisible())) {
  await openPanel(page, "home");
  await page.getByRole("button", { name: "Open the house view" }).click();
}
await page.getByRole("radiogroup", { name: "Storey" }).getByRole("radio", { name: "Outside" }).click();
await page.getByRole("button", { name: "Draw outside" }).click();
await page.waitForTimeout(400);
await drag([500, -508], [776, -16]);
const partOf = draw.getByRole("switch", { name: "Part of Front garden" });
check((await partOf.isChecked()) && !(await draw.textContent()).includes("Overlaps"), "it is part of the front garden to begin with");
await partOf.click();
await press("Cut it out of Front garden");
check(await page.getByTestId("goes-round").isVisible(), "the front garden can go round it");
await shot("9-cut-out");
await press("Add this driveway");
await page.waitForTimeout(300);
check((await room("frontGarden")).lengthCm < 800 && (await room("driveway")), "both are saved together");
await shot("10-after");
await press("Done");
if (!phone) {
  await page.getByRole("radio", { name: "All rooms in 3D" }).click();
  await page.waitForTimeout(8000);
  await shot("11-3d");
}
check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "nothing runs off the side");
check(errors.length === 0, `no errors on the page${errors.length ? `: ${errors[0].slice(0, 300)}` : ""}`);
await browser.close();
