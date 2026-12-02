import { expect, it } from "vitest";
import { inspectionDate } from "./inspection-date";

it("separates export details while preserving checkpoint and ordinary observation labels", () => {
  expect(
    inspectionDate(
      1,
      () => "Nov 26, exported 1 December 2026",
      () => "exported 1 December 2026",
    ),
  ).toEqual({
    text: "Nov 26",
    detail: "exported 1 December 2026",
  });
  expect(
    inspectionDate(
      1,
      () => "Nov 26, exported 1 December 2026; checkpoint also recorded",
      () => "exported 1 December 2026",
    ),
  ).toEqual({
    text: "Nov 26; checkpoint also recorded",
    detail: "exported 1 December 2026",
  });
  expect(
    inspectionDate(
      1,
      () => "Checkpoint of 25 June 2026",
      () => "Checkpoint: 25 June 2026",
    ),
  ).toEqual({
    text: "Checkpoint of 25 June 2026",
    detail: null,
  });
  expect(inspectionDate(undefined, () => "unused")).toEqual({ text: "", detail: null });
});
