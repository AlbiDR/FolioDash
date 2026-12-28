import type { ComponentChildren, JSX } from "preact";

/** One thing found: what it is, the cells of the sheet it was found in, and a short name when the list has several kinds. */
export interface Issue {
  readonly message: string;
  /** Spreadsheet cells, such as `B4`. Only the first few are written out; the rest are counted. */
  readonly cells?: readonly string[];
  readonly title?: string;
  /** What belongs to the message and cannot be plain text, such as amounts, which can be hidden. */
  readonly detail?: ComponentChildren;
}

/** How many cells one item writes out before it counts the rest. */
const CELLS_WRITTEN = 8;

function cellsText(cells: readonly string[]): string {
  const written = cells.slice(0, CELLS_WRITTEN).join(", ");
  return cells.length > CELLS_WRITTEN ? `${written} and ${String(cells.length - CELLS_WRITTEN)} more` : written;
}

/**
 * A list of what a check found, each item with the cells it was found in. A cell is written the same way everywhere,
 * set apart before the words, and named as a cell for a screen reader, so "B4" is never read as a word. The list has no
 * box or tone of its own: it sits inside the Notice, disclosure or outcome that says what the list means.
 *
 * @catalogue Messages and status
 * @instead a `<ul>` of problems or messages written by hand, with cells as "(cell B4)" or "B4:"
 */
export function IssueList(props: {
  readonly items: readonly (string | Issue)[];
  readonly class?: string;
}): JSX.Element {
  return (
    <ul class={["issue-list", props.class].filter(Boolean).join(" ")}>
      {props.items.map((item, index) => {
        const issue = typeof item === "string" ? { message: item } : item;
        const cells = issue.cells ?? [];
        return (
          <li key={`${String(index)}-${issue.message}`}>
            {cells.length > 0 && (
              <span class="issue-cells">
                <span class="visually-hidden">{cells.length === 1 ? "Cell " : "Cells "}</span>
                {cellsText(cells)}
                <span class="visually-hidden">: </span>
              </span>
            )}
            <span>
              {issue.title !== undefined && <strong>{issue.title}: </strong>}
              {issue.message}
              {issue.detail !== undefined && <> {issue.detail}</>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
