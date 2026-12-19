// Ported from Astryx Dialog (@astryxdesign/core 0.7.29, packages/core/src/Dialog/Dialog.tsx), MIT,
// Copyright (c) 2026 Meta Platforms, Inc. Notice: docs/design/component-sources.md#licences-and-notices.
import type { Motion, MotionTiming } from "../../motion/animate";

/** How far the panel travels toward its place from the row that opened it, as in Astryx (16 px). */
const TRAVEL = 16;

interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Where the panel starts its entrance: a short step from the opening row toward the middle of the screen (Astryx). */
export function entranceOffset(
  from: Box | null,
  view: { readonly width: number; readonly height: number },
): { readonly x: number; readonly y: number } {
  if (from === null) return { x: 0, y: TRAVEL };
  const dx = from.left + from.width / 2 - view.width / 2;
  const dy = from.top + from.height / 2 - view.height / 2;
  const distance = Math.hypot(dx, dy) || 1;
  return { x: Math.round((dx / distance) * TRAVEL), y: Math.round((dy / distance) * TRAVEL) };
}

/** The panel's entrance: a sheet rises from the bottom edge; a centred panel steps in from its opener and grows. */
export function entranceFrames(docked: boolean, offset: { readonly x: number; readonly y: number }): Keyframe[] {
  const from = docked
    ? { opacity: 0, transform: "translateY(100%)" }
    : { opacity: 0, transform: `translate(${String(offset.x)}px, ${String(offset.y)}px) scale(0.95)` };
  return [from, { opacity: 1, transform: "none" }];
}

/** The panel's exit: a short fade with a slight shrink, so it does not vanish under the person's finger. */
export const EXIT_FRAMES: Keyframe[] = [{ opacity: 1 }, { opacity: 0, transform: "scale(0.98)" }];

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
  readonly view: () => { readonly width: number; readonly height: number };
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
      const docked = settings.docked();
      const offset = docked ? { x: 0, y: 0 } : entranceOffset(from?.getBoundingClientRect() ?? null, settings.view());
      settings.motion.play(panel, entranceFrames(docked, offset), {
        ...settings.timing("--time-arrival", "--ease-settle"),
        fill: "backwards",
      });
    },
    requestClose() {
      if (!panel.open || closing) return;
      closing = true;
      panel.dataset.closing = "";
      const animation = settings.motion.play(panel, EXIT_FRAMES, {
        ...settings.timing("--dialog-exit", "--ease-state"),
        fill: "forwards",
      });
      if (animation === null) finish();
      else animation.finished.then(finish, () => undefined);
    },
  };
}
