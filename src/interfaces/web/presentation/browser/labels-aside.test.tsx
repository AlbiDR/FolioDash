import { render } from "preact";
import { useRef } from "preact/hooks";
import type { JSX } from "preact";
import { afterEach, expect, it } from "vitest";
import { useLabelsAside } from "../charts/inspection/use-labels-aside";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

/** A plot of 300 by 100 with two value labels on the right and three dates under it, and a values card and a pill over it. */
function Plot(props: { readonly reading: boolean; readonly card: number }): JSX.Element {
  const svg = useRef<SVGSVGElement>(null);
  useLabelsAside(svg, props.reading);
  return (
    <div style="position:relative;width:300px;font:12px sans-serif">
      <svg ref={svg} viewBox="0 0 300 100" width="300" height="100">
        {[10, 70].map((y) => (
          <text key={y} data-value="" x={300} y={y} text-anchor="end" dominant-baseline="middle">
            85k
          </text>
        ))}
        {[40, 120, 200].map((x) => (
          <text key={x} x={x} y={96} text-anchor="middle">
            Jan 26
          </text>
        ))}
      </svg>
      {props.reading && (
        <>
          <div
            class="chart-inspection-tooltip"
            style={`position:absolute;top:0;left:${String(props.card)}px;width:100px;height:40px`}
          />
          <div class="date-pill" style="position:absolute;top:84px;left:120px;width:80px;height:24px" />
        </>
      )}
    </div>
  );
}
const aside = () => [...host.querySelectorAll("text")].map((label) => label.hasAttribute("data-aside"));

it("moves only the labels a popup covers aside, and brings them back", () => {
  render(<Plot reading={false} card={0} />, host);
  expect(aside()).toStrictEqual([false, false, false, false, false]);
  render(<Plot reading card={0} />, host);
  expect(aside()).toStrictEqual([false, false, false, true, false]);
  render(<Plot reading card={200} />, host);
  expect(aside()).toStrictEqual([true, false, false, true, false]);
  render(<Plot reading={false} card={200} />, host);
  expect(aside()).toStrictEqual([false, false, false, false, false]);
});
