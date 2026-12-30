// Changing everything outside from one 3D view: the house, front garden, drive and back garden are all there,
// a tap on the house opens its walls, windows and roof, and a tap in another place opens that place without the view moving.
// Usage: node tests/e2e/whole-outside.mjs [baseUrl]   PHONE=1 for phone size, ORTHO=1 for the flat 3D view, SHOTS=<folder> for the pictures
import { chromium } from "playwright-core";
import { kitchenHome, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const phone = process.env.PHONE === "1";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: phone ? { width: 390, height: 780 } : { width: 1300, height: 760 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.setDefaultTimeout(15000);
await kitchenHome(page, base);
await page.evaluate((ortho) => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const k = raw.state.rooms[0];
  const win = (id, wall, offsetCm, widthCm, elevationCm, heightCm, extra = {}) => ({ type: "window", id, wall, label: id, offsetCm, widthCm, elevationCm, heightCm, paneColumns: 2, paneRows: 1, sillDepthCm: 4, frameColor: "#f4f3ef", ...extra });
  const blank = { ...k, shape: undefined, features: [], furniture: [], designs: [], activeDesignId: "", views: [], wallThicknessCm: 12, ceilingHeightCm: 240 };
  const room = (id, name, lengthCm, widthCm, xCm, zCm, level, extra) => ({ ...structuredClone(blank), id, name, lengthCm, widthCm, house: { xCm, zCm, rotationDeg: 0, level }, ...extra });
  const it = (kind, w, d, h, x, z, color, accentColor) => ({ modelKind: "procedural", rotationDeg: 0, locked: false, owned: false, elevationCm: 0, id: `${kind}-${x}`, name: kind, category: "garden", widthCm: w, depthCm: d, heightCm: h, xCm: x, zCm: z, color, accentColor, params: { garden: kind, shape: "round" } });
  const fence = { style: "closeboard", heightCm: 180, color: "#a87d52" };
  const open = { style: "open", heightCm: 0, color: "#a87d52" };
  const house = { style: "house", heightCm: 240, color: "#a4553c" };
  const low = { style: "brick", heightCm: 60, color: "#a4553c" };
  const place = { kind: "garden", wallThicknessCm: 10, skirtingHeightCm: 0, floorMaterial: "lawn" };
  raw.state.rooms = [
    room("living", "Living room", 620, 500, 0, 0, 0, { features: [win("Living window", "south", 330, 200, 70, 140, { paneColumns: 3 }), { type: "door", id: "front-door", label: "Front door", wall: "south", offsetCm: 90, widthCm: 90, heightCm: 205, elevationCm: 0, leaves: 1, hinge: "left", swing: "inward", openAngleDeg: 0, color: "#2f4a3e", glazing: "half", leadsOutside: true }, win("Patio doors", "north", 180, 240, 0, 210, { style: "slidingDoors" })] }),
    room("bed", "Bedroom", 620, 500, 0, 0, 1, { features: [win("Bedroom window", "south", 220, 180, 85, 120, { paneColumns: 3 }), win("Back window", "north", 220, 180, 85, 120)] }),
    room("front", "Front garden", 380, 450, 0, 522, 0, { ...place, outside: "frontGarden", boundary: low, boundaries: { north: house, east: open }, furniture: [it("lavender", 90, 90, 60, 120, 330, "#7f9170", "#7a63b0")] }),
    room("drive", "Driveway", 330, 450, 390, 522, 0, { ...place, outside: "driveway", floorMaterial: "gravel", boundary: low, boundaries: { north: house, west: open, south: open }, street: { side: "south", pavementCm: 180, roadCm: 500 } }),
    room("back", "Back garden", 900, 700, -140, -722, 0, { ...place, boundary: fence, boundaries: { south: open }, furniture: [it("acer", 170, 170, 180, 200, 330, "#9c3524", "#5d4a40"), it("tree", 260, 260, 380, 720, 160, "#5f8238", "#6b5442")] }),
  ];
  raw.state.activeRoomId = "front";
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  const ui = JSON.parse(localStorage.getItem("room-designer:ui"));
  if (ortho) ui.state.projection = "orthographic";
  ui.state.settings.showDimensions = false;
  ui.state.viewMode = "dollhouse";
  localStorage.setItem("room-designer:ui", JSON.stringify(ui));
}, process.env.ORTHO === "1");
await page.reload();
const canvas = page.getByTestId("viewport-canvas").locator("canvas");
await canvas.waitFor();
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state);
const room = async (id) => (await saved()).rooms.find((r) => r.id === id);
const active = async () => (await saved()).activeRoomId;
const settle = (ms = 1500) => page.waitForTimeout(ms);
const shot = (name) => page.screenshot({ path: `${shots}/whole-outside-${phone ? "phone-" : ""}${process.env.ORTHO === "1" ? "ortho-" : ""}${name}.png` });
// on a phone the same panel is in the properties too, put away off the side
const panel = phone ? page.getByRole("main").getByTestId("outside-panel") : page.getByRole("complementary", { name: "Properties" }).getByTestId("outside-panel");
await settle(1500);
check((await page.getByTestId("outside-scope").count()) === 0, "from overhead, a place is on its own as before");
await toView(page, "orbit");
await settle(2500);
await shot("1-everything");
check(await page.getByRole("radio", { name: "Everything outside" }).isChecked(), "the 3D view of the front garden has everything outside in it");

/** Tap where it should be, then over the picture a row at a time, until something is so. Returns where. */
const box = await canvas.boundingBox();
const hunt = async (first, x0, x1, y0, y1, done, step = 0.08) => {
  const spots = first ? [first] : [];
  for (let y = y0; y <= y1; y += step) for (let x = x0; x <= x1; x += step) spots.push([x, y]);
  for (const [x, y] of spots) {
    await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
    await page.waitForTimeout(250);
    if (await done()) return [x, y];
  }
  return null;
};
const says = (re) => async () => (await panel.count()) > 0 && re.test(await panel.innerText());
const spot = await hunt(phone ? null : [0.325, 0.48], 0.2, 0.7, 0.34, 0.5, says(/front wall, bedroom/i));
check(spot, "a tap on the house opens its wall");
await settle();
await shot("2-wall");
await panel.getByRole("tab").nth(1).click();
const finishes = panel.locator("button[aria-pressed=false]").filter({ has: page.locator("span[aria-hidden]") });
await finishes.first().click();
await settle();
const p = (await saved()).projects.find((x) => x.exteriors);
check(p && Object.keys(p.exteriors[0].design.walls ?? {}).length > 0, "a new finish goes on that side of the house");
await panel.getByRole("group", { name: "Add to this wall" }).getByRole("button", { name: "Window", exact: true }).click();
check((await room("bed")).features.length === 3, "a window goes in from outdoors");
await settle();

const win = await hunt(phone ? null : [0.436, 0.475], 0.2, 0.75, 0.36, 0.48, says(/window( \d)?, bedroom/i), 0.04);
check(win, "a tap on a window opens that window");
const before = (await room("bed")).features;
await panel.getByLabel("Width").first().fill("100");
await panel.getByLabel("Width").first().press("Enter");
await settle(500);
check(JSON.stringify((await room("bed")).features) !== JSON.stringify(before) && (await room("bed")).features.some((f) => f.widthCm === 100), "and its size changes there");
await shot("3-window");
await panel.getByRole("button", { name: /^Back to/ }).click();

// the drive beside it, then a plant in the front garden from there
const look = () => canvas.screenshot().then((b) => b.toString("base64"));
const differs = (a, b) =>
  page.evaluate(async ([a, b]) => {
    const px = async (s) => {
      const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob());
      const c = new OffscreenCanvas(96, 56).getContext("2d");
      c.drawImage(i, 0, 0, 96, 56);
      return c.getImageData(0, 0, 96, 56).data;
    };
    const [p, q] = [await px(a), await px(b)];
    let n = 0;
    for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 70) n++;
    return n / (p.length / 4);
  }, [a, b]);
await page.keyboard.press("Escape");
await settle();
const still = await look();
const drive = await hunt(phone ? [0.51, 0.625] : [0.53, 0.754], 0.2, 0.85, 0.5, 0.75, async () => (await active()) === "drive", 0.07);
check(drive, "a tap on the driveway opens it");
await settle(2500);
await page.keyboard.press("Escape");
await settle(1500);
const moved = await differs(still, await look());
check(moved < 0.12, `without the view moving (${Math.round(moved * 100)}% of the picture changed)`);
await shot("4-driveway");
check((await page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:ui")).state.viewMode)) === "orbit", "still in the 3D view");

await page.getByRole("radio", { name: "Just the driveway" }).click();
await settle(2500);
await shot("5-just-the-driveway");
await page.getByRole("radio", { name: "Everything outside" }).click();
await settle(2500);

// from the picture of the whole exterior, the gardens open too
await page.getByRole("button", { name: "House", exact: true }).first().click();
await page.getByRole("radio", { name: "Exterior" }).click();
const outer = page.getByTestId("exterior-canvas").locator("canvas");
await outer.waitFor();
await page.getByRole("group", { name: "Look from" }).getByRole("button", { name: "Back", exact: true }).click();
await settle(2200);
const at = await outer.boundingBox();
let opened = false;
for (let y = 0.95; y > 0.5 && !opened; y -= 0.06)
  for (const x of [0.2, 0.7]) {
    await page.mouse.click(at.x + at.width * x, at.y + at.height * y);
    await page.waitForTimeout(200);
    if ((await active()) === "back") { opened = true; break; }
  }
check(opened, "a tap in the back garden from the Exterior picture opens it in 3D");
await settle(2500);
await shot("6-from-exterior");
await toView(page, "dollhouse");
await toView(page, "orbit");
await settle(2200);
await shot("7-back");
const real = errors.filter((e) => !/synchronously unmount/.test(e));
check(real.length === 0, `no errors on the page${real.length ? `: ${real[0].slice(0, 300)}` : ""}`);
await browser.close();
