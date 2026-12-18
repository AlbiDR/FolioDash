import { afterEach, beforeEach, expect, it, vi } from "vitest";

/** A stand-in for the few parts of the page the announcer touches: elements with text, attributes and a body. */
class FakeElement {
  textContent = "";
  className = "";
  readonly dataset: Record<string, string> = {};
  readonly attributes = new Map<string, string>();
  isConnected = false;
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
}

let frames: (() => void)[] = [];
const body: FakeElement[] = [];

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  frames = [];
  body.length = 0;
  vi.stubGlobal("document", {
    createElement: () => new FakeElement(),
    body: {
      append: (element: FakeElement) => {
        element.isConnected = true;
        body.push(element);
      },
    },
  });
  vi.stubGlobal("requestAnimationFrame", (callback: () => void) => {
    frames.push(callback);
    return frames.length;
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const nextFrame = (): void => {
  const waiting = frames;
  frames = [];
  for (const callback of waiting) callback();
};
const region = (urgency: string): FakeElement | undefined =>
  body.find((element) => element.dataset["announcer"] === urgency);

it("makes the two regions once, polite and urgent, kept for screen readers only", async () => {
  const { prepareAnnouncer } = await import("./announce");
  prepareAnnouncer();
  prepareAnnouncer();
  expect(body).toHaveLength(2);
  expect([...(region("polite")?.attributes ?? [])]).toEqual([
    ["role", "status"],
    ["aria-live", "polite"],
    ["aria-atomic", "true"],
  ]);
  expect(region("urgent")?.attributes.get("role")).toBe("alert");
  expect(region("urgent")?.attributes.get("aria-live")).toBe("assertive");
  expect(region("polite")?.className).toBe("visually-hidden");
});

it("puts a region back when something took it off the page", async () => {
  const { prepareAnnouncer } = await import("./announce");
  prepareAnnouncer();
  const polite = region("polite") as FakeElement;
  polite.isConnected = false;
  prepareAnnouncer();
  expect(polite.isConnected).toBe(true);
  expect(body.filter((element) => element === polite)).toHaveLength(2);
});

it("empties the region, writes the words in the next frame, and clears them two seconds later", async () => {
  const { announce } = await import("./announce");
  announce("Saved.");
  const polite = region("polite") as FakeElement;
  polite.textContent = "Earlier words";
  announce("Saved.");
  expect(polite.textContent).toBe("Earlier words");
  nextFrame();
  expect(polite.textContent).toBe("Saved.");
  vi.advanceTimersByTime(1999);
  expect(polite.textContent).toBe("Saved.");
  vi.advanceTimersByTime(1);
  expect(polite.textContent).toBe("");
});

it("joins one frame's words in order, each once, tidies spaces and ignores nothing to say", async () => {
  const { announce } = await import("./announce");
  announce("  Two   funds. ");
  announce("Saved.");
  announce("Two funds.");
  announce("   ");
  nextFrame();
  expect(region("polite")?.textContent).toBe("Two funds. Saved.");
  expect(frames).toHaveLength(0);
});

it("restarts the clearing delay with each message, and keeps urgent words apart", async () => {
  const { announce } = await import("./announce");
  announce("First.");
  nextFrame();
  vi.advanceTimersByTime(1500);
  announce("Problem.", "urgent");
  announce("Second.");
  nextFrame();
  vi.advanceTimersByTime(1500);
  expect(region("polite")?.textContent).toBe("Second.");
  expect(region("urgent")?.textContent).toBe("Problem.");
  vi.advanceTimersByTime(500);
  expect(region("polite")?.textContent).toBe("");
  expect(region("urgent")?.textContent).toBe("");
});
