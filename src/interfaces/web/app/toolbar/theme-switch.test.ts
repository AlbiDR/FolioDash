import { expect, it } from "vitest";
import { nextChoice, nextInTurn } from "./theme-switch";

it("flips the icon to the other theme, leaving Auto", () => {
  expect(nextChoice("flip", "system", "dark")).toBe("light");
  expect(nextChoice("flip", "light", "light")).toBe("dark");
  expect(nextChoice("flip", "dark", "dark")).toBe("light");
});

it("turns Auto on, and off again keeping the theme on screen", () => {
  expect(nextChoice("auto", "light", "light")).toBe("system");
  expect(nextChoice("auto", "dark", "dark")).toBe("system");
  expect(nextChoice("auto", "system", "dark")).toBe("dark");
  expect(nextChoice("auto", "system", "light")).toBe("light");
});

it("goes through light, dark and Auto in turn on the one button", () => {
  expect(nextInTurn("light")).toBe("dark");
  expect(nextInTurn("dark")).toBe("system");
  expect(nextInTurn("system")).toBe("light");
});
