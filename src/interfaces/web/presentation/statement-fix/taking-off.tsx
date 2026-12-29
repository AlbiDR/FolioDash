import type { JSX } from "preact";
import type { LedgerState } from "../../../../core/portfolio/ledger";
import { type TakingOff, takingOff } from "../../../../core/statements/amending/take-off";
import { amendStatements, type FundChange } from "../../../../core/statements/statement-change";
import { type IsoDate, formatDateLong } from "../../../../core/values/iso-date";
import { Amount } from "../privacy/privacy";

/** What taking the fund off would do once the other changes typed so far are made, since they are saved together. */
export function takingOffWith(
  ledger: LedgerState,
  date: IsoDate,
  isin: string,
  changes: readonly FundChange[],
): TakingOff {
  const others = changes.filter((change) => change.kind !== "remove" || change.isin !== isin);
  const changed = amendStatements(ledger, date, [], "preview", date, others);
  return takingOff(changed.ok ? changed.state : ledger, date, isin);
}

/** The money recorded on the line that goes, in the words of the question that asked for it. */
function Money(props: Extract<TakingOff, { moneyIn: unknown }> & { readonly opening: boolean }): JSX.Element {
  const { moneyIn, moneyOut, opening } = props;
  return (
    <>
      {moneyIn !== 0 && (
        <>
          <Amount cents={moneyIn} /> {opening ? "you had put in by then" : "you put in"}
        </>
      )}
      {moneyIn !== 0 && moneyOut !== 0 && " and the "}
      {moneyOut !== 0 && (
        <>
          <Amount cents={moneyOut} /> {opening ? "you had taken out by then" : "you took out"}
        </>
      )}
    </>
  );
}

/** What saving will do to a fund that is being taken off: from this statement only, or out of the history. */
export function TakenOff(props: {
  readonly id: string;
  readonly taking: TakingOff;
  /** The first statement: its money is what had been put in by then, and becomes a payment on the next one. */
  readonly opening: boolean;
}): JSX.Element | null {
  const { id, taking, opening } = props;
  // A refusal is said where the figures were.
  if (taking.outcome === "refused") return null;
  const { moneyIn, moneyOut } = taking;
  const money = moneyIn !== 0 || moneyOut !== 0;
  const both = moneyIn !== 0 && moneyOut !== 0;
  if (taking.outcome === "leaves-history")
    return (
      <p class="statement-fix-context" id={id}>
        <strong>It leaves your history</strong>
        <span>
          No other statement lists this fund, so nothing of it is left.
          {money && (
            <>
              {" "}
              The <Money {...taking} opening={opening} /> {both ? "go" : "goes"} too.
            </>
          )}
        </span>
      </p>
    );
  const moved = opening
    ? `counts as ${moneyIn === 0 ? "taken out" : "put in"} on that date`
    : `${both ? "move" : "moves"} there`;
  return (
    <p class="statement-fix-context" id={id}>
      <strong>Taken off this statement only</strong>
      <span>
        The fund starts on {formatDateLong(taking.on)} instead
        {money ? (
          <>
            , and the <Money {...taking} opening={opening} /> {moved}.
          </>
        ) : (
          "."
        )}
      </span>
    </p>
  );
}
