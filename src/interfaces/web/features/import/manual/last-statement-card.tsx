import type { JSX } from "preact";
import type { Snapshot } from "../../../../../core/portfolio/ledger";
import { ratio, statementAmounts } from "../../../../../core/portfolio/metrics";
import { formatDateBrief } from "../../../../../core/values/iso-date";
import { ShareBar } from "../../../presentation/charts/share/share-bar";
import { countOf } from "../../../presentation/count-text";
import { Percent, Signed } from "../../../presentation/figures/signed-figures";
import { type FundColor, fundClass, fundStyle } from "../../../presentation/fund-color";
import { Amount } from "../../../presentation/privacy/privacy";
import { Card } from "../../../shared/controls/cards/card";
import { Stratum } from "../../../shared/controls/cards/stratum";
import type { HeldEntry } from "./held-fund";

/** The rows the card lists. With more funds the last one counts the rest, and a fund that is picked always has its own. */
const ROWS = 10;

export type FundColors = ReadonlyMap<string, FundColor>;

/** The mark of a fund in its own color, beside its name. */
export function FundMark(props: { readonly color: FundColor | undefined }): JSX.Element {
  return <i class={`fund-mark ${fundClass(props.color)}`} style={fundStyle(props.color)} />;
}

/** The funds held on the last statement, the largest first, as the card and the picks beside it both list them. */
export const bySize = (held: readonly HeldEntry[]): readonly HeldEntry[] =>
  [...held].sort((a, b) => b.before - a.before);

/**
 * Where the last statement left the portfolio, beside the question of what changed since. Every figure is that statement's
 * own. A fund that is picked stands out in the bar and the list, and the others step back.
 */
export function LastStatementCard(props: {
  readonly last: Snapshot;
  /** In the order they are listed. */
  readonly held: readonly HeldEntry[];
  readonly colors: FundColors;
}): JSX.Element {
  const { last, held, colors } = props;
  const { total, invested, gain } = statementAmounts(last);
  const listed = held.length <= ROWS ? held : held.filter((entry, place) => place < ROWS - 1 || entry.moved);
  const more = held.length - listed.length;
  const picking = held.some((entry) => entry.moved);
  return (
    <Card as="aside" look="deep" class="last-statement" aria-label="Your last statement">
      <Stratum step={0}>
        <p class="last-statement-title">
          <span class="hero-name">Portfolio value</span>
          <span class="hero-line">
            {formatDateBrief(last.date)} · {countOf(held.length, "fund")}
          </span>
        </p>
        <p class="hero-value">
          <Amount cents={total} />
        </p>
      </Stratum>
      <Stratum step={1} as="dl" holds="text" class="last-statement-facts">
        <div>
          <dt class="hero-line">Net invested</dt>
          <dd>
            <Amount cents={invested} />
          </dd>
        </div>
        <div>
          <dt class="hero-line">Total gain</dt>
          <dd>
            <Signed cents={gain} /> <Percent ratio={ratio(gain, invested)} signed />
          </dd>
        </div>
      </Stratum>
      {held.length > 0 && (
        <Stratum step={2} holds="text" class="last-statement-funds">
          <ShareBar
            arrival="none"
            pointing={picking}
            segments={held.map(({ fund, before, moved }) => ({
              key: fund.isin,
              share: before,
              class: fundClass(colors.get(fund.isin)),
              style: fundStyle(colors.get(fund.isin)),
              active: moved,
            }))}
          />
          <ul data-picking={picking ? "" : undefined}>
            {listed.map(({ fund, before, moved }) => (
              <li key={fund.isin} data-picked={moved ? "" : undefined}>
                <FundMark color={colors.get(fund.isin)} />
                <span>{fund.name}</span>
                <Amount cents={before} />
                <Percent ratio={ratio(before, total)} />
              </li>
            ))}
            {more > 0 && <li data-more="">{countOf(more, "more fund")}</li>}
          </ul>
        </Stratum>
      )}
    </Card>
  );
}
