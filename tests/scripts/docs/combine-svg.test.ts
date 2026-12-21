import { describe, expect, it } from "vitest";
import { brokenReferences, combinePanels, prefixIds } from "../../../scripts/docs/svg/combine.ts";

const page = (width: number, height: number, name: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}" viewBox="0 0 ${String(width)} ${String(height)}">\n<style>@font-face{font-family:"Inter"}</style>\n<clipPath id="c1"><rect width="10" height="10"/></clipPath>\n<g id="${name}" clip-path="url(#c1)"><use href="#c1"/></g>\n</svg>\n`;

describe("combining exported pages", () => {
  it("prefixes every id and the references that point at it, and leaves foreign references alone", () => {
    const out = prefixIds(`<g id="a" clip-path="url(#a)"/><use href="#a"/><use href="#elsewhere"/>`, "p");
    expect(out).toBe(`<g id="p-a" clip-path="url(#p-a)"/><use href="#p-a"/><use href="#elsewhere"/>`);
  });

  it("places panels side by side in rows, keeps one font and shares no id between panels", () => {
    const { svg, width, height } = combinePanels([
      { id: "phone", label: "Phone", block: 0, row: 0, svg: page(390, 900, "x") },
      { id: "desktop", label: "Desktop", block: 0, row: 0, svg: page(1440, 500, "x") },
      { id: "phone-light", label: "Phone light", block: 1, row: 0, svg: page(390, 900, "x") },
    ]);
    expect(svg.match(/<style>/gu)).toHaveLength(1);
    // Two blocks side by side: the first holds a phone and a desktop, the second a phone.
    expect(width).toBe(80 + 390 + 120 + 1440 + 240 + 390 + 80);
    expect(height).toBe(80 + 64 + 900 + 80);
    const ids = [...svg.matchAll(/\bid="([^"]*)"/gu)].map((match) => match[1]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(brokenReferences(svg)).toEqual([]);
    // Outside the pages the file is transparent, so a PNG of it sits on any background.
    expect(svg).not.toContain('id="board"');
    // A panel is clipped by a group that is not moved, and moved by the group inside it.
    expect(svg).toMatch(
      /<g id="phone" clip-path="url\(#phone-bounds\)">\n<g id="phone-screen" transform="translate\(/u,
    );
  });

  it("moves a popup, whose page is scrolled, back to its panel", () => {
    const popup = page(390, 844, "x").replace('viewBox="0 0 390 844"', 'viewBox="10 2451 390 844"');
    const { svg } = combinePanels([{ id: "phone", label: "Phone", block: 0, row: 0, svg: popup }]);
    expect(svg).toContain('transform="translate(70 -2307)"');
    // Its clip is the panel's rectangle in the file, not in the moved page.
    expect(svg).toContain('<clipPath id="phone-bounds"><rect x="80" y="144" width="390" height="844"/>');
  });

  it("refuses something that is not an exported page", () => {
    expect(() => combinePanels([{ id: "a", label: "A", block: 0, row: 0, svg: "<p/>" }])).toThrow(
      /not an exported page/u,
    );
  });
});
