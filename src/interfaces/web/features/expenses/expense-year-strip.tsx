import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import type { EuroCents } from "../../../../core/values/money";
import { Button } from "../../shared/controls/actions/button";
import { usePassingMarker } from "../../shared/motion/flow/passing-marker";
import { ExpenseAmount } from "./expense-format";

/** The years the record covers, as raised chips: the year, then what it came to. The chosen one is the year shown. */
export function ExpenseYearStrip(props: {
  /** Newest first. */
  readonly years: readonly number[];
  readonly year: number;
  /** What a year came to, or null while its days disagree. */
  readonly totalOf: (year: number) => EuroCents | null;
  readonly onChoose: (year: number) => void;
}): JSX.Element {
  const list = useRef<HTMLUListElement>(null);
  usePassingMarker(list, props.years.map(String), String(props.year));
  return (
    <ul ref={list} class="expense-year-strip" aria-label="Reporting year">
      {props.years.map((value) => (
        <li key={value}>
          <Button
            level="bare"
            class="expense-year-chip"
            aria-pressed={value === props.year}
            onClick={() => {
              props.onChoose(value);
            }}
          >
            <span class="expense-year-chip-year">{value}</span>
            <span class="expense-year-chip-total">
              <ExpenseAmount compact cents={props.totalOf(value)} />
            </span>
          </Button>
        </li>
      ))}
    </ul>
  );
}
