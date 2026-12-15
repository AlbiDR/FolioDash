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

  it("carries a card that moved to another column without revealing it, also when it became narrower", () => {
    expect(placeJump(at(640, 400, 600, 300), at(20, 720, 400, 300))).toEqual({
      x: -620,
      y: 320,
      wider: 0,
      taller: 0,
      rearranged: true,
    });
  });

  it("reveals a card that gained a column's width from its old size, in place or while it moves", () => {
    expect(placeJump(at(20, 400, 600, 300), at(20, 400, 1220, 260))).toEqual({
      x: 0,
      y: 0,
      wider: 620,
      taller: 0,
      rearranged: true,
    });
    expect(placeJump(at(640, 400, 600, 300), at(20, 720, 1220, 340))).toEqual({
      x: -620,
      y: 320,
      wider: 620,
      taller: 40,
      rearranged: true,
    });
  });

  it("marks a part pushed down by text rewrapping above it as moved but not rearranged", () => {
    expect(placeJump(at(20, 2000, 600, 300), at(20, 2130, 590, 300))).toEqual({
      x: 0,
      y: 130,
      wider: 0,
      taller: 0,
      rearranged: false,
    });
  });

  it("does not take a page made much narrower in one step for a rearrangement, when every part keeps its share", () => {
    const before: Placed = { left: 240, top: 1262, width: 1034, height: 400, across: 0, share: 1 };
    const after: Placed = { left: 234, top: 1177, width: 824, height: 480, across: 0, share: 1 };
    expect(placeJump(before, after)).toEqual({ x: -6, y: -85, wider: 0, taller: 0, rearranged: false });
  });
});

describe("carryJumps", () => {
  function part(box: { left: number; top: number; width: number; height: number }, inside: unknown[] = []) {
    const node = {
      offsetLeft: box.left,
      offsetTop: box.top,
      offsetWidth: box.width,
      offsetHeight: box.height,
      offsetParent: null,
      parentElement: null,
      isConnected: true,
      matches: () => true,
      animate: vi.fn(() => ({ cancel: vi.fn() })),
      contains: (other: unknown) => other === node || inside.includes(other),
    };
    return node;
  }

  /** The frames asked for, run one at a time by `frame(now)`. */
  let frames: ((now: number) => void)[] = [];
  const frame = (now: number): void => {
    const due = frames;
    frames = [];
    for (const callback of due) callback(now);
  };

  function page(reduced = false) {
    vi.stubGlobal("requestAnimationFrame", (callback: (now: number) => void) => frames.push(callback));
    // Frames an earlier test left asked for run now, so its carries end and pacing starts afresh.
    while (frames.length > 0) frame(0);
    vi.stubGlobal("performance", { now: () => 0 });
    vi.stubGlobal("window", { matchMedia: () => ({ matches: reduced }) });
    vi.stubGlobal("document", { documentElement: { clientWidth: 1280 } });
    vi.stubGlobal("getComputedStyle", () => ({
      borderRadius: "16px",
      getPropertyValue: (name: string) => (name === "--time-layer" ? "380ms" : "ease-settle"),
    }));
  }

  const key = (node: unknown) => node as HTMLElement;

  it("carries a part that jumped from where it was, reveals one that widened, and moves a nested part with its card", () => {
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
    expect(card.animate).toHaveBeenCalledWith(
      [{ transform: "translate(-620px, 0px)" }, { transform: "none" }],
      expect.objectContaining({ duration: 380, easing: "ease-settle" }),
    );
    expect(inner.animate).not.toHaveBeenCalled();
    expect(still.animate).not.toHaveBeenCalled();
    expect(places.get(key(card))).toEqual(at(640, 400, 600, 300));

    const wide = part({ left: 20, top: 400, width: 1220, height: 300 });
    expect(carryJumps(new Map([[key(wide), at(20, 400, 600, 260)]]))).toBe(1);
    expect(wide.animate).toHaveBeenCalledWith(
      [
        { transform: "translate(0px, 0px)", clipPath: "inset(0 620px 40px 0 round 16px)" },
        { transform: "none", clipPath: "inset(0 0 0 0 round 16px)" },
      ],
      expect.anything(),
    );
  });

  it("leaves a part that text rewrapping pushed down where it is, unless a breakpoint rearranged the page", () => {
    page();
    const below = part({ left: 20, top: 2130, width: 590, height: 300 });
    const places = new Map<HTMLElement, Placed>([[key(below), at(20, 2000, 600, 300)]]);
    expect(carryJumps(places)).toBe(0);
    expect(below.animate).not.toHaveBeenCalled();
    const narrower = part({ left: 20, top: 400, width: 500, height: 300 });
    places.set(key(below), at(20, 2000, 600, 300));
    places.set(key(narrower), at(20, 400, 1220, 300));
    expect(carryJumps(places)).toBe(1);
    expect(below.animate).toHaveBeenCalledWith(
      [{ transform: "translate(0px, -130px)" }, { transform: "none" }],
      expect.anything(),
    );
    expect(narrower.animate).not.toHaveBeenCalled();
  });

  it("keeps a carry on course when the layout settles under it a frame later, and forgets it once it has arrived", () => {
    page();
    const carry = {
      playState: "running",
      cancel: vi.fn(),
      finish: vi.fn(),
      effect: { getComputedTiming: () => ({ endTime: 380, localTime: 80 }) },
    };
    const card = part({ left: 20, top: 1772, width: 1220, height: 300 });
    card.animate.mockReturnValueOnce(carry);
    expect(carryJumps(new Map([[key(card), at(20, 685, 600, 300)]]))).toBe(1);
    card.offsetTop = 1426;
    followCarries();
    expect(card.animate).toHaveBeenLastCalledWith([{ translate: "0px 346px" }, { translate: "0px 0px" }], {
      duration: 300,
      easing: "ease-settle",
      composite: "add",
    });
    followCarries();
    expect(card.animate).toHaveBeenCalledTimes(2);
    carry.playState = "finished";
    card.offsetTop = 1400;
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

  it("takes back the time a slow frame lost, so a carry never skips most of its way at once", () => {
    page();
    const carry = { playState: "running", currentTime: 0 as number | null, cancel: vi.fn(), finish: vi.fn() };
    const card = { ...part({ left: 640, top: 400, width: 600, height: 300 }), animate: vi.fn(() => carry) };
    expect(carryJumps(new Map([[key(card), at(20, 400, 600, 300)]]))).toBe(1);
    // A drawn frame on time moves the carry on as it was.
    carry.currentTime = 16;
    frame(16);
    expect(carry.currentTime).toBe(16);
    // A frame that took 350ms moves it on by one frame only.
    carry.currentTime = 366;
    frame(366);
    expect(carry.currentTime).toBeCloseTo(366 - (350 - 1000 / 60), 5);
    carry.playState = "finished";
    frame(383);
    expect(frames).toHaveLength(0);
  });

  it("goes on with a carry that one frame longer than its whole length ended, but not past twice its length", () => {
    // At a tenth of the speed the first frame at a new width took 475ms, longer than the 380ms carry: it was drawn where
    // it was, then at its end, which is the jump the carry exists to avoid.
    page();
    const carry = { playState: "running", currentTime: 0 as number | null, cancel: vi.fn(), finish: vi.fn() };
    const card = { ...part({ left: 640, top: 400, width: 600, height: 300 }), animate: vi.fn(() => carry) };
    expect(carryJumps(new Map([[key(card), at(20, 400, 600, 300)]]))).toBe(1);
    carry.currentTime = 380;
    carry.playState = "finished";
    frame(475);
    // It takes back no more than its own length, so it still arrives by 760ms.
    expect(carry.currentTime).toBeCloseTo(475 - 380, 5);
    expect(frames).toHaveLength(1);
    carry.currentTime = 380;
    frame(800);
    expect(carry.currentTime).toBe(380);
    expect(frames).toHaveLength(0);
  });

  it("arrives within twice its length when every frame is slow, never crawling a frame's worth at a time", () => {
    // A throttled or busy machine (the Safari engine on a loaded CI runner) draws a frame every 200ms. Taking back every
    // such frame's lost time without end kept a breakpoint carry's translate on the page for seconds, so the page was
    // measured 224px out of place (release 47778536322).
    page();
    const carry = { playState: "running", currentTime: 0 as number | null, cancel: vi.fn(), finish: vi.fn() };
    const card = { ...part({ left: 640, top: 400, width: 600, height: 300 }), animate: vi.fn(() => carry) };
    expect(carryJumps(new Map([[key(card), at(20, 400, 600, 300)]]))).toBe(1);
    let now = 0;
    while (now < 2 * 380 && carry.currentTime !== null && carry.currentTime < 380) {
      now += 200;
      // The animation's own clock moves with the wall clock; pacing may then take some of it back.
      carry.currentTime += 200;
      frame(now);
    }
    expect(carry.currentTime).toBeGreaterThanOrEqual(380);
    expect(now).toBeLessThanOrEqual(2 * 380 + 200);
    carry.playState = "finished";
    frame(now + 16);
    expect(frames).toHaveLength(0);
  });
  /** A carry or follow that plays until it is finished. */
  const playing = () => {
    const animation = {
      playState: "running",
      currentTime: 0 as number | null,
      cancel: vi.fn(),
      pause: vi.fn(),
      finish: vi.fn(() => {
        animation.playState = "finished";
      }),
      effect: { getComputedTiming: () => ({ endTime: 380, localTime: 80 }) },
    };
    return animation;
  };

  it("ends a carry and its follow at once, holding nothing on the part, and stops pacing them", () => {
    page();
    const carry = playing();
    const follow = playing();
    const card = part({ left: 20, top: 1772, width: 1220, height: 300 });
    card.animate.mockReturnValueOnce(carry).mockReturnValueOnce(follow);
    expect(carryJumps(new Map([[key(card), at(20, 685, 600, 300)]]))).toBe(1);
    card.offsetTop = 1426;
    followCarries();
    // Neither holds its frames past its end, and nothing pauses it: once finished, the part is at rest.
    for (const [, options] of card.animate.mock.calls as unknown as [unknown, KeyframeAnimationOptions][]) {
      expect(options.fill).toBeUndefined();
    }
    finishCarries();
    expect(carry.finish).toHaveBeenCalledOnce();
    expect(follow.finish).toHaveBeenCalledOnce();
    expect(carry.pause).not.toHaveBeenCalled();
    frame(16);
    expect(frames).toHaveLength(0);
    // A carry already over is not finished again, and nothing is left to follow.
    finishCarries();
    expect(carry.finish).toHaveBeenCalledOnce();
    card.offsetTop = 1400;
    followCarries();
    expect(card.animate).toHaveBeenCalledTimes(2);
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
      documentElement: { clientWidth: 1280 },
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
    const carry = playing();
    const card = part({ left: 640, top: 400, width: 600, height: 300 });
    card.animate.mockReturnValueOnce(carry);
    expect(carryJumps(new Map([[key(card), at(20, 400, 600, 300)]]))).toBe(1);
    preference.matches = true;
    for (const listener of preference.listeners) listener();
    expect(carry.finish).toHaveBeenCalledOnce();
    frame(16);
    expect(frames).toHaveLength(0);
    stop();
    expect(preference.listeners.size).toBe(0);
  });
  it("ends a carry and its follow by twice the carry's length when the page draws no frame at all", () => {
    // Release 47792172365: no frame came for seconds, so the carry sat pending at its first keyframe, 224px off.
    page();
    vi.useFakeTimers();
    try {
      const carry = playing();
      const follow = playing();
      const card = part({ left: 20, top: 1772, width: 1220, height: 300 });
      card.animate.mockReturnValueOnce(carry).mockReturnValueOnce(follow);
      expect(carryJumps(new Map([[key(card), at(20, 685, 600, 300)]]))).toBe(1);
      card.offsetTop = 1426;
      followCarries();
      // No frame is ever run: only the wall clock moves.
      vi.advanceTimersByTime(2 * 300);
      expect(follow.finish).toHaveBeenCalledOnce();
      expect(carry.finish).not.toHaveBeenCalled();
      vi.advanceTimersByTime(2 * 380 - 2 * 300);
      expect(carry.finish).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });
});
