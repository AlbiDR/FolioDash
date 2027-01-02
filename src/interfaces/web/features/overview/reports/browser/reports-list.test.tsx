// First, as in the app: it changes how the page is rendered.
import "preact/compat";
import { render } from "preact";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { settle } from "../../../../../../../tests/fixtures/saves/screen";
import { demoLedger } from "../../../../app/demo/demo-portfolio";
import { overviewFromLedger } from "../../../../app/session/overview-from-ledger";
import { PrivacyProvider } from "../../../../presentation/privacy/privacy";
import { largestMoves } from "../../model/reports/largest-moves";
import { ReportsView } from "../reports-view";
import "../../../../shared/tokens.css";
import "../../../../app/styles/shell.css";
import "../../../../app/styles/page-chrome.css";
import "../../../../app/styles/typography-and-structure.css";
import "../../../../app/styles/controls-and-charts.css";
import "../../../../app/styles/forms-and-buttons.css";
import "../../../../app/styles/content-and-notices.css";
import "../../../../app/styles/rows.css";
import "../../styles/report.css";
import "../../styles/reports-list.css";

// The list of months, with the app's own styles on the sample portfolio.
const host = document.createElement("div");
host.className = "shell";
document.body.append(host);
const content = document.createElement("div");
content.className = "content";
host.append(content);
beforeAll(async () => {
  await Promise.all([400, 600].map((weight) => document.fonts.load(`${String(weight)} 16px Inter`)));
});
afterEach(() => {
  render(null, content);
});

const MODEL = overviewFromLedger(demoLedger("long"), "recorded");
const MONTHS = MODEL.now?.months ?? [];
const keyOf = (period: string): string => period.slice(0, 7);

async function show(width = 390, options: { readonly hidden?: boolean; readonly fund?: string } = {}): Promise<void> {
  content.style.width = `${String(width)}px`;
  content.style.padding = "0";
  render(
    <PrivacyProvider hidden={options.hidden === true}>
      <ReportsView model={MODEL} fund={options.fund} />
    </PrivacyProvider>,
    content,
  );
  await settle();
}
/** What is there now. The picture of what a step took away is still on its way out. */
const all = (selector: string): HTMLElement[] =>
  [...content.querySelectorAll<HTMLElement>(selector)].filter((each) => each.closest(".step-copy") === null);
const listed = (): (string | undefined)[] => all(".report-row").map((row) => row.dataset["month"]);
const choose = async (selector: string, value: string): Promise<void> => {
  const select = content.querySelector(`${selector} select`) as HTMLSelectElement;
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
  await settle();
};
const seen = (element: HTMLElement): boolean => element.checkVisibility() && element.getBoundingClientRect().width > 1;

it("lists every month once, newest first, in the card of its year, each the way into its report", async () => {
  await show();
  expect(listed()).toEqual(MONTHS.map(({ period }) => keyOf(period)).toReversed());
  for (const card of all(".report-year")) {
    const year = card.querySelector(".card-title")?.textContent;
    for (const row of card.querySelectorAll<HTMLElement>(".report-row")) {
      expect(row.dataset["month"]?.slice(0, 4)).toBe(year);
      expect(row.querySelector("a")?.getAttribute("href")).toBe(`#reports/${row.dataset["month"] ?? ""}`);
    }
  }
});

it("shows one gain on a phone, the one chosen, and every gain at once on a wide page", async () => {
  await show(390);
  const gains = (): (string | undefined)[] =>
    all(".report-row:first-child .report-row-gain")
      .slice(0, 4)
      .filter(seen)
      .map((gain) => gain.dataset["figure"]);
  expect(gains()).toEqual(["month"]);
  all(".reports-figure button")[1]?.click();
  await settle();
  expect(gains()).toEqual(["yearToDate"]);
  await show(1300);
  expect(gains()).toEqual(["month", "yearToDate", "year", "total"]);
  expect(seen(content.querySelector(".reports-figure") as HTMLElement)).toBe(false);
});

it("orders the months by the size of a move in one list that names every year", async () => {
  await show();
  await choose(".reports-sort", "percentage");
  expect(all(".report-year")).toHaveLength(1);
  const sizes = listed().map((key) => {
    const month = MONTHS.find(({ period }) => keyOf(period) === key);
    return month === undefined ? 0 : Math.abs(largestMoves(month).percentage?.ratio ?? 0);
  });
  expect(listed()).toHaveLength(MONTHS.length);
  expect(sizes).toEqual(sizes.toSorted((left, right) => right - left));
  for (const title of all(".report-row .list-row-title")) expect(title.textContent).toMatch(/^[A-Z][a-z]+ \d{4}/u);
});

it("says nothing about hidden amounts: no order by amount and the same marks as by percentage", async () => {
  await show();
  const marks = (): (string | undefined)[] => all(".month-mark").map((each) => each.dataset["mark"]);
  const shown = marks();
  await choose(".reports-sort", "amount");
  expect(all(".report-year")).toHaveLength(1);
  await show(390, { hidden: true });
  expect(all(".report-year").length).toBeGreaterThan(1);
  const byAmount = content.querySelector<HTMLOptionElement>('.reports-sort option[value="amount"]');
  expect(byAmount?.disabled).toBe(true);
  expect(marks()).toEqual(shown);
});

it("shows the months one fund was held, with its own gains, and goes there by address", async () => {
  await show();
  const fund = MODEL.funds.at(-1)?.isin ?? "";
  await choose(".reports-funds", fund);
  expect(location.hash).toBe(`#reports/fund/${fund}`);
  await show(390, { fund });
  const held = MONTHS.filter(({ funds }) =>
    funds.some((each) => each.isin === fund && each.point !== null && each.status !== "closed"),
  );
  expect(listed()).toEqual(held.map(({ period }) => keyOf(period)).toReversed());
  expect(all(".reports-figure button")).toHaveLength(4);
  expect(all(".largest-moves")).toHaveLength(0);
});

/** What a place with Length Stages shows now: the words of the stage that is drawn. */
function drawn(stages: HTMLElement): number {
  const { top, height } = stages.getBoundingClientRect();
  // The longest words stand last in the document, so this counts up as they shorten.
  const lengths = [...stages.querySelectorAll<HTMLElement>(".length-stages-words, .length-stages-last")].toReversed();
  return lengths.findIndex((words) => {
    const box = words.getBoundingClientRect();
    return box.width > 2 && box.top < top + height / 2;
  });
}

it("changes the words of every row together, and never to longer ones on a narrower page", async () => {
  let before = -1;
  for (const width of [1400, 1200, 1000, 760, 480, 390, 350, 320, 290]) {
    await show(width);
    const lengths = new Set(all(".largest-move > .length-stages").map(drawn));
    expect([...lengths], `${String(width)}px`).toHaveLength(1);
    const [now = -1] = lengths;
    expect(now, `${String(width)}px`).toBeGreaterThanOrEqual(before);
    before = now;
  }
});

it.each([288, 343, 358, 700, 1000, 1160, 1300])(
  "keeps every figure whole and on its page at %i wide",
  async (width) => {
    await show(width);
    const right = content.getBoundingClientRect().right;
    for (const figure of all(".report-row :is(.amount, .figure-pair)").filter(seen)) {
      expect(figure.getBoundingClientRect().right).toBeLessThanOrEqual(right);
      // A mark reaches 4px past its figure, over the gap beside it.
      expect(figure.scrollWidth).toBeLessThanOrEqual(figure.clientWidth + 4);
    }
    expect(content.scrollWidth).toBeLessThanOrEqual(width);
  },
);

it.each(["", "percentage"])(
  "leaves the kind to the report on a small phone, and no month turns longer (order %o)",
  async (order) => {
    let before = -1;
    for (const width of [500, 440, 400, 380, 358, 352, 351, 343, 328, 302, 288]) {
      await show(width);
      if (width === 500) await choose(".reports-sort", order);
      const kinds = all(".report-row .list-row-detail");
      expect(
        kinds.every((kind) => kind.textContent !== "" && seen(kind) === width >= 352),
        `${String(width)}px`,
      ).toBe(true);
      const lengths = new Set(all(".report-row .list-row-title .length-stages:not(.length-stages-shorter)").map(drawn));
      expect(lengths.size, `${String(width)}px`).toBeLessThanOrEqual(1);
      const [now = before] = lengths;
      expect(now, `${String(width)}px`).toBeGreaterThanOrEqual(before);
      before = now;
    }
  },
);

it.each([288, 303, 328, 343, 358, 398, 700, 788])(
  "ends every figure of a year on one edge, fund names whole, at %i wide",
  async (width) => {
    await show(width);
    const edge = (selector: string): number[] => [
      ...new Set(
        all(selector)
          .filter(seen)
          .map((figure) => Math.round(figure.getBoundingClientRect().right)),
      ),
    ];
    const [value, ...others] = edge(".report-row .list-row-figure");
    expect(others).toEqual([]);
    // Beside the month its funds have a column of their own.
    const shared = [
      ".report-year-result",
      ".report-row-gain[data-chosen]",
      width < 760 ? ".report-row-funds .quiet-pair" : "",
    ];
    for (const selector of shared.filter((each) => each !== "")) expect(edge(selector), selector).toEqual([value]);
    const names = all(".largest-move .length-stages-last").filter((name) => name.clientWidth > 2);
    expect(names.filter((name) => name.scrollWidth > name.clientWidth).map((name) => name.dataset["words"])).toEqual(
      [],
    );
  },
);

it("marks one best and one lowest month in every year, and one of each in the list by size", async () => {
  await show(1300);
  const marked = (within: ParentNode): string[] =>
    [...within.querySelectorAll<HTMLElement>("[data-mark]")].map((each) => each.dataset["mark"] ?? "").toSorted();
  // Three closed months are the fewest that are ranked.
  const years = all(".report-year").filter(
    (year) => year.querySelectorAll(".report-row:not(.report-row-open)").length >= 3,
  );
  expect(years.length).toBeGreaterThan(1);
  for (const year of years) expect(marked(year)).toEqual(["best", "lowest"]);
  // Both figures of the month's own gain stand in the one mark, and no other gain has any.
  for (const mark of all("[data-mark]")) {
    expect(mark.closest("[data-figure]")?.getAttribute("data-figure")).toBe("month");
    expect(mark.textContent).toMatch(/€.*%/u);
  }
  for (const order of ["percentage", "amount"]) {
    await choose(".reports-sort", order);
    expect(marked(content)).toEqual(["best", "lowest"]);
  }
});

it.each(
  [788, 936, 1200, 1500].flatMap((width) => [
    { width, one: false },
    { width, one: true },
  ]),
)("names every column over its own figures at $width wide, one fund: $one", async ({ width, one }) => {
  const edge = (each: Element | null | undefined): number => Math.round(each?.getBoundingClientRect().right ?? -1);
  await show(width, one ? { fund: MODEL.funds[0]?.isin ?? "" } : {});
  expect(all(".report-year").length).toBeGreaterThan(1);
  for (const year of all(".report-year")) {
    const names = [...year.querySelectorAll<HTMLElement>(".report-columns > [data-figure]")].filter(seen);
    expect(names.length).toBe(one ? 4 : width < 1144 ? 2 : 5);
    const row = year.querySelector(".report-row");
    for (const name of names.filter((each) => each.dataset["figure"] !== "funds")) {
      const figure = name.dataset["figure"] ?? "";
      const of = figure === "value" ? ".list-row-figure" : `.report-row-gain[data-figure="${figure}"]`;
      expect(Math.abs(edge(row?.querySelector(of)) - edge(name)), figure).toBeLessThanOrEqual(1);
    }
    // The year's own figures end where the last column does.
    const last = Math.max(...names.map(edge));
    for (const own of year.querySelectorAll(".report-year-result, .report-year-totals"))
      expect(Math.abs(edge(own) - last)).toBeLessThanOrEqual(1);
  }
  expect(all(".report-row-name").some(seen)).toBe(false);
});

it.each([390, 820, 1300])("puts the year's own money and change with its head at %i wide", async (width) => {
  await show(width);
  const line = (year: Element, selector: string): DOMRect =>
    year.querySelector(selector)?.getBoundingClientRect() ?? new DOMRect();
  for (const year of all(".report-year").filter((each) => each.querySelector(".report-year-totals") !== null)) {
    expect([...year.querySelectorAll("dt")].map((each) => each.textContent)).toEqual([
      "Net invested",
      "Change in portfolio value",
    ]);
    const [covers, totals] = [line(year, ".card-subtitle"), line(year, ".report-year-totals")];
    // With room they share the line of what the year covers; on a phone they stand under it.
    if (width > 800) expect(Math.abs(covers.top + covers.bottom - totals.top - totals.bottom)).toBeLessThan(4);
    else expect(totals.top).toBeGreaterThanOrEqual(covers.bottom);
    const next = width > 800 ? ".report-columns" : ".report-row";
    expect(line(year, next).top - totals.bottom).toBeGreaterThanOrEqual(12);
  }
  await show(width, { fund: MODEL.funds[0]?.isin ?? "" });
  expect(all(".report-year dt")[1]?.textContent).toBe("Change in fund value");
});

it.each([
  [360, undefined],
  [390, undefined],
  [800, undefined],
  [1200, undefined],
  [390, "one"],
  [1200, "one"],
])("keeps the exact height of a year before it is drawn, at %i wide, for %s fund", async (width, fund) => {
  await show(width, fund === undefined ? {} : { fund: MODEL.funds[0]?.isin ?? "" });
  const years = all(".report-year > .list-rows");
  expect(years.length).toBeGreaterThan(2);
  const heights = (): number[] => years.map((year) => year.getBoundingClientRect().height);
  for (const year of years) year.style.contentVisibility = "hidden";
  const kept = heights();
  for (const year of years) year.style.contentVisibility = "visible";
  heights().forEach((height, index) => {
    expect(Math.abs(height - (kept[index] ?? 0))).toBeLessThan(0.25);
  });
});

it("hides every month at once, and reads nothing in a year that is out of sight", async () => {
  await show(1200);
  const far = all(".report-year > .list-rows").filter((year) => year.getBoundingClientRect().top >= innerHeight);
  expect(far.length).toBeGreaterThan(0);
  const read = vi.spyOn(Element.prototype, "getBoundingClientRect");
  try {
    render(
      <PrivacyProvider hidden>
        <ReportsView model={MODEL} />
      </PrivacyProvider>,
      content,
    );
    await Promise.resolve();
    await Promise.resolve();
    // Unseen amounts are true in the task of the press too: a fast scroll must never find one.
    for (const amount of all(".report-year .amount")) expect(amount.textContent).not.toMatch(/\d/u);
    const inside = read.mock.contexts.filter((element) =>
      far.some((year) => year !== element && year.contains(element as Element)),
    );
    expect(inside).toEqual([]);
    expect(far.flatMap((year) => [...year.querySelectorAll("[data-veiled]")])).toEqual([]);
    expect(all(".report-year [data-veiled]").length).toBeGreaterThan(0);
  } finally {
    read.mockRestore();
  }
});

it("is no size container, which Safari's engine would restyle whole at every pixel of a sidebar slide", async () => {
  await show(1200);
  const list = all(".reports")[0];
  expect(list === undefined ? "" : getComputedStyle(list).containerType).toBe("normal");
  expect(list?.style.getPropertyValue("--reports-from-1144")).toBe("yes");
  // The measuring copies of the shortening words are one element each, however many funds there are.
  for (const room of all(".length-stages-room")) expect(room.childElementCount).toBe(0);
});
