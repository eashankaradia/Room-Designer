// Looking round a room (on a view-only link, or with the buttons hidden), a tap on a light or a screen switches just that one.
// The Lights button offers all of them, only the lamps, or candles, whose flames flicker.
// Usage: node tests/e2e/tap-lights.mjs [baseUrl] [outDir]   (PHONE=1 phone size, LINK=1 a view-only link, LOOK=1 only take the first picture)
import { chromium } from "playwright-core";
import fs from "node:fs";
import { kitchenHome } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "test-results/tap-lights";
const phone = !!process.env.PHONE;
const link = !!process.env.LINK;
const tag = `${phone ? "phone" : "desktop"}-${link ? "link" : "own"}`;
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const size = phone ? { width: 390, height: 844 } : { width: 1100, height: 720 };
const context = await browser.newContext({ viewport: size, deviceScaleFactor: 1, ...(phone ? { isMobile: true, hasTouch: true } : {}) });
const page = await context.newPage();
page.setDefaultTimeout(60000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));

const b = { modelKind: "procedural", locked: false, owned: false, rotationDeg: 0, elevationCm: 0, accentColor: "#8a6a4d", params: {} };
const lamp = (id, kind, at, more = {}) => ({ ...b, id, name: id, category: "lighting", color: "#f1ece3", params: { lamp: kind, shade: "drum" }, light: { on: true, kelvin: 2700, lumens: 800 }, ...at, ...more });
const furniture = [
  { ...b, id: "unit", name: "TV unit", category: "cabinet", xCm: 210, zCm: 22, widthCm: 160, depthCm: 40, heightCm: 45, color: "#b58d62" },
  { ...b, id: "tv", name: "TV", category: "tv", xCm: 210, zCm: 22, elevationCm: 45, widthCm: 112, depthCm: 22, heightCm: 70, color: "#111", params: { tvMount: "stand", tvOn: false } },
  { ...b, id: "table", name: "Coffee table", category: "coffeeTable", xCm: 210, zCm: 170, widthCm: 100, depthCm: 55, heightCm: 40, color: "#a77b50" },
  { ...b, id: "candles", name: "Three candles", category: "decoration", xCm: 210, zCm: 170, elevationCm: 40, widthCm: 26, depthCm: 10, heightCm: 20, color: "#f2ede2", accentColor: "#b9a67c", params: { decor: "candles" } },
  lamp("floor", "floor", { xCm: 45, zCm: 45, widthCm: 40, depthCm: 40, heightCm: 150 }),
  lamp("floor2", "floor", { xCm: 375, zCm: 45, widthCm: 40, depthCm: 40, heightCm: 150 }),
  lamp("pendant", "pendant", { xCm: 90, zCm: 230, elevationCm: 170, widthCm: 45, depthCm: 45, heightCm: 70 }),
];
await context.route("https://*.supabase.co/**", (route) => {
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  const json = (x) => route.fulfill({ status: 200, contentType: "application/json", headers, body: JSON.stringify(x) });
  if (route.request().method() === "OPTIONS") return route.fulfill({ status: 200, headers });
  return json(route.request().url().includes("rd_open_share") ? shared : []);
});
let shared = null;
await kitchenHome(page, base);
shared = await page.evaluate(({ furniture, link }) => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  Object.assign(r, { lengthCm: 420, widthCm: 340, name: "Snug", features: [], furniture });
  // your own room by day, its lights all turned down; the link in the evening
  r.lighting = !link ? { preset: "daylight", daylight: 1, sunAzimuthDeg: 150, sunElevationDeg: 32, sunKelvin: 5500, ambient: 0.55, fixtures: 0, overhead: true, exposure: 1 } : { preset: "custom", daylight: 0, sunAzimuthDeg: 250, sunElevationDeg: 4, sunKelvin: 2400, ambient: 0.05, fixtures: 1, overhead: true, exposure: 1.25 };
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  const ui = JSON.parse(localStorage.getItem("room-designer:ui"));
  Object.assign(ui.state, { projection: "orthographic", viewMode: "orbit", hintDismissed: true });
  ui.state.settings = { ...ui.state.settings, realisticLighting: false, showDimensions: false };
  localStorage.setItem("room-designer:ui", JSON.stringify(ui));
  return { kind: "room", target: r.id, name: r.name, owners: ["u"], homes: raw.state.projects, rooms: [r], products: [] };
}, { furniture, link });
if (link) await page.goto(`${base}/s/00000000-0000-4000-8000-000000000001`);
else await page.reload();
await page.locator("canvas").waitFor();
await page.waitForTimeout(5000);
if (!link) await page.getByRole("button", { name: "Hide buttons (just the room)" }).click();
await page.waitForTimeout(1500);
const shot = (n) => page.screenshot({ path: `${out}/${tag}-${n}.png` });
await shot("1-start");
if (process.env.LOOK) (await browser.close(), process.exit(0));

// where things are on the screen: read off the first picture
const AT = {
  "desktop-link": { floor: [493, 200], pendant: [420, 235], tv: [615, 265], candles: [550, 355], nothing: [600, 450] },
  "phone-link": { floor: [162, 337], pendant: [126, 367], tv: [233, 375], candles: [196, 430], nothing: [240, 470] },
  "desktop-own": { floor: [488, 298], pendant: [437, 300], tv: [590, 352], candles: [530, 408], nothing: [600, 450] },
  "phone-own": { floor: [162, 378], pendant: [122, 380], tv: [243, 422], candles: [195, 464], nothing: [230, 505] },
}[tag];
// what is on: a link keeps nothing in the browser, so ask the list of lights
// on a phone the list covers its own button: a tap beside it closes it
const shut = async () => {
  await page.locator("header").first().dispatchEvent("pointerdown");
  await page.getByRole("dialog", { name: "Lights and curtains" }).waitFor({ state: "detached" });
};
const state = async () => {
  await page.getByRole("button", { name: link ? "Lights and curtains" : "Each light, curtain and door" }).click();
  const list = page.getByRole("dialog", { name: "Lights and curtains" });
  await list.waitFor();
  const all = await list.getByRole("switch").evaluateAll((xs) => Object.fromEntries(xs.map((x) => [x.getAttribute("aria-label") ?? document.querySelector(`label[for="${x.id}"]`)?.textContent ?? x.closest("label")?.textContent, x.getAttribute("aria-checked") === "true"])));
  await shut();
  const on = (re) => Object.entries(all).filter(([k, v]) => v && re.test(k)).length;
  return { ceiling: on(/^Pendant/), lamps: on(/^Floor lamp/), tv: on(/^TV/), candles: on(/^Candles/) };
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const tap = async (name, dx = 0, dy = 0) => {
  const [x, y] = AT[name];
  if (phone) await page.touchscreen.tap(x + dx, y + dy);
  else await page.mouse.click(x + dx, y + dy);
  await page.waitForTimeout(700);
};
const expectOn = async (want, m) => {
  const now = await state();
  if (!same(now, want)) console.log("  got", JSON.stringify(now));
  check(same(now, want), m);
};
const NONE = { ceiling: 0, lamps: 0, tv: 0, candles: 0 };

if (link) {
  // a link opens with every light on
  await expectOn({ ...NONE, ceiling: 1, lamps: 2 }, "a link opens with the lights on");
  await tap("floor");
  await expectOn({ ...NONE, ceiling: 1, lamps: 1 }, "a tap switches one lamp off");
  await tap("floor");
  await expectOn({ ...NONE, ceiling: 1, lamps: 2 }, "and on again");
} else {
  await expectOn(NONE, "everything starts off");
  await tap("floor");
  await expectOn({ ...NONE, lamps: 1 }, "a tap switches one lamp on, and no other");
  await tap("pendant");
  await expectOn({ ...NONE, lamps: 1, ceiling: 1 }, "then the ceiling light");
}
await tap("tv");
check((await state()).tv === 1, "a tap switches the TV on");
await shot("2-tapped");
await tap("tv");
check((await state()).tv === 0, "and off");
await tap("candles", 9, 0);
check((await state()).candles === 1, "a tap close to the candles lights them");
await tap("candles");
check((await state()).candles === 0, "and a tap on them puts them out");
const before = await state();
await tap("nothing");
const after = await state();
await shot("2-floor");
if (!same(before, after)) console.log("  was", JSON.stringify(before), "now", JSON.stringify(after));
check(same(before, after), "a tap on the floor switches nothing");

const choose = async (name) => {
  if (link) {
    await page.getByRole("button", { name: "Lights and curtains" }).click();
    await page.getByRole("dialog", { name: "Lights and curtains" }).getByRole("button", { name: { "All lights": "All on", "Only lamps": "Lamps", "Lights off": "All off", Candles: "Candles" }[name], exact: true }).click();
    if (name === "Candles") await shot("3-list");
    await shut();
  } else {
    await page.getByRole("button", { name: "Choose the lights" }).click();
    await page.waitForTimeout(300);
    if (name === "Candles") await shot("3-menu");
    await page.getByRole("menuitemradio", { name }).or(page.getByRole("menuitemcheckbox", { name })).click();
  }
  await page.waitForTimeout(700);
};
await choose("Only lamps");
await expectOn({ ...NONE, lamps: 2 }, "only the lamps");
await shot("4-lamps");
await choose("All lights");
await expectOn({ ...NONE, lamps: 2, ceiling: 1 }, "all the lights");
await shot("5-all");
if (!link) {
  // open the menu out to pick lights one by one: it stays open while you do
  await page.getByRole("button", { name: "Choose the lights" }).click();
  const fold = page.getByRole("menuitem", { name: /Pick lights/ });
  check((await page.getByTestId("pick-lights").count()) === 0, "the list of lights starts folded");
  await fold.click();
  const pick = (name) => page.getByRole("menuitemcheckbox", { name, exact: true });
  await pick("Floor lamp 1").click();
  await pick("Pendant").click();
  await page.waitForTimeout(700);
  check((await fold.textContent()).includes("1 of 3 on"), "it says how many are on");
  await shot("5-pick");
  check((await pick("Floor lamp 1").getAttribute("aria-checked")) === "false" && (await pick("Floor lamp 2").getAttribute("aria-checked")) === "true", "one lamp off, the other still on");
  await pick("Floor lamp 1").click();
  check((await pick("Floor lamp 1").getAttribute("aria-checked")) === "true", "and on again");
  await pick("Floor lamp 1").click();
  await page.keyboard.press("Escape");
  await page.getByRole("menu").waitFor({ state: "detached" });
  await expectOn({ ...NONE, lamps: 1 }, "the picked lights stay as they were left");
}
await choose("Lights off");
await choose("Candles");
await expectOn({ ...NONE, candles: 1 }, "and by candlelight alone");
await page.waitForTimeout(1500);
const [cx, cy] = AT.candles;
const clip = { x: cx - 60, y: cy - 60, width: 120, height: 120 };
const frames = [];
for (let i = 0; i < 6; i++) {
  frames.push((await page.screenshot({ clip })).toString("base64"));
  await page.waitForTimeout(350);
}
check(new Set(frames).size >= 3, "the flames move by themselves");
await shot("6-candles");
check(errors.length === 0, `no page errors ${errors.join("; ")}`);
await browser.close();
