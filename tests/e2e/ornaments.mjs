// The choices for candles, flowers, stacks of books and planters: each changes the piece, and is still there after a reload.
// Usage: node tests/e2e/ornaments.mjs [baseUrl] [shotsDir]
import { chromium } from "playwright-core";
import { toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3] ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
page.setDefaultTimeout(60000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const piece = (id) => page.evaluate((i) => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture.find((f) => f.id === i), id);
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
  Object.assign(r, { lengthCm: 260, widthCm: 220 });
  r.features = [];
  const b = { modelKind: "procedural", locked: false, owned: false, rotationDeg: 0, elevationCm: 0, category: "decoration", color: "#e8e4dc", accentColor: "#b9a67c" };
  r.furniture = [
    { ...b, id: "candles", name: "Candles", xCm: 50, zCm: 110, widthCm: 26, depthCm: 10, heightCm: 20, params: { decor: "candles" } },
    { ...b, id: "flowers", name: "Flowers", xCm: 100, zCm: 110, widthCm: 30, depthCm: 30, heightCm: 50, params: { decor: "flowers" } },
    { ...b, id: "books", name: "Books", xCm: 150, zCm: 110, widthCm: 30, depthCm: 23, heightCm: 12, params: { decor: "booksStack" } },
    { ...b, id: "fern", name: "Fern", category: "plant", xCm: 210, zCm: 110, widthCm: 60, depthCm: 60, heightCm: 60, color: "#5c8a4a", params: { plantSpecies: "bostonFern", potStyle: "cylinder", potCm: 24 } },
  ];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
await toView(page, "plan");
const select = async (id) => {
  await page.keyboard.press("Escape");
  await page.locator(`[data-select="furniture:${id}"]`).first().click({ force: true });
  await page.getByTestId("piece-toolbar").waitFor();
};
const choose = async (label, option) => {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
  await page.waitForTimeout(300);
};
await select("candles");
await choose("Candles", "Dinner candles in candlesticks");
check((await piece("candles")).params.candleKind === "dinner" && (await piece("candles")).heightCm === 40, "candles change to dinner candles, at their usual height");
await page.getByRole("radiogroup", { name: "How many" }).or(page.getByRole("group", { name: "How many" })).first().getByText("5", { exact: true }).click();
await page.waitForTimeout(300);
check((await piece("candles")).params.candleCount === 5 && Math.abs((await piece("candles")).widthCm - 46.7) < 0.1, "five of them make a longer row");
await choose("Candles", "Lantern");
check((await piece("candles")).params.candleKind === "lantern" && (await piece("candles")).params.candleCount === undefined && (await piece("candles")).heightCm === 38, "a lantern comes at its own size, with no row to count");
await choose("Candles", "Dinner candles in candlesticks");
await select("flowers");
await choose("Flowers", "Tulips");
await choose("Vase", "Ribbed");
const f = await piece("flowers");
check(f.params.flowerKind === "tulips" && f.params.vaseShape === "ribbed" && f.accentColor === "#e8b04a" && f.heightCm === 50, "flowers change kind, colour and vase, and keep their size");
await select("books");
const n = page.getByLabel("Books in the stack");
await n.fill("7");
await n.press("Enter");
await page.waitForTimeout(300);
check((await piece("books")).params.bookCount === 7 && (await piece("books")).heightCm === 21, "more books make a taller stack");
await select("fern");
await choose("Pot", "Planter on legs");
check((await piece("fern")).params.potStyle === "footed", "the fern stands in a planter on legs");
await page.reload();
await page.locator('[data-select="furniture:fern"]').first().waitFor();
check((await piece("candles")).params.candleKind === "dinner" && (await piece("fern")).params.potStyle === "footed", "the choices are still there after a reload");
await toView(page, "dollhouse");
await page.waitForTimeout(6000);
await page.screenshot({ path: `${shots}/ornaments-3d.png` });
check(!errors.length, "no errors on the page " + errors.join("; "));
await browser.close();
