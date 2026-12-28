import type { JSX } from "preact";
import type { ExcelHistoryEntry } from "../../../../../applications/import/excel-history";
import { Amount } from "../../../presentation/privacy/privacy";
import { Button } from "../../../shared/controls/actions/button";
import { Notice } from "../../../shared/controls/notice";

const placeOf = (entry: ExcelHistoryEntry): string => (entry.typed === undefined ? entry.fileName : "what you typed");

/** The first fund two versions of a day do not agree on; null when they list the same. */
function firstDifference(one: ExcelHistoryEntry, other: ExcelHistoryEntry) {
  const [mine, theirs] = [one.sheet.outcome, other.sheet.outcome];
  if (!mine.ok || !theirs.ok) return null;
  for (const fund of mine.statement.funds) {
    const twin = theirs.statement.funds.find((item) => item.isin === fund.isin);
    if (twin !== undefined && twin.marketValue !== fund.marketValue)
      return {
        name: fund.name,
        one: fund.marketValue,
        other: twin.marketValue,
      };
  }
  return null;
}

/** Two statements of one day: where they differ, and which of the two to use. */
export function DayVersions(props: {
  readonly entry: ExcelHistoryEntry;
  readonly other: ExcelHistoryEntry;
  readonly title: string;
  readonly disabled: boolean;
  /** Leaves this one out. */
  readonly onLeaveOut: (id: string) => void;
}): JSX.Element {
  const { entry, other, disabled } = props;
  const typed = entry.typed === undefined ? (other.typed === undefined ? null : other) : entry;
  const file = typed === null || typed === other ? entry : other;
  const rest = file === entry ? other : entry;
  const difference = firstDifference(file, rest);
  return (
    <>
      <Notice tone="warning" role="static" level={4} title={props.title}>
        <p>
          {difference === null ? (
            `${file.fileName} and ${placeOf(rest)} are of the same day.`
          ) : (
            <>
              {difference.name} is <Amount cents={difference.one} /> in {placeOf(file)} and{" "}
              <Amount cents={difference.other} /> in {placeOf(rest)}.
            </>
          )}
        </p>
      </Notice>
      <Button
        level="primary"
        disabled={disabled}
        onClick={() => {
          props.onLeaveOut(rest.id);
        }}
      >
        {typed === null ? "Use this one" : "Use the bank's file"}
      </Button>
      <Button
        disabled={disabled}
        onClick={() => {
          props.onLeaveOut(file.id);
        }}
      >
        {typed === null ? "Use the other one" : "Keep what I typed"}
      </Button>
    </>
  );
}
