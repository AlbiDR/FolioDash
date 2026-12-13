import type { JSX } from "preact";
import { CardDisclosure } from "../../shared/controls/card-disclosure";
import { useRef } from "preact/hooks";
import { useColumnCount } from "../../shared/motion/column-count";
import { useHeightGlide } from "../../shared/motion/height-glide";
import { useRowGlide } from "../../shared/ui/use-row-glide";
import { formatPercent } from "../../../../core/values/percent";
import { chartArrivalClass, chartArrivalOrder } from "../../presentation/charts/motion/recipe";
import { toneClass } from "../../presentation/tone";
import { RETURN_THRESHOLDS, type ReturnsCell, type ReturnsYear } from "./model/returns-grid";

const signed = (percent: number): string => formatPercent(percent, { signed: true });

/** A threshold as the key shows it, without trailing zeros: 0,5% and 1,5% but 3%. */
const keyPercent = (value: number): string => `${String(Math.round(value * 1000) / 10).replace(".", ",")}%`;

/** The size of move each colour step begins at, in the order the key shows them: strongest loss to strongest gain. */
const KEY_LABELS = [
  ...[...RETURN_THRESHOLDS].reverse().map((value) => `-${keyPercent(value)}`),
  "0",
  ...RETURN_THRESHOLDS.map((value) => `+${keyPercent(value)}`),
] as const;

function Cell(props: { readonly cell: ReturnsCell }): JSX.Element {
  const { cell } = props;
  const tone = cell.percent === null || cell.percent === 0 ? "none" : cell.percent > 0 ? "gain" : "loss";
  return (
    <li class="returns-cell" data-tone={tone} data-band={cell.band ?? 0} data-pending={cell.pending ? "" : undefined}>
      <span class="returns-cell-name">{cell.name}</span>
      <span class="returns-cell-value">
        {cell.percent === null ? (
          <>
            <span aria-hidden="true">-</span>
            <span class="visually-hidden">no return</span>
          </>
        ) : (
          signed(cell.percent)
        )}
      </span>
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

/** Eight swatches, losses on the left and gains on the right with a wider gap at zero, under the grid. */
function ColourKey(): JSX.Element {
  const steps = [4, 3, 2, 1, 1, 2, 3, 4];
  return (
    <div class="returns-key" aria-hidden="true">
      <ul class="returns-key-swatches">
        {steps.map((band, index) => (
          <li
            key={index}
            data-tone={index < 4 ? "loss" : "gain"}
            data-band={band}
            style={{ gridColumn: String(index < 4 ? index + 1 : index + 2) }}
          />
        ))}
      </ul>
      <ul class="returns-key-labels">
        {KEY_LABELS.map((label, index) => (
          <li
            key={label}
            style={{ gridColumn: String(index < 3 ? index + 1 : index + 2) }}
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
 * total and two rows of six self-labelled month cells, a colour key under them, and the way it is measured in a
 * collapsible row. Nothing scrolls sideways.
 */
export function ReturnsCard(props: { readonly years: readonly ReturnsYear[] }): JSX.Element {
  // A wide card puts a year's two halves side by side. When its width changes that (the sidebar sliding, a resize) the
  // headings and halves glide to their new places and the block eases to its new height, so what is below follows.
  const years = useRef<HTMLDivElement>(null);
  const columns = useColumnCount(years, ".returns-year");
  useHeightGlide(years, String(columns));
  useRowGlide(years, ".returns-year-head, .returns-half", String(columns));
  return (
    <div class="card cell-12 returns-card">
      <h3 id="returns-heading" class="card-title">
        Monthly returns
      </h3>
      <div class="returns-years" ref={years}>
        {props.years.map((year, index) => (
          <Year key={year.year} year={year} order={index} />
        ))}
      </div>
      <ColourKey />
      <CardDisclosure class="returns-method" summary="How it’s measured">
        <p>
          Each month is measured from the previous month’s close. When money was paid in or taken out during a month,
          its percentage is an estimate.
        </p>
      </CardDisclosure>
    </div>
  );
}
