import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createReadPlaces, landAt } from "./scroll-place";

/** The browser's own list of pages visited: each entry with what the app wrote in it. */
function visits() {
  const entries: unknown[] = [null];
  let at = 0;
  const history = {
    get state() {
      return entries[at];
    },
    replaceState(state: unknown) {
      entries[at] = state;
    },
  };
  return {
    history,
    open() {
      entries.splice(++at, Infinity, null);
    },
    go(steps: number) {
      at += steps;
    },
  };
}
let browser: ReturnType<typeof visits>;
let view: { scrollY: number; history: unknown; scrollTo: (to: { top: number }) => void };
beforeEach(() => {
  browser = visits();
  view = {
    scrollY: 0,
    history: browser.history,
    scrollTo: ({ top }) => {
      view.scrollY = top;
    },
  };
  vi.stubGlobal("window", view);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("opens a page anew at its top, and goes back and forward in the browser to where each was left", () => {
  const places = createReadPlaces();
  places.open("#overview");
  view.scrollY = 1600;
  browser.open();
  expect(places.turnTo("#fund/A", false)).toBeNull();
  view.scrollY = 300;
  browser.go(-1);
  expect(places.turnTo("#overview", true)).toBe(1600);
  view.scrollY = 1200;
  browser.go(1);
  expect(places.turnTo("#fund/A", false)).toBe(300);
  browser.go(-1);
  expect(places.turnTo("#overview", true)).toBe(1200);
});

it("returns to a screen on the way here by a link too, and to no other", () => {
  const places = createReadPlaces();
  places.open("#overview");
  view.scrollY = 900;
  browser.open();
  places.turnTo("#fund/A", false);
  browser.open();
  expect(places.turnTo("#overview", true)).toBe(900);
  browser.open();
  places.turnTo("#expenses", false);
  browser.open();
  expect(places.turnTo("#overview", false)).toBeNull();
});

it("knows no place once the pages show something else", () => {
  const places = createReadPlaces();
  places.open("#overview");
  view.scrollY = 900;
  browser.open();
  places.turnTo("#fund/A", false);
  places.forget();
  browser.go(-1);
  expect(places.turnTo("#overview", true)).toBeNull();
});

it("lands at the place and holds on to nothing in sight until what stands above has its room", () => {
  vi.useFakeTimers();
  const style = new Map<string, string>();
  vi.stubGlobal("document", {
    documentElement: {
      style: {
        setProperty: (name: string, value: string) => style.set(name, value),
        removeProperty: (name: string) => style.delete(name),
      },
    },
  });
  landAt(700);
  expect(view.scrollY).toBe(700);
  expect(style.get("overflow-anchor")).toBe("none");
  vi.runAllTimers();
  expect(style.size).toBe(0);
});
