// Home items: with the sideboard selected, Add > Choose a home item > Record player
// puts it straight on top; Put on moves books onto it too. Run at phone size.
// Usage: node tests/e2e/home-items.mjs [baseUrl]
import { chromium } from "playwright-core";
import { toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const furniture = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture);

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
  r.furniture = [
    { id: "sb", name: "Sideboard", category: "sideboard", modelKind: "procedural", rotationDeg: 0, color: "#6b4a33", accentColor: "#2d2a27", params: { fronts: "doors", sections: 3, legs: "tapered" }, xCm: 250, zCm: 160, elevationCm: 0, widthCm: 160, depthCm: 45, heightCm: 80 },
  ];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
await page.keyboard.press("5");
await page.locator('[data-select="furniture:sb"]').click();
await page.getByRole("button", { name: "Add furniture or a product" }).click();
await page.getByTestId("add-home-items").click();
const menu = page.getByRole("menu").last();
await menu.getByText("Record player", { exact: true }).waitFor();
for (const name of ["Bookshelf speaker", "Vase of flowers", "Folded throw", "Storage basket"]) check(await menu.getByText(name, { exact: true }).count() === 1, `${name} is in the home items list`);
const sub = await menu.boundingBox();
check(sub.x >= 0 && sub.x + sub.width <= 390, `the home items list fits on a phone screen (${Math.round(sub.x)}..${Math.round(sub.x + sub.width)})`);
await page.screenshot({ path: "/tmp/home-items-menu.png" });
await menu.getByText("Record player", { exact: true }).click();
await page.waitForTimeout(300);
let f = await furniture();
const rp = f.find((o) => o.params.decor === "recordPlayer");
check(rp && rp.elevationCm === 80 && Math.abs(rp.xCm - 250) < 80 && Math.abs(rp.zCm - 160) < 12, `the record player lands on top of the selected sideboard (${rp?.xCm}, ${rp?.zCm}, ${rp?.elevationCm})`);

// books added with nothing selected stand on the floor, then Put on moves them onto the sideboard
await page.keyboard.press("Escape");
await page.evaluate(() => document.activeElement?.blur());
await page.locator('[data-select="furniture:sb"]').waitFor();
await page.getByRole("button", { name: "Add furniture or a product" }).click();
await page.getByLabel("Search products and furniture").fill("books");
await page.getByRole("menuitem", { name: /Books with bookends/ }).click();
await page.waitForTimeout(300);
f = await furniture();
let books = f.find((o) => o.params.decor === "booksRow");
check(books && books.elevationCm === 0, "books added with the record player selected stay on the floor (a record player has no top)");
await page.getByRole("button", { name: "Put it on another piece" }).click();
await page.getByRole("menuitem", { name: /Sideboard/ }).click();
await page.waitForTimeout(300);
f = await furniture();
books = f.find((o) => o.params.decor === "booksRow");
check(books.elevationCm === 80, "Put on moves the books onto the sideboard beside the record player");

await toView(page, "orbit");
await page.keyboard.press("Escape");
// zoom in on the sideboard in the middle of the room
const c = await page.locator("canvas").first().boundingBox();
await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
for (let i = 0; i < 12; i++) {
  await page.mouse.wheel(0, -250);
  await page.waitForTimeout(80);
}
await page.waitForTimeout(4000);
await page.screenshot({ path: process.env.SHOT ?? "/tmp/home-items-3d.png" });
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
console.log("home-items e2e passed");
