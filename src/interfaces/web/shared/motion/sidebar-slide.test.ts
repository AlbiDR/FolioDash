import { afterEach, describe, expect, it, vi } from "vitest";
import { columnWidth, isSliding, onSlideEnd, slideSidebar } from "./sidebar-slide";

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
  const drawn = { column: "0px 1232px" };
  const nav = makeElement();
  const shell = { ...makeElement(), querySelector: vi.fn(() => nav) };
  vi.stubGlobal("window", { matchMedia: () => ({ matches: reduced }) });
  vi.stubGlobal("getComputedStyle", () => ({
    gridTemplateColumns: drawn.column,
    getPropertyValue: (name: string) => tokens[name] ?? "",
  }));
  return { shell, nav, drawn };
}

/** Slides from the drawn width to the width the new state gives the column. */
const slide = ({ shell, drawn }: ReturnType<typeof makeShell>, from: number, to: number): void => {
  drawn.column = `${String(to)}px 1232px`;
  slideSidebar(shell as unknown as HTMLElement, from);
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("slideSidebar", () => {
  it("slides the column and the sidebar on the page time and morph curve", () => {
    const page = makeShell();
    const { shell, nav } = page;
    slide(page, 208, 0);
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

  it("holds the old layout until the slide starts and no layout once it ends, both ways", () => {
    // Chromium can resolve the start a fraction of a millisecond after the frame's time. With no fill that frame showed
    // the committed layout: the page at its new width and the charts drawn there, the resize journey's bounce.
    for (const [from, to] of [
      [208, 0],
      [0, 208],
    ] as const) {
      const page = makeShell();
      const { shell, nav } = page;
      slide(page, from, to);
      const fillOf = (element: typeof nav): FillMode | undefined =>
        (element.animate.mock.calls[0] as unknown as [Keyframe[], KeyframeAnimationOptions])[1].fill;
      expect(fillOf(shell)).toBe("backwards");
      // The sidebar holds its last keyframe too, until the slide ends (the next test).
      expect(fillOf(nav)).toBe("both");
    }
  });

  it("lets go of the sidebar's last keyframe when the slide has ended, never before", async () => {
    // Without the hold, WebKit showed the first keyframe again for one frame at the end: an opened sidebar blinked away.
    const page = makeShell();
    const { shell, nav } = page;
    slide(page, 0, 208);
    const animation = nav.animate.mock.results[0]?.value as { cancel: ReturnType<typeof vi.fn> };
    expect(animation.cancel).not.toHaveBeenCalled();
    shell.finishes[0]?.();
    await Promise.resolve();
    await Promise.resolve();
    expect(animation.cancel).toHaveBeenCalledOnce();
  });

  it("moves only the page when the sidebar already stands where it ends", () => {
    const page = makeShell();
    page.drawn.column = "208px 1232px";
    slideSidebar(page.shell as unknown as HTMLElement, 0, true);
    expect(page.shell.animate).toHaveBeenCalledOnce();
    expect(page.nav.animate).not.toHaveBeenCalled();
  });

  it("is sliding until the column's animation finishes, then tells each listener once", async () => {
    const page = makeShell();
    const { shell } = page;
    const ended = vi.fn();
    const stop = onSlideEnd(ended);
    slide(page, 208, 0);
    expect(isSliding()).toBe(true);
    shell.finishes[0]?.();
    await Promise.resolve();
    await Promise.resolve();
    expect(isSliding()).toBe(false);
    expect(ended).toHaveBeenCalledOnce();
    stop();
  });

  it("goes back from the drawn place in its part of the time when it is pressed midway", async () => {
    const page = makeShell();
    const { shell, nav } = page;
    slide(page, 208, 0);
    slide(page, 52, 208);
    expect(shell.animate).toHaveBeenLastCalledWith(
      [{ "--nav-w": "52px" }, { "--nav-w": "208px" }],
      expect.objectContaining({ duration: 375 }),
    );
    expect(nav.animate).toHaveBeenLastCalledWith(
      [
        { transform: "translateX(-156px)", opacity: 0.25 },
        { transform: "translateX(0px)", opacity: 1 },
      ],
      expect.objectContaining({ duration: 375 }),
    );
    shell.finishes[1]?.();
    await vi.waitFor(() => {
      expect(isSliding()).toBe(false);
    });
  });

  it("does not slide where the shell has no column, or when the column has its width already", () => {
    const page = makeShell();
    slide(page, 208, 208);
    page.drawn.column = "none";
    expect(columnWidth(page.shell as unknown as HTMLElement)).toBeNull();
    slideSidebar(page.shell as unknown as HTMLElement, 208);
    expect(page.shell.animate).not.toHaveBeenCalled();
  });

  it("changes the layout at once with reduced motion", () => {
    const page = makeShell(true);
    const { shell, nav } = page;
    slide(page, 208, 0);
    expect(shell.animate).not.toHaveBeenCalled();
    expect(nav.animate).not.toHaveBeenCalled();
  });
});
