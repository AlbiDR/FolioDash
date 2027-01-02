import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type Placed,
  arrangementJump,
  carryJumps,
  finishCarries,
  followCarries,
  placeJump,
  watchArrangement,
} from "./layout-glide";

afterEach(() => vi.unstubAllGlobals());

/** A part in a 1280-pixel window with no parent, so its place and share are measured across the window. */
const at = (left: number, top: number, width: number, height: number): Placed => ({
  left,
  top,
  width,
  height,
  across: left / 1280,
  share: width / 1280,
});

describe("arrangementJump", () => {
  it("treats a frame of sideways glide or text rewrapping as no jump", () => {
    expect(arrangementJump({ left: 300, top: 900 }, { left: 260, top: 890 })).toBeNull();
  });

  it("reports a card moved to another row or column in one frame, as the distance it moved", () => {
    expect(arrangementJump({ left: 20, top: 900 }, { left: 640, top: 400 })).toEqual({ x: 620, y: -500 });
    expect(arrangementJump({ left: 20, top: 400 }, { left: 120, top: 400 })).toEqual({ x: 100, y: 0 });
  });
});

describe("placeJump", () => {
  it("ignores a card that only glided or rewrapped, even when its text made it much taller", () => {
    expect(placeJump(at(20, 400, 600, 300), at(10, 410, 640, 380))).toBeNull();
  });

  it("carries a card that moved to another column, also when it became narrower", () => {
    expect(placeJump(at(640, 400, 600, 300), at(20, 720, 400, 300))).toEqual({ x: -620, y: 320, rearranged: true });
  });

  it("does not move a card that only changed size in place, whether it gained a column's width or lost it", () => {
    expect(placeJump(at(20, 400, 600, 300), at(20, 400, 1220, 260))).toBeNull();
    expect(placeJump(at(20, 400, 1220, 260), at(20, 400, 600, 300))).toBeNull();
  });

  it("marks a part pushed down by text rewrapping above it as moved but not rearranged", () => {
    expect(placeJump(at(20, 2000, 600, 300), at(20, 2130, 590, 300))).toEqual({ x: 0, y: 130, rearranged: false });
  });

  it("does not take a page made much narrower in one step for a rearrangement, when every part keeps its share", () => {
    const before: Placed = { left: 240, top: 1262, width: 1034, height: 400, across: 0, share: 1 };
    const after: Placed = { left: 234, top: 1177, width: 824, height: 480, across: 0, share: 1 };
    expect(placeJump(before, after)).toEqual({ x: -6, y: -85, rearranged: false });
  });
});

describe("carryJumps", () => {
  function part(
    box: { left: number; top: number; width: number; height: number },
    inside: unknown[] = [],
    is = "#main-content",
  ) {
    const node = {
      offsetLeft: box.left,
      offsetTop: box.top,
      offsetWidth: box.width,
      offsetHeight: box.height,
      offsetParent: null,
      parentElement: null,
      isConnected: true,
      matches: (selector: string) => selector.startsWith(is),
      animate: vi.fn(() => ({ cancel: vi.fn(), addEventListener: vi.fn() })),
      contains: (other: unknown) => other === node || inside.includes(other),
    };
    return node;
  }

  /** What was said about parts on their way, for the shell. */
  const marks = vi.fn();
  function page(reduced = false) {
    vi.stubGlobal("performance", { now: () => 0 });
    vi.stubGlobal("window", { matchMedia: () => ({ matches: reduced }) });
    vi.stubGlobal("document", { documentElement: { clientWidth: 1280, toggleAttribute: marks } });
    vi.stubGlobal("getComputedStyle", () => ({
      getPropertyValue: (name: string) => (name === "--time-layer" ? "380ms" : "ease-morph"),
    }));
  }

  const key = (node: unknown) => node as HTMLElement;

  it("carries a part that jumped from where it was with one slide, and moves a nested part with its card", () => {
    page();
    const inner = part({ left: 40, top: 420, width: 200, height: 100 });
    const card = part({ left: 640, top: 400, width: 600, height: 300 }, [inner]);
    const still = part({ left: 20, top: 100, width: 600, height: 200 });
    const places = new Map<HTMLElement, Placed>([
      [key(card), at(20, 400, 600, 300)],
      [key(inner), at(660, 420, 200, 100)],
      [key(still), at(20, 100, 600, 200)],
    ]);
    expect(carryJumps(places)).toBe(1);
    expect(card.animate).toHaveBeenCalledTimes(1);
    expect(card.animate).toHaveBeenCalledWith(
      [{ transform: "translate(-620px, 0px)" }, { transform: "none" }],
      expect.objectContaining({ duration: 380, easing: "ease-morph" }),
    );
    expect(inner.animate).not.toHaveBeenCalled();
    expect(still.animate).not.toHaveBeenCalled();
    expect(places.get(key(card))).toEqual(at(640, 400, 600, 300));
  });

  it("takes what is in a part that waits out of sight for no move, and starts no carry because of it", () => {
    page();
    const waiting = { ...part({ left: 0, top: 0, width: 0, height: 0 }), parentElement: { closest: () => ({}) } };
    const pushed = part({ left: 20, top: 400, width: 600, height: 200 });
    const places = new Map<HTMLElement, Placed>([
      [key(waiting), at(640, 2400, 600, 300)],
      [key(pushed), at(20, 360, 600, 200)],
    ]);
    expect(carryJumps(places)).toBe(0);
    expect(waiting.animate).not.toHaveBeenCalled();
    expect(pushed.animate).not.toHaveBeenCalled();
    expect(places.has(key(waiting))).toBe(false);
  });

  it("carries the header with the cards, by what the window did and never by how far the page is scrolled", () => {
    page();
    const card = part({ left: 12, top: 400, width: 966, height: 300 });
    // The header sticks to the window, so its own offset has changed with the scroll place since it was last read.
    const header = part({ left: 12, top: 912, width: 966, height: 64 }, [], ".topbar");
    const places = new Map<HTMLElement, Placed>([
      [key(card), { ...at(220, 400, 828, 300), across: 0.3, share: 0.6 }],
      [key(header), at(220, 0, 828, 64)],
    ]);
    expect(carryJumps(places)).toBe(2);
    const slide = [{ transform: "translate(208px, 0px)" }, { transform: "none" }];
    expect(header.animate).toHaveBeenCalledWith(slide, expect.anything());
    expect(card.animate).toHaveBeenCalledWith(slide, expect.anything());
  });

  it("brings the navigation in at its new place, without a slide, when it changes sides of the window", () => {
    page();
    const bar = part({ left: 12, top: 830, width: 1256, height: 56 }, [], ".main-nav");
    expect(carryJumps(new Map([[key(bar), at(12, 12, 196, 876)]]))).toBe(0);
    expect(bar.animate).toHaveBeenCalledExactlyOnceWith(
      [{ opacity: 0 }, {}],
      expect.objectContaining({ duration: 380 }),
    );
  });

  it("opens no card from its old size and clips nothing: a card that gained width is drawn at it at once", () => {
    page();
    const wide = part({ left: 20, top: 400, width: 1220, height: 300 });
    expect(carryJumps(new Map([[key(wide), at(20, 400, 600, 260)]]))).toBe(0);
    expect(wide.animate).not.toHaveBeenCalled();
  });

  it("leaves a part that text rewrapping pushed down where it is, unless a breakpoint rearranged the page", () => {
    page();
    const below = part({ left: 20, top: 2130, width: 590, height: 300 });
    const places = new Map<HTMLElement, Placed>([[key(below), at(20, 2000, 600, 300)]]);
    expect(carryJumps(places)).toBe(0);
    expect(below.animate).not.toHaveBeenCalled();
    const moved = part({ left: 640, top: 400, width: 600, height: 300 });
    places.set(key(below), at(20, 2000, 600, 300));
    places.set(key(moved), at(20, 400, 1220, 300));
    expect(carryJumps(places)).toBe(2);
    expect(below.animate).toHaveBeenCalledWith(
      [{ transform: "translate(0px, -130px)" }, { transform: "none" }],
      expect.anything(),
    );
  });

  it("keeps a carry on course when the layout settles under it a frame later, and forgets it once it has arrived", () => {
    page();
    const carry = {
      playState: "running",
      cancel: vi.fn(),
      finish: vi.fn(),
      addEventListener: vi.fn(),
      effect: { getComputedTiming: () => ({ endTime: 380, localTime: 80 }) },
    };
    const card = part({ left: 20, top: 1772, width: 1220, height: 300 });
    card.animate.mockReturnValueOnce(carry);
    expect(carryJumps(new Map([[key(card), at(20, 685, 600, 300)]]))).toBe(1);
    card.offsetTop = 1426;
    followCarries();
    expect(card.animate).toHaveBeenLastCalledWith([{ translate: "0px 346px" }, { translate: "0px 0px" }], {
      duration: 300,
      easing: "ease-morph",
      composite: "add",
    });
    followCarries();
    expect(card.animate).toHaveBeenCalledTimes(2);
    carry.playState = "finished";
    card.offsetTop = 1400;
    followCarries();
    expect(card.animate).toHaveBeenCalledTimes(2);
  });

  it("ends a carry and its follow at once, holding nothing on the part", () => {
    page();
    const carry = {
      playState: "running",
      cancel: vi.fn(),
      finish: vi.fn(),
      addEventListener: vi.fn(),
      effect: { getComputedTiming: () => ({ endTime: 380, localTime: 80 }) },
    };
    const follow = { playState: "running", cancel: vi.fn(), finish: vi.fn(), addEventListener: vi.fn() };
    const card = part({ left: 20, top: 1772, width: 1220, height: 300 });
    card.animate.mockReturnValueOnce(carry).mockReturnValueOnce(follow);
    carryJumps(new Map([[key(card), at(20, 685, 600, 300)]]));
    // The shell cuts what comes in from beyond its side while this is said, and only then.
    expect(marks).toHaveBeenLastCalledWith("data-carrying", true);
    card.offsetTop = 1426;
    followCarries();
    finishCarries();
    expect(marks).toHaveBeenLastCalledWith("data-carrying", false);
    expect(carry.finish).toHaveBeenCalledOnce();
    expect(follow.finish).toHaveBeenCalledOnce();
    carry.playState = "finished";
    card.offsetTop = 1000;
    followCarries();
    expect(card.animate).toHaveBeenCalledTimes(2);
  });

  it("records the new places but moves nothing with reduced motion, nor a part that has left the page", () => {
    page(true);
    const card = part({ left: 640, top: 400, width: 600, height: 300 });
    const gone = { ...part({ left: 640, top: 400, width: 600, height: 300 }), isConnected: false };
    const places = new Map<HTMLElement, Placed>([
      [key(card), at(20, 400, 600, 300)],
      [key(gone), at(20, 400, 600, 300)],
    ]);
    carryJumps(places);
    expect(card.animate).not.toHaveBeenCalled();
    expect(gone.animate).not.toHaveBeenCalled();
    expect(places.get(key(card))?.left).toBe(640);
  });

  it("ends every carry under way when the person turns reduced motion on, and stops listening when it stops watching", () => {
    page();
    // The release audit turned reduced motion on while a breakpoint carry was 150ms into its 380ms (release 47787103823).
    const preference = {
      matches: false,
      listeners: new Set<() => void>(),
      addEventListener: (_: string, listener: () => void) => preference.listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => preference.listeners.delete(listener),
    };
    vi.stubGlobal("window", { matchMedia: () => preference });
    vi.stubGlobal("document", {
      documentElement: { clientWidth: 1280, toggleAttribute: marks },
      body: {},
      hidden: false,
      querySelectorAll: () => [],
    });
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    const stop = watchArrangement();
    const carry = { playState: "running", finish: vi.fn(), cancel: vi.fn(), addEventListener: vi.fn() };
    const card = part({ left: 640, top: 400, width: 600, height: 300 });
    card.animate.mockReturnValueOnce(carry);
    expect(carryJumps(new Map([[key(card), at(20, 400, 600, 300)]]))).toBe(1);
    preference.matches = true;
    for (const listener of preference.listeners) listener();
    expect(carry.finish).toHaveBeenCalledOnce();
    stop();
    expect(preference.listeners.size).toBe(0);
  });
});
