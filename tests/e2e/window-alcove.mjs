// Windows in an alcove: a window goes back into an alcove from its panel, the sill is as deep as
// asked, a vase added with the window selected stands on it and moves with it, and taking the
// alcove away puts it back in the room. Photographed in 3D (walls, blind, outside) and on the plan.
// Usage: node tests/e2e/window-alcove.mjs [baseUrl]   (PHONE=1 for phone size, SHOTS=folder)
import { chromium } from "playwright-core";
import { addBySearch, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const phone = !!process.env.PHONE;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1400, height: 900 } });
page.setDefaultTimeout(20000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const room = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0]);
const shot = async (name) => {
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${shots}/${phone ? "phone-" : ""}${name}.png` });
};

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Kitchen");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  raw.state.rooms[0].features = [{ id: "win", type: "window", label: "Window", wall: "north", offsetCm: 160, elevationCm: 90, widthCm: 170, heightCm: 115, paneRows: 1, paneColumns: 2, frameColor: "#f6f4ef", sillDepthCm: 4 }];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();

// pick the window on the plan
await toView(page, "plan");
await page.waitForTimeout(800);
const pickWindow = async () => {
  const at = await page.evaluate(() => {
    const svg = [...document.querySelectorAll("svg")].sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
    const p = new DOMPoint(180, -6).matrixTransform(svg.getScreenCTM());
    return { x: p.x, y: p.y };
  });
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(500);
};
await pickWindow();
const panel = page.getByTestId("window-alcove");
// on a phone the panel slides in from the button at the top right
if (phone) await page.getByRole("button", { name: "Toggle properties" }).click();
await panel.waitFor();
await panel.scrollIntoViewIfNeeded();
await panel.getByRole("radio", { name: "In an alcove" }).or(panel.getByRole("button", { name: "In an alcove" })).first().click();
check((await room()).features[0].alcoveCm === 25, "the window goes 25 cm back into an alcove");
await panel.getByLabel(/Pushed back/).fill("35");
await panel.getByLabel(/Pushed back/).press("Enter");
await panel.getByText("Oak", { exact: true }).click();
await page.waitForTimeout(300);
const f = (await room()).features[0];
check(f.alcoveCm === 35 && f.sillFinish === "oak", "it can be pushed further back, with an oak sill");
check((await panel.innerText()).includes("39 cm") && (await panel.innerText()).includes("sticks out 33 cm"), "the panel says how deep the sill is and how far the alcove sticks out");
await panel.scrollIntoViewIfNeeded();
await shot("panel");
if (phone) {
  check(errors.length === 0, `no page errors ${errors.join("; ")}`);
  await browser.close();
  process.exit(0);
}
await addBySearch(page, "Vase");
await page.waitForTimeout(500);
const vase = (await room()).furniture.at(-1);
check(Math.abs(vase.elevationCm - 91.5) < 0.05 && vase.zCm < 0, "a vase added with the window selected stands on its sill");
await shot("plan");

await pickWindow();
await page.getByLabel(/From left corner/).fill("140");
await page.getByLabel(/From left corner/).press("Enter");
await page.waitForTimeout(400);
const after = (await room()).furniture;
check(after.length === 1 && Math.abs(after[0].xCm - (vase.xCm - 20)) < 0.1, "it moves along with the window, and nothing else turns up in the room");
await page.keyboard.press("Escape");
await toView(page, "orbit");
await page.waitForTimeout(1500);
await shot("inside");
await toView(page, "plan");
await page.waitForTimeout(500);
await pickWindow();
await panel.getByText("In the wall", { exact: true }).click();
await page.waitForTimeout(400);
const down = (await room()).furniture.at(-1);
check(down.elevationCm === 0 && down.zCm > 0, "with the alcove gone, the vase stands on the floor in the room");
check(errors.length === 0, `no page errors ${errors.join("; ")}`);
await browser.close();
