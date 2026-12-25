// Ported from Astryx Dialog (@astryxdesign/core 0.7.29, packages/core/src/Dialog/Dialog.tsx), MIT,
// Copyright (c) 2026 Meta Platforms, Inc. Notice: docs/design/component-sources.md#licences-and-notices.
import type { ComponentChildren, JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../../motion/animate";
import { Icon } from "../../ui/icons";
import { createDialogController, type DialogController } from "./dialog-controller";
import { PanelClose } from "./panel-close";
import { PanelSettled } from "./panel-rows";
import { IconButton } from "../actions/icon-button";

/**
 * A panel above the page for detail that would otherwise stretch a card and the cards beside it.
 *
 * A native `<dialog>` opened with `showModal()`: the page behind is inert, focus moves in and returns to the row that
 * opened it, and Escape, Android's back gesture (the dialog's own `cancel` event) and a press on the dimmed page close
 * it. On a wide screen it is a centred panel that arrives from the row that opened it; on a phone it is a sheet docked to
 * the bottom of the screen. Its content stays inside the app's own tree, so hidden amounts stay hidden in it at once.
 * Its opening and closing live in dialog-controller.ts; a long list inside it shows its first screen while the panel
 * moves (usePanelRows, panel-rows.ts).
 *
 * Library search, 2026-12-19 (component-sources.md): Astryx `Dialog` ported for its behaviour (the native modal, the
 * `cancel` event as the close request) and its plain tinted backdrop, which it keeps free of blur because a full-screen
 * blur is costly to repaint. Astryx `BottomSheet` was read for the phone sheet; only its look is taken. Departures, by
 * owner direction (2026-12-19: motion is embraced or not used): where Astryx steps 16 px toward its opener, this panel
 * grows out of the row that opened it, flies the whole way and overshoots a touch before it settles, its heading and
 * content rising in after it (layers.css), and it shrinks back toward that row when it closes (Astryx closes at once);
 * a phone's sheet springs up past its place and settles. Under reduced motion it neither travels nor scales, and simply
 * appears.
 *
 * @catalogue Layout and navigation
 * @instead a modal, popup or overlay built by hand
 */
export function DetailDialog(props: {
  readonly open: boolean;
  /** Called once the panel has finished closing, by any means. */
  readonly onClose: () => void;
  readonly title: ComponentChildren;
  /** The control that opens the panel: the entrance starts from it and focus returns to it. Safari does not focus a
   * button it clicks, so the focused element alone is not enough. */
  readonly opener?: () => HTMLElement | null;
  readonly id?: string;
  /** Classes for the panel's content (for example `chart-table`), never the dialog itself, whose display is its own. */
  readonly class?: string;
  readonly children: ComponentChildren;
}): JSX.Element {
  const ref = useRef<HTMLDialogElement>(null);
  const [motion] = useState(() => createMotion());
  const controller = useRef<DialogController | null>(null);
  const pressStartedOnBackdrop = useRef(false);
  const [settled, setSettled] = useState(false);
  /** Counts closings, so an entrance that a close cut short and a reopening followed does not settle the new one. */
  const closings = useRef(0);
  /** What a control inside asked to run once the panel has closed (usePanelClose). */
  const afterClose = useRef<(() => void) | null>(null);
  const onClose = useRef(props.onClose);
  onClose.current = props.onClose;

  const control = (): DialogController | null => {
    const dialog = ref.current;
    if (dialog === null) return null;
    controller.current ??= createDialogController(dialog, {
      motion,
      timing: (duration, easing) => timingFrom(getComputedStyle(dialog), duration, easing),
      docked: () => getComputedStyle(dialog).getPropertyValue("--dialog-docked").trim() === "1",
      box: () => dialog.getBoundingClientRect(),
      pose: () => {
        const { transform, opacity } = getComputedStyle(dialog);
        return { transform, opacity };
      },
      onSettled: () => {
        // The heading and content rise in a little after the panel itself (layers.css): the rest of a long list waits
        // until they too stand still, so its one long frame falls where nothing moves.
        const opening = closings.current;
        const moving = dialog.getAnimations({ subtree: true }).map((animation) => animation.finished);
        void Promise.allSettled(moving).then(() => {
          if (closings.current === opening) setSettled(true);
        });
      },
      onClosed: () => {
        // A closed panel goes back to its first screen, so the next entrance starts as light as this one did.
        closings.current += 1;
        setSettled(false);
        onClose.current();
        const then = afterClose.current;
        afterClose.current = null;
        then?.();
      },
    });
    return controller.current;
  };

  useLayoutEffect(() => {
    if (props.open) {
      const focused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      control()?.show(props.opener?.() ?? focused);
    } else control()?.requestClose();
  }, [props.open]);

  const requestClose = (): void => {
    control()?.requestClose();
  };
  const [closePanel] = useState(() => (then?: () => void): void => {
    afterClose.current = then ?? null;
    control()?.requestClose();
  });

  return (
    <dialog
      ref={ref}
      id={props.id}
      class="detail-dialog"
      data-settled={settled ? "" : undefined}
      aria-labelledby={props.id === undefined ? undefined : `${props.id}-title`}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        requestClose();
      }}
      onPointerDown={(event) => {
        pressStartedOnBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        // The panel's own box fills the dialog, so a press that starts and ends on the dialog itself is on the dimmed page.
        if (event.target === event.currentTarget && pressStartedOnBackdrop.current) requestClose();
        pressStartedOnBackdrop.current = false;
      }}
    >
      <div class="detail-dialog-panel">
        <header class="detail-dialog-header">
          <h2 id={props.id === undefined ? undefined : `${props.id}-title`}>{props.title}</h2>
          <IconButton class="detail-dialog-close" label="Close" onClick={requestClose}>
            <Icon name="close" size={20} />
          </IconButton>
        </header>
        <div class={props.class === undefined ? "detail-dialog-body" : `detail-dialog-body ${props.class}`}>
          <PanelClose.Provider value={closePanel}>
            <PanelSettled.Provider value={settled}>{props.children}</PanelSettled.Provider>
          </PanelClose.Provider>
        </div>
      </div>
    </dialog>
  );
}
