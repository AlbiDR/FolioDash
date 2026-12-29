// The app loads preact/compat, so the thumb is tested with it.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import "../../../tokens.css";
import "../../../../app/styles/controls-and-charts.css";
import "../../../ui/control-feedback.css";
import { RangeSelector } from "../../../ui/range-selector";

const host = document.createElement("div");
host.className = "shell";
host.style.width = "340px";
document.body.append(host);
afterEach(() => {
  vi.restoreAllMocks();
  render(null, host);
  host.replaceChildren();
  host.removeAttribute("dir");
  host.style.cssText = "width: 340px";
  document.documentElement.removeAttribute("dir");
  document.documentElement.style.fontSize = "";
});

const NAMES = ["1M", "3M", "6M", "YTD", "All"];
function show(value: string, names = NAMES): void {
  const options = names.map((name) => ({ id: name, label: name }));
  render(<RangeSelector label="Range" size="range" options={options} value={value} onChange={vi.fn()} />, host);
}
const find = (selector: string): HTMLElement => {
  const found = host.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`No ${selector}`);
  return found;
};
const option = (name: string): HTMLElement => {
  const found = [...host.querySelectorAll("button")].find((button) => button.textContent === name);
  if (found === undefined) throw new Error(`No option ${name}`);
  return found;
};
const thumb = (): HTMLElement => find(".choice-thumb");
const frame = (): Promise<number> => new Promise(requestAnimationFrame);
const box = (element: Element): readonly [number, number] => {
  const { left, right } = element.getBoundingClientRect();
  return [left, right];
};
/** How far the thumb is from an option, on the worse of its four sides. */
function off(name: string): number {
  const a = thumb().getBoundingClientRect();
  const b = option(name).getBoundingClientRect();
  return Math.max(...(["left", "right", "top", "bottom"] as const).map((side) => Math.abs(a[side] - b[side])));
}
/** The words drawn in the accent. */
const lit = (): (string | null)[] =>
  [...host.querySelectorAll(".choice-words > [data-on]")].map((word) => word.getAttribute("data-word"));
/** Everything that moves anywhere, by name, so a failure says what it was. */
const everythingMoving = (): string[] =>
  document.getAnimations().map((animation) => {
    const { target } = animation.effect as KeyframeEffect;
    const what = animation instanceof CSSTransition ? animation.transitionProperty : animation.id;
    return `${what} of ${target?.className ?? ""} "${target?.textContent ?? ""}" at ${String(animation.currentTime)}`;
  });
const moving = (): Animation[] => thumb().getAnimations();
async function rest(): Promise<void> {
  while (moving().length > 0) await frame();
}
/** Sets the thumb and the words to one moment of the movement, so a slow machine measures the same as a fast one. */
function at(time: number): readonly [number, number] {
  for (const part of [thumb(), find(".choice-words")]) {
    for (const animation of part.getAnimations()) {
      animation.pause();
      animation.currentTime = time;
    }
  }
  return box(thumb());
}

it("keeps the width of a pressed option, by which the thumb is measured", () => {
  show("6M");
  // The general rule for a pressed button scales it by this value, and it wins over a plain `scale` of the option.
  for (const name of NAMES) expect(getComputedStyle(option(name)).getPropertyValue("--control-sink")).toBe("1");
});

it("lies over the chosen option at once on arrival, on all four sides", () => {
  show("6M");
  expect(moving()).toHaveLength(0);
  expect(off("6M")).toBeLessThan(0.5);
  expect(thumb().getAttribute("aria-hidden")).toBe("true");
  expect(find(".choice-words").getAttribute("aria-hidden")).toBe("true");
});

it("stretches over both choices, stays in its track and lands on the new one", async () => {
  show("1M");
  const from = box(option("1M"));
  show("All");
  const goal = box(option("All"));
  expect(moving()).toHaveLength(1);
  expect(at(0)[0]).toBeCloseTo(from[0], 0);
  const over = at(115);
  expect(Math.abs(over[0] - from[0])).toBeLessThan(0.5);
  expect(over[1]).toBeGreaterThan(goal[0]);
  for (let time = 0; time <= 520; time += 13) {
    const [start, end] = at(time);
    expect(start).toBeGreaterThanOrEqual(from[0] - 0.05);
    expect(end).toBeLessThanOrEqual(goal[1] + 0.05);
  }
  for (const animation of moving()) animation.play();
  await rest();
  expect(off("All")).toBeLessThan(0.5);
});

it("goes left exactly as it goes right", async () => {
  const track = (): readonly [number, number] => [box(option("1M"))[0], box(option("All"))[1]];
  const ways: number[][] = [];
  for (const [from, to] of [
    ["1M", "All"],
    ["All", "1M"],
  ] as const) {
    render(null, host);
    show(from);
    show(to);
    const [left, right] = track();
    ways.push(
      [40, 90, 150, 230, 330, 450].flatMap((time) => {
        const [start, end] = at(time);
        return to === "All" ? [start - left, end - left] : [right - end, right - start];
      }),
    );
  }
  ways[0]?.forEach((place, index) => {
    expect(Math.abs(place - (ways[1]?.[index] ?? NaN))).toBeLessThan(1);
  });
  await Promise.resolve();
});

it("turns round midway from where it is drawn, without a jump", () => {
  show("1M");
  show("All");
  for (const time of [60, 150]) {
    const [start, end] = at(time);
    show(time === 60 ? "3M" : "All");
    const after = at(0);
    expect(Math.abs(after[0] - start)).toBeLessThan(1);
    expect(Math.abs(after[1] - end)).toBeLessThan(1);
  }
});

/** Every frame of a movement that is turned to `then` once it has run for `after` milliseconds, as the page draws it:
 * nothing is paused or set. The movement's own clock counts, because a busy machine starts it frames after the press that
 * asked for it. The press falls between two frames, as a person's does. */
async function turned(then: string, after: number): Promise<{ readonly frames: number[][]; readonly press: number }> {
  const frames: number[][] = [];
  const start = Number(document.timeline.currentTime);
  let press = 0;
  while (moving().length > 0) {
    await frame();
    const time = Number(document.timeline.currentTime) - start;
    if (time === frames.at(-1)?.[0]) continue;
    frames.push([time, ...box(thumb())]);
    const run = Math.max(0, ...moving().map((animation) => Number(animation.currentTime ?? 0)));
    if (press > 0 || frames.length < 2 || run < after) continue;
    press = frames.length;
    await new Promise((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = resolve;
      channel.port2.postMessage(null);
    });
    show(then);
  }
  return { frames, press };
}

it.each([60, 120, 180])("does not stand still for a frame when it is pressed again after %i ms", async (after) => {
  host.style.width = "700px";
  const speed = (frames: readonly number[][], index: number): number => {
    const [now = [], before = []] = [frames[index], frames[index - 1]];
    const way = [1, 2].reduce((sum, edge) => sum + Math.abs((now[edge] ?? NaN) - (before[edge] ?? NaN)), 0);
    return way / ((now[0] ?? NaN) - (before[0] ?? NaN));
  };
  // A slow machine can draw the whole movement in a frame or two, or let the press fall when it is all but over. Nothing
  // was tried then, so it is tried again. What follows the press is judged on the first try that counts, and only once.
  let tried: Awaited<ReturnType<typeof turned>> = { frames: [], press: 0 };
  const counts = (): boolean => tried.press > 1 && speed(tried.frames, tried.press - 1) > 0.1;
  for (let attempt = 0; attempt < 8 && !counts(); attempt++) {
    show("1M");
    await rest();
    await frame();
    show("6M");
    tried = await turned("All", after);
  }
  expect(counts()).toBe(true);
  expect(speed(tried.frames, tried.press)).toBeGreaterThan(0.1);
  expect(off("All")).toBeLessThan(0.05);
});

it("gives the accent to the word it leaves and the word it goes to, and to none between", async () => {
  show("1M");
  show("YTD");
  expect(lit()).toEqual(["1M", "YTD"]);
  await rest();
  await frame();
  expect(lit()).toEqual(["YTD"]);
});

it("does not move under reduced motion, only to its place", () => {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  Object.defineProperty(media, "matches", { value: true });
  vi.spyOn(window, "matchMedia").mockReturnValue(media);
  show("1M");
  show("All");
  expect(moving()).toHaveLength(0);
  expect(off("All")).toBeLessThan(0.5);
});

it("follows a resize, a larger text, a reading direction and another set of options at once", async () => {
  show("YTD");
  host.style.width = "280px";
  await frame();
  await frame();
  expect(moving()).toHaveLength(0);
  expect(off("YTD")).toBeLessThan(0.5);
  document.documentElement.style.fontSize = "200%";
  await frame();
  await frame();
  expect(off("YTD")).toBeLessThan(0.5);
  document.documentElement.style.fontSize = "";
  host.style.width = "340px";
  host.dir = "rtl";
  show("YTD", ["1M", "YTD"]);
  await rest();
  await frame();
  await frame();
  expect(off("YTD")).toBeLessThan(0.5);
});

it("ends on the choice when an option is added while it moves", async () => {
  show("1M", ["1M", "3M", "All"]);
  show("All", ["1M", "3M", "All"]);
  await frame();
  show("All");
  await rest();
  await frame();
  expect(off("All")).toBeLessThan(0.5);
});

// Half a pixel is what an error of the scale adds up to at the end of the track, so these allow a tenth of that.
it.each([
  ["a track a fraction of a pixel wide", { width: "333.4px" }, ""],
  ["a track that rounds up", { width: "333.6px" }, ""],
  ["a scale of an ancestor", { width: "333.4px", transform: "scale(0.96)" }, ""],
  ["a larger text", { width: "max-content" }, "110%"],
])("lies exactly over every option with %s", (_, style, fontSize) => {
  Object.assign(host.style, style);
  document.documentElement.style.fontSize = fontSize;
  const worst = NAMES.map((name) => {
    render(null, host);
    show(name);
    return off(name);
  });
  expect(Math.max(...worst)).toBeLessThan(0.05);
});

it("follows its option when the page's reading direction turns", async () => {
  show("1M");
  const before = box(option("1M"))[0];
  document.documentElement.dir = "rtl";
  await frame();
  expect(box(option("1M"))[0]).toBeGreaterThan(before + 100);
  expect(moving()).toHaveLength(0);
  expect(off("1M")).toBeLessThan(0.05);
});

it("draws no thumb and no word in the accent while nothing is chosen", () => {
  show("3M");
  show("none");
  expect(thumb().checkVisibility()).toBe(false);
  expect(find(".choice-words").checkVisibility()).toBe(false);
  expect(lit()).toEqual([]);
  show("3M");
  expect(thumb().checkVisibility()).toBe(true);
  expect(find(".choice-words").checkVisibility()).toBe(true);
  expect(lit()).toEqual(["3M"]);
  expect(off("3M")).toBeLessThan(0.05);
});

it("stands still when its options are only named anew", () => {
  show("3M");
  show("3M", ["1D", "3M", "6D", "YTD", "All"]);
  expect(moving()).toHaveLength(0);
  expect(thumb().hasAttribute("data-moving")).toBe(false);
  expect(lit()).toEqual(["3M"]);
});

it("leaves no movement behind when it is taken away midway", async () => {
  show("1M");
  await frame();
  show("All");
  await frame();
  const running = [...moving(), ...find(".choice-words").getAnimations()];
  expect(running).toHaveLength(2);
  render(null, host);
  expect(running.map((animation) => animation.playState)).toEqual(["idle", "idle"]);
  expect(everythingMoving()).toEqual([]);
});

/** At rest on a choice: nothing moves, and the thumb, its words and the accent are there. */
function expectRest(name: string): void {
  expect([...moving(), ...find(".choice-words").getAnimations()]).toHaveLength(0);
  expect(thumb().hasAttribute("data-moving")).toBe(false);
  expect(thumb().checkVisibility() && find(".choice-words").checkVisibility()).toBe(true);
  expect(off(name)).toBeLessThan(0.05);
  expect(find(".choice-words").style.clipPath).toContain(` ${thumb().style.left} round`);
  expect(lit()).toEqual([name]);
}

it("is on the choice when it is shown again after a choice made while it was hidden", async () => {
  show("1M");
  await frame();
  show("All");
  await frame();
  host.style.display = "none";
  show("3M");
  await frame();
  await frame();
  expect(everythingMoving()).toEqual([]);
  host.style.display = "";
  await frame();
  await frame();
  expectRest("3M");
});

it("arrives without a way when a choice follows none", async () => {
  show("1M");
  await frame();
  show("All");
  await frame();
  show("none");
  // The option that is let go fades its own word back, which is no way of the thumb.
  expect([thumb(), find(".choice-words")].flatMap((part) => part.getAnimations({ subtree: true }))).toEqual([]);
  expect(thumb().hasAttribute("data-moving")).toBe(false);
  show("3M");
  expectRest("3M");
});

it("moves both edges as plain lengths, because Safari zooms a sum with a percentage twice", () => {
  show("All");
  show("1M");
  for (const part of [thumb(), find(".choice-words")]) {
    const frames = part.getAnimations().flatMap(({ effect }) => (effect as KeyframeEffect).getKeyframes());
    expect(frames.length).toBeGreaterThan(10);
    for (const { left, right, clipPath } of frames) expect([left, right, clipPath].join(" ")).not.toContain("%");
  }
});
