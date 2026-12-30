import type { JSX } from "preact";
import { useMemo, useRef } from "preact/hooks";
import { EXPENSE_LABELS } from "../../../../core/expenses/work-expenses";
import { fundEntryTotals } from "../../../../core/portfolio/entries/fund-entries";
import { addCents, type EuroCents } from "../../../../core/values/money";
import { FactList, FactRow } from "../../presentation/cards/value-ledger";
import { AnimatedFigure } from "../../presentation/figures/animated-figure";
import { Amount } from "../../presentation/privacy/privacy";
import { Card } from "../../shared/controls/cards/card";
import { CardHeader } from "../../shared/controls/cards/card-header";
import { Stratum } from "../../shared/controls/cards/stratum";
import { useHeightGlide } from "../../shared/motion/height-glide";
import type { ActivityList, ActivityShow } from "./activity-list";
import { activityTotals } from "./activity-model";

function Lead(props: { readonly label: string; readonly cents: EuroCents | null }): JSX.Element {
  return (
    <Stratum step={0}>
      <CardHeader title="In this view" titleClass="hero-name" />
      <dl class="activity-lead">
        <dt class="hero-line">{props.label}</dt>
        <dd class={props.cents === null ? "hero-value activity-unknown" : "hero-value"}>
          {props.cents === null ? "Not fully known" : <Amount cents={props.cents} />}
        </dd>
      </dl>
    </Stratum>
  );
}

/**
 * What the listed rows add up to. Money in funds and money spent are never added together. With everything listed the funds
 * lead with net invested, the same figure as on Portfolio; a month or a search leads with how far it moved it.
 */
export function ActivityTotals(props: {
  readonly show: ActivityShow;
  readonly list: ActivityList;
  /** The net invested the first statement opens with. */
  readonly opening: EuroCents | null;
  /** A month or a search leaves something out. */
  readonly narrowed: boolean;
  /** Changes with what is listed. */
  readonly place: string;
}): JSX.Element {
  const { show, list, opening, narrowed, place } = props;
  const card = useRef<HTMLElement>(null);
  useHeightGlide(card, place, Infinity, ["--time-notice", "--ease-morph"]);
  const expenses = useMemo(() => activityTotals(list.rows), [list.rows]);
  const funds = useMemo(() => fundEntryTotals(list.entries), [list.entries]);
  const invested = opening === null || funds.change === null ? null : addCents(opening, funds.change);
  return (
    <Card ref={card} as="aside" look="deep" class="cell-4 activity-totals" aria-label="In this view">
      {show === "expenses" ? (
        <>
          <Lead label="Recorded total" cents={expenses.total} />
          <Stratum step={1} holds="text">
            <FactList>
              <FactRow label="Complete days">
                <AnimatedFigure text={String(expenses.completeDays)} />
              </FactRow>
              <FactRow label="Incomplete days">
                <AnimatedFigure text={String(expenses.partialDays)} />
              </FactRow>
            </FactList>
            <p class="hint">Incomplete days add only the amounts they have. Nothing is filled in.</p>
          </Stratum>
          <Stratum step={2} holds="text">
            <h3 class="activity-subhead">Categories</h3>
            <FactList>
              {EXPENSE_LABELS.map((label, index) => (
                <FactRow key={label} label={label}>
                  <Amount cents={expenses.categoryTotals[index] ?? null} />
                </FactRow>
              ))}
            </FactList>
          </Stratum>
        </>
      ) : (
        <>
          <Lead
            label={narrowed ? "Change in net invested" : "Net invested"}
            cents={narrowed ? funds.change : invested}
          />
          <Stratum step={1} holds="text">
            <FactList>
              {!narrowed && (
                <FactRow label={["Put in by your first statement", "Put in at the start"]}>
                  <Amount cents={opening} />
                </FactRow>
              )}
              <FactRow label="You paid">
                <Amount cents={funds.paid} />
              </FactRow>
              <FactRow label="You received">
                <Amount cents={funds.received} />
              </FactRow>
            </FactList>
            <p class="hint">Switches and payouts count too.</p>
          </Stratum>
          {show === "all" && (
            <Stratum step={2} holds="text">
              <h3 class="activity-subhead">Work expenses</h3>
              <FactList>
                <FactRow label="Recorded total">
                  <Amount cents={expenses.total} />
                </FactRow>
                <FactRow label="Days">
                  <AnimatedFigure text={String(list.rows.length)} />
                </FactRow>
              </FactList>
            </Stratum>
          )}
        </>
      )}
    </Card>
  );
}
