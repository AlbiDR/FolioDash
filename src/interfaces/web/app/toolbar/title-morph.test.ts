import { afterEach, expect, it, vi } from "vitest";
import { morphParts, morphTitle } from "./title-morph";

it("keeps the letters both titles share at the start and the end, and morphs only the middle", () => {
  expect(morphParts("Import a whole history", "Import a statement")).toEqual({
    start: "Import a ",
    from: "whole history",
    to: "statement",
    end: "",
  });
  expect(morphParts("Checkpoints", "Points")).toEqual({ start: "", from: "Checkp", to: "P", end: "oints" });
});

it("morphs the whole title when nothing is shared, and never counts a letter twice", () => {
  expect(morphParts("Portfolio", "Activity")).toEqual({ start: "", from: "Portfolio", to: "Activity", end: "" });
  expect(morphParts("aa", "aaa")).toEqual({ start: "aa", from: "", to: "a", end: "" });
});

interface FakeElement {
  className: string;
  textContent: string;
  readonly children: unknown[];
  readonly attributes: Record<string, string>;
  readonly style: { width?: string };
  readonly classes: Set<string>;
}

function fakeDocument(widths: Record<string, number>) {
  const created: FakeElement[] = [];
  vi.stubGlobal("document", {
    createElement: () => {
      const element: FakeElement & Record<string, unknown> = {
        className: "",
        textContent: "",
        children: [],
        attributes: {},
        style: {},
        classes: new Set(),
      };
      element["setAttribute"] = (name: string, value: string) => {
        element.attributes[name] = value;
      };
      element["append"] = (...parts: unknown[]) => {
        element.children.push(...parts);
      };
      element["classList"] = {
        add: (name: string) => element.classes.add(name),
        toggle: (name: string, on: boolean) => (on ? element.classes.add(name) : element.classes.delete(name)),
      };
      element["getBoundingClientRect"] = () => ({ width: widths[element.className] ?? 0 });
      created.push(element);
      return element;
    },
    documentElement: {},
  });
  vi.stubGlobal("getComputedStyle", () => ({
    getPropertyValue: (name: string) => (name === "--time-notice" ? "300ms" : "0ms"),
  }));
  vi.stubGlobal("window", { setTimeout, clearTimeout });
  return created;
}

function fakeHeading(text: string) {
  const heading = {
    textContent: text,
    parts: [] as unknown[],
    replaceChildren: (...parts: unknown[]) => {
      heading.parts = parts;
    },
    contains: (part: unknown) => heading.parts.includes(part),
  };
  return heading;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("cross-blurs only the differing part, easing its width from the old words to the new, then puts plain text back", () => {
  vi.useFakeTimers();
  const created = fakeDocument({ "title-swap-old": 81, "title-swap-new": 147 });
  const heading = fakeHeading("Import a whole history");
  const settled = vi.fn();
  morphTitle(heading as unknown as HTMLElement, "Import a whole history", "Import a statement", settled);
  const [swap, old, fresh] = created;
  expect(heading.parts).toEqual(["Import a ", swap, ""]);
  expect(old?.textContent).toBe("whole history");
  expect(old?.attributes["aria-hidden"]).toBe("true");
  expect(fresh?.textContent).toBe("statement");
  expect(swap?.classes.has("is-morphing")).toBe(true);
  expect(swap?.style.width).toBe("147px");
  vi.advanceTimersByTime(339);
  expect(heading.textContent).toBe("Import a whole history");
  expect(settled).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(heading.textContent).toBe("Import a statement");
  expect(settled).toHaveBeenCalledTimes(1);
});

it("puts the plain new text back at once when stopped early, and leaves a heading it no longer holds alone", () => {
  vi.useFakeTimers();
  fakeDocument({});
  const heading = fakeHeading("Portfolio");
  const settled = vi.fn();
  const { stop } = morphTitle(heading as unknown as HTMLElement, "Portfolio", "Activity", settled);
  stop();
  expect(heading.textContent).toBe("Activity");
  expect(settled).toHaveBeenCalledTimes(1);
  const other = fakeHeading("Portfolio");
  const untouched = vi.fn();
  const { stop: later } = morphTitle(other as unknown as HTMLElement, "Portfolio", "Activity", untouched);
  other.parts = [];
  other.textContent = "Expenses";
  later();
  expect(other.textContent).toBe("Expenses");
  expect(untouched).not.toHaveBeenCalled();
});

it("turns round to the words it came from, over the whole time again, and on once more", () => {
  vi.useFakeTimers();
  const created = fakeDocument({ "title-swap-old": 81, "title-swap-new": 147 });
  const heading = fakeHeading("Portfolio");
  const settled = vi.fn();
  const { turn } = morphTitle(heading as unknown as HTMLElement, "Portfolio", "Activity", settled);
  const [swap] = created;
  vi.advanceTimersByTime(150);
  turn();
  expect(swap?.classes.has("is-morphing")).toBe(false);
  expect(swap?.style.width).toBe("81px");
  turn();
  expect(swap?.classes.has("is-morphing")).toBe(true);
  turn();
  vi.advanceTimersByTime(339);
  expect(settled).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(heading.textContent).toBe("Portfolio");
  expect(settled).toHaveBeenCalledTimes(1);
});

it("crosses two whole titles at the widths they have at rest when one of them takes two lines", () => {
  const created = fakeDocument({});
  const heading = fakeHeading("Portfolio");
  const settled = vi.fn();
  morphTitle(heading as unknown as HTMLElement, "Import a whole history", "Import", settled, {
    old: 80,
    fresh: 120,
  }).stop();
  expect(created.map((part) => part.textContent).slice(1)).toEqual(["Import a whole history", "Import"]);
  expect(created.map((part) => part.style.width)).toEqual(["", "80px", "120px"]);
});
