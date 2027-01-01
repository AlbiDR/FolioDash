import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import { formatDateLong } from "../../../../../core/values/iso-date";
import type { OverviewFund, OverviewMonth } from "../model/overview-model";
import { fundColors } from "../model/fund-colors";
import { HoldingsList } from "../holdings-list";
import { useHoldingsMotion } from "../use-holdings-motion";
import { FixResult } from "../../../presentation/statement-fix/fix-dialog";
import { FixButton, FixGuide, FixPick } from "../../../presentation/statement-fix/fix-start";
import { takenOffText } from "../../../presentation/statement-fix/taken-off-text";
import type { useFixing } from "../../../presentation/statement-fix/use-fixing";
import { Card } from "../../../shared/controls/cards/card";

const unpointed = (): void => undefined;

/**
 * The funds of the chosen month, as the Portfolio's own Holdings boxes (portfolio-mobile-redesign.md, Month by month). A
 * fund not held by its last day is left out; the figures of each box are the fund's on that day, from the same core
 * metrics as the Portfolio's, and the color keys are the Portfolio's, so a fund sold since then is gray here too. Where
 * the month has a saved statement that can be corrected, Edit shows that statement in their place, each fund it lists a
 * way into it, sold ones too.
 */
export function MonthFunds(props: {
  readonly funds: readonly OverviewFund[];
  readonly month: OverviewMonth;
  /** The last statement of the month, which Edit changes; absent where the month has none. */
  readonly statement?: OverviewMonth | undefined;
  /** Present where a saved statement can be corrected. */
  readonly fix?: ReturnType<typeof useFixing> | undefined;
}): JSX.Element {
  const { statement } = props;
  const fix = statement === undefined && props.fix?.saved === null ? undefined : props.fix;
  const edited = fix?.picking === true ? statement : undefined;
  const colors = fundColors(props.funds);
  const held = props.funds.flatMap((fund) => {
    const row = (edited ?? props.month).funds.find((entry) => entry.isin === fund.isin);
    return row?.point == null ? [] : [{ ...fund, status: row.status, latest: row.point }];
  });
  const open = held.filter((fund) => fund.status !== "closed").length;
  // A fund the new statement did not hold stays while it fades and the boxes after it glide up; one it did hold fades in.
  const card = useRef<HTMLElement>(null);
  const {
    fresh,
    funds: listed,
    leaving,
  } = useHoldingsMotion(card, {
    funds: props.funds,
    listedFunds: held,
    query: "",
    holdingsSort: null,
  });
  return (
    <Card
      as="section"
      ref={card}
      class="portfolio-holdings month-funds-card"
      title="Funds"
      titleId="month-funds-heading"
      subtitle={
        <>
          {edited === undefined ? "" : `Statement of ${formatDateLong(edited.date)} · `}
          {open} held{held.length > open ? ` · ${String(held.length - open)} closed` : ""}
        </>
      }
      controls={
        fix === undefined || statement === undefined ? undefined : (
          <FixButton picking={fix.picking} disabled={fix.saving || fix.locked} onClick={fix.toggle} />
        )
      }
    >
      {fix !== undefined && (
        <>
          <FixGuide picking={fix.picking} of="fund" />
          <FixResult fix={fix} putBack>
            {takenOffText(fix) ??
              `${fix.fixedDate === null ? "" : formatDateLong(fix.fixedDate)} is ${
                fix.deleted === null ? "updated" : "deleted"
              }.`}
          </FixResult>
        </>
      )}
      <HoldingsList
        funds={listed}
        colors={colors}
        fresh={fresh}
        leaving={leaving}
        onPoint={unpointed}
        pick={
          fix !== undefined && edited !== undefined
            ? (fund) => (
                <FixPick
                  label={`Edit ${fund.name}`}
                  onPick={(from) => {
                    fix.pick(edited.date, from, fund.isin);
                  }}
                />
              )
            : undefined
        }
        still
      />
    </Card>
  );
}
