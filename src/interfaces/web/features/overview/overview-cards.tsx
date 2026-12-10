import type { JSX } from "preact";
import { formatDateLong, type IsoDate, SHORT_MONTH_NAMES } from "../../../../core/values/iso-date";
import { formatPercent } from "../../../../core/values/percent";
import { Icon } from "../../shared/ui/icons";
import type { OverviewKpi } from "./model/overview-model";
import type { ReturnsGrid } from "./model/returns-grid";
import { toneOf } from "../../presentation/tone";

/** The meaning of every figure, in plain words. The exact definitions stay one click further down. */
const GLOSSARY: readonly { readonly term: string; readonly meaning: string }[] = [
  {
    term: "Fund value",
    meaning: "What your funds are worth on the latest bank statement. Cash in the account is not included.",
  },
  {
    term: "Net invested",
    meaning: "Money you paid in, minus money you took out.",
  },
  {
    term: "Gain",
    meaning: "Fund value minus net invested. It includes profit already made on funds you sold.",
  },
  {
    term: "Past month",
    meaning: "Change in gain between actual statements around one calendar month apart.",
  },
  {
    term: "Year to date",
    meaning: "How much the gain changed since last December's close.",
  },
  {
    term: "Year on year",
    meaning: "How much the gain changed since the same month's close last year.",
  },
  {
    term: "Percentages",
    meaning:
      "Gain is divided by net invested. Period percentages are returns adjusted for money you added or took out, estimated from your statements. None is a yearly rate.",
  },
];

/**
 * Month-on-month change by calendar year and month, as the sheet's matrix gives it, with each cell tinted by the size
 * of the move. The signed figure is always written in the cell, so the tint is only a quick read of where the big
 * months were. It appears once the history spans two calendar years, where a row of months is no longer the bars above.
 */
export function ReturnsCard(props: { readonly grid: ReturnsGrid; readonly estimated: boolean }): JSX.Element {
  const { grid } = props;
  return (
    <div class="card cell-12 returns-card">
      <h3 id="returns-heading" class="card-title">
        Monthly returns
      </h3>
      <p class="card-subtitle">
        Change since the previous month’s close, by calendar year and month. A darker cell is a larger move.
      </p>
      <div class="table-scroll flat" role="region" aria-labelledby="returns-heading" tabIndex={0}>
        <table class="returns-table">
          <thead>
            <tr>
              <th scope="col" class="returns-year">
                Year
              </th>
              {SHORT_MONTH_NAMES.map((month) => (
                <th key={month} scope="col">
                  {month}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.rows.map((row) => (
              <tr key={row.year}>
                <th scope="row" class="returns-year">
                  {row.year}
                </th>
                {row.cells.map((cell, index) => (
                  <td
                    key={SHORT_MONTH_NAMES[index]}
                    class="returns-cell"
                    data-tone={toneOf(cell) ?? "none"}
                    style={
                      cell === null || grid.largest === 0
                        ? undefined
                        : {
                            "--heat": String(Math.min(1, Math.abs(cell) / grid.largest)),
                          }
                    }
                  >
                    {cell === null ? <span class="empty">-</span> : formatPercent(cell, { signed: true })}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {props.estimated && <p class="footnote">Cash timing affects percentage estimates</p>}
    </div>
  );
}

/** Where the figures come from: how many statements, since when, and how many funds. */
export function AboutDataCard(props: { readonly dates: readonly IsoDate[]; readonly fundCount: number }): JSX.Element {
  const first = props.dates[0];
  return (
    <div class="card about-data">
      <h3 class="card-title">About this data</h3>
      <p class="card-subtitle">Where these figures come from.</p>
      <dl class="facts stacked">
        <div>
          <dt>Statements recorded</dt>
          <dd>{props.dates.length}</dd>
        </div>
        <div>
          <dt>First statement</dt>
          <dd>{first === undefined ? "-" : formatDateLong(first)}</dd>
        </div>
        <div>
          <dt>Funds ever held</dt>
          <dd>{props.fundCount}</dd>
        </div>
      </dl>
      <a class="row-link plain" href="#months">
        <span>Month by month</span>
        <Icon name="chevron" size={18} />
      </a>
      <a class="row-link plain" href="#checkpoints">
        <span>Checkpoints</span>
        <Icon name="chevron" size={18} />
      </a>
    </div>
  );
}

export function Glossary(props: { readonly kpis: readonly OverviewKpi[] }): JSX.Element {
  const { kpis } = props;
  return (
    <div class="more cell-12">
      <details class="dashboard-glossary">
        <summary>What the numbers mean</summary>
        <dl class="glossary">
          {GLOSSARY.map((entry) => (
            <div key={entry.term}>
              <dt>{entry.term}</dt>
              <dd>{entry.meaning}</dd>
            </div>
          ))}
        </dl>
        <h3 class="glossary-subheading">Exact definitions</h3>
        <dl class="glossary">
          {kpis.map((entry) => (
            <div key={entry.label}>
              <dt>{entry.label}</dt>
              <dd>{entry.note}</dd>
            </div>
          ))}
        </dl>
        <p class="hint">
          Monthly reporting uses month closes: a month’s close is its last statement, and an early export counts as the
          month it closes. Past month uses actual statement dates. A dash means the figure cannot be calculated.
        </p>
      </details>
    </div>
  );
}
