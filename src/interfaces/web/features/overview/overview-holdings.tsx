import type { JSX, RefObject } from "preact";
import { useRef, useState } from "preact/hooks";
import { Icon } from "../../shared/ui/icons";
import { MobileHoldings } from "./mobile-holdings";
import { useHoldingsMotion } from "./use-holdings-motion";
import { Sparkline } from "../../presentation/charts/sparkline";
import { Amount } from "../../presentation/privacy/privacy";
import type { ChartRange } from "./model/chart/chart-range";
import type { dashboardFor } from "./model/dashboard-data";
import type { OverviewFund, OverviewKpi, OverviewModel } from "./model/overview-model";
import { Percent, Signed } from "./parts";
import {
  HOLDINGS_COLUMNS,
  PHONE_SORTS,
  type HoldingsSort,
  type HoldingsSortKey,
  SORT_LABELS,
  describeSort,
  nextSort,
} from "./model/holdings-sort";
import { HistoryTable } from "./history-table";
import { HoldingsShareBar } from "./holdings-share-bar";
import { fundColourSlots } from "./model/fund-colours";
import { shareSegments } from "./model/share-segments";

/** A search box is only worth its space once a list is long enough to need one. */
const SEARCH_FROM = 7;

export function HoldingsCard(props: {
  readonly funds: readonly OverviewFund[];
  readonly dates: OverviewModel["dates"];
  readonly held: readonly OverviewFund[];
  readonly listedFunds: readonly OverviewFund[];
  readonly query: string;
  readonly fundQuery: string;
  readonly setFundQuery: (query: string) => void;
  readonly holdingsSort: HoldingsSort | null;
  readonly setHoldingsSort: (sort: HoldingsSort | null) => void;
  readonly closedOpen: boolean;
  readonly setClosedOpen: (open: boolean) => void;
  readonly searchInput: RefObject<HTMLInputElement | null>;
  readonly clearSearch: () => void;
  readonly latestTotal: OverviewModel["totals"][number];
  readonly gain: OverviewKpi | undefined;
  readonly fundSeries: ReturnType<typeof dashboardFor>["fundSeries"];
  readonly shownTimes: ReturnType<typeof dashboardFor>["shownTimes"];
  /** The chart period; a change reshapes each fund's trend beneath its value. */
  readonly range: ChartRange;
}): JSX.Element {
  const {
    funds,
    dates,
    held,
    listedFunds,
    query,
    fundQuery,
    setFundQuery,
    holdingsSort,
    setHoldingsSort,
    closedOpen,
    setClosedOpen,
    searchInput,
    clearSearch,
    latestTotal,
    gain,
  } = props;
  const card = useRef<HTMLDivElement>(null);
  // The fund pointed at or focused, which the share bar sets apart from the others.
  const [pointed, setPointed] = useState<string | null>(null);
  const {
    fresh,
    grouped,
    heldListed,
    closedListed,
    leaving,
    tableHeld,
    tableClosed,
    tableRows,
    phoneFunds,
    phoneLeaving,
  } = useHoldingsMotion(card, { funds, held, listedFunds, query, holdingsSort, closedOpen });
  // Keep the table's groups stable while searching, so a surviving fund keeps its keyed row and keyboard target.
  // A group with no matches has no heading; the existing empty-result message covers a completely empty search.
  /** The bars compare each fund with the largest holding, so a long list still reads; the percentage beside each carries the exact share. */
  const largestShare = Math.max(0, ...held.map((fund) => fund.latest?.share ?? 0));
  /** A fund's value across the chart's period, for the small line under its value. It needs two statements to be a line. */
  const trendOf = (isin: string): readonly (number | null)[] | null => {
    const values = props.fundSeries.find((series) => series.id === isin)?.points.map((point) => point.value) ?? [];
    return values.filter((value) => value !== null).length >= 2 ? values : null;
  };

  const holdingRow = (fund: OverviewFund): JSX.Element => (
    <tr
      key={fund.isin}
      class={`${fund.status === "closed" ? "closed" : ""}${fresh.has(fund.isin) ? " holding-new" : ""}${leaving.has(fund.isin) ? " row-leaving" : ""}`.trim()}
      inert={leaving.has(fund.isin)}
      aria-hidden={leaving.has(fund.isin) ? true : undefined}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setPointed(fund.isin);
      }}
      onPointerLeave={() => {
        setPointed(null);
      }}
      onFocusIn={() => {
        setPointed(fund.isin);
      }}
      onFocusOut={() => {
        setPointed(null);
      }}
    >
      <th scope="row">
        <a href={`#fund/${fund.isin}`} class="stretched">
          {fund.name}
        </a>
        <span class="holding-meta">{fund.status === "closed" ? "Closed" : fund.isin}</span>
      </th>
      <td>
        <Amount cents={fund.latest?.value ?? null} />
        {trendOf(fund.isin) !== null && (
          <Sparkline
            times={props.shownTimes}
            values={trendOf(fund.isin) ?? []}
            width={96}
            height={24}
            changeKey={props.range}
          />
        )}
      </td>
      <td>
        {fund.status === "closed" ? (
          "-"
        ) : (
          <>
            <Percent ratio={fund.latest?.share ?? null} />
            {fund.latest?.share !== null && fund.latest?.share !== undefined && (
              <span class="share-bar" aria-hidden="true">
                <span
                  style={{
                    inlineSize: `${(largestShare > 0 ? Math.min(1, Math.max(0, fund.latest.share) / largestShare) * 100 : 0).toFixed(2)}%`,
                  }}
                />
              </span>
            )}
          </>
        )}
      </td>
      <td>
        <Percent ratio={fund.latest?.gainPercent ?? null} signed chip />
      </td>
      <td>
        <Signed cents={fund.latest?.gain ?? null} />
      </td>
      <td>
        <Amount cents={fund.latest?.netInvested ?? null} />
      </td>
    </tr>
  );

  return (
    <div class="card cell-12 portfolio-holdings" ref={card}>
      <h3 id="holdings-heading" class="card-title" tabIndex={-1}>
        Holdings
      </h3>
      <div class="holdings-context">
        <p class="holdings-count">
          {held.length} held<span class="holdings-closed"> · {funds.length - held.length} closed</span>
        </p>
        {funds.length > 1 && (
          <div class="holdings-sort-mobile">
            <label class="visually-hidden" for="holdings-sort">
              Sort holdings
            </label>
            <span class="holdings-sort-face" aria-hidden="true">
              Sort{" "}
              <span class="holdings-sort-field">
                {holdingsSort === null ? "Default" : SORT_LABELS[holdingsSort.key]}
              </span>
              <Icon name="chevron" size={16} />
            </span>
            <select
              id="holdings-sort"
              value={holdingsSort === null ? "" : `${holdingsSort.key}:${holdingsSort.direction}`}
              onChange={(event) => {
                const [key, direction] = event.currentTarget.value.split(":");
                setHoldingsSort(
                  key === undefined || key === ""
                    ? null
                    : { key: key as HoldingsSortKey, direction: direction === "asc" ? "asc" : "desc" },
                );
              }}
            >
              <option value="">{describeSort(null)}</option>
              {PHONE_SORTS.map((sort) => (
                <option key={`${sort.key}:${sort.direction}`} value={`${sort.key}:${sort.direction}`}>
                  {describeSort(sort)}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      <HoldingsShareBar segments={shareSegments(funds)} pointed={pointed} />
      {funds.length >= SEARCH_FROM && (
        <div class="field fund-search">
          <label for="fund-search">Find a fund</label>
          <div class="fund-search-controls">
            <input
              ref={searchInput}
              id="fund-search"
              type="search"
              placeholder="Name or ISIN"
              value={fundQuery}
              onInput={(event) => {
                setFundQuery(event.currentTarget.value);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape" && fundQuery !== "") {
                  event.preventDefault();
                  event.stopPropagation();
                  clearSearch();
                }
              }}
              aria-describedby="fund-search-help"
            />
            <button class="quiet-action" type="button" disabled={fundQuery === ""} onClick={clearSearch}>
              Clear search
            </button>
          </div>
          <p id="fund-search-help" class="hint" role="status" aria-atomic="true">
            <span key={listedFunds.length} class="filter-count">
              {listedFunds.length} of {funds.length} funds.
            </span>{" "}
            Filters holdings and recent fund history.
          </p>
        </div>
      )}
      <p class="visually-hidden" role="status" aria-atomic="true">
        {holdingsSort === null ? "" : `Holdings sorted by ${describeSort(holdingsSort)}.`}
      </p>
      {funds.length > 0 && listedFunds.length === 0 && (
        <p class="empty-note search-empty">No funds match. Try another name or ISIN.</p>
      )}
      <MobileHoldings
        funds={phoneFunds}
        slots={fundColourSlots(funds)}
        fresh={fresh}
        leaving={phoneLeaving}
        onPoint={setPointed}
      />
      {funds.length === 0 ? (
        <p class="empty-note">No funds are held.</p>
      ) : (
        <div class="table-scroll flat desktop-holdings" role="region" aria-label="Fund holdings" tabIndex={0}>
          <table class="holdings-table">
            <thead>
              <tr>
                {HOLDINGS_COLUMNS.map((key) => (
                  <th
                    key={key}
                    scope="col"
                    aria-sort={
                      holdingsSort?.key === key
                        ? holdingsSort.direction === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                  >
                    <button
                      type="button"
                      class="sort-button"
                      onClick={() => {
                        setHoldingsSort(nextSort(holdingsSort, key));
                      }}
                    >
                      {SORT_LABELS[key]}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            {grouped ? (
              <>
                <tbody id="holdings-held-rows">
                  {heldListed.length > 0 && (
                    <tr class="holdings-group">
                      <th colSpan={6} scope="colgroup">
                        Held funds <span class="holdings-group-count">{heldListed.length}</span>
                      </th>
                    </tr>
                  )}
                  {tableHeld.map(holdingRow)}
                </tbody>
                <tbody id="holdings-closed-rows">
                  {closedListed.length > 0 && (
                    <tr class="holdings-group closed-group">
                      <th colSpan={6} scope="colgroup">
                        <button
                          type="button"
                          class="group-toggle"
                          aria-expanded={closedOpen}
                          aria-controls="holdings-closed-rows"
                          onClick={() => {
                            setClosedOpen(!closedOpen);
                          }}
                        >
                          <Icon name="chevron" size={16} />
                          Closed funds <span class="holdings-group-count">{closedListed.length}</span>
                        </button>
                      </th>
                    </tr>
                  )}
                  {tableClosed.map(holdingRow)}
                </tbody>
              </>
            ) : (
              <tbody>{tableRows.map(holdingRow)}</tbody>
            )}
            {/* The portfolio's own totals, the same figures as the headline, so the rows and the total can be checked against each other. A filter hides them rather than showing a sum of part of the list. */}
            <tfoot>
              {query === "" ? (
                <tr class="holdings-total">
                  <th scope="row">
                    Total<span class="holding-meta">All funds</span>
                  </th>
                  <td>
                    <Amount cents={latestTotal.value} />
                  </td>
                  <td>
                    <Percent ratio={held.length > 0 ? 1 : null} />
                  </td>
                  <td>
                    <Percent ratio={gain?.percent ?? null} signed chip />
                  </td>
                  <td>
                    <Signed cents={gain?.amount ?? null} />
                  </td>
                  <td>
                    <Amount cents={latestTotal.invested} />
                  </td>
                </tr>
              ) : (
                <tr class="holdings-total">
                  <td colSpan={6}>Totals cover every fund. Clear the search to see them.</td>
                </tr>
              )}
            </tfoot>
          </table>
        </div>
      )}
      {listedFunds.length > 0 && (
        <div class="more recent-fund-history">
          <details>
            <summary>
              <span>
                Recent fund history
                <span class="disclosure-description">Value and net invested for up to three recent statements.</span>
              </span>
            </summary>
            {listedFunds.map((fund) => (
              <section key={fund.isin} class="recent-fund-history-group" aria-label={`${fund.name} recent history`}>
                <h4>{fund.name}</h4>
                <HistoryTable
                  rows={dates.slice(-3).map((date, offset) => {
                    const index = Math.max(0, dates.length - 3) + offset;
                    return { date, value: fund.values[index] ?? null, netInvested: fund.netInvested[index] ?? null };
                  })}
                  label={`${fund.name} recent statement values`}
                />
              </section>
            ))}
            <a class="row-link plain" href="#months">
              <span>Compare all statements</span>
              <Icon name="chevron" size={18} />
            </a>
          </details>
        </div>
      )}
    </div>
  );
}
