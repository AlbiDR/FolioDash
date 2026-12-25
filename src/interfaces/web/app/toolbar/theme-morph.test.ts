import { afterEach, expect, it, vi } from "vitest";
import { inViewTransition, morph, offerTurn, planMorph, revealFrom, snapshot, timing } from "./theme-morph";

const TOKENS: Record<string, string> = {
  "--time-stagger": "60ms",
  "--time-emphasis": "0.2s",
  "--time-layer": "400ms",
  "--time-page": "450ms",
  "--time-reveal": "0.8s",
  "--ease-morph": "ease-morph",
  "--ease-settle": "ease-settle",
  "--ease-glide": "ease-glide",
  "--ease-state": "ease-state",
};

afterEach(() => vi.unstubAllGlobals());

function part(name?: string) {
  const running = { cancel: vi.fn() };
  return {
    dataset: name === undefined ? {} : { part: name },
    running,
    getAnimations: () => [running],
    animate: vi.fn(),
  };
}

function page(options: { reduced?: boolean; transitions?: boolean; inside?: boolean | "unsupported" } = {}) {
  const spread = {
    currentTime: 0 as number | null,
    reverse: vi.fn(),
    cancel: vi.fn(),
    onfinish: null as null | (() => void),
  };
  const root = {
    matches: () => {
      if (options.inside === "unsupported") throw new SyntaxError("unknown pseudo-class");
      return options.inside === true;
    },
    setAttribute: vi.fn(),
    removeAttribute: vi.fn(),
    animate: vi.fn(() => spread),
  };
  let finish = (): void => undefined;
  const transition = {
    skipTransition: vi.fn(),
    ready: Promise.resolve(),
    finished: new Promise<void>((done) => {
      finish = done;
    }),
  };
  const startViewTransition = vi.fn((update: () => void) => {
    update();
    return transition;
  });
  vi.stubGlobal("document", {
    documentElement: root,
    ...(options.transitions === false ? {} : { startViewTransition }),
  });
  const listeners = new EventTarget();
  vi.stubGlobal(
    "window",
    Object.assign(listeners, {
      innerWidth: 400,
      innerHeight: 300,
      matchMedia: () => ({ matches: options.reduced === true }),
    }),
  );
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => setTimeout(run, 0));
  vi.stubGlobal("matchMedia", () => ({ matches: options.reduced === true }));
  vi.stubGlobal("getComputedStyle", (element: unknown) => ({
    getPropertyValue: (name: string) => (element === root ? (TOKENS[name] ?? "") : `${name}-now`),
  }));
  return {
    root,
    spread,
    startViewTransition,
    skip: transition.skipTransition,
    finish: () => {
      finish();
    },
  };
}

const button: HTMLElement = {
  matches: () => false,
  contains: (other: unknown) => other === button,
  closest: () => null,
  getBoundingClientRect: () => ({ left: 360, top: 10, right: 400, bottom: 50, width: 40, height: 40 }),
} as unknown as HTMLElement;

it("retracts the rays one after another into the moon and brings them back after the bite on the way to the sun", () => {
  page();
  const ray = part("ray-3") as unknown as Element;
  expect(timing(ray, true)).toEqual({ delay: 60, duration: 200, easing: "ease-settle" });
  expect(timing(ray, false)).toEqual({ delay: 222, duration: 200, easing: "ease-settle" });
  expect(timing(part("bite") as unknown as Element, true)).toEqual({ delay: 60, duration: 400, easing: "ease-glide" });
  expect(timing(part("bite") as unknown as Element, false).delay).toBe(0);
  expect(timing(part("disc") as unknown as Element, true)).toEqual({ delay: 45, duration: 400, easing: "ease-settle" });
  expect(timing(part("disc") as unknown as Element, false).delay).toBe(0);
  expect(timing(part() as unknown as Element, true)).toEqual({ duration: 200, easing: "ease-settle" });
});

it("shows the drawn moon only once the bitten disc has arrived, and the disc again as soon as the sun returns", () => {
  page();
  for (const name of ["moon", "eclipse"]) {
    const still = part(name) as unknown as Element;
    expect(timing(still, true)).toEqual({ delay: 460, duration: 0 });
    expect(timing(still, false)).toEqual({ delay: 0, duration: 0 });
  }
});

it("starts each part from its drawn pose, stopping a morph under way, and stays still with reduced motion", () => {
  page();
  const disc = part("disc");
  const poses = snapshot([disc as unknown as Element]);
  expect(disc.running.cancel).toHaveBeenCalled();
  const frame = { offset: 0, opacity: "opacity-now", scale: "scale-now", translate: "translate-now" };
  expect([...poses.values()]).toEqual([frame]);
  morph(poses, true);
  expect(disc.animate).toHaveBeenCalledWith([frame, {}], {
    delay: 45,
    duration: 400,
    easing: "ease-settle",
    fill: "backwards",
  });
  page({ reduced: true });
  disc.animate.mockClear();
  morph(poses, false);
  expect(disc.animate).not.toHaveBeenCalled();
});

it("knows when a view transition is drawn, and treats a browser without the selector as outside one", () => {
  page({ inside: true });
  expect(inViewTransition()).toBe(true);
  page({ inside: "unsupported" });
  expect(inViewTransition()).toBe(false);
});

it("switches at once without view transitions, with reduced motion or during a page transition", () => {
  for (const options of [{ transitions: false }, { reduced: true }, { inside: true }]) {
    const { startViewTransition } = page(options);
    const apply = vi.fn();
    revealFrom(button, apply);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(startViewTransition).not.toHaveBeenCalled();
  }
});

it("spreads the new theme as a circle from the button to the farthest corner, then lets the page name its parts again", async () => {
  const { root, startViewTransition, finish } = page();
  const apply = vi.fn(() => {
    // The page's transitions are held off, and the page answers presses again, in the same change as the theme itself.
    expect(root.setAttribute.mock.calls.slice(-2)).toEqual([
      ["data-theme-quiet", ""],
      ["data-theme-reveal", "live"],
    ]);
  });
  revealFrom(button, apply);
  expect(root.setAttribute).toHaveBeenCalledWith("data-theme-reveal", "");
  expect(startViewTransition).toHaveBeenCalledTimes(1);
  expect(apply).toHaveBeenCalledTimes(1);
  const again = vi.fn();
  revealFrom(button, again);
  expect(again).toHaveBeenCalledTimes(1);
  expect(startViewTransition).toHaveBeenCalledTimes(1);
  await Promise.resolve();
  await Promise.resolve();
  const far = Math.hypot(380, 270);
  // A hole in the old picture, round the button's middle: the new theme under it is the page itself.
  const hole = (radius: number): string => {
    const arc = (across: number): string => `a${String(radius)} ${String(radius)} 0 1 0 ${String(across)} 0`;
    return `path(evenodd, "M-9999 -9999H19999V19999H-9999ZM${String(380 - radius)} 30${arc(2 * radius)}${arc(-2 * radius)}Z")`;
  };
  expect(root.animate).toHaveBeenCalledWith(
    // The stacking order keeps the circle off Chromium's compositor, which can jump to the end of a growing path.
    { clipPath: [hole(20), hole(far)], zIndex: [0, 1] },
    { duration: 800, easing: "ease-morph", fill: "both", pseudoElement: "::view-transition-old(root)" },
  );
  finish();
  await new Promise((settled) => setTimeout(settled, 0));
  expect(root.removeAttribute).toHaveBeenCalledWith("data-theme-reveal");
  expect(root.removeAttribute).toHaveBeenCalledWith("data-theme-quiet");
});

it("holds the pressed icon's pose while the new theme spreads, until the pointer moves over the page again", async () => {
  const { root, finish } = page();
  const held = new Set<string>();
  const pressed = {
    getBoundingClientRect: () => button.getBoundingClientRect(),
    matches: (selector: string) => selector === ":hover",
    setAttribute: (name: string) => held.add(name),
    removeAttribute: (name: string) => held.delete(name),
  } as unknown as HTMLElement;
  revealFrom(pressed, () => {
    expect([...held]).toEqual(["data-held"]);
  });
  // While the browser takes its picture a movement is reported on the root, and the button cannot know it is under it.
  window.dispatchEvent(press("pointermove", root));
  expect([...held]).toEqual(["data-held"]);
  window.dispatchEvent(press("pointermove", elsewhere));
  expect([...held]).toEqual([]);
  finish();
  await settled();
});

it("gives the glass a solid tint for the reveal in WebKit only, which draws no backdrop blur in a view transition", async () => {
  const webkit = "Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
  const chrome = "Mozilla/5.0 (Macintosh) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
  const ios = "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1";
  for (const [agent, expected] of [
    [webkit, true],
    [ios, true],
    [chrome, false],
  ] as const) {
    vi.stubGlobal("navigator", { userAgent: agent });
    const { root, finish } = page();
    revealFrom(button, vi.fn());
    expect(root.setAttribute.mock.calls.some(([name]) => name === "data-theme-blurless")).toBe(expected);
    finish();
    await new Promise((settled) => setTimeout(settled, 0));
    if (expected) expect(root.removeAttribute).toHaveBeenCalledWith("data-theme-blurless");
  }
});

it("skips the reveal by twice its length when the page draws no frame, so the old picture never stays", async () => {
  // Release 47796607987: a page that drew no frame for seconds kept its view transition, and its old picture, active.
  vi.useFakeTimers();
  try {
    const { skip, finish } = page();
    revealFrom(button, vi.fn());
    vi.advanceTimersByTime(2 * 800 - 1);
    expect(skip).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(skip).toHaveBeenCalledOnce();
    // Skipping ends the transition; the next reveal may start.
    finish();
    await vi.advanceTimersByTimeAsync(0);
  } finally {
    vi.useRealTimers();
  }
});

it("applies the theme at once when the browser refuses to start the reveal", () => {
  const { root, startViewTransition } = page();
  startViewTransition.mockImplementation(() => {
    throw new Error("refused");
  });
  const apply = vi.fn();
  revealFrom(button, apply);
  expect(apply).toHaveBeenCalledTimes(1);
  expect(root.removeAttribute).toHaveBeenCalledWith("data-theme-reveal");
});

it("reads the icon's poses and timings before the theme changes, so playing the morph reads nothing", () => {
  page();
  const disc = part("disc");
  const play = planMorph(snapshot([disc as unknown as Element]), true);
  const reads = vi.fn(() => ({ getPropertyValue: () => "" }));
  vi.stubGlobal("getComputedStyle", reads);
  play();
  expect(reads).not.toHaveBeenCalled();
  expect(disc.animate).toHaveBeenCalledWith(expect.any(Array), expect.objectContaining({ delay: 45, duration: 400 }));
  page({ reduced: true });
  const still = part("disc");
  planMorph(snapshot([still as unknown as Element]), false)();
  expect(still.animate).not.toHaveBeenCalled();
});

/** A press on the button that started the reveal, or on something else of the page. */
function press(type: "pointerdown" | "pointermove" | "click", target: unknown, at = { x: 0, y: 0 }): Event {
  const event = Object.assign(new Event(type, { cancelable: true }), { clientX: at.x, clientY: at.y });
  Object.defineProperty(event, "target", { value: target });
  return event;
}
const elsewhere = {};
const settled = () => new Promise((done) => setTimeout(done, 5));

it("goes back on a second press from where it is, says so at once, and draws the old theme only when it has arrived", async () => {
  const { root, spread, skip, finish } = page();
  const owner = { turn: vi.fn(), paint: vi.fn() };
  revealFrom(button, () => {
    offerTurn(owner);
  });
  await settled();
  spread.currentTime = 400;
  window.dispatchEvent(press("pointerdown", button));
  window.dispatchEvent(press("click", button));
  expect(owner.turn).toHaveBeenCalledExactlyOnceWith(true);
  expect(spread.reverse).toHaveBeenCalledOnce();
  expect(owner.paint).not.toHaveBeenCalled();
  expect(skip).not.toHaveBeenCalled();
  spread.onfinish?.();
  expect(owner.paint).toHaveBeenCalledOnce();
  expect(skip).toHaveBeenCalledOnce();
  finish();
  await settled();
  expect(owner.paint).toHaveBeenCalledOnce();
  expect(spread.cancel).toHaveBeenCalled();
  // The old theme's colors are drawn once before transitions may run again, so this comes a little later.
  await vi.waitFor(() => {
    expect(root.removeAttribute).toHaveBeenCalledWith("data-theme-quiet");
  });
});

it("goes on again on a third press, and then keeps the new theme", async () => {
  const { spread, finish } = page();
  const owner = { turn: vi.fn(), paint: vi.fn() };
  revealFrom(button, () => {
    offerTurn(owner);
  });
  await settled();
  spread.currentTime = 400;
  window.dispatchEvent(press("click", button));
  window.dispatchEvent(press("click", button));
  expect(owner.turn.mock.calls).toEqual([[true], [false]]);
  spread.onfinish?.();
  finish();
  await settled();
  expect(owner.paint).not.toHaveBeenCalled();
});

it("ends at once when it is turned round before the circle has moved, instead of starting from the far end", async () => {
  const { spread, skip, finish } = page();
  const owner = { turn: vi.fn(), paint: vi.fn() };
  revealFrom(button, () => {
    offerTurn(owner);
  });
  await settled();
  window.dispatchEvent(press("click", button));
  expect(spread.reverse).not.toHaveBeenCalled();
  expect(skip).toHaveBeenCalledOnce();
  expect(owner.paint).toHaveBeenCalledOnce();
  finish();
  await settled();
});

it("ends at once on a press anywhere else, leaves that press alone, and makes no press of its own", async () => {
  const { spread, skip, finish } = page();
  const owner = { turn: vi.fn(), paint: vi.fn() };
  revealFrom(button, () => {
    offerTurn(owner);
  });
  await settled();
  spread.currentTime = 400;
  const heard = vi.fn();
  window.addEventListener("click", heard);
  window.dispatchEvent(press("pointerdown", elsewhere));
  expect(skip).toHaveBeenCalledOnce();
  const click = press("click", elsewhere);
  window.dispatchEvent(click);
  expect(click.defaultPrevented).toBe(false);
  finish();
  await settled();
  expect(heard.mock.calls).toEqual([[click]]);
  expect(owner.turn).not.toHaveBeenCalled();
  expect(skip).toHaveBeenCalledOnce();
});

it("hears a press on its own button that the browser gave to the root in the first frames, if it began there too", async () => {
  const { root, spread, skip, finish } = page();
  const owner = { turn: vi.fn(), paint: vi.fn() };
  revealFrom(button, () => {
    offerTurn(owner);
  });
  await settled();
  spread.currentTime = 400;
  const on = { x: 380, y: 30 };
  window.dispatchEvent(press("pointerdown", root, on));
  window.dispatchEvent(press("click", root, on));
  expect(owner.turn.mock.calls).toEqual([[true]]);
  expect(skip).not.toHaveBeenCalled();
  // Begun elsewhere and let go over the button, it is no press on it.
  window.dispatchEvent(press("pointerdown", root, { x: 40, y: 200 }));
  window.dispatchEvent(press("click", root, on));
  expect(owner.turn).toHaveBeenCalledOnce();
  expect(skip).toHaveBeenCalledOnce();
  finish();
  await settled();
});

it("ends at once on a press from the keyboard elsewhere, which has no pointer before it", async () => {
  const { skip, finish } = page();
  revealFrom(button, vi.fn());
  await settled();
  window.dispatchEvent(press("click", elsewhere));
  expect(skip).toHaveBeenCalledOnce();
  finish();
  await settled();
});

it("draws the theme the control says when a page change cuts the way back short", async () => {
  const { spread, finish } = page();
  const owner = { turn: vi.fn(), paint: vi.fn() };
  revealFrom(button, () => {
    offerTurn(owner);
  });
  await settled();
  spread.currentTime = 400;
  window.dispatchEvent(press("click", button));
  finish();
  await settled();
  expect(owner.paint).toHaveBeenCalledOnce();
});
