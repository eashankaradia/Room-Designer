import { describe, expect, it } from "vitest";
import { extractFromHtml, looksBlocked } from "../src/lib/products/extract";
import { assertPublicUrl, isPrivateAddress } from "../src/lib/products/safeFetch";
import { guessCategory, retailerFromUrl } from "../src/lib/products/retailers";

const page = (head: string, body = "") => `<!doctype html><html><head>${head}</head><body>${body}</body></html>`;
const ld = (o: unknown) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;

describe("extractFromHtml", () => {
  it("reads a schema.org Product with offers, images and dimensions in the description", () => {
    const html = page(
      ld({
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "BreadcrumbList", itemListElement: [{ name: "Home" }, { name: "Furniture" }, { name: "TV Stands" }] },
          {
            "@type": "Product",
            name: "John Lewis Calia TV Unit, Walnut",
            brand: { "@type": "Brand", name: "John Lewis" },
            image: ["/img/a.jpg", "https://cdn.example.com/b.jpg"],
            description: "A mid-century unit. Dimensions: H55 x W200 x D40cm. Seat height: n/a.",
            color: "Walnut",
            material: "Walnut veneer",
            offers: { "@type": "Offer", price: "699.00", priceCurrency: "GBP" },
          },
        ],
      }),
    );
    const r = extractFromHtml(html, "https://www.johnlewis.com/calia-tv-unit/p123");
    expect(r.status).toBe("ok");
    expect(r.retailer).toBe("John Lewis");
    expect(r.name).toBe("John Lewis Calia TV Unit, Walnut");
    expect(r.price).toEqual({ amount: 699, currency: "GBP" });
    expect(r.images).toEqual(["https://www.johnlewis.com/img/a.jpg", "https://cdn.example.com/b.jpg"]);
    expect(r.dimensions).toMatchObject({ widthCm: 200, depthCm: 40, heightCm: 55 });
    expect(r.category).toBe("tvUnit");
    expect(r.colours).toEqual(["Walnut"]);
    expect(r.materials).toEqual(["Walnut veneer"]);
    expect(r.sources.price).toBe("structured data");
  });

  it("reads QuantitativeValue dimensions and ProductGroup variant colours", () => {
    const html = page(
      ld({
        "@type": "ProductGroup",
        name: "Oslo 3 Seater Sofa",
        width: { "@type": "QuantitativeValue", value: 2100, unitCode: "MMT" },
        depth: { value: 95, unitCode: "CMT" },
        height: { value: 85, unitText: "cm" },
        hasVariant: [
          { "@type": "Product", color: "Grey", offers: { price: 899, priceCurrency: "GBP" } },
          { "@type": "Product", color: "Green", offers: { price: 899, priceCurrency: "GBP" } },
        ],
      }),
    );
    const r = extractFromHtml(html, "https://www.dfs.co.uk/oslo");
    expect(r.dimensions).toMatchObject({ widthCm: 210, depthCm: 95, heightCm: 85 });
    expect(r.colours).toEqual(["Grey", "Green"]);
    expect(r.price?.amount).toBe(899);
    expect(r.category).toBe("sofa");
    expect(r.sources.dimensions).toBe("structured data");
  });

  it("falls back to Open Graph and a specification table", () => {
    const html = page(
      `<meta property="og:type" content="product"><meta property="og:title" content="Kivik armchair"><meta property="og:image" content="https://img.example.com/kivik.jpg"><meta property="product:price:amount" content="350"><meta property="product:price:currency" content="GBP"><meta property="og:site_name" content="Some Shop">`,
      `<table><tr><th>Width</th><td>90 cm</td></tr><tr><th>Depth</th><td>95 cm</td></tr><tr><th>Height</th><td>83 cm</td></tr><tr><th>Seat height</th><td>45 cm</td></tr><tr><th>Package width</th><td>120 cm</td></tr></table>`,
    );
    const r = extractFromHtml(html, "https://shop.example.com/kivik");
    expect(r.retailer).toBe("Some Shop");
    expect(r.name).toBe("Kivik armchair");
    expect(r.price).toEqual({ amount: 350, currency: "GBP" });
    expect(r.dimensions).toMatchObject({ widthCm: 90, depthCm: 95, heightCm: 83, seatHeightCm: 45 });
    expect(r.sources.dimensions).toBe("page text");
    expect(r.status).toBe("ok");
  });

  it("reads microdata", () => {
    const html = page(
      "",
      `<div itemscope itemtype="https://schema.org/Product"><h1 itemprop="name">Round Mirror</h1><img itemprop="image" src="/m.jpg"><span itemprop="price" content="45.00">£45</span><meta itemprop="priceCurrency" content="GBP"><ul><li>Diameter: 60cm</li><li>Depth: 3cm</li></ul></div>`,
    );
    const r = extractFromHtml(html, "https://www.dunelm.com/product/round-mirror");
    expect(r.name).toBe("Round Mirror");
    expect(r.price).toEqual({ amount: 45, currency: "GBP" });
    expect(r.images).toEqual(["https://www.dunelm.com/m.jpg"]);
    // a round wall mirror: the diameter is its width and height; the explicit depth is kept
    expect(r.dimensions).toMatchObject({ widthCm: 60, depthCm: 3, heightCm: 60 });
    expect(r.category).toBe("mirror");
    expect(r.status).toBe("ok");
  });

  it("reports partial results and says what is missing", () => {
    const r = extractFromHtml(page(`<meta property="og:type" content="product"><meta property="og:title" content="Oak sideboard">`, "<p>Width 160cm</p>"), "https://shop.example.com/sb");
    expect(r.status).toBe("partial");
    expect(r.missing).toEqual(expect.arrayContaining(["price", "images"]));
    expect(r.notes.join(" ")).toMatch(/Only some dimensions/);
  });

  it("recognises bot protection pages", () => {
    const html = page("<title>Just a moment...</title>", `<div id="challenge-platform">Checking your browser</div>`);
    expect(looksBlocked(html, 403)).toBe(true);
    const r = extractFromHtml(html, "https://www.wayfair.co.uk/x", { httpStatus: 403 });
    expect(r.status).toBe("blocked");
    expect(r.name).toBeUndefined();
  });

  it("reports JavaScript-only pages as not readable", () => {
    const scripts = Array.from({ length: 12 }, (_, i) => `<script src="/app${i}.js"></script>`).join("");
    const r = extractFromHtml(page(`<title>Shop</title>${scripts}`, `<div id="root"></div>`), "https://spa.example.com/p/1");
    expect(r.status).toBe("notProduct");
    expect(r.notes.join(" ")).toMatch(/JavaScript/);
  });

  it("reads IKEA style structured width plus a length row", () => {
    const html = page(
      ld({ "@type": "Product", name: "LACK Coffee table - black-brown 118x78 cm", width: "78 cm", depth: "118 cm", height: "45 cm", offers: { price: 40, priceCurrency: "GBP" }, image: "https://www.ikea.com/a.jpg" }),
      "<dl><dt>Length</dt><dd>118 cm</dd><dt>Width</dt><dd>78 cm</dd><dt>Height</dt><dd>45 cm</dd></dl>",
    );
    expect(extractFromHtml(html, "https://www.ikea.com/gb/en/p/lack").dimensions).toMatchObject({ widthCm: 118, depthCm: 78, heightCm: 45 });
  });

  it("finds a linked GLB model", () => {
    const html = page(ld({ "@type": "Product", name: "Chair", subjectOf: { "@type": "3DModel" } }) + ld({ "@type": "3DModel", encoding: [{ contentUrl: "https://cdn.example.com/chair.glb" }] }));
    expect(extractFromHtml(html, "https://x.example.com/chair").modelUrl).toBe("https://cdn.example.com/chair.glb");
  });
});

describe("retailers and categories", () => {
  it("names retailers", () => {
    expect(retailerFromUrl("https://www.ikea.com/gb/en/p/kivik")).toBe("IKEA");
    expect(retailerFromUrl("https://www.amazon.co.uk/dp/B0")).toBe("Amazon");
    expect(retailerFromUrl("https://www.furniturevillage.co.uk/x")).toBe("Furniture Village");
  });
  it("guesses categories from names", () => {
    expect(guessCategory("Habitat Rowan Oak Coffee Table")).toBe("coffeeTable");
    expect(guessCategory("Hand-tufted wool rug, 160 x 230cm")).toBe("rug");
    expect(guessCategory("Linen corner sofa with chaise")).toBe("sofa");
    expect(guessCategory("Velvet accent chair")).toBe("armchair");
  });
});

describe("isPrivateAddress", () => {
  it("allows public addresses and blocks private ones", () => {
    expect(isPrivateAddress("8.8.8.8", 4)).toBe(false);
    expect(isPrivateAddress("151.101.1.1", 4)).toBe(false);
    expect(isPrivateAddress("2a04:4e42::1", 6)).toBe(false);
    expect(isPrivateAddress("192.168.1.10", 4)).toBe(true);
    expect(isPrivateAddress("::ffff:10.0.0.1", 6)).toBe(true);
    expect(isPrivateAddress("::ffff:8.8.8.8", 6)).toBe(false);
    expect(isPrivateAddress("fd00::1", 6)).toBe(true);
  });
});

describe("assertPublicUrl", () => {
  it("refuses private and odd addresses", async () => {
    await expect(assertPublicUrl("http://127.0.0.1/admin")).rejects.toThrow(/public internet/);
    await expect(assertPublicUrl("http://10.1.2.3/")).rejects.toThrow(/public internet/);
    await expect(assertPublicUrl("http://[::1]/")).rejects.toThrow(/public internet/);
    await expect(assertPublicUrl("http://localhost:3000/")).rejects.toThrow();
    await expect(assertPublicUrl("file:///etc/passwd")).rejects.toThrow(/http/);
    await expect(assertPublicUrl("http://169.254.169.254/latest/meta-data")).rejects.toThrow(/public internet/);
  });
});
