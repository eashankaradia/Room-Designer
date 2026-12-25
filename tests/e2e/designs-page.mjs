// Every design together as pictures: opened from the icon by the arrows, one room or all of them.
// Usage: node tests/e2e/designs-page.mjs [baseUrl] [outDir]
import fs from "node:fs";
import { chromium, devices } from "playwright-core";
import { kitchenHome } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "test-results/designs-page";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const errors = [];
const ctx = await browser.newContext({ ...devices["iPhone 13"] });
const page = await ctx.newPage();
page.on("pageerror", (e) => errors.push(e.message));

try {
  await kitchenHome(page, base);
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const k = raw.state.rooms[0];
    const bed = structuredClone(k);
    Object.assign(bed, { id: "bed", name: "Bedroom", features: [], house: { ...k.house, xCm: k.lengthCm + k.wallThicknessCm } });
    const first = k.designs[0];
    const table = { id: "t", name: "Table", category: "diningTable", modelKind: "procedural", xCm: 200, zCm: 180, elevationCm: 0, rotationDeg: 0, widthCm: 160, depthCm: 90, heightCm: 75, color: "#8a5a3c", accentColor: "#2f2a25", params: {} };
    k.designs.push({ ...structuredClone(first), id: "green", name: "Green and calm", isBase: false, floorMaterial: "walnut", furniture: [table], wallFinish: { ...first.wallFinish, color: "#8fa58a" } });
    k.designs.push({ ...structuredClone(first), id: "bold", name: "Bold", isBase: false, floorMaterial: "dark-oak", furniture: [{ ...table, color: "#b5432f" }], wallFinish: { ...first.wallFinish, color: "#33475b" } });
    raw.state.rooms.push(bed);
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
    // furniture hidden in the room view still shows in the pictures
    const ui = JSON.parse(localStorage.getItem("room-designer:ui"));
    ui.state.showFurniture = false;
    localStorage.setItem("room-designer:ui", JSON.stringify(ui));
  });
  await page.reload();
  await page.getByRole("button", { name: "Home page" }).click();
  await page.getByTestId("home-page").getByTestId("see-designs").click();
  const designs = page.getByTestId("designs-page");
  const cards = designs.getByTestId("design-card");
  check((await cards.count()) === 3, "the icon by the arrows opens that room's designs together");
  check((await designs.getByTestId("design-owners").count()) === 0, "no owners to choose without an account");
  const pictures = designs.getByTestId("design-snapshot");
  await pictures.nth(2).waitFor({ timeout: 90000 });
  check(true, "every design gets a picture");
  await page.getByTestId("snapshot-maker").waitFor({ state: "detached" });
  check(true, "and the canvas that drew them is gone");
  const looks = await pictures.evaluateAll((all) =>
    all.map((img) => {
      const c = document.createElement("canvas");
      c.width = c.height = 1;
      const g = c.getContext("2d");
      g.drawImage(img, img.naturalWidth * 0.45, img.naturalHeight * 0.45, img.naturalWidth * 0.1, img.naturalHeight * 0.1, 0, 0, 1, 1);
      return [...g.getImageData(0, 0, 1, 1).data].join();
    }),
  );
  check(new Set(looks).size === 3, `the pictures differ (${looks.join(" / ")})`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/phone.png` });

  await designs.getByRole("radio", { name: "All rooms" }).click();
  check((await cards.count()) === 4, "all rooms shows every design of the home");
  await pictures.nth(3).waitFor({ timeout: 90000 });

  // kept: no drawing again after a reload
  await page.reload();
  await pictures.nth(3).waitFor({ timeout: 8000 });
  check((await page.getByTestId("snapshot-maker").count()) === 0, "after a reload the pictures are there without drawing them again");

  await designs.getByRole("button", { name: "Open Bold of Kitchen" }).click();
  await designs.waitFor({ state: "detached" });
  check(/Bold/.test(await page.getByRole("button", { name: "Switch design" }).textContent()), "tapping a picture opens that design");
  check(errors.length === 0, `no page errors ${errors.join("; ")}`);
} catch (e) {
  await page.screenshot({ path: `${out}/failed.png` });
  throw e;
} finally {
  await browser.close();
}
