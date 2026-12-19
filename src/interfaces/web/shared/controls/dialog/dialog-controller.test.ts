import { describe, expect, it, vi } from "vitest";
import type { Motion } from "../../motion/animate";
import { createDialogController, entranceFrames, entranceOffset, EXIT_FRAMES, type Opener } from "./dialog-controller";

/** A native dialog as the controller sees it: whether it is open, its data attributes, and its two methods. */
function makePanel() {
  const panel = {
    open: false,
    dataset: {} as DOMStringMap,
    showModal: vi.fn(() => {
      panel.open = true;
    }),
    close: vi.fn(() => {
      panel.open = false;
    }),
  };
  return panel;
}

/** A motion that records what it plays and, unless reduced, hands back an animation the test finishes by hand. */
function makeMotion(reduced = false) {
  const played: { frames: Keyframe[]; duration: number; fill: FillMode | undefined }[] = [];
  let finishLast = (): void => undefined;
  const motion: Motion = {
    play: (_element, frames, timing) => {
      played.push({ frames, duration: timing.duration, fill: timing.fill });
      if (reduced) return null;
      const finished = new Promise<Animation>((resolve) => {
        finishLast = () => {
          resolve({} as Animation);
        };
      });
      return { finished } as Animation;
    },
    stop: vi.fn(),
  };
  return {
    motion,
    played,
    finish: () => {
      finishLast();
    },
  };
}

function makeOpener(box = { left: 1000, top: 700, width: 200, height: 40 }) {
  return { isConnected: true, getBoundingClientRect: () => box, focus: vi.fn() } satisfies Opener;
}

const tokens: Record<string, number> = { "--time-arrival": 560, "--dialog-exit": 247 };

function setUp(options: { readonly reduced?: boolean; readonly docked?: boolean } = {}) {
  const panel = makePanel();
  const motion = makeMotion(options.reduced);
  const onClosed = vi.fn();
  const controller = createDialogController(panel as unknown as typeof panel & Element, {
    motion: motion.motion,
    timing: (duration, easing) => ({ duration: tokens[duration] ?? 0, easing }),
    docked: () => options.docked === true,
    view: () => ({ width: 1440, height: 900 }),
    onClosed,
  });
  return { panel, motion, onClosed, controller };
}

describe("entranceOffset", () => {
  it("steps 16px from the opener toward the middle of the screen, as Astryx does", () => {
    const offset = entranceOffset({ left: 1000, top: 700, width: 200, height: 40 }, { width: 1440, height: 900 });
    expect(Math.round(Math.hypot(offset.x, offset.y))).toBe(16);
    expect(offset.x).toBeGreaterThan(0);
    expect(offset.y).toBeGreaterThan(0);
  });

  it("rises from just below its place when nothing opened it", () => {
    expect(entranceOffset(null, { width: 1440, height: 900 })).toEqual({ x: 0, y: 16 });
  });

  it("does not divide by zero for an opener in the very middle", () => {
    expect(entranceOffset({ left: 710, top: 440, width: 20, height: 20 }, { width: 1440, height: 900 })).toEqual({
      x: 0,
      y: 0,
    });
  });
});

describe("entranceFrames", () => {
  it("rises a docked sheet from the bottom edge and steps a centred panel in from its opener", () => {
    expect(entranceFrames(true, { x: 3, y: 4 })[0]).toEqual({ opacity: 0, transform: "translateY(100%)" });
    expect(entranceFrames(false, { x: 3, y: 4 })[0]).toEqual({
      opacity: 0,
      transform: "translate(3px, 4px) scale(0.95)",
    });
    expect(entranceFrames(false, { x: 3, y: 4 })[1]).toEqual({ opacity: 1, transform: "none" });
  });
});

describe("createDialogController", () => {
  it("opens as a modal and arrives on the arrival time, held at its first frame until it starts", () => {
    const { panel, motion, controller } = setUp();
    controller.show(makeOpener());
    expect(panel.showModal).toHaveBeenCalledOnce();
    expect(motion.played[0]?.duration).toBe(560);
    expect(motion.played[0]?.fill).toBe("backwards");
    controller.show(makeOpener());
    expect(panel.showModal).toHaveBeenCalledOnce();
  });

  it("docks without travelling sideways on a phone", () => {
    const { motion, controller } = setUp({ docked: true });
    controller.show(makeOpener());
    expect(motion.played[0]?.frames[0]).toEqual({ opacity: 0, transform: "translateY(100%)" });
  });

  it("plays its exit before it closes, ignores a second request meanwhile, then returns focus", async () => {
    const { panel, motion, onClosed, controller } = setUp();
    const opener = makeOpener();
    controller.show(opener);
    controller.requestClose();
    controller.requestClose();
    expect(motion.played).toHaveLength(2);
    expect(motion.played[1]?.frames).toBe(EXIT_FRAMES);
    expect(motion.played[1]?.duration).toBe(247);
    expect(panel.dataset.closing).toBe("");
    expect(panel.open).toBe(true);
    motion.finish();
    await Promise.resolve();
    await Promise.resolve();
    expect(panel.open).toBe(false);
    expect(panel.dataset.closing).toBeUndefined();
    expect(opener.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(onClosed).toHaveBeenCalledOnce();
  });

  it("closes at once under reduced motion, and leaves focus alone when the opener has gone", () => {
    const { panel, onClosed, controller } = setUp({ reduced: true });
    const opener = { ...makeOpener(), isConnected: false };
    controller.show(opener);
    controller.requestClose();
    expect(panel.open).toBe(false);
    expect(opener.focus).not.toHaveBeenCalled();
    expect(onClosed).toHaveBeenCalledOnce();
  });

  it("does nothing when asked to close a panel that is not open", () => {
    const { motion, onClosed, controller } = setUp();
    controller.requestClose();
    expect(motion.played).toHaveLength(0);
    expect(onClosed).not.toHaveBeenCalled();
  });
});
