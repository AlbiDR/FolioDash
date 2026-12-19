import { createContext } from "preact";
import { useContext } from "preact/hooks";

/** Closes the panel around a component, then runs what follows. Outside a panel there is nothing to close. */
export type ClosePanel = (then?: () => void) => void;

export const PanelClose = createContext<ClosePanel>((then) => {
  then?.();
});

/**
 * Closes the DetailDialog a control sits in, with its exit, and then runs `then`: for a choice in the panel that leads
 * somewhere on the page, such as a day that opens in the editor. `then` runs after focus has gone back to the row that
 * opened the panel, so it may move focus on. Outside a panel `then` runs at once.
 *
 * @catalogue Layout and navigation
 * @instead closing a panel from inside it by reaching for its dialog element
 */
export function usePanelClose(): ClosePanel {
  return useContext(PanelClose);
}
