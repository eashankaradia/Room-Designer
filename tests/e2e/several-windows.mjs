// Several windows on one wall: each new one lands in the clear, a copy finds room, and they can be spaced evenly.
// Usage: node tests/e2e/several-windows.mjs [baseUrl]   (PHONE=1 for phone size, SHOTS=folder)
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
const page = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
page.setDefaultTimeout(20000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const spans = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].features.map((f) => [f.wall, f.offsetCm, f.widthCm]));
const clear = (list) => [...list].sort((a, b) => a[1] - b[1]).every((s, i, all) => s[0] === all[0][0] && (i === 0 || s[1] >= all[i - 1][1] + all[i - 1][2]));
const shot = async (name) => {
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${shots}/${phone ? "phone-" : ""}${name}.png` });
};

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Kitchen");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
const addWindow = page.getByRole("button", { name: "Add window", exact: true });
for (let i = 0; i < 2; i++) {
  await addWindow.click();
  await page.waitForTimeout(400);
}
check((await spans()).length === 2 && clear(await spans()), "a second window goes beside the first, on the same wall");
await shot("two-added");

const panel = page.getByTestId("windows-on-wall");
if (phone) await page.getByRole("button", { name: "Toggle properties" }).click();
await panel.getByRole("button", { name: "Space them evenly" }).click();
await page.waitForTimeout(300);
check(JSON.stringify((await spans()).map((s) => s[1]).sort((a, b) => a - b)) === "[86.7,293.3]", "they can be spaced evenly");
await panel.getByRole("button", { name: "Add another like this" }).click();
await page.waitForTimeout(300);
check((await spans()).length === 3 && clear(await spans()), "another like it finds room of its own");
check((await spans()).every((s) => s[2] === 120), "and it is the same size");
await panel.scrollIntoViewIfNeeded();
await shot("panel");
console.log(JSON.stringify(await spans()));
if (phone) {
  await page.mouse.click(12, 420); // beside the panel, to put it away
  await page.waitForTimeout(600);
}
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").first().waitFor();
await toView(page, "dollhouse").catch(() => {});
await page.waitForTimeout(4000);
await shot("three-in-3d");
check(errors.length === 0, "no page errors " + errors.join("; "));
await browser.close();
