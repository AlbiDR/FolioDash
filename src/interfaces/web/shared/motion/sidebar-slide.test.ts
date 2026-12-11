import { afterEach, describe, expect, it, vi } from "vitest";
import { isSliding, onSlideEnd, slideSidebar } from "./sidebar-slide";

const tokens: Record<string, string> = { "--time-page": "500ms", "--ease-morph": "cubic-bezier(0.3, 0, 0, 1)" };

/** An element as the slide sees it: a fake Web Animations `animate` whose animation finishes when told to. */
function makeElement() {
  const finishes: (() => void)[] = [];
  const animate = vi.fn(() => ({
    cancel: vi.fn(),
    finish: vi.fn(),
    playState: "running",
    finished: new Promise<void>((resolve) => finishes.push(resolve)),
  }));
  return { animate, finishes };
}

/** The shell with its sidebar inside, and the reduced-motion preference the slide reads. */
function makeShell(reduced = false) {
  const nav = makeElement();
  const shell = { ...makeElement(), querySelector: vi.fn(() => nav) };
  vi.stubGlobal("window", { matchMedia: () => ({ matches: reduced }) });
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: (name: string) => tokens[name] ?? "" }));
  return { shell, nav };
}

const slide = (shell: ReturnType<typeof makeShell>["shell"], from: number, to: number): void => {
  slideSidebar(shell as unknown as HTMLElement, from, to);
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("slideSidebar", () => {
  it("slides the column and the sidebar on the page time and morph curve", () => {
    const { shell, nav } = makeShell();
    slide(shell, 208, 0);
    expect(shell.animate).toHaveBeenCalledWith(
      [{ "--nav-w": "208px" }, { "--nav-w": "0px" }],
      expect.objectContaining({ duration: 500, easing: "cubic-bezier(0.3, 0, 0, 1)" }),
    );
    expect(nav.animate).toHaveBeenCalledWith(
      [
        { transform: "translateX(0px)", opacity: 1 },
        { transform: "translateX(-208px)", opacity: 0 },
      ],
      expect.objectContaining({ duration: 500, easing: "cubic-bezier(0.3, 0, 0, 1)" }),
    );
  });

  it("holds the old layout until the slide starts and nothing once it ends, both ways", () => {
    // Chromium can resolve the start a fraction of a millisecond after the frame's time. With no fill that frame showed
    // the committed layout: the page at its new width and the charts drawn there, the resize journey's bounce.
    for (const [from, to] of [
      [208, 0],
      [0, 208],
    ] as const) {
      const { shell, nav } = makeShell();
      slide(shell, from, to);
      for (const element of [shell, nav]) {
        const [, options] = element.animate.mock.calls[0] as unknown as [Keyframe[], KeyframeAnimationOptions];
        expect(options.fill).toBe("backwards");
      }
    }
  });

  it("is sliding until the column's animation finishes, then tells each listener once", async () => {
    const { shell } = makeShell();
    const ended = vi.fn();
    const stop = onSlideEnd(ended);
    slide(shell, 208, 0);
    expect(isSliding()).toBe(true);
    shell.finishes[0]?.();
    await Promise.resolve();
    await Promise.resolve();
    expect(isSliding()).toBe(false);
    expect(ended).toHaveBeenCalledOnce();
    stop();
  });

  it("changes the layout at once with reduced motion", () => {
    const { shell, nav } = makeShell(true);
    slide(shell, 208, 0);
    expect(shell.animate).not.toHaveBeenCalled();
    expect(nav.animate).not.toHaveBeenCalled();
  });
});
