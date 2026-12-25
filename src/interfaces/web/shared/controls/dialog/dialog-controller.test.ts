import { describe, expect, it, vi } from "vitest";
import type { Motion } from "../../motion/animate";
import {
  createDialogController,
  entranceFrames,
  exitFrames,
  travelFrom,
  type Opener,
  type Pose,
} from "./dialog-controller";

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

function setUp(options: { readonly reduced?: boolean; readonly docked?: boolean; readonly pose?: Pose } = {}) {
  const panel = makePanel();
  const motion = makeMotion(options.reduced);
  const onClosed = vi.fn();
  const onSettled = vi.fn();
  const controller = createDialogController(panel as unknown as typeof panel & Element, {
    motion: motion.motion,
    timing: (duration, easing) => ({ duration: tokens[duration] ?? 0, easing }),
    docked: () => options.docked === true,
    box: () => ({ left: 270, top: 150, width: 900, height: 600 }),
    pose: () => options.pose ?? REST,
    onSettled,
    onClosed,
  });
  return { panel, motion, onClosed, onSettled, controller };
}

const REST = { transform: "none", opacity: "1" };

describe("travelFrom", () => {
  it("runs from the panel's centre to the opening row's centre, so the panel grows out of that row", () => {
    expect(
      travelFrom({ left: 1000, top: 700, width: 200, height: 40 }, { left: 270, top: 150, width: 900, height: 600 }),
    ).toEqual({ x: 380, y: 270 });
  });

  it("rises from 32px below its place when nothing opened it", () => {
    expect(travelFrom(null, { left: 0, top: 0, width: 10, height: 10 })).toEqual({ x: 0, y: 32 });
  });
});

describe("entranceFrames and exitFrames", () => {
  it("grows a centred panel from a third of its size at the row, overshoots in place, and settles", () => {
    const frames = entranceFrames(false, { x: 380, y: 270 });
    expect(frames[0]).toEqual({ opacity: 0, transform: "translate(380px, 270px) scale(0.35)", offset: 0 });
    expect(frames[2]).toEqual({ transform: "translate(0px, 0px) scale(1.025)", offset: 0.72 });
    expect(frames.at(-1)).toEqual({ opacity: 1, transform: "none", offset: 1 });
  });

  it("springs a docked sheet up past its place and drops it back out", () => {
    expect(entranceFrames(true, { x: 3, y: 4 }).map((frame) => frame.transform)).toEqual([
      "translateY(100%)",
      "translateY(-2.5%)",
      "none",
    ]);
    expect(exitFrames(true, { x: 3, y: 4 }, REST).at(-1)).toEqual({ transform: "translateY(100%)" });
  });

  it("shrinks a centred panel most of the way back toward its row as it fades", () => {
    expect(exitFrames(false, { x: 100, y: 200 }, REST).at(-1)).toEqual({
      opacity: 0,
      transform: "translate(70px, 140px) scale(0.5)",
    });
  });
});

describe("a panel closed midway through its entrance", () => {
  const midway = { transform: "matrix(0.6, 0, 0, 0.6, 120, 90)", opacity: "0.7" };

  it("leaves from where it is drawn, not from its full size", () => {
    expect(exitFrames(false, { x: 100, y: 200 }, midway)[0]).toEqual(midway);
    expect(exitFrames(true, { x: 0, y: 0 }, midway)[0]).toEqual({ transform: midway.transform });
    const { motion, controller } = setUp({ pose: midway });
    controller.show(makeOpener());
    controller.requestClose();
    expect(motion.played[1]?.frames[0]).toEqual(midway);
  });
});

describe("createDialogController", () => {
  it("opens as a modal and arrives on the arrival time, held at its first frame until it starts, each leg eased", () => {
    const { panel, motion, controller } = setUp();
    controller.show(makeOpener());
    expect(panel.showModal).toHaveBeenCalledOnce();
    expect(motion.played[0]?.duration).toBe(560);
    expect(motion.played[0]?.fill).toBe("backwards");
    expect(motion.played[0]?.frames.every((frame) => frame.easing === "--ease-settle")).toBe(true);
    controller.show(makeOpener());
    expect(panel.showModal).toHaveBeenCalledOnce();
  });

  it("settles once its entrance has finished, or at once under reduced motion", async () => {
    const moving = setUp();
    moving.controller.show(makeOpener());
    expect(moving.onSettled).not.toHaveBeenCalled();
    moving.motion.finish();
    await Promise.resolve();
    expect(moving.onSettled).toHaveBeenCalledOnce();
    const still = setUp({ reduced: true });
    still.controller.show(makeOpener());
    expect(still.onSettled).toHaveBeenCalledOnce();
  });

  it("docks without travelling sideways on a phone", () => {
    const { motion, controller } = setUp({ docked: true });
    controller.show(makeOpener());
    expect(motion.played[0]?.frames[0]).toMatchObject({ transform: "translateY(100%)" });
  });

  it("plays its exit before it closes, ignores a second request meanwhile, then returns focus", async () => {
    const { panel, motion, onClosed, controller } = setUp();
    const opener = makeOpener();
    controller.show(opener);
    controller.requestClose();
    controller.requestClose();
    expect(motion.played).toHaveLength(2);
    expect(motion.played[1]?.frames.at(-1)).toEqual({ opacity: 0, transform: "translate(266px, 189px) scale(0.5)" });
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
