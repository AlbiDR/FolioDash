import { afterEach, expect, it, vi } from "vitest";
import { morphParts, morphTitle, viewTransitionsSettled } from "./title-morph";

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

function fakeDocument(widths: Record<string, number>, animations: unknown[] = []) {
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
      element["classList"] = { add: (name: string) => element.classes.add(name) };
      element["getBoundingClientRect"] = () => ({ width: widths[element.className] ?? 0 });
      created.push(element);
      return element;
    },
    documentElement: {},
    getAnimations: () => animations,
  });
  vi.stubGlobal("getComputedStyle", () => ({
    getPropertyValue: (name: string) => (name === "--time-state" ? "180ms" : "220ms"),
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
  vi.advanceTimersByTime(259);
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
  const stop = morphTitle(heading as unknown as HTMLElement, "Portfolio", "Activity", settled);
  stop();
  expect(heading.textContent).toBe("Activity");
  expect(settled).toHaveBeenCalledTimes(1);
  const other = fakeHeading("Portfolio");
  const untouched = vi.fn();
  const later = morphTitle(other as unknown as HTMLElement, "Portfolio", "Activity", untouched);
  other.parts = [];
  other.textContent = "Expenses";
  later();
  expect(other.textContent).toBe("Expenses");
  expect(untouched).not.toHaveBeenCalled();
});

it("waits for every view transition being drawn, and for nothing else", async () => {
  let finish = (): void => undefined;
  const drawn = {
    effect: { pseudoElement: "::view-transition-old(root)" },
    finished: new Promise<void>((done) => {
      finish = done;
    }),
  };
  const own = { effect: { pseudoElement: null }, finished: new Promise<void>(() => undefined) };
  fakeDocument({}, [drawn, own, { effect: null, finished: new Promise<void>(() => undefined) }]);
  let settled = false;
  const waiting = viewTransitionsSettled().then(() => {
    settled = true;
  });
  await Promise.resolve();
  expect(settled).toBe(false);
  finish();
  await waiting;
  expect(settled).toBe(true);
});

it("treats a skipped view transition as ended", async () => {
  const skipped = Promise.reject(new Error("skipped"));
  fakeDocument({}, [{ effect: { pseudoElement: "::view-transition-new(root)" }, finished: skipped }]);
  await expect(viewTransitionsSettled()).resolves.toBeUndefined();
});
