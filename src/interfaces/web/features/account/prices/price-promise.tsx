import type { JSX } from "preact";

/** Made-up heights of one line, from 0 to 100: a statement every sixth day, and what happened between them. */
const DAYS = [30, 34, 25, 12, 28, 45, 40, 38, 48, 33, 44, 29, 34, 38, 52, 41, 26, 55, 62, 66, 57, 72, 90, 76, 84];
const WIDTH = 480;
const HEIGHT = 96;
const EDGE = 8;

const at = (index: number): string => {
  const x = EDGE + (index * (WIDTH - 2 * EDGE)) / (DAYS.length - 1);
  return `${x.toFixed(1)},${(HEIGHT - EDGE - ((DAYS[index] ?? 0) * (HEIGHT - 2 * EDGE)) / 100).toFixed(1)}`;
};
const every = DAYS.map((_, index) => index);
const statements = every.filter((index) => index % 6 === 0);
const line = (indexes: readonly number[]): string => `M${indexes.map(at).join("L")}`;

/** What market prices add, drawn: the statements, and the days between them. A picture, not anyone's figures. */
export function PricePromise(): JSX.Element {
  return (
    <figure class="price-promise">
      <svg viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`} aria-hidden="true">
        <path class="price-promise-area" d={`${line(every)}V${String(HEIGHT)}H${String(EDGE)}Z`} />
        <path class="price-promise-guess" d={line(statements)} />
        <path class="price-promise-line" d={line(every)} />
        {statements.map((index) => {
          const [cx, cy] = at(index).split(",");
          return <circle key={index} class="price-promise-dot" cx={cx} cy={cy} r="4.5" />;
        })}
      </svg>
      <figcaption>
        <span data-mark="dot">Your statements</span>
        <span data-mark="line">Every day between</span>
      </figcaption>
    </figure>
  );
}
