// A design's shopping list: prices and shop links, ticking things off (and taking a tick back),
// adding a missing price, and showing a piece in the room. Desktop and phone.
// Usage: node tests/e2e/shopping-list.mjs [baseUrl] [outDir] [desktop|phone]
import { chromium } from "playwright-core";
import fs from "node:fs";
import { openPanel } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "test-results/shopping-list";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const errors = [];
const check = (cond, msg) => {
  if (!cond) throw new Error("FAILED: " + msg);
  console.log("ok -", msg);
};

/** Living room: an owned sofa in the starter, and a design with priced, unpriced and generic pieces. */
function seed() {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const s = raw.state;
  const r = s.rooms[0];
  const t = new Date().toISOString();
  const prod = (id, name, retailer, category, size, price) => ({
    id, name, retailer, url: `https://shop.example/${id}`, images: [], imageKeys: [], category, colours: [], materials: [], notes: "", color: "#9aa38a", accentColor: "#6b4a33",
    widthCm: size[0], depthCm: size[1], heightCm: size[2], params: {}, model: { kind: "procedural" }, usePhotoTexture: false, source: { kind: "manual" }, createdAt: t, updatedAt: t,
    ...(price ? { price: { amount: price, currency: "GBP" } } : {}),
  });
  s.products = [
    prod("rug1", "Wool rug", "John Lewis", "rug", [230, 160, 2], 249),
    prod("chair1", "Oak dining chair", "IKEA", "diningChair", [45, 50, 80], 45.5),
    prod("lamp1", "Brass side table", "Habitat", "sideTable", [40, 40, 50], 0),
  ];
  const piece = (id, name, category, x, z, size, productId) => ({
    id, name, category, modelKind: "procedural", productId, xCm: x, zCm: z, elevationCm: 0, rotationDeg: 0, widthCm: size[0], depthCm: size[1], heightCm: size[2], color: "#9aa38a", accentColor: "#6b4a33", params: {},
  });
  const sofa = { ...piece("sofa", "Our sofa", "sofa", 200, 60, [210, 95, 85]), owned: true };
  r.designs[0].furniture = [sofa];
  r.furniture = [
    sofa,
    piece("rug", "Wool rug", "rug", 200, 200, [230, 160, 2], "rug1"),
    piece("c1", "Oak dining chair", "diningChair", 60, 250, [45, 50, 80], "chair1"),
    piece("c2", "Oak dining chair", "diningChair", 120, 250, [45, 50, 80], "chair1"),
    piece("t1", "Brass side table", "sideTable", 330, 60, [40, 40, 50], "lamp1"),
    piece("tv", "TV unit", "tvUnit", 200, 290, [180, 40, 50]),
  ];
  r.designs.push({ ...structuredClone(r.designs[0]), id: "ideas", name: "Cosy ideas", isBase: false, furniture: structuredClone(r.furniture) });
  r.activeDesignId = "ideas";
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
}

async function run(name, viewport, phone) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone });
  const page = await ctx.newPage();
  page.on("console", (m) => m.type() === "error" && errors.push(`[${name}] ${m.text()}`));
  page.on("pageerror", (e) => errors.push(`[${name}] ${e}`));
  const shot = (n) => page.screenshot({ path: `${out}/${name}-${n}.png` });
  const state = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state);
  const starter = async () => (await state()).rooms[0].designs.find((d) => d.isBase).furniture.map((f) => f.id);
  const list = page.getByTestId("shopping-list");
  const total = page.getByTestId("shopping-total");

  await page.goto(base);
  await page.getByLabel("Room name").fill("Living room");
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Skip to furniture" }).click();
  await page.locator("canvas").waitFor();
  await page.waitForTimeout(500);
  await page.evaluate(seed);
  await page.reload();
  await page.getByRole("button", { name: /^Continue with/ }).or(page.locator("canvas")).first().waitFor();
  const cont = page.getByRole("button", { name: /^Continue with/ });
  if (await cont.isVisible()) await cont.click();

  await page.getByRole("button", { name: "Switch room" }).click();
  await page.getByRole("menuitem", { name: "Shopping list" }).click();
  await list.waitFor();
  check((await list.getByTestId("shopping-line").count()) === 4, `${name}: four things to buy, the owned sofa left out`);
  check(/2 × Oak dining chair/.test(await list.innerText()) && /£91/.test(await list.innerText()), `${name}: two chairs counted and priced together`);
  check(/£340/.test(await total.innerText()) && /2 pieces have no price yet/.test(await total.innerText()), `${name}: total of what's priced, and says two aren't`);
  const link = list.getByRole("link", { name: "Open Wool rug at John Lewis" });
  check((await link.getAttribute("href")) === "https://shop.example/rug1" && (await link.getAttribute("target")) === "_blank", `${name}: links to the shop`);
  const box = await page.getByRole("dialog").boundingBox();
  const overflow = await list.evaluate((el) => el.scrollWidth - el.clientWidth);
  check(box.x >= 0 && box.x + box.width <= viewport.width && overflow <= 0, `${name}: fits the screen`);
  await shot("1-list");

  await list.getByRole("button", { name: "Add price" }).click();
  await page.getByLabel("Price", { exact: true }).fill("60");
  await page.getByRole("button", { name: /^Save/ }).first().click();
  await page.getByText("£400").waitFor();
  check(/1 piece has no price yet/.test(await total.innerText()), `${name}: a price added from the list joins the total`);

  await list.getByLabel("Bought Oak dining chair").click();
  check(/£309/.test(await total.innerText()), `${name}: bought chairs leave the total`);
  check(JSON.stringify(await starter()) === '["sofa","c1","c2"]', `${name}: and join the starter room`);
  await shot("2-bought");
  await page.getByTestId("shopping-bought").getByLabel("Bought Oak dining chair").click();
  check(/£400/.test(await total.innerText()) && JSON.stringify(await starter()) === '["sofa"]', `${name}: unticking puts everything back`);

  await list.getByRole("button", { name: "Show TV unit in the room" }).click();
  await list.waitFor({ state: "detached" });
  await page.waitForTimeout(1500);
  await shot("3-shown");
  check(await page.getByRole("button", { name: "Rotate 90°" }).or(page.getByText("TV unit")).first().isVisible(), `${name}: shows the piece in the room`);

  await openPanel(page, "designs");
  await page.waitForTimeout(300);
  check((await page.getByTestId("open-shopping-list").count()) === 1, `${name}: the design has a shopping list button, the starter has nothing to buy`);
  await shot("4-designs");
  await page.getByTestId("open-shopping-list").click();
  await list.waitFor();
  await ctx.close();
}

// one or both: add "desktop" or "phone" as the last argument to run just that size
const only = process.argv[4];
if (only !== "phone") await run("desktop", { width: 1280, height: 800 }, false);
if (only !== "desktop") await run("phone", { width: 390, height: 844 }, true);
await browser.close();
if (errors.length) {
  console.log(errors.join("\n"));
  process.exit(1);
}
console.log("shopping list: all good");
