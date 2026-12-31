import { afterEach, describe, expect, it, vi } from "vitest";
import { createMotion, skipBy, timingFrom } from "./animate";

const tokens: Record<string, string> = {
  "--time-layer": "380ms",
  "--ease-state": " cubic-bezier(0.2, 0, 0, 1) ",
  "--time-state": "180ms",
  "--ease-rebound": "cubic-bezier(0.34, 1.56, 0.64, 1)",
};
const style = { getPropertyValue: (name: string) => tokens[name] ?? "" };

/** An element as the primitive sees it: a fake Web Animations `animate` that records each motion it starts. */
function makeElement() {
  const animations: { cancel: ReturnType<typeof vi.fn> }[] = [];
  return {
    animations,
    animate: vi.fn(() => {
      const animation = { cancel: vi.fn() };
      animations.push(animation);
      return animation;
    }),
  };
}

const timing = { duration: 380, easing: "cubic-bezier(0.2, 0, 0, 1)" };
const frames = [{ opacity: 0 }, { opacity: 1 }];

afterEach(() => {
  // The timer that forgets the tokens, or the next test would read this one's.
  if (vi.isFakeTimers()) vi.runOnlyPendingTimers();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("timingFrom", () => {
  it("reads the standard duration and easing, trimmed", () => {
    expect(timingFrom(style)).toEqual(timing);
  });

  it("reads other tokens only when a caller names them", () => {
    expect(timingFrom(style, "--time-state", "--ease-rebound")).toEqual({
      duration: 180,
      easing: "cubic-bezier(0.34, 1.56, 0.64, 1)",
    });
  });

  it("asks the page for a token once in a task, and again in the next", () => {
    vi.useFakeTimers();
    class Computed {
      getPropertyValue = vi.fn((name: string) => tokens[name] ?? "");
    }
    vi.stubGlobal("CSSStyleDeclaration", Computed);
    const page = new Computed();
    expect(timingFrom(page)).toEqual(timing);
    expect(timingFrom(new Computed())).toEqual(timing);
    expect(page.getPropertyValue).toHaveBeenCalledTimes(2);
    vi.runAllTimers();
    timingFrom(page);
    expect(page.getPropertyValue).toHaveBeenCalledTimes(4);
  });

  it("gives an easing the browser accepts, and no duration, while the stylesheet is not there", () => {
    expect(timingFrom({ getPropertyValue: () => "" })).toEqual({ duration: 0, easing: "linear" });
  });

  it("does not remember a missing token, so the stylesheet counts as soon as it is there", () => {
    vi.useFakeTimers();
    let arrived = false;
    class Computed {
      getPropertyValue = (name: string): string => (arrived ? (tokens[name] ?? "") : "");
    }
    vi.stubGlobal("CSSStyleDeclaration", Computed);
    expect(timingFrom(new Computed())).toEqual({ duration: 0, easing: "linear" });
    arrived = true;
    expect(timingFrom(new Computed())).toEqual(timing);
  });
});

describe("createMotion", () => {
  it("starts the keyframes with the given timing and returns the animation", () => {
    const element = makeElement();
    const animation = createMotion(() => false).play(element as unknown as Element, frames, timing);
    expect(element.animate).toHaveBeenCalledWith(frames, timing);
    expect(animation).toBe(element.animations[0]);
  });

  it("passes on how a motion holds its end state and combines, only when the caller sets them", () => {
    const element = makeElement();
    createMotion(() => false).play(element as unknown as Element, frames, {
      ...timing,
      fill: "forwards",
      composite: "add",
    });
    expect(element.animate).toHaveBeenCalledWith(frames, { ...timing, fill: "forwards", composite: "add" });
  });

  it("replaces the motion an element already has, so motions never stack", () => {
    const element = makeElement();
    const motion = createMotion(() => false);
    motion.play(element as unknown as Element, frames, timing);
    motion.play(element as unknown as Element, frames, timing);
    expect(element.animations[0]?.cancel).toHaveBeenCalledOnce();
    expect(element.animations[1]?.cancel).not.toHaveBeenCalled();
  });

  it("stops the current motion and forgets it, so a second stop does nothing more", () => {
    const element = makeElement();
    const motion = createMotion(() => false);
    motion.play(element as unknown as Element, frames, timing);
    motion.stop(element as unknown as Element);
    motion.stop(element as unknown as Element);
    expect(element.animations[0]?.cancel).toHaveBeenCalledOnce();
  });

  it("stops an element with no motion without error", () => {
    const element = makeElement();
    expect(() => {
      createMotion(() => false).stop(element as unknown as Element);
    }).not.toThrow();
  });

  it("starts nothing under reduced motion, and cancels the motion it replaces", () => {
    const element = makeElement();
    let reduced = false;
    const motion = createMotion(() => reduced);
    motion.play(element as unknown as Element, frames, timing);
    reduced = true;
    expect(motion.play(element as unknown as Element, frames, timing)).toBeNull();
    expect(element.animate).toHaveBeenCalledOnce();
    expect(element.animations[0]?.cancel).toHaveBeenCalledOnce();
  });

  it("reads the reduced-motion preference from the window by default", () => {
    vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });
    const element = makeElement();
    expect(createMotion().play(element as unknown as Element, frames, timing)).toBeNull();
    expect(element.animate).not.toHaveBeenCalled();
  });

  it("starts nothing where the Web Animations API is missing", () => {
    const element = { animations: [] };
    expect(createMotion(() => false).play(element as unknown as Element, frames, timing)).toBeNull();
  });
  it("ends a motion by twice its length on the wall clock when the page draws no frame, as a starved page does", () => {
    // Release 47792172365: the Safari engine drew no frame for seconds, so a breakpoint carry sat pending at its first
    // keyframe and the page was measured 224px wide of where it is laid out.
    vi.useFakeTimers();
    const animation = {
      playState: "running" as AnimationPlayState,
      cancel: vi.fn(),
      finish: vi.fn(() => {
        animation.playState = "finished";
      }),
    };
    const element = { animate: vi.fn(() => animation) };
    createMotion(() => false).play(element as unknown as Element, frames, timing);
    vi.advanceTimersByTime(2 * 380 - 1);
    expect(animation.finish).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(animation.finish).toHaveBeenCalledOnce();
  });

  it("leaves a motion that ended on its own, and calls the deadline off when the motion is stopped or replaced", () => {
    vi.useFakeTimers();
    const made: {
      playState: AnimationPlayState;
      cancel: ReturnType<typeof vi.fn>;
      finish: ReturnType<typeof vi.fn>;
    }[] = [];
    const element = {
      animate: vi.fn(() => {
        const animation = { playState: "running" as AnimationPlayState, cancel: vi.fn(), finish: vi.fn() };
        made.push(animation);
        return animation;
      }),
    };
    const motion = createMotion(() => false);
    motion.play(element as unknown as Element, frames, timing);
    motion.play(element as unknown as Element, frames, timing);
    motion.stop(element as unknown as Element);
    const other = makeElement();
    const ended = { playState: "finished" as AnimationPlayState, cancel: vi.fn(), finish: vi.fn() };
    other.animate.mockReturnValueOnce(ended);
    motion.play(other as unknown as Element, frames, timing);
    vi.advanceTimersByTime(10 * 380);
    expect(made[0]?.finish).not.toHaveBeenCalled();
    expect(made[1]?.finish).not.toHaveBeenCalled();
    expect(ended.finish).not.toHaveBeenCalled();
  });
});

describe("skipBy", () => {
  it("skips a view transition still unfinished at twice its longest animation, as on a page that draws no frame", async () => {
    vi.useFakeTimers();
    const unfinished = { skipTransition: vi.fn(), finished: new Promise<void>(() => undefined) };
    skipBy(unfinished as unknown as ViewTransition, 450);
    vi.advanceTimersByTime(899);
    expect(unfinished.skipTransition).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(unfinished.skipTransition).toHaveBeenCalledOnce();

    let done = (): void => undefined;
    const finished = {
      skipTransition: vi.fn(),
      finished: new Promise<void>((resolve) => {
        done = resolve;
      }),
    };
    skipBy(finished as unknown as ViewTransition, 450);
    done();
    await vi.advanceTimersByTimeAsync(10 * 450);
    expect(finished.skipTransition).not.toHaveBeenCalled();
  });
});
