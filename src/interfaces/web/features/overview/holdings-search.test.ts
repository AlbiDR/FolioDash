import { expect, it } from "vitest";
import { searchColumns } from "./holdings-search";

it("has a search once rows and columns add up to six, and never before the third row", () => {
  // One column from five funds, two from seven, three from seven, four from nine.
  expect([1, 4, 5, 6, 7, 8, 9, 12].map(searchColumns)).toEqual([0, 0, 1, 1, 3, 3, 4, 4]);
});
