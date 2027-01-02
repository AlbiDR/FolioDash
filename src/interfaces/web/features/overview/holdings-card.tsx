import type { ComponentChildren, JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import { shownIsin } from "../../../../core/values/isin";
import { CardDisclosure } from "../../shared/controls/card-disclosure";
import { Card } from "../../shared/controls/cards/card";
import { LiveStatus } from "../../shared/controls/live-status";
import { useKept } from "../../shared/hooks/use-kept";
import { EmptyNote } from "../../shared/ui/empty-note";
import type { StagedWords } from "../../shared/ui/words/length-stages";
import { HoldingsList, type ListedFund } from "./holdings-list";
import { HoldingsSearch, searchColumns } from "./holdings-search";
import { HoldingsShareBar } from "./holdings-share-bar";
import { fundColors } from "./model/fund-colors";
import type { OverviewFund } from "./model/overview-model";
import { type ShareSegment, shareSegments } from "./model/share-segments";
import { type SortChoice, SortControl } from "./sort-control";
import { useHoldingsMotion } from "./use-holdings-motion";
import { useRoom } from "../../shared/ui/window/use-room";

/** Where the card changes its layout, in pixels at the usual text size (holdings-rows.css). */
const WIDTHS = [269, 309, 513, 620, 936, 1252] as const;

const NONE: ReadonlySet<string> = new Set();

/** Told which fund is pointed at or focused, or null when none is. */
type PointAt = (isin: string | null) => void;

/** The share bar with the fund it sets apart. That fund is kept here, so pointing at a fund draws the bar and not the list. */
function PointedShareBar(props: {
  readonly segments: readonly ShareSegment[];
  readonly still: boolean;
  /** Filled here with what the list calls. */
  readonly pointAt: { current: PointAt };
}): JSX.Element {
  const [pointed, setPointed] = useState<string | null>(null);
  props.pointAt.current = setPointed;
  return <HoldingsShareBar segments={props.segments} pointed={pointed} still={props.still} />;
}

/**
 * Every fund in the order of the model, each with its piece. One that is not held has a piece of no width, so the bar
 * eases when a fund comes or goes. Without any fund held there is no bar.
 */
function barSegments(funds: readonly OverviewFund[], held: readonly OverviewFund[]): readonly ShareSegment[] {
  const shares = new Map(shareSegments(held).map(({ isin, share }) => [isin, share]));
  if (shares.size === 0) return [];
  const colors = fundColors(funds);
  return funds.map(({ isin, name }) => ({ isin, name, share: shares.get(isin) ?? 0, color: colors.get(isin) }));
}

/** How a page orders its funds: the orders it offers, the first one its own, and the one chosen. */
export interface HoldingsOrder {
  readonly choices: readonly [SortChoice, ...SortChoice[]];
  readonly value: string;
  readonly onSort: (id: string) => void;
}

/**
 * The one card of funds, now or in a month: its title with the page's tools and Sort, the search, the share bar right above
 * the funds, the funds, and the rows under them. The page gives what it has: its funds in the order they stand in, its
 * orders, its tools. The search, the bar and the motion are the card's own.
 *
 * @catalogue Layout and navigation
 * @instead a page's own card with a list of funds
 */
export function HoldingsCard(props: {
  /** Names the card's title, its search and its sort: `holdings` gives `holdings-heading`. */
  readonly name: string;
  readonly title: StagedWords;
  /** The longest words the title ever has (`Card`). */
  readonly titleBeside?: readonly StagedWords[];
  readonly level?: 2 | 3;
  readonly class?: string;
  readonly subtitle: ComponentChildren;
  /** Every fund of the portfolio, for its color and its place in the share bar. */
  readonly funds: readonly OverviewFund[];
  /** The funds shown, in their order, with the figures of the page. */
  readonly listed: readonly ListedFund[];
  /** Funds sold earlier, which stand behind a row of their own. */
  readonly earlier?: readonly ListedFund[];
  readonly order: HoldingsOrder;
  /** What can be done here beside sorting. It stands before Sort, which then never moves when it comes or goes. */
  readonly tools?: ComponentChildren;
  /** What a tool says, above the funds. */
  readonly notes?: ComponentChildren;
  /** The fund cards and the share bar arrive with this card instead of each in turn. */
  readonly still?: boolean;
  /** Given while a fund is being picked: the button laid over each card. */
  readonly pick?: ((fund: OverviewFund) => JSX.Element) | undefined;
  /** A row that leads on from here. */
  readonly more?: JSX.Element;
}): JSX.Element {
  const { name, funds, order } = props;
  const titleId = `${name}-heading`;
  const [text, setText] = useKept(`${name}-search`, "");
  // The funds behind the row are built when it is first opened (scalability.md, Closed rows build nothing).
  const [unfolded, setUnfolded] = useState(false);
  const query = text.trim().toLocaleLowerCase("en");
  const folded = props.earlier ?? [];
  const searched = [...props.listed, ...folded];
  // A search looks through the folded funds too, and what it finds there stands in the list.
  const listed =
    query === ""
      ? props.listed
      : searched.filter((fund) => `${fund.name} ${shownIsin(fund.isin) ?? ""}`.toLocaleLowerCase("en").includes(query));
  const earlier = query === "" ? folded : [];
  const nothingFound = query !== "" && listed.length === 0;
  const card = useRef<HTMLElement>(null);
  useRoom(card, "holdings", WIDTHS);
  const pointAt = useRef<PointAt>(() => undefined);
  const point: PointAt = (isin) => {
    pointAt.current(isin);
  };
  const motion = useHoldingsMotion(card, { listedFunds: listed, query, order: order.value, nothingFound });
  const colors = fundColors(funds);
  // Every fund ever held counts, so the search never comes or goes with the month.
  const columns = searchColumns(funds.length);
  const sorted = order.choices.find((choice) => choice.id === order.value);
  return (
    <Card
      as="section"
      ref={card}
      class={`portfolio-holdings${props.class === undefined ? "" : ` ${props.class}`}`}
      title={props.title}
      titleBeside={props.titleBeside}
      titleId={titleId}
      level={props.level}
      focusable
      subtitle={props.subtitle}
      controls={
        <div class="holdings-tools">
          {props.tools}
          {funds.length > 1 && <SortControl id={`${name}-sort`} label="Sort holdings" {...order} />}
        </div>
      }
    >
      {props.notes}
      {columns > 0 && (
        <HoldingsSearch
          id={`${name}-search`}
          titleId={titleId}
          columns={columns}
          text={text}
          onText={setText}
          found={listed.length}
          of={searched.length}
        />
      )}
      <PointedShareBar segments={barSegments(funds, searched)} pointAt={pointAt} still={props.still === true} />
      <LiveStatus hidden quietAtFirst>
        {sorted === undefined || sorted === order.choices[0] ? "" : `Holdings sorted by ${sorted.label}.`}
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
        colors={colors}
        fresh={motion.fresh}
        leaving={motion.leaving}
        onPoint={point}
        pick={props.pick}
        still={props.still === true}
      />
      {funds.length === 0 && <EmptyNote icon="portfolio">No funds are held.</EmptyNote>}
      {/* With nothing found it fades on the card's edge and stays there unseen, so it comes back on that edge too. */}
      {(earlier.length > 0 || (props.more !== undefined && funds.length > 0)) && (
        <div class="holdings-foot" inert={nothingFound}>
          {earlier.length > 0 && (
            <CardDisclosure
              summary={`${String(earlier.length)} closed earlier`}
              onOpening={() => {
                setUnfolded(true);
              }}
            >
              {unfolded && (
                <HoldingsList funds={earlier} colors={colors} fresh={NONE} leaving={NONE} onPoint={point} still />
              )}
            </CardDisclosure>
          )}
          {props.more}
        </div>
      )}
    </Card>
  );
}
