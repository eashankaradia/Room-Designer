// A floor lamp against the east wall slides along it like any other piece.
// Usage: node tests/e2e/lamp-wall.mjs [baseUrl]
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3000";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const lamp = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture.find((f) => f.id === "lamp"));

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
  // a standing lamp against the east wall, turned the default way (0 deg)
  r.furniture = [{ id: "lamp", name: "Floor lamp", category: "lighting", modelKind: "procedural", rotationDeg: 0, accentColor: "#1f1f1f", params: { lamp: "floor", shade: "drum" }, light: { on: true, lumens: 800, kelvin: 2700 }, xCm: 480, zCm: 100, elevationCm: 0, widthCm: 40, depthCm: 40, heightCm: 160, color: "#f1e7d6" }];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
await page.keyboard.press("5");
await page.locator('[data-select="furniture:lamp"]').click();
const bar = page.getByTestId("slide-along-wall");
await bar.waitFor({ timeout: 10000 });
const handle = bar.getByRole("slider", { name: "Slide along the wall" });
check((await handle.getAttribute("aria-valuetext")) === "80 cm on the left, 200 cm on the right", `the lamp gets the slide control on the east wall (${await handle.getAttribute("aria-valuetext")})`);
await bar.getByRole("button", { name: "Slide 1 cm right" }).click();
await page.waitForTimeout(200);
check((await lamp()).zCm === 101 && (await lamp()).xCm === 480, `one tap slides it 1 cm along the wall (${(await lamp()).xCm}, ${(await lamp()).zCm})`);
const box = await handle.boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
await page.mouse.move(box.x + box.width / 2 - 60, box.y + box.height / 2, { steps: 4 });
await page.mouse.up();
await page.waitForTimeout(200);
check((await lamp()).zCm === 91 && (await lamp()).xCm === 480, `dragging the handle 60 px left slides it 10 cm (${(await lamp()).xCm}, ${(await lamp()).zCm})`);
await page.screenshot({ path: process.env.SHOT ?? "/tmp/lamp-wall.png" });
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
console.log("lamp-wall e2e passed");
