import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { DatePill } from "../charts/axis/date-pill";
import "../../shared/tokens.css";
import "../charts/charts.css";

const host = document.createElement("div");
host.style.position = "relative";
host.style.height = "100px";
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

it("keeps long dates inside narrow and wide plots and shows export dates as secondary text", () => {
  for (const width of [160, 280, 600]) {
    host.style.width = `${String(width)}px`;
    for (const anchor of [0, 0.5, 1]) {
      render(null, host);
      render(
        <DatePill
          text="Checkpoint of 25 November 2026"
          detail="exported 29 November 2026"
          anchor={anchor}
          row={0.5}
          order={0}
        />,
        host,
      );
      const content = host.querySelector<HTMLElement>(".date-pill-content");
      const primary = host.querySelector<HTMLElement>(".date-pill-primary");
      const detail = host.querySelector<HTMLElement>(".date-pill-detail");
      if (!content || !primary || !detail) throw new Error("Date pill is missing");
      const box = host.getBoundingClientRect();
      const tip = content.getBoundingClientRect();
      expect(tip.left).toBeGreaterThanOrEqual(box.left - 1);
      expect(tip.right).toBeLessThanOrEqual(box.right + 1);
      expect(detail.getBoundingClientRect().top).toBeGreaterThanOrEqual(primary.getBoundingClientRect().bottom - 1);
      expect(parseFloat(getComputedStyle(detail).fontSize)).toBeLessThan(
        parseFloat(getComputedStyle(primary).fontSize),
      );
    }
  }
});
