// Walk-in showers: a ready-made design is picked, then the glass, tiles, seat and shower are changed one
// by one; what can't go together isn't offered; it all survives a reload, on a computer and at phone size.
// Usage: node tests/e2e/walk-in-shower.mjs [baseUrl]   (PHONE=1 for phone size)
import { chromium } from "playwright-core";
import { toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const phone = !!process.env.PHONE;
const tag = phone ? "phone" : "computer";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: phone ? { width: 390, height: 844 } : { width: 1400, height: 900 }, deviceScaleFactor: 2, hasTouch: phone, isMobile: phone });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture.find((f) => f.id === "sh"));

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Bathroom");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();
await page.waitForTimeout(500);
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  r.furniture = [{ id: "sh", name: "Walk-in shower", category: "shower", modelKind: "procedural", elevationCm: 0, rotationDeg: 0, color: "#e4e1da", accentColor: "#cfd2d4", params: { shower: "walkIn", fittingSide: "left" }, xCm: 70, zCm: 45, widthCm: 140, depthCm: 90, heightCm: 200 }];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
await page.keyboard.press("5");
await page.locator('[data-select="furniture:sh"]').click();
const panel = page.getByTestId("walk-in-section");
// on a phone the piece's panel is a drawer, opened from the top bar
if (phone) await page.getByRole("button", { name: "Toggle properties" }).click();
await panel.waitFor();
check((await panel.getByRole("button", { name: "Simple glass" }).getAttribute("aria-pressed")) === "true", "an old shower shows as Simple glass");

const choose = async (label, option) => {
  await panel.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
  await page.waitForTimeout(150);
};
const tap = async (label, option) => {
  await panel.getByRole("radiogroup", { name: label }).getByRole("radio", { name: option, exact: true }).click();
  await page.waitForTimeout(150);
};
await panel.getByRole("button", { name: "Marble and brass" }).click();
await page.waitForTimeout(200);
let s = await saved();
check(s.params.walkIn.set === "hidden" && s.finish.accent === "brass" && s.params.parts.lining.finish === "marble", "Marble and brass changes the shower, metalwork and walls together");
check(s.widthCm === 140 && s.params.fittingSide === "left", "and leaves its size and side alone");

await choose("Kind of glass", "Fluted");
await choose("Frame", "Framed all round");
await choose("Tiles", "Metro, 20 × 7.5 cm");
await choose("Seat", "Built-in bench");
await tap("Shower head", "Square");
await tap("Head size, cm", "40");
await panel.getByLabel("Length of the front glass").fill("90");
await panel.getByLabel("Length of the front glass").press("Enter");
await page.waitForTimeout(200);
s = await saved();
check(["fluted", "full", "metro", "bench", "square", 40, 90].every((v, i) => s.params.walkIn[["glass", "frame", "tiles", "seat", "head", "headCm", "panelCm"][i]] === v), "glass, frame, tiles, seat, head and glass length are all saved");
check((await panel.getByRole("button", { name: "Marble and brass" }).getAttribute("aria-pressed")) === "false", "and it is no longer the ready-made design");
await page.getByTestId("parts").getByText("Grout", { exact: true }).waitFor({ state: "attached" });
check((await page.getByTestId("parts").getByText("Seat", { exact: true }).count()) === 1, "the grout and the seat can have their own colours");
await panel.scrollIntoViewIfNeeded();
await page.screenshot({ path: `${shots}/walk-in-panel-${tag}.png` });

await choose("Where the glass is", "Front and end glass");
check((await panel.getByRole("radiogroup", { name: "On the" }).count()) === 0, "with glass at the end, the shower can only go on the back wall");
await choose("Where the glass is", "No glass, open wet room");
check((await panel.getByRole("combobox", { name: "Kind of glass" }).count()) === 0, "a wet room asks nothing about glass");
await choose("Where the glass is", "One panel in front");
const wide = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
check(wide, "nothing runs off the side of the screen");

await page.screenshot({ path: `${shots}/walk-in-plan-${tag}.png` });
await page.reload();
await page.locator('[data-select="furniture:sh"]').waitFor();
check((await saved()).params.walkIn.glass === "fluted", "it is all there after a reload");
await toView(page, "dollhouse");
await page.waitForTimeout(8000);
await page.screenshot({ path: `${shots}/walk-in-3d-${tag}.png` });
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
console.log("walk-in shower e2e passed");
