import type { JSX, RefObject } from "preact";
import { Field } from "../../shared/controls/field";
import { CardDialog } from "../../shared/controls/dialog/card-dialog";
import { useRef, useState } from "preact/hooks";
import { Icon } from "../../shared/ui/icons";
import { HoldingsList } from "./holdings-list";
import { useHoldingsMotion } from "./use-holdings-motion";
import type { OverviewFund, OverviewModel } from "./model/overview-model";
import {
  SORT_CHOICES,
  type HoldingsSort,
  type HoldingsSortKey,
  SORT_LABELS,
  describeSort,
} from "./model/holdings-sort";
import { HistoryTable } from "./history-table";
import { HoldingsShareBar } from "./holdings-share-bar";
import { fundColourSlots } from "./model/fund-colours";
import { shareSegments } from "./model/share-segments";
import { RowLink } from "../../shared/controls/row-link";
import { LiveStatus } from "../../shared/controls/live-status";
import { Button } from "../../shared/controls/actions/button";
import { Card } from "../../shared/controls/cards/card";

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
  readonly searchInput: RefObject<HTMLInputElement | null>;
  readonly clearSearch: () => void;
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
    searchInput,
    clearSearch,
  } = props;
  const card = useRef<HTMLDivElement>(null);
  // The fund pointed at or focused, which the share bar sets apart from the others.
  const [pointed, setPointed] = useState<string | null>(null);
  // Every fund's recent statements sit behind a closed row, so they are built when the row is first opened.
  const [historyOpened, setHistoryOpened] = useState(false);
  const { fresh, funds: listed, leaving } = useHoldingsMotion(card, { funds, listedFunds, query, holdingsSort });
  return (
    <Card class="cell-12 portfolio-holdings" ref={card} title="Holdings" titleId="holdings-heading" level={3} focusable>
      <div class="holdings-context">
        <p class="holdings-count">
          {held.length} held<span class="holdings-closed"> · {funds.length - held.length} closed</span>
        </p>
        {funds.length > 1 && (
          <div class="holdings-sort">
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
            {/* shared-allow field-control: the one sort dressed as a short label (Sort Default), not a field box; kept apart until a second use shows its shape */}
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
              {SORT_CHOICES.map((sort) => (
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
        <Field
          id="fund-search"
          label="Find a fund"
          class="fund-search"
          describedBy="fund-search-help"
          note={
            <LiveStatus id="fund-search-help" class="hint" hidden quietAtFirst>
              <span key={listedFunds.length} class="filter-count">
                {listedFunds.length} of {funds.length} funds.
              </span>{" "}
              Filters holdings and recent fund history.
            </LiveStatus>
          }
        >
          {(control) => (
            <div class="fund-search-controls">
              <input
                ref={searchInput}
                {...control}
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
              />
              <Button level="quiet" disabled={fundQuery === ""} onClick={clearSearch}>
                Clear search
              </Button>
            </div>
          )}
        </Field>
      )}
      <LiveStatus hidden quietAtFirst>
        {holdingsSort === null ? "" : `Holdings sorted by ${describeSort(holdingsSort)}.`}
      </LiveStatus>
      {funds.length > 0 && listedFunds.length === 0 && (
        <p class="empty-note search-empty">No funds match. Try another name or ISIN.</p>
      )}
      <HoldingsList
        funds={listed}
        slots={fundColourSlots(funds)}
        fresh={fresh}
        leaving={leaving}
        onPoint={setPointed}
      />
      {funds.length === 0 && <p class="empty-note">No funds are held.</p>}
      {listedFunds.length > 0 && (
        <div class="more recent-fund-history">
          <CardDialog
            class="recent-fund-history-panel"
            summary="Recent fund history"
            onOpening={() => {
              setHistoryOpened(true);
            }}
          >
            {historyOpened &&
              listedFunds.map((fund) => (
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
            <RowLink href="#months">Compare all statements</RowLink>
          </CardDialog>
        </div>
      )}
    </Card>
  );
}
