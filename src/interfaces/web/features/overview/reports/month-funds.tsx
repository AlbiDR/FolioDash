import type { JSX } from "preact";
import { type IsoDate, MONTH_NAMES, formatDateLong } from "../../../../../core/values/iso-date";
import { type MonthOrder, monthFunds } from "../model/reports/month-funds";
import type { OverviewFund, OverviewMonth } from "../model/overview-model";
import { HoldingsCard, type HoldingsOrder } from "../holdings-card";
import { dateStages } from "../../../presentation/figures/staged-date";
import { usePrivacy } from "../../../presentation/privacy/privacy";
import { FixResult } from "../../../presentation/statement-fix/fix-dialog";
import { FixButton, FixGuide, FixPick } from "../../../presentation/statement-fix/fix-start";
import { takenOffText } from "../../../presentation/statement-fix/taken-off-text";
import type { useFixing } from "../../../presentation/statement-fix/use-fixing";
import { useKept } from "../../../shared/hooks/use-kept";
import { LengthStages, type StagedWords } from "../../../shared/ui/words/length-stages";

/** Whose funds these are. */
const titleOf = (month: string) => [`${month} holdings`, `${month.slice(0, 3)} holdings`, "Holdings"] as const;
/** In one length for every month, so a step never changes it. */
const TITLES = MONTH_NAMES.map(titleOf);

/** What the card holds while a statement is edited, on one line on a phone too. */
function statementWords(date: IsoDate, held: number, closed: number): StagedWords {
  const count = `${String(held)} held${closed > 0 ? ` · ${String(closed)} closed` : ""}`;
  const [long, short] = dateStages(date);
  return [`Statement of ${long} · ${count}`, `Statement of ${short} · ${count}`, `${short} · ${count}`];
}

/**
 * The funds of the chosen month, on the Portfolio's own Holdings card (reports.md), each
 * opened by the change and the money of the month. A fund not held by its last day is left out, and one sold in an
 * earlier month stands behind a row; the figures are the fund's on that day, from the same core metrics as the
 * Portfolio's, and the color keys are the Portfolio's, so a fund sold since then is gray here too. Where the month has a
 * saved statement that can be corrected, Edit shows that statement in their place, each fund it lists a way into it, sold
 * ones too.
 */
export function MonthFunds(props: {
  readonly funds: readonly OverviewFund[];
  readonly month: OverviewMonth;
  readonly before?: OverviewMonth | undefined;
  /** The month is not over yet. */
  readonly running?: boolean;
  /** The last statement of the month, which Edit changes; absent where the month has none. */
  readonly statement?: OverviewMonth | undefined;
  /** Present where a saved statement can be corrected. */
  readonly fix?: ReturnType<typeof useFixing> | undefined;
}): JSX.Element {
  const { month, statement } = props;
  const fix = statement === undefined && props.fix?.saved === null ? undefined : props.fix;
  const edited = fix?.picking === true ? statement : undefined;
  const hidden = usePrivacy();
  const [chosen, setOrder] = useKept<MonthOrder>("month-funds-sort", "");
  // An order by amount says which hidden amount is larger, so it waits until amounts are shown.
  const order = hidden && chosen === "amount" ? "" : chosen;
  const { listed, earlier, held, closed } = monthFunds(props.funds, edited ?? month, {
    before: edited === undefined ? props.before : undefined,
    running: edited === undefined && props.running === true,
    order,
  });
  const choices: HoldingsOrder["choices"] = [
    { id: "", label: "Default order", words: ["Default", ""] },
    {
      id: "amount",
      label: "Amount of the month, largest first",
      words: ["by amount", "€"],
      disabled: hidden,
    },
    {
      id: "percentage",
      label: "Percentage of the month, largest first",
      words: ["by percentage", "%"],
    },
  ];
  return (
    <HoldingsCard
      name="month-funds"
      class="cell-12 month-funds-card"
      title={titleOf(MONTH_NAMES[Number(month.period.slice(5, 7)) - 1] ?? "")}
      titleBeside={TITLES}
      subtitle={
        edited !== undefined ? (
          <LengthStages words={statementWords(edited.date, held, closed)} />
        ) : closed === 0 ? (
          `${String(held)} held`
        ) : (
          <LengthStages
            words={[
              `${String(held)} held · ${String(closed)} closed this month`,
              `${String(held)} held · ${String(closed)} closed`,
            ]}
          />
        )
      }
      funds={props.funds}
      listed={listed}
      earlier={earlier}
      order={{
        choices,
        value: order,
        onSort: (id) => {
          setOrder(id as MonthOrder);
        },
      }}
      tools={
        fix !== undefined &&
        statement !== undefined && (
          <FixButton picking={fix.picking} disabled={fix.saving || fix.locked} onClick={fix.toggle} />
        )
      }
      notes={
        fix !== undefined && (
          <>
            <FixGuide picking={fix.picking} of="fund" />
            <FixResult fix={fix} putBack>
              {takenOffText(fix) ??
                `${fix.fixedDate === null ? "" : formatDateLong(fix.fixedDate)} is ${
                  fix.deleted === null ? "updated" : "deleted"
                }.`}
            </FixResult>
          </>
        )
      }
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
  );
}
