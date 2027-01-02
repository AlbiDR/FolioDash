// First, as in the app: it changes how the page is rendered.
import "preact/compat";
import { render } from "preact";
import { afterEach, beforeAll, expect, it } from "vitest";
import { page } from "vitest/browser";
import { AddressedReport, goToMonth } from "../../../../../../../tests/fixtures/saves/report-page";
import { settle } from "../../../../../../../tests/fixtures/saves/screen";
import { demoLedger } from "../../../../app/demo/demo-portfolio";
import { overviewFromLedger } from "../../../../app/session/overview-from-ledger";
import { PrivacyProvider } from "../../../../presentation/privacy/privacy";
import "../../../../shared/tokens.css";
import "../../../../app/styles/shell.css";
import "../../../../app/styles/page-chrome.css";
import "../../../../app/styles/typography-and-structure.css";
import "../../../../app/styles/controls-and-charts.css";
import "../../../../app/styles/forms-and-buttons.css";
import "../../../../app/styles/content-and-notices.css";
import "../../../../app/styles/rows.css";
import "../../styles/summary.css";
import "../../styles/holdings-and-attention.css";
import "../../styles/holdings-rows.css";
import "../../styles/month-change.css";
import "../../styles/portfolio-layout.css";
import "../../styles/report.css";

// Where the parts of a month's report stand, with the app's own styles on the sample portfolio.
const host = document.createElement("div");
document.body.append(host);
// Measured in the body font once it has loaded: a swap halfway changes the lines.
beforeAll(async () => {
  await Promise.all([400, 600].map((weight) => document.fonts.load(`${String(weight)} 16px Inter`)));
});
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const MODEL = overviewFromLedger(demoLedger("long"), "recorded");
const MONTHS = MODEL.now?.months ?? [];

async function show(width: number): Promise<void> {
  // The window too: beside a page this wide there is room for a gap between columns.
  await page.viewport(width > 760 ? 1440 : 414, 896);
  host.style.width = `${String(width)}px`;
  render(
    <PrivacyProvider hidden={false}>
      <AddressedReport model={MODEL} />
    </PrivacyProvider>,
    host,
  );
  await settle();
}

const ORDER = ["page-nav", "month-summary", "report-change", "month-funds-card"];
function boxOf(part: string): DOMRect {
  const element = host.querySelector(`.report > .${part}`);
  if (element === null) throw new Error(`The report has no ${part}.`);
  return element.getBoundingClientRect();
}

it("stands the value beside what changed, level, with the funds under both, on a wide page", async () => {
  await show(1200);
  const [steps, value, change, funds] = ORDER.map(boxOf) as [DOMRect, DOMRect, DOMRect, DOMRect];
  expect(steps.bottom).toBeLessThanOrEqual(value.top);
  expect(change.top).toBeCloseTo(value.top, 0);
  expect(change.bottom).toBeCloseTo(value.bottom, 0);
  expect(change.left).toBeGreaterThan(value.right);
  expect(funds.top).toBeGreaterThan(value.bottom);
  expect(funds.width).toBeCloseTo(1200, 0);
});

it.each([320, 390, 992])("reads months, value, change, funds down one column at %i wide", async (width) => {
  await show(width);
  // The document has them in the order they are seen in, for a keyboard and a screen reader.
  const parts = [...(host.querySelector(".report")?.children ?? [])].slice(0, 4);
  expect(parts.map((part) => ORDER.find((name) => part.classList.contains(name)))).toEqual(ORDER);
  const boxes = ORDER.map(boxOf);
  for (const [index, box] of boxes.entries()) {
    expect(box.width).toBeCloseTo(width, 0);
    expect(box.top).toBeGreaterThanOrEqual(boxes[index - 1]?.bottom ?? 0);
  }
});

// Every month is stepped to, a third of them in each part, so a slow machine has the time. All are held against the first.
it.each([0, 1, 2])("never moves a card: each is as tall on every month (part %i)", async (part) => {
  await show(part === 2 ? 1200 : part === 1 ? 320 : 390);
  const at = new Set<string>();
  for (const [index, month] of MONTHS.entries()) {
    if (index !== 0 && index % 3 !== part) continue;
    await goToMonth(month.period);
    await settle();
    const top = boxOf("page-nav").top;
    at.add(["report-change", "month-funds-card"].map((name) => Math.round(boxOf(name).top - top)).join());
  }
  expect([...at]).toHaveLength(1);
});
