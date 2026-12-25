// Ported from Astryx Dialog (@astryxdesign/core 0.7.29, packages/core/src/Dialog/Dialog.tsx), MIT,
// Copyright (c) 2026 Meta Platforms, Inc. Notice: docs/design/component-sources.md#licences-and-notices.
import type { Motion, MotionTiming } from "../../motion/animate";

interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** How far below its place a panel that nothing opened rises from. */
const RISE = 32;

/**
 * The way from the panel's place to the row that opened it, centre to centre: the panel grows out of that row and
 * shrinks back into it. Astryx steps only 16 px toward the row; owner direction, 2026-12-19, asks for motion that is
 * embraced, so the panel travels the whole way. A panel nothing opened rises from just below its place.
 */
export function travelFrom(opener: Box | null, panel: Box): { readonly x: number; readonly y: number } {
  if (opener === null) return { x: 0, y: RISE };
  return {
    x: Math.round(opener.left + opener.width / 2 - (panel.left + panel.width / 2)),
    y: Math.round(opener.top + opener.height / 2 - (panel.top + panel.height / 2)),
  };
}

const at = (travel: { readonly x: number; readonly y: number }, share: number, scale: number): string =>
  `translate(${String(Math.round(travel.x * share))}px, ${String(Math.round(travel.y * share))}px) scale(${String(scale)})`;

/**
 * The panel's entrance. A centred panel grows out of its row, small and clear, flies to the middle, overshoots a touch
 * and settles; a docked sheet springs up from the bottom edge past its place and settles back. Each leg eases on its own.
 */
export function entranceFrames(docked: boolean, travel: { readonly x: number; readonly y: number }): Keyframe[] {
  if (docked)
    return [
      { transform: "translateY(100%)", offset: 0 },
      { transform: "translateY(-2.5%)", offset: 0.7 },
      { transform: "none", offset: 1 },
    ];
  return [
    { opacity: 0, transform: at(travel, 1, 0.35), offset: 0 },
    { opacity: 1, offset: 0.3 },
    { transform: at(travel, 0, 1.025), offset: 0.72 },
    { opacity: 1, transform: "none", offset: 1 },
  ];
}

/** Where the panel is drawn now, which is not its place while its entrance still runs. */
export interface Pose {
  readonly transform: string;
  readonly opacity: string;
}

/**
 * The panel's exit from where it is drawn: a centred panel shrinks back toward its row as it fades; a sheet drops below
 * the bottom edge. Closed midway through its entrance it turns round there, instead of jumping to full size first.
 */
export function exitFrames(
  docked: boolean,
  travel: { readonly x: number; readonly y: number },
  from: Pose,
): Keyframe[] {
  if (docked) return [{ transform: from.transform }, { transform: "translateY(100%)" }];
  return [{ ...from }, { opacity: 0, transform: at(travel, 0.7, 0.5) }];
}

/** The control that opened the panel: the entrance starts from it and focus returns to it. */
export interface Opener {
  readonly isConnected: boolean;
  getBoundingClientRect(): Box;
  focus(options?: FocusOptions): void;
}

/** What the controller needs of a native `<dialog>`. */
export interface DialogPanel {
  readonly open: boolean;
  readonly dataset: DOMStringMap;
  showModal(): void;
  close(): void;
}

export interface DialogSettings {
  readonly motion: Motion;
  /** Reads a motion's timing from the panel's own tokens. */
  readonly timing: (durationToken: string, easingToken: string) => MotionTiming;
  /** Whether the panel is a sheet docked to the bottom of the screen (a phone). */
  readonly docked: () => boolean;
  /** Where the open panel sits on screen, measured once it is open. */
  readonly box: () => Box;
  /** How the panel is drawn at this moment, also in the middle of a motion. */
  readonly pose: () => Pose;
  /** Called once the entrance has finished, or at once when there is none: the panel stands still from here on. */
  readonly onSettled: () => void;
  /** Called once the panel has finished closing, by any means. */
  readonly onClosed: () => void;
}

export interface DialogController {
  /** Opens the panel as a modal dialog and plays its entrance. */
  show(opener: Opener | null): void;
  /** Plays the exit, then closes the panel and returns focus. A second request while it leaves is ignored. */
  requestClose(): void;
}

/**
 * Opens and closes one detail panel: the entrance from its opener, the exit before the dialog closes, and focus back
 * to the opener afterwards. Under reduced motion the motion plays nothing, so the panel opens and closes at once.
 */
export function createDialogController(panel: DialogPanel & Element, settings: DialogSettings): DialogController {
  let opener: Opener | null = null;
  let closing = false;
  let travel = { x: 0, y: RISE };
  let docked = false;
  /** Each leg of a motion eases on its own; the motion as a whole runs at an even pace. */
  const legs = (frames: Keyframe[], easing: string): Keyframe[] => frames.map((frame) => ({ ...frame, easing }));

  const finish = (): void => {
    closing = false;
    settings.motion.stop(panel);
    delete panel.dataset.closing;
    if (panel.open) panel.close();
    // Focus goes back to the row that opened the panel, even when it was opened without being focused first.
    const back = opener;
    opener = null;
    if (back?.isConnected === true) back.focus({ preventScroll: true });
    settings.onClosed();
  };

  return {
    show(from) {
      if (panel.open) return;
      opener = from;
      panel.showModal();
      docked = settings.docked();
      travel = travelFrom(from?.getBoundingClientRect() ?? null, settings.box());
      const timing = settings.timing("--time-arrival", "--ease-settle");
      const entrance = settings.motion.play(panel, legs(entranceFrames(docked, travel), timing.easing), {
        ...timing,
        easing: "linear",
        fill: "backwards",
      });
      // An entrance cut short by a close never settles.
      if (entrance === null) settings.onSettled();
      else entrance.finished.then(settings.onSettled, () => undefined);
    },
    requestClose() {
      if (!panel.open || closing) return;
      closing = true;
      panel.dataset.closing = "";
      const animation = settings.motion.play(panel, exitFrames(docked, travel, settings.pose()), {
        ...settings.timing("--dialog-exit", "--ease-state"),
        fill: "forwards",
      });
      if (animation === null) finish();
      else animation.finished.then(finish, () => undefined);
    },
  };
}
