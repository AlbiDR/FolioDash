import type { JSX, RefObject } from "preact";
import { Field } from "../../shared/controls/field";
import { CardDialog } from "../../shared/controls/dialog/card-dialog";
import { useRef, useState } from "preact/hooks";
import { EmptyNote } from "../../shared/ui/empty-note";
import { Icon } from "../../shared/ui/icons";
import { HoldingsList } from "./holdings-list";
import { useHoldingsMotion, useSortMotion } from "./use-holdings-motion";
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
import { fundColors } from "./model/fund-colors";
import { shareSegments } from "./model/share-segments";
import { RowLink } from "../../shared/controls/row-link";
import { LiveStatus } from "../../shared/controls/live-status";
import { Button } from "../../shared/controls/actions/button";
import { Card } from "../../shared/controls/cards/card";

/** A search box is only worth its space once a list is long enough to need one. */
const SEARCH_FROM = 7;

/** The one sort of the list: a raised button that names the order, under the system's own picker. */
function SortControl(props: {
  readonly sort: HoldingsSort | null;
  readonly onSort: (sort: HoldingsSort | null) => void;
}): JSX.Element {
  const { sort } = props;
  const value = sort === null ? "" : `${sort.key}:${sort.direction}`;
  const place = SORT_CHOICES.findIndex((choice) => `${choice.key}:${choice.direction}` === value);
  const face = useRef<HTMLSpanElement>(null);
  useSortMotion(face, place);
  return (
    <div class="holdings-sort">
      <label class="visually-hidden" for="holdings-sort">
        Sort holdings
      </label>
      <span class="holdings-sort-face" aria-hidden="true" ref={face}>
        Sort <span class="holdings-sort-field">{sort === null ? "Default" : SORT_LABELS[sort.key]}</span>
        <Icon name="chevron" size={16} />
      </span>
      {/* shared-allow field-control: the one sort dressed as a button (Sort Default), not a field box; kept apart until a second use shows its shape */}
      <select
        id="holdings-sort"
        value={value}
        onChange={(event) => {
          const [key, direction] = event.currentTarget.value.split(":");
          props.onSort(
            key === undefined || key === ""
              ? null
              : { key: key as HoldingsSortKey, direction: direction === "asc" ? "asc" : "desc" },
          );
        }}
      >
        <option value="">{describeSort(null)}</option>
        {SORT_CHOICES.map((choice) => (
          <option key={`${choice.key}:${choice.direction}`} value={`${choice.key}:${choice.direction}`}>
            {describeSort(choice)}
          </option>
        ))}
      </select>
    </div>
  );
}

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
  const nothingFound = funds.length > 0 && listedFunds.length === 0;
  const motion = useHoldingsMotion(card, { funds, listedFunds, query, holdingsSort, nothingFound });
  return (
    <Card
      class="cell-12 portfolio-holdings"
      ref={card}
      title="Holdings"
      titleId="holdings-heading"
      level={3}
      focusable
      subtitle={
        <>
          {held.length} held · {funds.length - held.length} closed
        </>
      }
      controls={funds.length > 1 && <SortControl sort={holdingsSort} onSort={setHoldingsSort} />}
    >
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
      {motion.note !== undefined && (
        <div
          class={`search-empty${motion.note.leaving ? " row-leaving" : ""}`}
          inert={motion.note.leaving}
          aria-hidden={motion.note.leaving ? true : undefined}
        >
          <EmptyNote icon="search">No funds match. Try another name or ISIN.</EmptyNote>
        </div>
      )}
      <HoldingsList
        funds={motion.funds}
        colors={fundColors(funds)}
        fresh={motion.fresh}
        leaving={motion.leaving}
        onPoint={setPointed}
      />
      {funds.length === 0 && <EmptyNote icon="portfolio">No funds are held.</EmptyNote>}
      {/* With nothing found it fades on the card's edge and stays there unseen, so it comes back on that edge too. */}
      {funds.length > 0 && (
        <div class="more recent-fund-history" inert={nothingFound}>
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
