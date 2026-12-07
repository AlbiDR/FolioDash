import { afterEach, expect, it, vi } from "vitest";
import { applyThemeChoice, readThemeChoice, resolvedTheme, watchSystemTheme, writeThemeChoice } from "./system-theme";

afterEach(() => vi.unstubAllGlobals());

function memoryStore(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

it("updates Android chrome from the drawn background on startup, system changes and resume, then removes listeners", () => {
  const theme = { content: "#eceff6" };
  const preference = new EventTarget();
  const documentEvents = new EventTarget();
  let background = "rgb(14, 14, 16)";
  vi.stubGlobal("document", {
    body: {},
    querySelector: () => theme,
    addEventListener: documentEvents.addEventListener.bind(documentEvents),
    removeEventListener: documentEvents.removeEventListener.bind(documentEvents),
  });
  vi.stubGlobal("window", { matchMedia: () => preference });
  vi.stubGlobal("getComputedStyle", () => ({ backgroundColor: background }));

  const stop = watchSystemTheme();
  expect(theme.content).toBe("rgb(14, 14, 16)");
  background = "rgb(238, 238, 239)";
  preference.dispatchEvent(new Event("change"));
  expect(theme.content).toBe("rgb(238, 238, 239)");
  background = "rgb(14, 14, 16)";
  documentEvents.dispatchEvent(new Event("visibilitychange"));
  expect(theme.content).toBe("rgb(14, 14, 16)");
  stop();
  background = "rgb(238, 238, 239)";
  preference.dispatchEvent(new Event("change"));
  documentEvents.dispatchEvent(new Event("visibilitychange"));
  expect(theme.content).toBe("rgb(14, 14, 16)");
});

it("follows the system until light or dark is chosen, and forgets the choice when the system is chosen again", () => {
  const store = memoryStore();
  expect(readThemeChoice(() => store)).toBe("system");
  writeThemeChoice(() => store, "dark");
  expect(readThemeChoice(() => store)).toBe("dark");
  writeThemeChoice(() => store, "system");
  expect(store.values.size).toBe(0);
  expect(readThemeChoice(() => store)).toBe("system");
});

it("treats an unknown or unreadable stored theme as the system's", () => {
  expect(readThemeChoice(() => memoryStore({ "foliodash.theme.v1": "sepia" }))).toBe("system");
  expect(
    readThemeChoice(() => {
      throw new Error("blocked");
    }),
  ).toBe("system");
  expect(() => {
    writeThemeChoice(() => {
      throw new Error("blocked");
    }, "light");
  }).not.toThrow();
});

it("resolves the system choice from the system preference and keeps a chosen theme whatever the system says", () => {
  expect(resolvedTheme("system", true)).toBe("dark");
  expect(resolvedTheme("system", false)).toBe("light");
  expect(resolvedTheme("light", true)).toBe("light");
  expect(resolvedTheme("dark", false)).toBe("dark");
});

it("marks the root with the chosen theme and writes the color-scheme tag, both schemes and no mark for the system", () => {
  const scheme = { content: "light dark" };
  const theme = { content: "" };
  const attributes = new Map<string, string>();
  vi.stubGlobal("document", {
    body: {},
    documentElement: {
      setAttribute: (name: string, value: string) => attributes.set(name, value),
      removeAttribute: (name: string) => attributes.delete(name),
    },
    querySelector: (selector: string) => (selector.includes("color-scheme") ? scheme : theme),
  });
  const frames: (() => void)[] = [];
  vi.stubGlobal("requestAnimationFrame", (callback: () => void) => frames.push(callback));
  vi.useFakeTimers();
  const read = vi.fn(() => ({ backgroundColor: "rgb(14, 14, 16)" }));
  vi.stubGlobal("getComputedStyle", read);
  applyThemeChoice("dark");
  expect(scheme.content).toBe("dark");
  expect(attributes.get("data-theme")).toBe("dark");
  // The drawn background is read only after the next frame, never during the change.
  expect(read).not.toHaveBeenCalled();
  for (const frame of frames.splice(0)) frame();
  vi.runAllTimers();
  expect(theme.content).toBe("rgb(14, 14, 16)");
  applyThemeChoice("system");
  expect(scheme.content).toBe("light dark");
  expect(attributes.has("data-theme")).toBe(false);
  vi.useRealTimers();
});
