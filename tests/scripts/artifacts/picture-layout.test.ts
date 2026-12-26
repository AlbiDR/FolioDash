import { describe, expect, it } from "vitest";
import { layoutOf, type Layout } from "../../../scripts/artifacts/pages.ts";

/** A repeatable stream of numbers from 0 to 1, so a failing picture can be found again by its number. */
function randomFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** The predictor as the PNG standard words it, written apart from the code under test. */
function predict(filter: number, left: number, up: number, upLeft: number): number {
  if (filter === 1) return left;
  if (filter === 2) return up;
  if (filter === 3) return Math.floor((left + up) / 2);
  if (filter !== 4) return 0;
  const estimate = left + up - upLeft;
  return [left, up, upLeft].reduce((best, value) =>
    Math.abs(estimate - value) < Math.abs(estimate - best) ? value : best,
  );
}

/** Writes RGBA pixels as PNG rows, each row with the filter given for it. */
function encode(pixels: Uint8Array, width: number, height: number, filters: readonly number[]): Buffer {
  const stride = width * 4;
  const at = (row: number, index: number): number =>
    row < 0 || index < 0 ? 0 : (pixels[row * stride + index] ?? Number.NaN);
  const rows = Buffer.alloc(height * (stride + 1));
  for (let row = 0; row < height; row++) {
    const filter = filters[row] ?? 0;
    rows[row * (stride + 1)] = filter;
    for (let index = 0; index < stride; index++)
      rows[row * (stride + 1) + 1 + index] =
        (at(row, index) - predict(filter, at(row, index - 4), at(row - 1, index), at(row - 1, index - 4))) & 255;
  }
  return rows;
}

/** The same measures, counted straight from the pixels that were encoded. */
function measured(pixels: Uint8Array, width: number, height: number): Layout {
  const band = Math.max(1, Math.floor(width * 0.12));
  const all = Array.from({ length: width * height }, (_, index) => ({
    x: index % width,
    y: Math.floor(index / width),
    alpha: pixels[index * 4 + 3] ?? Number.NaN,
  }));
  const solid = all.filter(({ alpha }) => alpha >= 128);
  const xs = solid.map(({ x }) => x);
  const ys = solid.map(({ y }) => y);
  return {
    clear: all.filter(({ alpha }) => alpha === 0).length / all.length,
    margin:
      solid.length === 0
        ? { left: 1, top: 1, right: 1, bottom: 1 }
        : {
            left: Math.min(...xs) / width,
            top: Math.min(...ys) / height,
            right: (width - 1 - Math.max(...xs)) / width,
            bottom: (height - 1 - Math.max(...ys)) / height,
          },
    bands: {
      left: xs.filter((x) => x < band).length / (band * height),
      right: xs.filter((x) => x >= band && x >= width - band).length / (band * height),
    },
  };
}

describe("the layout of a picture", () => {
  it("is what the pixels say, whichever of the five PNG filters each row uses", () => {
    const used = new Set<number>();
    for (let picture = 0; picture < 300; picture++) {
      const random = randomFrom(picture);
      const width = 1 + Math.floor(random() * 24);
      const height = 1 + Math.floor(random() * 12);
      // Clear, solid and in-between alpha are all common, as in a real picture, and the colors are noise.
      const pixels = Uint8Array.from({ length: width * height * 4 }, (_, index) => {
        const kind = index % 4 === 3 ? random() : 1;
        return kind < 0.4 ? 0 : kind < 0.7 ? 255 : Math.floor(random() * 256);
      });
      const filters = Array.from({ length: height }, () => Math.floor(random() * 5));
      for (const filter of filters) used.add(filter);
      expect(layoutOf(encode(pixels, width, height, filters), width, height), `picture ${String(picture)}`).toEqual(
        measured(pixels, width, height),
      );
    }
    expect([...used].sort()).toEqual([0, 1, 2, 3, 4]);
  });
});
