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
 * The funds of the chosen statement, as the Portfolio's own Holdings boxes (portfolio-mobile-redesign.md, Month by
 * month). A fund the statement did not hold is left out; the figures of each box are the fund's at that statement,
 * from the same core metrics as the Portfolio's, and the color keys are the Portfolio's, so a fund
 * sold since then is gray here too. Where the statement can be corrected, Edit turns the boxes into the ways into it, one
 * for each fund the statement lists, sold ones too.
 */
export function MonthFunds(props: {
  readonly funds: readonly OverviewFund[];
  readonly month: OverviewMonth;
  /** Present where a saved statement can be corrected. */
  readonly fix?: ReturnType<typeof useFixing> | undefined;
}): JSX.Element {
  const { fix } = props;
  const colors = fundColors(props.funds);
  const held = props.funds.flatMap((fund) => {
    const row = props.month.funds.find((entry) => entry.isin === fund.isin);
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
          {open} held{held.length > open ? ` · ${String(held.length - open)} closed` : ""}
        </>
      }
      controls={
        fix === undefined ? undefined : (
          <FixButton picking={fix.picking} disabled={fix.saving || fix.locked} onClick={fix.toggle} />
        )
      }
    >
      {fix !== undefined && (
        <>
          <FixGuide picking={fix.picking} of="fund" />
          <FixResult fix={fix} putBack>
            {takenOffText(fix) ??
              `The statement of ${fix.fixedDate === null ? "" : formatDateLong(fix.fixedDate)} is ${
                fix.deleted === null ? "corrected" : "deleted"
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
          fix?.picking === true
            ? (fund) => (
                <FixPick
                  label={`Edit ${fund.name}`}
                  onPick={(from) => {
                    fix.pick(props.month.date, from, fund.isin);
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
