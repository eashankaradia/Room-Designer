// Plants pushed up to the walls fold their leaves back instead of going through.
// Usage: node tests/e2e/plant-walls.mjs [baseUrl]   (SHOTS=dir keeps the pictures, PHONE=1 for phone size)
import { chromium } from "playwright-core";
import { toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const phone = !!process.env.PHONE;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: Number(process.env.SCALE ?? 1) });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Lounge");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  r.features = [];
  const plant = (id, plantSpecies, plantSize, potStyle, potCm, xCm, zCm, widthCm, heightCm, color, accentColor, more = {}) => ({ id, name: id, category: "plant", modelKind: "procedural", rotationDeg: 0, xCm, zCm, elevationCm: 0, widthCm, depthCm: widthCm, heightCm, color, accentColor, params: { shape: "round", plantSpecies, plantSize, potStyle, potCm, ...more } });
  // pots against the north wall, the first one in the corner
  r.furniture = [
    plant("Monstera", "monstera", "tall", "basket", 27, 16, 16, 110, 150, "#2f5a2a", "#c2a06c"),
    plant("Fig", "fiddleLeafFig", "medium", "basket", 24, 125, 14, 60, 120, "#466a30", "#c2a06c"),
    plant("Fern", "bostonFern", "medium", "cylinder", 21, 205, 12, 70, 60, "#4f7f3a", "#efece6"),
    plant("Palm", "kentiaPalm", "tall", "cylinder", 27, 300, 15, 110, 170, "#3f6a35", "#3a3836"),
    plant("Lily", "peaceLily", "medium", "basket", 17, 390, 10, 55, 65, "#2c4f29", "#c2a06c"),
    plant("Snake", "snakePlant", "tall", "cylinder", 24, 450, 13, 42, 110, "#4a6a38", "#a8a49c"),
  ];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
await page.waitForTimeout(15000);
await page.screenshot({ path: `${shots}/plants-overhead.png` });
check(!(await page.getByText("extends into a wall").count()), "no warning while only leaves reach the wall");
// the far wall face on, from inside the room
await toView(page, "walk").catch(() => {});
await page.waitForTimeout(12000);
await page.screenshot({ path: `${shots}/plants-inside.png` });
await page.keyboard.press("5");
await page.locator('[data-select="furniture:Monstera"]').waitFor();
await page.waitForTimeout(500);
await page.screenshot({ path: `${shots}/plants-plan.png` });
check((await page.locator('[data-select^="furniture:"] > g[clip-path]').count()) === 6, "on the plan their leaves stop at the wall");
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
console.log("plant-walls e2e passed");
