import type { JSX } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { Button } from "../../shared/controls/actions/button";
import { Field } from "../../shared/controls/field";
import { LiveStatus } from "../../shared/controls/live-status";

/** The most columns the funds stand in (holdings-rows.css). */
const COLUMNS = [4, 3, 2, 1] as const;
/** There is a search once the rows and the columns of the funds add up to this, and never before the third row. */
const FROM_SUM = 6;
const FROM_ROWS = 3;

/**
 * The most columns in which this many funds have a search: five in one column, seven in two or three, nine in four. In
 * fewer columns they have one too, because they then make more rows. Zero when they never have one.
 */
export function searchColumns(funds: number): number {
  return COLUMNS.find((columns) => Math.ceil(funds / columns) >= Math.max(FROM_ROWS, FROM_SUM - columns)) ?? 0;
}

/** The search of the Holdings card. It is hidden where the funds stand in more than `columns` columns, unless it holds words. */
export function HoldingsSearch(props: {
  readonly id: string;
  /** The card's title, which takes the focus when the search goes while it is used. */
  readonly titleId: string;
  readonly columns: number;
  readonly text: string;
  readonly onText: (text: string) => void;
  readonly found: number;
  readonly of: number;
}): JSX.Element {
  const { text, onText } = props;
  const input = useRef<HTMLInputElement>(null);
  const clear = (): void => {
    onText("");
    input.current?.focus({ preventScroll: true });
  };
  // Emptied in a window that has grown wide since, the search goes: the focus moves on, or a keyboard would lose its place.
  useLayoutEffect(() => {
    const field = input.current;
    if (text === "" && field !== null && document.activeElement === field && !field.checkVisibility())
      document.getElementById(props.titleId)?.focus({ preventScroll: true });
  }, [text, props.titleId]);
  return (
    <Field
      id={props.id}
      label="Find a fund"
      class={`fund-search${text === "" ? ` fund-search-to-${String(props.columns)}` : ""}`}
      describedBy={`${props.id}-help`}
      note={
        <LiveStatus id={`${props.id}-help`} class="hint" hidden quietAtFirst>
          <span key={props.found} class="filter-count">
            {props.found} of {props.of} funds.
          </span>
        </LiveStatus>
      }
    >
      {(control) => (
        <div class="fund-search-controls">
          <input
            ref={input}
            {...control}
            type="search"
            placeholder="Name or ISIN"
            value={text}
            onInput={(event) => {
              onText(event.currentTarget.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && text !== "") {
                event.preventDefault();
                event.stopPropagation();
                clear();
              }
            }}
          />
          <Button level="quiet" disabled={text === ""} onClick={clear}>
            Clear search
          </Button>
        </div>
      )}
    </Field>
  );
}
