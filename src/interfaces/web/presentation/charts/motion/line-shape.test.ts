import { describe, expect, it } from "vitest";
import { drawGlide, heightAt, moveShape, planGlide, readShape } from "./line-shape";

const view = [0, 100] as const;
const fine = readShape(["M0,0L25,30L50,10L75,40L100,20"]);
const coarse = readShape(["M0,0L50,10L100,20"]);

describe("readShape", () => {
  it("reads straight pieces and curves, and gives a vertical step no width", () => {
    expect(readShape(["M0,0L10,5L10,9C13,9 17,3 20,3"])).toHaveLength(2);
    expect(readShape(["M0,0C1,2 2,4 3,6"])[0]).toEqual({ start: 0, end: 3, y: [0, 2, 4, 6] });
    expect(readShape([""])).toEqual([]);
  });

  it("places a shape where another drawing shows it", () => {
    const moved = moveShape(readShape(["M0,0L10,10"]), { scaleX: 2, translateX: 5, scaleY: 3, translateY: 1 });
    expect(moved[0]).toMatchObject({ start: 5, end: 25 });
    expect(moved[0]?.y[3]).toBeCloseTo(31, 9);
  });
});

describe("planGlide", () => {
  it("draws the old line at the start and the new one at the end, at the points of both", () => {
    const glide = planGlide(coarse, fine, view, view);
    if (glide === null) throw new Error("no glide");
    for (const [share, heights] of [
      [0, [0, 5, 10, 15, 20]],
      [0.5, [0, 17.5, 10, 27.5, 20]],
      [1, [0, 30, 10, 40, 20]],
    ] as const)
      expect([0, 25, 50, 75, 100].map((x) => Number(heightAt(glide, x, share).toFixed(6)))).toEqual(heights);
    const back = readShape([drawGlide(glide, view, 1, 50).line]);
    expect(back.map((piece) => [piece.start, piece.y[0], piece.y[3]])).toEqual(
      fine.map((piece) => [piece.start, piece.y[0], piece.y[3]]),
    );
  });

  it("keeps the shape of the part only one drawing has, joined to the other where that one ends", () => {
    const month = readShape(["M80,30L90,50L100,20"]);
    const glide = planGlide(month, coarse, [80, 100], view);
    if (glide === null) throw new Error("no glide");
    expect(heightAt(glide, 80, 0)).toBeCloseTo(30, 6);
    expect(heightAt(glide, 79.99, 0)).toBeCloseTo(30, 1);
    expect(heightAt(glide, 50, 1)).toBeCloseTo(10, 6);
  });

  it("opens a break from nothing and glides one that both have", () => {
    const broken = readShape(["M0,0L40,0", "M60,0L100,0"]);
    const wider = readShape(["M0,0L30,0", "M70,0L100,0"]);
    const spans = (from: typeof broken, to: typeof broken, share: number) => {
      const glide = planGlide(from, to, view, view);
      return glide === null
        ? []
        : readShape([drawGlide(glide, view, share, 9).line]).map((piece) => [piece.start, piece.end]);
    };
    expect(spans(readShape(["M0,0L100,0"]), broken, 0)).toEqual([[0, 100]]);
    expect(spans(readShape(["M0,0L100,0"]), broken, 0.5)).toEqual([
      [0, 45],
      [55, 100],
    ]);
    expect(spans(broken, wider, 0.5)).toEqual([
      [0, 35],
      [65, 100],
    ]);
  });

  it("starts a line that is bought later where each drawing has it, without a jump", () => {
    const glide = planGlide(readShape(["M20,5L100,5"]), readShape(["M40,5L100,5"]), view, view);
    if (glide === null) throw new Error("no glide");
    expect(readShape([drawGlide(glide, view, 0.5, 9).line])[0]?.start).toBeCloseTo(30, 6);
  });

  it("draws only what the view shows and closes the fill at its foot", () => {
    const glide = planGlide(coarse, fine, view, view);
    if (glide === null) throw new Error("no glide");
    const { line, area } = drawGlide(glide, [60, 90], 1, 50);
    const pieces = readShape([line]);
    expect([pieces[0]?.start, pieces.at(-1)?.end]).toEqual([60, 90]);
    expect(area.startsWith(line)).toBe(true);
    expect(area.endsWith("L90.0000,50.0000L60.0000,50.0000Z")).toBe(true);
  });

  it("has nothing to glide when one drawing has no line", () => {
    expect(planGlide([], fine, view, view)).toBeNull();
  });
});
