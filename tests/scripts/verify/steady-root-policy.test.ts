import { expect, it } from "vitest";
import { steadyRootProblems } from "../../../scripts/verify/code/widths/steady-root-policy.ts";

const inFile = (text: string): string[] => steadyRootProblems([{ path: "a.css", text }]);

it("refuses a value of the root that follows the window's width", () => {
  expect(inFile(":root { --inset: clamp(1rem, 2.4vw, 2rem); }")).toEqual([
    "steady-root a.css --inset: clamp(1rem, 2.4vw, 2rem)",
  ]);
  expect(inFile(':root[data-theme="dark"] { --inset: 5dvw }')).toHaveLength(1);
  expect(inFile("@media (min-width: 64rem) { :root { --gap: 1rem; --inset: 2vmin; } }")).toHaveLength(1);
});

it("allows it on a phone, in one part, as a height, and in a comment", () => {
  expect(inFile("@media (max-width: 47.5rem) { :root { --text: clamp(2rem, 10vw, 3rem); } }")).toEqual([]);
  expect(inFile(".nav { --inset: min(1rem, 5vw); }")).toEqual([]);
  expect(inFile(":root { --tall: 100vh; /* --inset: 2vw; */ --inset: 1rem; }")).toEqual([]);
});
