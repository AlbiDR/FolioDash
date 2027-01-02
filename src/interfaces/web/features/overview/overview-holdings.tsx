import type { JSX } from "preact";
import { RowLink } from "../../shared/controls/row-link";
import { useKept } from "../../shared/hooks/use-kept";
import { HoldingsCard, type HoldingsOrder } from "./holdings-card";
import { SORT_CHOICES, SORT_LABELS, type HoldingsSort, describeSort, sortHoldings } from "./model/holdings-sort";
import type { OverviewFund } from "./model/overview-model";

const idOf = (sort: HoldingsSort): string => `${sort.key}:${sort.direction}`;

const CHOICES: HoldingsOrder["choices"] = [
  { id: "", label: describeSort(null), words: "Default" },
  ...SORT_CHOICES.map((sort) => ({
    id: idOf(sort),
    label: describeSort(sort),
    words: SORT_LABELS[sort.key],
  })),
];

/** The Portfolio's funds as they are now: the Holdings card with the Portfolio's own orders. */
export function PortfolioHoldings(props: {
  readonly funds: readonly OverviewFund[];
  readonly held: readonly OverviewFund[];
  readonly closed: readonly OverviewFund[];
}): JSX.Element {
  const { held, closed } = props;
  const [sort, setSort] = useKept("holdings-sort", "");
  return (
    <HoldingsCard
      name="holdings"
      class="cell-12"
      title="Holdings"
      level={3}
      subtitle={
        <>
          {held.length} held · {closed.length} closed
        </>
      }
      funds={props.funds}
      listed={sortHoldings([...held, ...closed], SORT_CHOICES.find((choice) => idOf(choice) === sort) ?? null)}
      order={{ choices: CHOICES, value: sort, onSort: setSort }}
      more={<RowLink href="#reports">Reports</RowLink>}
    />
  );
}
