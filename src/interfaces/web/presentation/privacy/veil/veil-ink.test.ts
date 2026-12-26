import { describe, expect, it } from "vitest";
import { type EuroCents, formatEuro } from "../../../../../core/values/money";
import {
  amountParts,
  blanked,
  digitFrames,
  type InkStyle,
  isLarge,
  labelParts,
  lineInk,
  pressFrames,
} from "./veil-ink";

const style: InkStyle = { key: "test", size: 32, pitch: 38, spacing: 0, digit: 62, point: 28, comma: 29 };
const lengths = (dashes: unknown): number[] => String(dashes).split(" ").map(Number.parseFloat);

describe("an amount's parts", () => {
  it.each([
    ["1.234,56€", "", "1.234,56"],
    ["+0,05€", "+", "0,05"],
    ["−12,00€", "−", "12,00"],
  ])("reads %s", (text, sign, digits) => {
    expect(amountParts(text)).toEqual({ sign, digits, unit: "€" });
  });
  it.each(["-", "31,33%", "••••€", "no value"])("leaves %s to simply change", (text) => {
    expect(amountParts(text)).toBeNull();
  });
  it("reads what the app writes", () => {
    expect(amountParts(formatEuro(-123456 as EuroCents))).toEqual({ sign: "−", digits: "1.234,56", unit: "€" });
  });
  it("keeps the shape of a hidden figure and nothing of its value", () => {
    expect(blanked("1.234,56")).toBe("0.000,00");
  });
});

describe("the line of an amount", () => {
  it("parts into four dots whose places depend on the style only", () => {
    const [short, long] = ["9,99", "1.234.567,89"].map((digits) => lineInk(style, digits).line);
    const last = short?.at(-1);
    expect(last).toEqual(long?.at(-1));
    expect(last?.offset).toBe(1);
    const dashes = lengths(last?.["strokeDasharray"]);
    expect(dashes.filter((_, index) => index % 2 === 0)).toEqual([0, 0, 0, 0]);
    expect(dashes.filter((_, index) => index % 2 === 1).slice(0, 3)).toEqual([38, 38, 38]);
  });
  it("shows nothing of a figure's length once it has parted", () => {
    const after = (digits: string) => lineInk(style, digits).line.filter(({ offset }) => Number(offset) >= 0.72);
    expect(after("9,99")).toEqual(after("1.234.567,89"));
  });
  it("is no longer than its room", () => {
    const [first] = lineInk(style, "1.234.567,89", 0).line.filter(({ offset }) => offset === 0.62);
    expect(
      lengths(first?.["strokeDasharray"])
        .slice(0, 7)
        .reduce((sum, part) => sum + part, 0),
    ).toBeLessThan(4 * 38);
  });
  it("takes over from a small text pressed as one piece", () => {
    expect(isLarge(style)).toBe(true);
    expect(isLarge({ ...style, size: 16 })).toBe(false);
    expect(pressFrames(14.6).map(({ offset, transform }) => [offset, transform])).toEqual([
      [0, "scale(1, 1.0000)"],
      [0.62, "scale(1, 0.2000)"],
      [0.62, "scale(1, 0.0000)"],
      [1, "scale(1, 0.0000)"],
    ]);
  });
  it("is what every digit has been pressed into when it takes over", () => {
    const frames = digitFrames(style, "8", 12, 0);
    expect(frames[0]?.["transform"]).toBe("translateY(0.0000em) scale(1.0000, 1.0000)");
    expect(frames.at(-1)?.["transform"]).toBe("translateY(0em) scale(1, 0)");
    expect(frames.every(({ offset }, index) => (offset ?? 0) >= (frames[index - 1]?.offset ?? 0))).toBe(true);
  });
});

describe("a chart's axis label", () => {
  it("goes into the line whole, with its sign and its suffix", () => {
    for (const label of ["0", "+2,4k", "\u221212,5k", "1,2M", "16,5"])
      expect(labelParts(label)).toEqual({ sign: "", digits: label, unit: "" });
    expect(blanked("+2,4k")).toBe("+0,0k");
  });
  it("is left alone when it is no figure", () => {
    for (const label of ["", "Jan 24", "\u2022\u2022\u2022\u2022"]) expect(labelParts(label)).toBeNull();
  });
});
