import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { namesOn, placeOf, wayOf } from "./name-places";

interface Drawn {
  readonly travels?: string;
  readonly top?: number;
  readonly width?: number;
  /** Whether it lies in a picture of an old stage, in a drawing on its way, or in a part that is leaving. */
  readonly past?: boolean;
}
/** A name as the page tells of it: where it is drawn, 20 high, and what it names. */
const name = ({ travels, top = 0, width = 90, past = false }: Drawn): HTMLElement =>
  ({
    dataset: travels === undefined ? {} : { travels },
    closest: () => (past ? {} : null),
    getBoundingClientRect: () => ({ left: 30, top, bottom: top + 20, width }),
  }) as unknown as HTMLElement;
const surface = (names: readonly HTMLElement[]): HTMLElement =>
  ({ querySelectorAll: () => names }) as unknown as HTMLElement;

beforeEach(() => {
  vi.stubGlobal("window", { innerHeight: 800 });
  vi.stubGlobal("getComputedStyle", () => ({ fontSize: "17px" }));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("namesOn", () => {
  it("finds each name that can be seen, the first one where two name the same", () => {
    const [first, second] = [name({ travels: "a" }), name({ travels: "b", top: 780 })];
    const found = namesOn(surface([first, second, name({ travels: "a", top: 300 })]));
    expect([...found]).toEqual([
      ["a", first],
      ["b", second],
    ]);
  });

  it("leaves out what is above or below the window, not drawn, on an old stage or without a name", () => {
    const out = [{ top: -20 }, { top: 800 }, { width: 0 }, { past: true }].map((each) =>
      name({ travels: "a", ...each }),
    );
    expect(namesOn(surface([...out, name({})])).size).toBe(0);
  });
});

describe("placeOf", () => {
  it("is the place at rest, also while the name's stage is still drawn beside its own", () => {
    const box = { getBoundingClientRect: () => ({ top: 100 }) } as unknown as HTMLElement;
    // The stage belongs at 16, and arrives from 416.
    const stage = { parentElement: box, offsetLeft: 16, getBoundingClientRect: () => ({ left: 416 }) };
    const drawn = { parentElement: stage, getBoundingClientRect: () => ({ left: 436, top: 260 }) };
    expect(placeOf(drawn as unknown as HTMLElement, box)).toEqual({ left: 36, top: 160, size: 17 });
  });
});

it("starts a drawing where the name was, as large as it was", () => {
  expect(wayOf({ left: 40, top: 200, size: 15 }, { left: 16, top: 80, size: 20 })).toEqual({
    translate: "24px 120px",
    scale: "0.75",
  });
});
