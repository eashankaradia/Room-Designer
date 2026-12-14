import { describe, expect, it } from "vitest";
import { readLinkPreview, sourceOf } from "../src/lib/inspiration/preview";

describe("inspiration links", () => {
  it("knows Pinterest and Instagram links, including short links", () => {
    expect(sourceOf("https://pin.it/3abcDEF")).toBe("pinterest");
    expect(sourceOf("https://uk.pinterest.com/pin/123/")).toBe("pinterest");
    expect(sourceOf("https://www.instagram.com/p/C0abc/")).toBe("instagram");
    expect(sourceOf("https://example.com/room")).toBe("web");
  });

  it("reads a Pinterest pin's picture and title", () => {
    const html = `<html><head><title>Pin on Living room | Pinterest</title>
      <meta property="og:title" content="Warm minimalist living room with boucl&eacute; sofa | Pinterest">
      <meta property="og:image" content="https://i.pinimg.com/736x/aa/bb/cc.jpg">
      <meta name="pinterestapp:pinner" content="Studio Oak"></head></html>`;
    const p = readLinkPreview(html, "https://uk.pinterest.com/pin/123/", "https://pin.it/xyz");
    expect(p.source).toBe("pinterest");
    expect(p.imageUrl).toBe("https://i.pinimg.com/736x/aa/bb/cc.jpg");
    expect(p.title).toBe("Warm minimalist living room with boucl&eacute; sofa");
    expect(p.author).toBe("Studio Oak");
    expect(p.url).toBe("https://pin.it/xyz");
    expect(p.note).toBeUndefined();
  });

  it("reads an Instagram post, and explains when the picture is hidden", () => {
    const html = `<meta property="og:title" content="Jane Doe on Instagram: &quot;Evening light in the snug&quot;">
      <meta property="og:image" content="https://scontent.cdninstagram.com/v/abc.jpg?x=1&amp;y=2">`;
    const p = readLinkPreview(html, "https://www.instagram.com/p/C0abc/");
    expect(p.imageUrl).toBe("https://scontent.cdninstagram.com/v/abc.jpg?x=1&y=2");
    expect(p.author).toBe("Jane Doe");
    expect(p.title).toBe("Evening light in the snug");
    const wall = readLinkPreview("<title>Login • Instagram</title>", "https://www.instagram.com/accounts/login/?next=/p/C0abc/", "https://www.instagram.com/p/C0abc/");
    expect(wall.imageUrl).toBeUndefined();
    expect(wall.note).toMatch(/screenshot/);
    expect(wall.url).toBe("https://www.instagram.com/p/C0abc/");
  });
});
