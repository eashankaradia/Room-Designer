// Fake retailer pages for the browser test (real shops aren't reachable from CI).
import http from "node:http";
import fs from "node:fs";

const dir = new URL(".", import.meta.url);
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
const html = (head, body = "") => `<!doctype html><html><head>${head}</head><body>${body}</body></html>`;
const port = Number(process.argv[2] ?? 3200);
const base = `http://127.0.0.1:${port}`;

const pages = {
  "/sofa": [200, html(
    `<title>Elmstead 3 Seater Sofa | Test Shop</title>` +
      ld({
        "@context": "https://schema.org",
        "@type": "Product",
        name: "Elmstead 3 Seater Sofa, Sage Velvet",
        brand: { "@type": "Brand", name: "Elmstead" },
        image: [`${base}/sofa.png`],
        description: "Deep-seated velvet sofa. Dimensions: H85 x W215 x D98cm. Seat height 46cm.",
        color: "Sage",
        material: "Velvet",
        offers: { "@type": "Offer", price: "899.00", priceCurrency: "GBP" },
      }),
  )],
  "/rug": [200, html(
    `<meta property="og:type" content="product"><meta property="og:title" content="Berber Wool Rug"><meta property="og:image" content="${base}/rug.png"><meta property="product:price:amount" content="249"><meta property="product:price:currency" content="GBP"><meta property="og:site_name" content="Rug Shop">`,
    `<h1>Berber Wool Rug</h1><ul><li>Size: 160 x 230cm</li><li>Pile height: 1.5cm</li></ul>`,
  )],
  "/pin": [200, html(
    `<meta property="og:title" content="Sage green living room with oak shelving | Pinterest"><meta property="og:image" content="${base}/rug.png"><meta name="pinterestapp:pinner" content="Test Pinner">`,
  )],
  "/no-picture": [200, html(`<title>A post without a picture</title>`)],
  "/blocked": [403, html(`<title>Just a moment...</title>`, `<div id="challenge-platform">Checking your browser before accessing.</div>`)],
  "/chair-3d": [200, html(
    ld({ "@type": "Product", name: "Lund Lounge Chair", image: `${base}/sofa.png`, offers: { price: 450, priceCurrency: "GBP" }, additionalProperty: [{ name: "Width", value: "80 cm" }, { name: "Depth", value: "85 cm" }, { name: "Height", value: "78 cm" }] }) +
      ld({ "@type": "3DModel", encoding: [{ contentUrl: `${base}/chair.glb` }] }),
  )],
};
const files = { "/sofa.png": "image/png", "/rug.png": "image/png", "/chair.glb": "model/gltf-binary" };

http
  .createServer((req, res) => {
    const path = new URL(req.url, base).pathname;
    if (pages[path]) {
      res.writeHead(pages[path][0], { "Content-Type": "text/html; charset=utf-8" });
      return res.end(pages[path][1]);
    }
    if (files[path]) {
      res.writeHead(200, { "Content-Type": files[path] });
      return res.end(fs.readFileSync(new URL(`.${path}`, dir)));
    }
    res.writeHead(404).end("not found");
  })
  .listen(port, "127.0.0.1", () => console.log(`fixtures on ${base}`));
