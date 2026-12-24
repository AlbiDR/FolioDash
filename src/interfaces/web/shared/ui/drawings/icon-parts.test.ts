import { describe, expect, it } from "vitest";
import { DRAWINGS } from "./icon-drawings";
import { iconParts, type IconDrawing, type Part } from "./icon-parts";

const drawings = Object.entries(DRAWINGS).flatMap(([name, sizes]) =>
  Object.entries(sizes as Readonly<Record<string, Readonly<Record<string, Part>>>>).map(([size, parts]) => ({
    icon: { name, size: Number(size) } as IconDrawing,
    parts,
  })),
);

describe("the parts of an icon", () => {
  it("draws every icon at every size it has, solid and in lines", () => {
    for (const { icon } of drawings)
      for (const solid of [true, false])
        expect(iconParts(icon, solid), `${icon.name} ${String(icon.size)}`).not.toHaveLength(0);
  });

  it("leaves out only the parts of the other drawing, and keeps the order", () => {
    for (const { icon, parts } of drawings) {
      const names = Object.keys(parts);
      expect(iconParts(icon, true).map(([name]) => name)).toEqual(names.filter((name) => parts[name]?.only !== "rest"));
      expect(iconParts(icon, false).map(([name]) => name)).toEqual(
        names.filter((name) => parts[name]?.only !== "current"),
      );
    }
  });

  it("has icons whose solid drawing differs from their line drawing", () => {
    expect(drawings.some(({ parts }) => Object.values(parts).some((part) => part.only === "current"))).toBe(true);
  });
});
