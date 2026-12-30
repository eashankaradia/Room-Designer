// A built-in bath turned with its back to the room has sides all round; "Shelf at one end" builds one in
// at either end without making the bath any longer, and things go on it. Photographed in 3D and on the plan.
// Usage: node tests/e2e/bath-shelf.mjs [baseUrl]   (PHONE=1 for phone size, ONLY=before for just the first picture)
import { chromium } from "playwright-core";
import { openPieceDetails, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const phone = !!process.env.PHONE;
const name = (n) => `${shots}/bath-${phone ? "phone-" : ""}${n}.png`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: phone ? { width: 390, height: 844 } : { width: 1400, height: 900 }, deviceScaleFactor: 2, hasTouch: phone, isMobile: phone });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const furniture = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture);
const bath = async () => (await furniture()).find((f) => f.id === "bath");
const select = async (id) => {
  await toView(page, "plan");
  await page.locator(`[data-select="furniture:${id}"]`).first().click({ force: true });
  await page.waitForTimeout(400);
};

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Bathroom");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  Object.assign(r, { lengthCm: 220, widthCm: 188, ceilingHeightCm: 228, features: [] });
  const base = { modelKind: "procedural", elevationCm: 0, accentColor: "#cfd2d4" };
  r.furniture = [
    // wall to wall, facing the wall: its back is to the room
    { ...base, id: "bath", name: "Bath", category: "bath", rotationDeg: 90, color: "#f3f1ec", params: { bath: "builtIn", showerScreen: false, fittingSide: "left" }, xCm: 32.5, zCm: 94, widthCm: 188, depthCm: 65, heightCm: 55 },
    { ...base, id: "soap", name: "Soap and toothbrushes on a tray", category: "decoration", rotationDeg: 0, color: "#d9cfc0", accentColor: "#8d9094", params: { decor: "soapSet" }, xCm: 150, zCm: 120, widthCm: 26, depthCm: 12, heightCm: 21 },
  ];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
const picture = async (n) => {
  await toView(page, "dollhouse");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(6000);
  await page.screenshot({ path: name(n) });
};
await picture("1-sides");
if (process.env.ONLY === "before") process.exit(0);

await select("bath");
// on a phone the piece's panel is a drawer, opened from the top bar and closed by tapping beside it
if (phone) await page.getByRole("button", { name: "Toggle properties" }).click();
await openPieceDetails(page);
const shelf = page.getByRole("radiogroup", { name: "Shelf at one end" });
await shelf.getByRole("radio", { name: "Far end" }).click();
await page.waitForTimeout(300);
let b = await bath();
check(b.params.endShelf === "far" && b.widthCm === 188, "a shelf goes in at the far end and the bath stays 188 cm long");
await shelf.scrollIntoViewIfNeeded();
await page.screenshot({ path: name("2-panel") });
await shelf.getByRole("radio", { name: "Tap end" }).click();
await page.waitForTimeout(300);
b = await bath();
check(b.params.endShelf === "taps", "and moves to the tap end");
await shelf.getByRole("radio", { name: "Far end" }).click();
if (phone) await page.mouse.click(8, 500);
await page.waitForTimeout(400);

// the soap goes on it
await select("soap");
await page.getByRole("button", { name: /^Put (it )?on/i }).first().click();
await page.getByRole("menuitem", { name: /Bath/ }).first().click();
await page.waitForTimeout(400);
const soap = (await furniture()).find((f) => f.id === "soap");
check(soap.elevationCm === 55 && soap.zCm > 168 && soap.zCm < 188, `the soap stands on the shelf (${soap.xCm}, ${soap.zCm}, ${soap.elevationCm} up)`);
await page.keyboard.press("Escape");
await page.waitForTimeout(400);
await page.screenshot({ path: name("3-plan") });
await picture("4-shelf");
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
console.log("bath shelf e2e passed");
