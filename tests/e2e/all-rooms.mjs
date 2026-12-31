// All rooms in 3D always gets there: it says how far it is, lamps don't each light the whole house, a phone
// that drops the picture gets it back once (not over and over), and one that keeps dropping it is told so.
// Usage: node tests/e2e/all-rooms.mjs [baseUrl] [shotsDir]
import { chromium } from "playwright-core";
import { kitchenHome, openPanel } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
page.setDefaultTimeout(60000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.addInitScript(() => {
  // every scene three.js makes, and every 3D canvas
  const seen = (window.__THREE_DEVTOOLS__ = new EventTarget());
  window.__scenes = [];
  seen.addEventListener("observe", (e) => e.detail.isScene && window.__scenes.push(e.detail));
  window.__canvases = new Set();
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    const c = get.call(this, kind, ...rest);
    if (c && kind.startsWith("webgl")) window.__canvases.add(this);
    return c;
  };
  window.__signs = [];
  setInterval(() => {
    const e = [...document.querySelectorAll('[data-testid="view-progress"]')].find((x) => x.getAttribute("aria-hidden") !== "true");
    if (e && window.__signs.at(-1) !== e.textContent) window.__signs.push(e.textContent);
  }, 30);
});
await kitchenHome(page, base);
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const k = raw.state.rooms[0];
  const b = { modelKind: "procedural", locked: false, owned: false, rotationDeg: 0, color: "#f1ece3", accentColor: "#5a3a22", params: {} };
  const lamp = (id, xCm) => ({ ...b, id, name: "Floor lamp", category: "lighting", xCm, zCm: 60, elevationCm: 0, widthCm: 40, depthCm: 40, heightCm: 150, params: { lamp: "floor", shade: "drum" }, light: { on: true, kelvin: 2700, lumens: 800 } });
  // ten rooms on two floors, each with three lamps, a mirror and a TV that is on
  raw.state.rooms = Array.from({ length: 10 }, (_, i) => {
    const furniture = [lamp(`a${i}`, 50), lamp(`b${i}`, 150), lamp(`c${i}`, 250),
      { ...b, id: `m${i}`, name: "Wall mirror", category: "mirror", xCm: 200, zCm: 1.5, elevationCm: 95, widthCm: 80, depthCm: 3, heightCm: 80, params: { shape: "rect" } },
      { ...b, id: `t${i}`, name: "TV", category: "tv", xCm: 200, zCm: 280, elevationCm: 50, widthCm: 120, depthCm: 10, heightCm: 70, rotationDeg: 180, params: { tvOn: true } }];
    const id = `room${i}`;
    const room = { ...structuredClone(k), id, name: `Room ${i}`, lengthCm: 400, widthCm: 300, features: [], furniture, house: { xCm: (i % 5) * 415, zCm: 0, level: i < 5 ? 0 : 1, rotationDeg: 0 } };
    for (const d of room.designs ?? []) d.furniture = furniture;
    return room;
  });
  raw.state.activeRoomId = "room0";
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").first().waitFor();
await openPanel(page, "home");
await page.getByRole("button", { name: "Open the house view" }).click();
await page.evaluate(() => void (window.__signs.length = 0));
await page.getByRole("radio", { name: "All rooms in 3D" }).click();

const canvas = page.locator('[data-testid="house-canvas"] canvas');
const drawn = () => page.waitForFunction(() => document.querySelector('[data-testid="house-canvas"] canvas') && [...document.querySelectorAll('[data-testid="view-progress"]')].every((e) => e.getAttribute("aria-hidden") === "true"));
/** Is there a house in the picture, rather than one plain colour? */
const pictured = async () => (await canvas.screenshot()).length > 25000;
await canvas.waitFor();
await page.waitForTimeout(500);
await page.screenshot({ path: `${shots}/all-rooms-1-loading.png` });
await drawn();
await page.waitForTimeout(500);
await page.screenshot({ path: `${shots}/all-rooms-2.png` });
const signs = await page.evaluate(() => window.__signs);
check(signs.some((s) => s.startsWith("Loading the house")), `it says how far it has got (${signs.slice(0, 6).join(", ")})`);
check(await pictured(), "the house is drawn");
const lights = await page.evaluate(() => Math.max(...window.__scenes.map((s) => {
  let n = 0;
  s.traverseVisible((o) => (n += o.isLight ? 1 : 0));
  return n;
})));
check(lights <= 12, `30 lamps, 10 mirrors and 10 TVs don't each light the whole house (${lights} lights)`);

/** What a phone does: the context goes, and comes back a moment later. */
const lose = () => page.evaluate(() => {
  const c = document.querySelector('[data-testid="house-canvas"] canvas');
  const ext = c.getContext("webgl2").getExtension("WEBGL_lose_context");
  ext.loseContext();
  setTimeout(() => ext.restoreContext(), 100);
});
const made = () => page.evaluate(() => window.__canvases.size);
let before = await made();
await lose();
await page.waitForTimeout(1000);
await drawn();
await page.waitForTimeout(7000);
check((await made()) - before === 1, `the picture is started again once (${(await made()) - before} times)`);
check(await pictured(), "and the house is back");
await page.screenshot({ path: `${shots}/all-rooms-3-back.png` });
check((await page.locator('[data-testid="viewport-canvas"]').count()) === 0, "the room's own picture, out of sight, has made room for it");

await lose();
await page.waitForTimeout(1000);
await drawn();
await lose();
await page.getByTestId("view-crashed").waitFor();
await page.screenshot({ path: `${shots}/all-rooms-4-stopped.png` });
check((await page.getByTestId("view-crashed").textContent()).includes("ran out of room"), "a phone that keeps dropping it says so instead of staying blank");
await page.getByRole("radio", { name: "House plan" }).click({ trial: true });
check(true, "with the other views still a tap away");
await page.getByRole("button", { name: "Try again" }).click();
await canvas.waitFor();
await drawn();
await page.waitForTimeout(500);
check(await pictured(), "Try again brings it back");

await page.getByRole("radio", { name: "House plan" }).click();
await page.getByTestId("house-room-card").getByRole("button", { name: "Open" }).click();
await page.locator('[data-testid="viewport-canvas"] canvas').waitFor();
check(true, "a room still opens in 3D afterwards");
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
