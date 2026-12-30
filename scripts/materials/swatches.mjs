// Draws the picture of every finish shown in the material picker, as one sheet: public/materials/swatches.webp.
// Needs the app running. Run it after adding a finish or changing how one looks.
// Usage: node scripts/materials/swatches.mjs [baseUrl]
import { existsSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3000";
const exe = [process.env.CHROME_PATH, "/opt/pw-browsers/chromium", "/usr/bin/google-chrome"].find((p) => p && existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 2048, height: 1800 } });
page.on("pageerror", (e) => console.error(String(e)));
await page.goto(`${base}/piece-pictures/materials`);
await page.waitForSelector("canvas");
// the pictures of grain and weave are fetched, then turned into relief
await page.waitForLoadState("networkidle");
await page.waitForTimeout(6000);
const url = await page.evaluate(() => {
  const from = document.querySelector("canvas");
  const to = document.createElement("canvas");
  to.width = from.width / 2;
  to.height = from.height / 2;
  const g = to.getContext("2d");
  g.fillStyle = "#f4f1eb";
  g.fillRect(0, 0, to.width, to.height);
  g.imageSmoothingQuality = "high";
  g.drawImage(from, 0, 0, to.width, to.height);
  return to.toDataURL("image/webp", 0.86);
});
writeFileSync(new URL("../../public/materials/swatches.webp", import.meta.url), Buffer.from(url.split(",")[1], "base64"));
await browser.close();
