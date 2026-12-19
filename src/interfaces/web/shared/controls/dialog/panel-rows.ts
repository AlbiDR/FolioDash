import { createContext } from "preact";
import { useContext } from "preact/hooks";

/** How many rows a long list in a panel shows while the panel moves: more than the tallest panel holds. */
export const PANEL_FIRST_ROWS = 40;

/** Whether the panel around a component stands still. Outside a panel nothing moves, so it is true. */
export const PanelSettled = createContext(true);

/**
 * The rows of a long list that a DetailDialog shows now. While the panel opens it shows only the rows its first
 * screen can hold, so the frame that starts the entrance stays short; the rest are added once the panel stands still,
 * below the fold where nobody sees them arrive. Measured 2026-12-19 on a fund's 236 earlier statements: the whole table
 * held the entrance's first frame for 33 to 50 ms in Chromium and WebKit, its first 40 rows not at all. Outside a panel
 * every row shows at once.
 *
 * @catalogue Motion
 * @instead a long table or list rendered whole inside a DetailDialog
 */
export function usePanelRows<T>(rows: readonly T[]): readonly T[] {
  return useContext(PanelSettled) || rows.length <= PANEL_FIRST_ROWS ? rows : rows.slice(0, PANEL_FIRST_ROWS);
}
