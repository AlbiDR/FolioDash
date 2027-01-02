import type { JSX } from "preact";
import { LengthStages, type StagedWords } from "../../shared/ui/words/length-stages";
import { CardDialog } from "../../shared/controls/dialog/card-dialog";
import { useRef } from "preact/hooks";
import { useColumnCount } from "../../shared/motion/column-count";
import { useHeightGlide } from "../../shared/motion/height-glide";
import { useRowGlide } from "../../shared/ui/use-row-glide";
import { formatPercent } from "../../../../core/values/percent";
import { MINUS_SIGN } from "../../../../core/values/signs";
import { chartArrivalClass, chartArrivalOrder } from "../../presentation/charts/motion/recipe";
import { toneClass, toneOf } from "../../presentation/tone";
import { RETURN_THRESHOLDS, type ReturnsCell, type ReturnsYear } from "./model/returns-grid";
import { reportHref } from "../../presentation/links/report-link";
import { MissingValue } from "../../presentation/missing-value";
import { Card } from "../../shared/controls/cards/card";
import { useRoom } from "../../shared/ui/window/use-room";

/** Where the card changes its layout, in pixels at the usual text size (returns.css). */
const WIDTHS = [289, 800] as const;

const signed = (percent: number): string => formatPercent(percent, { signed: true });

/** A threshold as the key shows it, without trailing zeros: 0,5% and 1,5% but 3%. */
const keyPercent = (value: number): string => `${String(Math.round(value * 1000) / 10).replace(".", ",")}%`;

/** The size of move each colour step begins at, in the order the key shows them: strongest loss to strongest gain. */
const KEY_LABELS = [
  ...[...RETURN_THRESHOLDS].reverse().map((value) => `${MINUS_SIGN}${keyPercent(value)}`),
  "0",
  ...RETURN_THRESHOLDS.map((value) => `+${keyPercent(value)}`),
] as const;

/** No month is wider, so every cell of the grid changes length together. */
const WIDEST_MONTH: readonly StagedWords[] = [["September", "Sep"]];

/**
 * One month, which opens its report. The month in progress is named like every other and has a thin line around it
 * (owner, 2026-12-30): "so far" after one name breaks the grid. A screen reader is told in words.
 */
function Cell(props: { readonly cell: ReturnsCell }): JSX.Element {
  const { cell } = props;
  const tone = toneOf(cell.percent) ?? "none";
  const look = {
    class: "returns-cell",
    "data-tone": tone,
    "data-band": cell.band ?? 0,
    "data-pending": cell.pending ? "" : undefined,
  };
  const parts = (
    <>
      <span class="returns-cell-name">
        <LengthStages words={[cell.name, cell.name.slice(0, 3)]} beside={WIDEST_MONTH} />
        {cell.pending && <span class="visually-hidden">, month in progress</span>}
      </span>
      <span class="returns-cell-value">
        {cell.percent === null ? <MissingValue spoken="no return" /> : signed(cell.percent)}
      </span>
    </>
  );
  return (
    <li>
      {cell.report === null ? (
        <div {...look}>{parts}</div>
      ) : (
        <a {...look} href={reportHref(cell.report)}>
          {parts}
        </a>
      )}
    </li>
  );
}

function Year(props: { readonly year: ReturnsYear; readonly order: number }): JSX.Element {
  const { year } = props;
  return (
    <section class={`returns-year ${chartArrivalClass("rise")}`} style={chartArrivalOrder(props.order)}>
      <header class="returns-year-head">
        <h4 class="returns-year-title">{year.heading}</h4>
        {year.total !== null && <span class={`returns-year-total ${toneClass(year.total)}`}>{signed(year.total)}</span>}
      </header>
      {year.halves.map((half) => (
        <ul key={half[0]?.month} class="returns-half" aria-label={`${year.heading}, ${half[0]?.name ?? ""} onward`}>
          {half.map((cell) => (
            <Cell key={cell.month} cell={cell} />
          ))}
        </ul>
      ))}
    </section>
  );
}

/** The steps of the key, from the strongest loss to the strongest gain, zero in the middle. */
const KEY_STEPS = [-4, -3, -2, -1, 0, 1, 2, 3, 4] as const;

/** Nine equal steps under the grid, with each threshold's label under the edge between the two steps it parts. */
function ColorKey(): JSX.Element {
  return (
    <div class="returns-key" aria-hidden="true">
      <ul class="returns-key-swatches">
        {KEY_STEPS.map((step) => (
          <li key={step} data-tone={toneOf(step) ?? "none"} data-band={Math.abs(step)} />
        ))}
      </ul>
      <ul class="returns-key-labels">
        {KEY_LABELS.map((label, index) => (
          <li
            key={label}
            // The step the label's edge starts: zero stands on its own step, between the first loss and the first gain.
            style={{
              gridColumn: String(index < 3 ? index + 2 : index === 3 ? 5 : index + 3),
            }}
            data-zero={index === 3 ? "" : undefined}
          >
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The decided Monthly returns card (portfolio-mobile-redesign.md): year blocks newest first, each a heading with its
 * total and two rows of six self-labelled month cells, a color key under them, and the way it is measured in a
 * collapsible row. Nothing scrolls sideways.
 */
export function ReturnsCard(props: { readonly years: readonly ReturnsYear[] }): JSX.Element {
  // A wide card puts a year's two halves side by side. When its width changes that (the sidebar sliding, a resize) the
  // headings and halves glide to their new places and the block eases to its new height, so what is below follows.
  const card = useRef<HTMLElement>(null);
  useRoom(card, "returns", WIDTHS);
  const years = useRef<HTMLDivElement>(null);
  const columns = useColumnCount(years, ".returns-year");
  useHeightGlide(years, String(columns));
  useRowGlide(years, ".returns-year-head, .returns-half", String(columns), Infinity, { columns });
  return (
    <Card ref={card} class="cell-12 returns-card" title="Monthly returns" titleId="returns-heading" level={3}>
      <div class="returns-years" ref={years}>
        {props.years.map((year, index) => (
          <Year key={year.year} year={year} order={index} />
        ))}
      </div>
      <ColorKey />
      <CardDialog
        class="returns-method"
        summary="How it's measured"
        title={<LengthStages words={["Returns: how they're measured", "How it's measured"]} />}
      >
        <p>
          Each month is measured from the last day of the month before to its own last day: at your statement of that
          day, otherwise at the market's prices, otherwise at an estimate. Money paid in or taken out counts at the
          statement that records it, so when it moved during a month, its percentage is an estimate.
        </p>
      </CardDialog>
    </Card>
  );
}
