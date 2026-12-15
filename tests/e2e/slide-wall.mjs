// Sliding a piece along its wall a centimetre at a time from the piece toolbar.
// Usage: node tests/e2e/slide-wall.mjs [baseUrl]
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
const sb = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture.find((f) => f.id === "sb"));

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
  r.furniture = [{ id: "sb", name: "Sideboard", category: "sideboard", modelKind: "procedural", rotationDeg: 0, accentColor: "#2b2826", params: {}, xCm: 200, zCm: 22.5, elevationCm: 0, widthCm: 160, depthCm: 45, heightCm: 80, color: "#6b4a2f" }];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
await page.keyboard.press("5");
await page.locator('[data-select="furniture:sb"]').click();
const bar = page.getByTestId("slide-along-wall");
await bar.waitFor();
const handle = bar.getByRole("slider", { name: "Slide along the wall" });
check((await handle.getAttribute("aria-valuetext")) === "120 cm on the left, 220 cm on the right", `gaps shown on the toolbar (${await handle.getAttribute("aria-valuetext")})`);

await bar.getByRole("button", { name: "Slide 1 cm right" }).click();
await page.waitForTimeout(200);
check((await sb()).xCm === 201, `one tap moves it 1 cm (${(await sb()).xCm})`);
await bar.getByRole("button", { name: "Slide 1 cm left" }).click();
await bar.getByRole("button", { name: "Slide 1 cm left" }).click();
await page.waitForTimeout(200);
check((await sb()).xCm === 199, `two taps left move it 2 cm (${(await sb()).xCm})`);

// drag the handle 30 px right: 5 cm
const box = await handle.boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
await page.mouse.move(box.x + box.width / 2 + 15, box.y + box.height / 2, { steps: 3 });
await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2, { steps: 3 });
const mid = (await sb()).xCm;
check(mid === 199, "nothing is saved mid-drag");
check((await handle.getAttribute("aria-valuetext")).startsWith("124 cm on the left"), `the gaps update while dragging (${await handle.getAttribute("aria-valuetext")})`);
await page.mouse.up();
await page.waitForTimeout(200);
check((await sb()).xCm === 204, `dragging the handle 30 px moves it 5 cm (${(await sb()).xCm})`);
check((await sb()).zCm === 22.5, "it stays against the wall");

// undo takes the whole drag back in one step
await page.keyboard.press("Control+z");
await page.waitForTimeout(200);
check((await sb()).xCm === 199, `one undo takes the drag back (${(await sb()).xCm})`);

// locked pieces don't slide
await page.getByRole("button", { name: "Lock in position" }).first().click();
await page.waitForTimeout(200);
check((await page.getByTestId("slide-along-wall").count()) === 0, "a locked piece has no slide control");
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
console.log("slide-wall e2e passed");
