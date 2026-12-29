// Frames: a design, an exact thickness and depth for a mirror, then a picture and a standing photo frame.
// Usage: node tests/e2e/frames.mjs [baseUrl]   (PHONE=1 for phone size, SHOTS=dir for the pictures)
import { chromium } from "playwright-core";
import { openPanel } from "./helpers.mjs";
import { photoRoom } from "./fixtures/photo-room.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const phone = !!process.env.PHONE;
const tag = phone ? "phone" : "computer";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 860 } });
page.setDefaultTimeout(15000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const pause = (ms) => page.waitForTimeout(ms);

await page.goto(base);
await page.getByLabel("Room name").fill("Hall");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await pause(400);
// a mirror, a picture and a photo frame as they were saved before frames had designs
const saved = JSON.parse(await page.evaluate(() => localStorage.getItem("room-designer:v1")));
const room = photoRoom(saved.state.rooms[0]);
const like = room.furniture.find((f) => f.id === "art");
const on = (id, category, xCm, elevationCm, [widthCm, depthCm, heightCm], color, params) => ({ ...like, id, name: id, category, xCm, zCm: depthCm / 2, elevationCm, rotationDeg: 0, widthCm, depthCm, heightCm, color, accentColor: "#f7f5f0", params });
room.furniture = [
  on("mirror", "mirror", 130, 95, [70, 3, 110], "#b8934f", { shape: "rect" }),
  on("picture", "wallArt", 235, 110, [72, 3, 92], "#5d3d29", { artDesign: "sunsetSea", artFrame: "thin", artMount: true }),
  { ...on("photo", "decoration", 330, 100, [30, 10, 38], "#c9a77c", { decor: "photoFrame" }), zCm: 20 },
];
const at = (x, y, z) => [(x - 260) / 100, y / 100, (z - 210) / 100];
room.views = [{ id: "wall", name: "Wall", mode: "orbit", projection: "perspective", position: at(280, 150, 290), target: at(228, 142, 0), createdAt: "2026-12-29T00:00:00.000Z" }];
saved.state.rooms[0] = { ...room, name: "Hall" };
await page.evaluate((v) => localStorage.setItem("room-designer:v1", v), JSON.stringify(saved));
await page.reload();
await page.locator('[data-testid="viewport-canvas"] canvas').first().waitFor();
await pause(2500);

const get = (id) => page.evaluate((id) => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture.find((f) => f.id === id), id);
const picture = async (name) => {
  await pause(2500);
  await page.screenshot({ path: `${shots}/frames-${tag}-${name}.png` });
};
// on a phone the panel is a drawer, opened from the top bar and closed by tapping beside it
const select = async (id) => {
  if (phone) await page.getByRole("button", { name: "Toggle properties" }).click();
  else await openPanel(page, "rooms");
  await pause(400);
  await page.getByRole("button", { name: new RegExp(`^${id}\\b`) }).first().click();
  await page.getByTestId("frame-section").waitFor();
};
const leave = async () => {
  if (phone) await page.mouse.click(8, 500);
  await pause(400);
  await page.keyboard.press("Escape");
};
const section = page.getByTestId("frame-section");
const design = (name) => section.getByRole("radiogroup", { name: "Frame design" }).getByRole("radio", { name, exact: true }).click();
const type = async (label, cm) => {
  const box = section.getByRole("textbox", { name: label, exact: true });
  await box.fill(String(cm));
  await box.press("Enter");
  await pause(200);
};

try {
  await openPanel(page, "settings");
  await page.getByRole("button", { name: "Saved views" }).click();
  await page.getByRole("menuitem", { name: /^Wall/ }).first().click();
  if (phone) await page.mouse.click(380, 500);
  await picture("before");

  await select("mirror");
  await design("Ornate");
  let f = await get("mirror");
  check(f.params.frameDesign === "ornate" && f.depthCm === 6, "a mirror gets the frame picked for it, as deep as that design is");
  await type("Exact thickness", 11);
  await type("Depth", 5);
  f = await get("mirror");
  check(f.params.frameCm === 11 && f.depthCm === 5, "as thick and as deep as typed");
  check(f.widthCm === 70 && f.heightCm === 110, "without changing the size of the mirror");
  await section.getByRole("switch", { name: "Bevelled glass" }).click();
  check((await get("mirror")).params.bevelledGlass === true, "with bevelled glass");
  await picture("panel");
  await section.getByRole("radiogroup", { name: "Frame thickness" }).getByRole("radio", { name: "Slim" }).click();
  f = await get("mirror");
  check(f.params.frameWidth === "slim" && f.params.frameCm === undefined, "a ready-made thickness takes over from a typed one");
  await type("Exact thickness", 11);

  await leave();
  await select("picture");
  await design("Gallery");
  await type("Mount width", 6);
  f = await get("picture");
  check(f.params.frameDesign === "gallery" && f.params.mountCm === 6, "a picture gets a frame and a mount of a chosen width");
  await design("Floating");
  f = await get("picture");
  check(f.params.artFrame === "canvas" && f.params.frameDesign === "floating", "or becomes a canvas floating in its frame");
  await design("Gallery");

  await leave();
  await select("photo");
  await design("Beaded");
  await section.getByRole("button", { name: "Misty mountains" }).click();
  f = await get("photo");
  check(f.params.frameDesign === "beaded" && f.params.artDesign === "mistyHills", "a standing photo frame has the same choices, and a picture of its own");
  await leave();
  await picture("after");
  check(errors.length === 0, `no errors ${errors.join("; ")}`);
} catch (e) {
  await page.screenshot({ path: `${shots}/frames-${tag}-failed.png` });
  throw e;
} finally {
  await browser.close();
}
