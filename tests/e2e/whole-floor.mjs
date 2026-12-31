// Changing a whole floor at once: every room of it is there in the 3D and overhead views, a tap on something in another room
// opens that room without the view moving, and a piece can be dragged from one room into the next.
// Usage: node tests/e2e/whole-floor.mjs [baseUrl]   PHONE=1 for phone size, ORTHO=1 for the flat 3D view, SHOTS=<folder> for the pictures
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
page.setDefaultTimeout(20000);
await kitchenHome(page, base);
await page.evaluate((ortho) => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const k = raw.state.rooms[0];
  const win = (id, wall, offsetCm, widthCm) => ({ type: "window", id, wall, label: id, offsetCm, widthCm, elevationCm: 85, heightCm: 120, paneColumns: 2, paneRows: 1, sillDepthCm: 4, frameColor: "#f4f3ef" });
  const door = (id, wall, offsetCm, swing, sharedId) => ({ type: "door", id, label: "Door", wall, offsetCm, widthCm: 80, heightCm: 200, elevationCm: 0, leaves: 1, hinge: "left", swing, openAngleDeg: 80, color: "#e9e4da", glazing: "none", sharedId });
  const blank = { ...k, shape: undefined, features: [], furniture: [], designs: [], activeDesignId: "", views: [], wallThicknessCm: 12, ceilingHeightCm: 240 };
  const room = (id, name, lengthCm, widthCm, xCm, zCm, level, extra) => ({ ...structuredClone(blank), id, name, lengthCm, widthCm, house: { xCm, zCm, rotationDeg: 0, level }, ...extra });
  const it = (id, category, w, d, h, x, z, color, extra = {}) => ({ modelKind: "procedural", rotationDeg: 0, locked: false, owned: false, elevationCm: 0, id, name: id, category, widthCm: w, depthCm: d, heightCm: h, xCm: x, zCm: z, color, accentColor: "#d8cfc0", params: {}, ...extra });
  raw.state.rooms = [
    room("living", "Living room", 500, 400, 0, 0, 0, { features: [win("Living window", "west", 100, 180), door("d1", "east", 250, "outward", "s1")], furniture: [it("Rug", "rug", 240, 160, 2, 250, 220, "#b9a58a"), it("Sofa", "sofa", 210, 92, 82, 250, 60, "#8a9a86"), it("Coffee table", "coffeeTable", 100, 60, 40, 250, 210, "#8b6a4a")] }),
    // turned a quarter, as rooms on a real plan are
    room("dining", "Dining room", 400, 350, 512, 0, 0, { house: { xCm: 512, zCm: 0, rotationDeg: 90, level: 0 }, features: [win("Dining window", "north", 100, 180), door("d2", "south", 70, "inward", "s1")], furniture: [it("Dining table", "diningTable", 160, 90, 75, 200, 175, "#7a5a3c")] }),
    room("study", "Study", 420, 300, 0, 412, 0, { features: [win("Study window", "south", 120, 150)], furniture: [it("Desk", "desk", 140, 65, 75, 210, 45, "#a98a63"), it("Bookcase", "bookcase", 90, 32, 200, 60, 20, "#a98a63")] }),
    room("hall", "Hall", 430, 300, 432, 412, 0, { furniture: [it("Armchair", "armchair", 80, 80, 85, 220, 170, "#a8654c")] }),
    room("bed", "Bedroom", 500, 400, 0, 0, 1, { furniture: [it("Bed", "bed", 150, 200, 110, 250, 110, "#cfc6b8")] }),
  ];
  raw.state.activeRoomId = "living";
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  const ui = JSON.parse(localStorage.getItem("room-designer:ui"));
  if (ortho) ui.state.projection = "orthographic";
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
const shot = (name) => page.screenshot({ path: `${shots}/whole-floor-${phone ? "phone-" : ""}${process.env.ORTHO === "1" ? "ortho-" : ""}${name}.png` });
// the picture alone: the labels and the hint say which room is open
const look = () => canvas.screenshot({ style: "body * { visibility: hidden !important } canvas { visibility: visible !important }" }).then((b) => b.toString("base64"));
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
await settle(2500);
check(await page.getByRole("radio", { name: "This room" }).isChecked(), "a room is on its own until you ask for the whole floor");
await shot("0-one-room");
await page.getByRole("radio", { name: "Whole floor" }).click();
await settle(4000);
await shot("1-overhead");
check((await page.getByTestId("floor-room-name").filter({ visible: true }).count()) === 3, "the other three rooms of the floor are there, not the bedroom upstairs");

// straight down, where everything is can be worked out from the plan
await toView(page, "top");
await settle(3000);
await shot("2-straight-down");
const box = await canvas.boundingBox();
// the floor on the house plan with its walls (cm), as the view frames it
const b = { x0: -12, x1: 874, z0: -12, z1: 724 };
const scale = Math.min(box.width / (b.x1 - b.x0 + 100), box.height / (b.z1 - b.z0 + 100));
const at = (x, z) => [box.x + box.width / 2 + (x - (b.x0 + b.x1) / 2) * scale, box.y + box.height / 2 + (z - (b.z0 + b.z1) / 2) * scale];
const selected = (name) => page.getByRole("complementary", { name: "Properties" }).getByText(name, { exact: true }).first();

const still = await look();
await page.mouse.click(...at(432 + 220, 412 + 170));
await settle(2500);
check((await active()) === "hall", "tapping the armchair in the hall opens the hall");
await shot("3-hall-armchair");
if (!phone) check(await selected("Armchair").count(), "with the armchair selected");
await page.keyboard.press("Escape");
await settle(1500);
const moved = await differs(still, await look());
check(moved < 0.03, `without the view moving (${Math.round(moved * 100)}% of the picture changed)`);
// the turned room: its table is at its middle
await page.mouse.click(...at(512 + 175, 200));
await settle(2500);
check((await active()) === "dining", "and the dining room, which is turned, opens from the hall");
await page.keyboard.press("Escape");
await settle(1500);
const turned = await differs(still, await look());
check(turned < 0.03, `still without the view moving (${Math.round(turned * 100)}%)`);

const drag = async (from, to) => {
  await page.mouse.move(...from);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(from[0] + ((to[0] - from[0]) * i) / 10, from[1] + ((to[1] - from[1]) * i) / 10);
    await page.waitForTimeout(40);
  }
  await page.mouse.up();
};
// off the middle, clear of the move arrows
const grab = at(250 - 38, 210 + 20);
await page.mouse.click(...grab);
await settle(2000);
check((await active()) === "living", "tapping the coffee table opens the living room");
await drag(grab, [grab[0] + 50 * scale, grab[1] + 20 * scale]);
await settle(800);
const table = (await room("living")).furniture.find((f) => f.id === "Coffee table");
check(table && table.xCm > 270 && table.xCm < 330, "and it moves about in there");
const again = at(table.xCm - 38, table.zCm + 20);
const to = at(120, 412 + 200);
await drag(again, to);
await settle(2500);
await shot("4-moved-to-study");
check(!(await room("living")).furniture.some((f) => f.id === "Coffee table"), "dragged over the wall, it leaves the living room");
const there = (await room("study")).furniture.find((f) => f.id === "Coffee table");
// it snaps to walls and other pieces from so many pixels away, which is further on a phone
const snap = Math.max(30, 26 / scale);
check(there && Math.abs(there.xCm - 158) < snap && Math.abs(there.zCm - 180) < snap, `and is in the study, where it was let go (${there?.xCm}, ${there?.zCm})`);
check((await active()) === "study", "which is now the open room");
await page.keyboard.press("Control+z");
await settle(1000);
check((await room("living")).furniture.some((f) => f.id === "Coffee table") && !(await room("study")).furniture.some((f) => f.id === "Coffee table"), "undo puts it back in one go");

await toView(page, "orbit");
await settle(3500);
await shot("5-3d");
await page.getByRole("radio", { name: "This room" }).click();
await settle(2500);
check((await page.getByTestId("floor-room-name").count()) === 0, "back to the one room");
await shot("6-back-to-one");

// from the house plan
await page.getByRole("button", { name: "House", exact: true }).first().click();
await settle(1000);
await shot("7-house-plan");
await page.getByTestId("edit-floor").click();
await settle(3500);
check((await page.getByTestId("floor-room-name").filter({ visible: true }).count()) === 3, "\"Edit this floor\" on the house plan opens the whole floor");
await shot("8-from-house");
const real = errors.filter((e) => !/synchronously unmount/.test(e));
check(real.length === 0, `no errors on the page${real.length ? `: ${real[0].slice(0, 300)}` : ""}`);
await browser.close();
