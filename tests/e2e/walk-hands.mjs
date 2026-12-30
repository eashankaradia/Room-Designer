// Using things on a walk: what you point at says what it is, a tap works it (lamps, candles, curtains, blinds, doors, windows),
// a small panel does the rest, the head and the feet move by themselves, and everything is still so after leaving and after a reload.
// Usage: node tests/e2e/walk-hands.mjs [baseUrl] [shotsDir]   (PHONE=1 phone size and touch, SCALE=2 sharper pictures)
import fs from "node:fs";
import { chromium } from "playwright-core";
import { kitchenHome, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "test-results/walk-hands";
const phone = !!process.env.PHONE;
const tag = phone ? "phone" : "desktop";
fs.mkdirSync(shots, { recursive: true });
const size = phone ? { width: 390, height: 844 } : { width: 1280, height: 800 };
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const context = await browser.newContext({ viewport: size, deviceScaleFactor: Number(process.env.SCALE ?? 1), ...(phone ? { isMobile: true, hasTouch: true } : {}) });
const page = await context.newPage();
page.setDefaultTimeout(60000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && /shader|webgl|THREE|React/i.test(m.text()) && errors.push(m.text().slice(0, 400)));
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const shot = (n) => page.screenshot({ path: `${shots}/${tag}-${n}.png` });

/* ---------------------------------- A room --------------------------------- */
await page.addInitScript(() => {
  window.onWalk = (me) => (window.__me = me);
});
await kitchenHome(page, base);
const b = { modelKind: "procedural", locked: false, owned: false, rotationDeg: 0, elevationCm: 0, accentColor: "#8a6a4d", params: {} };
const furniture = [
  { ...b, id: "lamp", name: "Floor lamp", category: "lighting", color: "#f1ece3", params: { lamp: "floor", shade: "drum" }, light: { on: true, kelvin: 2700, lumens: 800 }, xCm: 45, zCm: 45, widthCm: 40, depthCm: 40, heightCm: 150 },
  { ...b, id: "table", name: "Sideboard", category: "sideboard", xCm: 45, zCm: 230, rotationDeg: 90, widthCm: 110, depthCm: 40, heightCm: 75, color: "#a77b50" },
  { ...b, id: "candles", name: "Three candles", category: "decoration", xCm: 45, zCm: 230, elevationCm: 75, widthCm: 26, depthCm: 10, heightCm: 20, color: "#f2ede2", accentColor: "#b9a67c", params: { decor: "candles", on: false } },
  { ...b, id: "sofa", name: "Sofa", category: "sofa", xCm: 230, zCm: 370, rotationDeg: 180, widthCm: 190, depthCm: 90, heightCm: 80, color: "#9a9486", accentColor: "#5b4636" },
  { ...b, id: "vase", name: "Vase", category: "decoration", xCm: 45, zCm: 280, elevationCm: 75, widthCm: 16, depthCm: 16, heightCm: 30, color: "#7d8f86", params: { decor: "vase" } },
];
const dressing = { kind: "curtains", color: "#c9bba4", length: "floor", closedPct: 0, extendCm: 20, hardwareColor: "#6b5a45", blind: { kind: "roller", color: "#efe9dd", length: "sill", closedPct: 0, extendCm: 0, hardwareColor: "#dddddd" } };
const win = (id, offsetCm, widthCm, more) => ({ id, type: "window", label: id === "bare" ? "Side window" : "Window", wall: "north", offsetCm, elevationCm: 90, widthCm, heightCm: 120, paneColumns: 2, paneRows: 1, sillDepthCm: 8, frameColor: "#ffffff", ...more });
const features = [
  win("dressed", 110, 140, { dressing }),
  win("bare", 340, 90, {}),
  { id: "door", type: "door", label: "Door", wall: "east", offsetCm: 150, elevationCm: 0, widthCm: 80, heightCm: 200, leaves: 1, hinge: "left", swing: "inward", openAngleDeg: 0, color: "#efebe3" },
];
await page.evaluate(({ furniture, features }) => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  Object.assign(raw.state.rooms[0], { lengthCm: 460, widthCm: 420, ceilingHeightCm: 250, name: "Snug", features, furniture });
  raw.state.rooms[0].lighting = { preset: "custom", daylight: 0.25, sunAzimuthDeg: 250, sunElevationDeg: 8, sunKelvin: 3000, ambient: 0.15, fixtures: 1, overhead: true, exposure: 1.2 };
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  const ui = JSON.parse(localStorage.getItem("room-designer:ui"));
  ui.state.settings = { ...ui.state.settings, realisticLighting: false };
  localStorage.setItem("room-designer:ui", JSON.stringify(ui));
}, { furniture, features });

const enter = async () => {
  await page.evaluate(() => (window.__me = undefined));
  await toView(page, "walk");
  await page.waitForFunction(() => window.__me);
  await page.waitForTimeout(phone ? 4500 : 3500);
  const fold = page.getByRole("button", { name: "Fold the side vision away" });
  if (await fold.count()) await fold.click();
};
await page.reload();
await page.locator("canvas").waitFor();
await enter();

/* --------------------------------- Helpers --------------------------------- */
const room = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0]);
const piece = async (id) => (await room()).furniture.find((f) => f.id === id);
const feature = async (id) => (await room()).features.find((f) => f.id === id);
const me = () => page.evaluate(() => ({ ...window.__me }));
const canvas = await page.locator("canvas").first().boundingBox();
const mid = { x: canvas.x + canvas.width / 2, y: canvas.y + canvas.height / 2 };
const until = async (what, m) => {
  for (let i = 0; i < 60; i++) {
    if (await what()) return check(true, m);
    await page.waitForTimeout(200);
  }
  check(false, m);
};
const still = async () => {
  for (let was = null, i = 0; i < 60; i++) {
    const now = JSON.stringify(await me());
    if (now === was) return;
    was = now;
    await page.waitForTimeout(250);
  }
};
const cdp = await context.newCDPSession(page);
const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map((p, id) => ({ id, ...p })) });
/** Drag the view, by finger or mouse. */
async function drag(dx, dy) {
  const from = { x: mid.x - dx / 2, y: mid.y - dy / 2 };
  const steps = 6;
  if (phone) await touch("touchStart", [from]);
  else (await page.mouse.move(from.x, from.y), await page.mouse.down());
  for (let i = 1; i <= steps; i++) {
    const p = { x: from.x + (dx * i) / steps, y: from.y + (dy * i) / steps };
    if (phone) await touch("touchMove", [p]);
    else await page.mouse.move(p.x, p.y);
  }
  if (phone) await touch("touchEnd", []);
  else await page.mouse.up();
  await still();
}
/** Where a spot in the room (cm) is on the screen, from where you stand. */
async function onScreen([x, y, z]) {
  const m = await me();
  const [dx, dy, dz] = [x - m.x, y - m.y, z - m.z];
  const side = dx * Math.cos(m.yaw) + dz * Math.sin(m.yaw);
  const ahead = dx * Math.sin(m.yaw) - dz * Math.cos(m.yaw);
  const deep = ahead * Math.cos(m.pitch) - dy * Math.sin(m.pitch);
  const up = dy * Math.cos(m.pitch) + ahead * Math.sin(m.pitch);
  const k = canvas.height / 2 / Math.tan((35 * Math.PI) / 180);
  return { x: mid.x + (side / deep) * k, y: mid.y - (up / deep) * k };
}
/** Turn until the spot is in the middle of the view. */
async function face(at) {
  for (let i = 0; i < 8; i++) {
    const m = await me();
    const yaw = Math.atan2(at[0] - m.x, m.z - at[2]);
    const by = Math.atan2(Math.sin(yaw - m.yaw), Math.cos(yaw - m.yaw));
    const down = -Math.atan2(at[1] - m.y, Math.hypot(at[0] - m.x, at[2] - m.z)) - m.pitch;
    if (Math.abs(by) < 0.02 && Math.abs(down) < 0.02) return;
    const clip = (v, most) => Math.max(-most, Math.min(most, v));
    await drag(clip(by / 0.004, canvas.width * 0.7), clip(down / 0.004, canvas.height * 0.5));
  }
}
const prompt = page.getByTestId("walk-prompt");
const panel = page.getByTestId("walk-panel");
/** Look at a spot and see what the prompt says. */
async function pointAt(at, words) {
  await face(at);
  const p = await onScreen(at);
  if (!phone) await page.mouse.move(p.x + 1, p.y), await page.mouse.move(p.x, p.y);
  await until(async () => (await prompt.count()) && words.test((await prompt.innerText()).replace(/\s+/g, " ")), `pointing at it says ${words} `);
  return p;
}
const tap = (p) => (phone ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y));
const shut = async () => {
  if (await panel.count()) await page.getByTestId("walk-panel-close").click();
  await panel.waitFor({ state: "detached" });
};
/** Hold one of the arrows on screen, with a finger on a phone. */
async function hold(id, ms) {
  const box = await page.getByTestId(id).boundingBox();
  const p = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  if (phone) await touch("touchStart", [p]);
  else (await page.mouse.move(p.x, p.y), await page.mouse.down());
  await page.waitForTimeout(ms);
  if (phone) await touch("touchEnd", []);
  else await page.mouse.up();
  await still();
}
const far = (a, c) => Math.hypot(a.x - c.x, a.z - c.z);

/* ------------------------------ Feet and head ------------------------------ */
await shot("1-start");
let was = await me();
for (const [id, does] of [["walk-forward", (m, w) => (m.x - w.x) * Math.sin(w.yaw) - (m.z - w.z) * Math.cos(w.yaw) > 8], ["walk-back", (m, w) => (m.x - w.x) * Math.sin(w.yaw) - (m.z - w.z) * Math.cos(w.yaw) < -8], ["walk-left", (m, w) => (m.x - w.x) * Math.cos(w.yaw) + (m.z - w.z) * Math.sin(w.yaw) < -8], ["walk-right", (m, w) => (m.x - w.x) * Math.cos(w.yaw) + (m.z - w.z) * Math.sin(w.yaw) > 8]]) {
  was = await me();
  await hold(id, 350);
  const now = await me();
  check(does(now, was) && now.yaw === was.yaw && now.pitch === was.pitch, `${id} moves you ${Math.round(far(now, was))} cm and leaves your head alone`);
}
for (const [id, does] of [["walk-turnLeft", (m, w) => m.yaw < w.yaw - 0.1], ["walk-turnRight", (m, w) => m.yaw > w.yaw + 0.1], ["walk-lookUp", (m, w) => m.pitch < w.pitch - 0.08], ["walk-lookDown", (m, w) => m.pitch > w.pitch + 0.08]]) {
  was = await me();
  await hold(id, 350);
  const now = await me();
  check(does(now, was) && far(now, was) < 0.01, `${id} turns your head and leaves you where you are`);
}
await hold("walk-lookUp", 300);
await page.getByTestId("look-pad-middle").click();
await until(async () => Math.abs((await me()).pitch) < 0.01, "the middle of the look pad looks straight ahead");
if (phone) {
  // both thumbs at once
  const at = async (id) => {
    const k = await page.getByTestId(id).boundingBox();
    return { x: k.x + k.width / 2, y: k.y + k.height / 2 };
  };
  was = await me();
  const [l, r] = [await at("walk-back"), await at("walk-turnRight")];
  await touch("touchStart", [l]);
  await touch("touchStart", [l, r]);
  await page.waitForTimeout(500);
  await touch("touchEnd", []);
  await still();
  const now = await me();
  check(far(now, was) > 5 && now.yaw > was.yaw + 0.1, "walking and turning at once, with two thumbs");
} else {
  for (const [key, does, m] of [["a", (n, w) => far(n, w) > 5 && n.yaw === w.yaw, "A steps sideways"], ["ArrowRight", (n, w) => far(n, w) > 5 && n.yaw === w.yaw, "so does the right arrow key"], ["q", (n, w) => n.yaw < w.yaw - 0.1 && far(n, w) < 0.01, "Q turns your head"], ["r", (n, w) => n.pitch < w.pitch - 0.05 && far(n, w) < 0.01, "R looks up"], ["f", (n, w) => n.pitch > w.pitch + 0.05, "F looks down"]]) {
    was = await me();
    await page.keyboard.down(key);
    await page.waitForTimeout(300);
    await page.keyboard.up(key);
    await still();
    check(does(await me(), was), m);
  }
}
// walk at a wall for a long while: never through it
await hold("walk-forward", 4000);
was = await me();
check(was.x > 10 && was.x < 450 && was.z > 10 && was.z < 410, `walls stop you (${Math.round(was.x)}, ${Math.round(was.z)})`);
await page.getByTestId("walk-reset").click();
await still();

/* ------------------------------ Using things ------------------------------- */
await page.waitForTimeout(500);
let p = await pointAt([45, 130, 45], /Floor lamp Switch off/);
await shot("2-pointing");
was = await me();
await tap(p);
await until(async () => !(await piece("lamp")).light.on, "a tap switches the lamp off");
await panel.waitFor();
check(far(await me(), was) < 0.01 && (await me()).yaw === was.yaw, "and doesn't move you");
await panel.getByRole("radio", { name: "On" }).click();
await until(async () => (await piece("lamp")).light.on, "the panel switches it on again");
await panel.getByRole("radio", { name: "Cool" }).click();
await until(async () => (await piece("lamp")).light.kelvin === 5500, "and changes its colour");
await panel.getByRole("slider", { name: "Brightness" }).or(panel.locator('[role="slider"]')).first().press("Home");
await until(async () => (await piece("lamp")).light.lumens < 200, "and dims it");
await page.waitForTimeout(800);
await shot("3-lamp-panel");
if (phone) await shut();
else {
  await page.keyboard.press("Escape");
  await panel.waitFor({ state: "detached" });
  check(true, "Escape closes the panel");
}
p = await pointAt([45, 88, 230], /Three candles Light/);
await tap(p);
await until(async () => (await piece("candles")).params.on === true, "a tap lights the candles");
await page.waitForTimeout(1200);
await shot("4-candles");
await shut();

// curtains hang either side of the window
p = await pointAt([98, 120, 12], /Window Close/);
await tap(p);
await until(async () => (await feature("dressed")).dressing.closedPct === 100, "a tap closes the curtains");
await panel.getByRole("radio", { name: "Half" }).first().click();
await until(async () => (await feature("dressed")).dressing.closedPct === 50, "or half of the way");
await panel.getByRole("radio", { name: "Down" }).click();
await until(async () => (await feature("dressed")).dressing.blind.closedPct === 100, "the blind behind them comes down by itself");
await page.waitForTimeout(2500);
await shot("5-curtains");
// a tap on something that does nothing only puts the panel away
await tap(await onScreen([72, 185, 0]));
await panel.waitFor({ state: "detached" });
check(true, "a tap elsewhere closes the panel");

p = await pointAt([362, 150, -5], /Side window Open/);
await tap(p);
await until(async () => (await feature("bare")).openAngleDeg > 0, "a window opens");
await page.waitForTimeout(2000);
await shot("6-window");
await shut();

p = await pointAt([460, 110, 190], /Door Open/);
await tap(p);
await until(async () => (await feature("door")).openAngleDeg > 45, "a door opens on its hinges");
await page.waitForTimeout(2500);
await shot("7-door");
await shut();

// a drag that ends on the lamp is no tap
await face([45, 130, 45]);
const lit = (await piece("lamp")).light.on;
await drag(60, 0);
check((await piece("lamp")).light.on === lit && !(await panel.count()), "looking round doesn't switch anything");

if (!phone) {
  // the mouse turning your head, where the browser lets a test have it
  await page.getByTestId("walk-speed").click();
  await page.getByTestId("walk-speeds").getByRole("radio", { name: "Quick" }).first().click();
  await page.getByTestId("walk-mouse-look").click();
  await page.waitForTimeout(500);
  const locked = await page.evaluate(() => !!document.pointerLockElement);
  console.log(locked ? "ok - the mouse is held for looking round" : "-- pointer lock isn't given here");
  if (locked) {
    was = await me();
    await page.mouse.move(700, 400);
    await page.mouse.move(800, 400);
    await still();
    check(Math.abs((await me()).yaw - was.yaw) > 0.05, "moving the mouse turns your head");
    await shot("8-mouse-look");
    await page.evaluate(() => document.exitPointerLock());
    await page.waitForTimeout(300);
  }
}

/* ------------------------- Hiding, leaving, coming back -------------------------- */
await page.getByTestId("walk-pads-toggle").click();
await page.getByTestId("walk-pad").waitFor({ state: "detached" });
await shot("9-no-arrows");
await page.getByTestId("walk-pads-toggle").click();
await page.getByTestId("walk-pad").waitFor();
check(true, "the arrows go away and come back");

const kept = async () => {
  const [l, c, d, w, o] = [await piece("lamp"), await piece("candles"), await feature("dressed"), await feature("bare"), await feature("door")];
  return JSON.stringify([l.light, c.params.on, d.dressing.closedPct, d.dressing.blind.closedPct, w.openAngleDeg, o.openAngleDeg]);
};
const before = await kept();
await page.getByTestId("walk-exit").click();
await page.getByTestId("walk-bar").waitFor({ state: "detached" });
check(true, "Exit leaves the walk");
await page.waitForTimeout(2500);
await shot("10-after-exit");
await enter();
check((await kept()) === before, "everything is as you left it on the next walk");
await page.reload();
await page.locator("canvas").waitFor();
await enter();
check((await kept()) === before, `and after opening the page again ${before}`);
await pointAt([460, 110, 190], /Door/);

check(!errors.length, `no errors ${errors.join("\n")}`);
await browser.close();
