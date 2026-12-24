import { describe, expect, it } from "vitest";
import { CLEAR, contrast, lowestContrast, over, type Color } from "../../../scripts/audit/contrast/painted-colors.ts";

const BLACK: Color = [0, 0, 0, 1];
const WHITE: Color = [255, 255, 255, 1];
const GRAY: Color = [119, 119, 119, 1];
const plain = (...colors: Color[]) => ({ colors, groups: [] });

describe("the contrast of painted colors", () => {
  it("agrees with the WCAG figures", () => {
    expect(contrast(BLACK, WHITE)).toBeCloseTo(21, 5);
    expect(contrast(GRAY, WHITE)).toBeCloseTo(4.48, 2);
    expect(contrast(WHITE, GRAY)).toBe(contrast(GRAY, WHITE));
  });

  it("paints a half clear color over a solid one, and nothing over nothing", () => {
    expect(over([0, 0, 0, 0.5], WHITE)).toStrictEqual([127.5, 127.5, 127.5, 1]);
    expect(over(CLEAR, CLEAR)).toStrictEqual(CLEAR);
  });
});

describe("the worst color behind a word", () => {
  it("takes the worse end of a gradient, not the better one or their middle", () => {
    const measured = lowestContrast(plain(WHITE), [plain(BLACK, GRAY)]);
    expect(measured.behind).toStrictEqual(GRAY);
    expect(measured.ratio).toBeCloseTo(4.48, 2);
  });

  it("follows a clear gradient down to what lies under it", () => {
    const sheen = plain([255, 255, 255, 0.5], [255, 255, 255, 0]);
    expect(lowestContrast(plain(WHITE), [plain(BLACK), sheen]).behind).toStrictEqual([128, 128, 128, 1]);
  });

  it("forgets what a solid surface covers, unless the surface may not reach the word", () => {
    expect(lowestContrast(plain(WHITE), [plain(WHITE), plain(BLACK)]).ratio).toBeCloseTo(21, 5);
    expect(lowestContrast(plain(WHITE), [plain(WHITE), plain(BLACK, CLEAR)]).ratio).toBe(1);
  });

  it("fades a word together with the surface it shares a faded element with", () => {
    const groups = [{ of: "card", opacity: 0.5 }];
    const measured = lowestContrast({ colors: [BLACK], groups }, [plain(WHITE), { colors: [WHITE], groups }]);
    expect(measured.behind).toStrictEqual(WHITE);
    expect(measured.word).toStrictEqual([128, 128, 128, 1]);
  });

  it("lays a tint above the word over both", () => {
    const measured = lowestContrast(plain(BLACK), [plain(WHITE)], [plain([255, 0, 0, 0.5])]);
    expect(measured.word).toStrictEqual([128, 0, 0, 1]);
    expect(measured.behind).toStrictEqual([255, 128, 128, 1]);
  });

  it("refuses to answer without a color", () => {
    expect(() => lowestContrast(plain(), [plain(WHITE)])).toThrow(/needs a color/u);
  });
});
