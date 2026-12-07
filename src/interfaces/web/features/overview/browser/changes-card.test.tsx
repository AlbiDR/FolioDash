import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import type { IsoDate } from "../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../core/values/money";
import { ChangesCard, type ChangeRow } from "../changes-card";
import "../../../shared/tokens.css";

const host = document.createElement("div");
host.style.width = "420px";
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const date = (text: string) => text as IsoDate;
const cents = (value: number) => value as EuroCents;

/** Two synthetic changes over overlapping statements, and a third that repeats the second and so draws no trail. */
const rows: ChangeRow[] = [
  {
    kpi: {
      label: "Past month",
      amount: cents(3_000),
      percent: 0.01,
      signed: true,
      note: "",
      comparedWith: date("2026-02-01"),
      trail: [
        { date: date("2026-02-01"), change: cents(0) },
        { date: date("2026-03-02"), change: cents(3_000) },
      ],
    },
    caption: "Change over the past month.",
    unavailable: "",
  },
  {
    kpi: {
      label: "Year to date",
      amount: cents(5_000),
      percent: 0.02,
      signed: true,
      note: "",
      comparedWith: date("2026-01-01"),
      trail: [
        { date: date("2026-01-01"), change: cents(0) },
        { date: date("2026-02-01"), change: cents(2_000) },
        { date: date("2026-03-02"), change: cents(5_000) },
      ],
    },
    caption: "Change since last December's close.",
    unavailable: "",
  },
  {
    kpi: {
      label: "Year on year",
      amount: cents(5_000),
      percent: 0.02,
      signed: true,
      note: "",
      comparedWith: date("2026-01-01"),
    },
    caption: "Change since the same month's close last year.",
    unavailable: "",
    sameAs: "Year to date",
  },
];

const frame = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => {
      resolve();
    }),
  );
/** Waits frame by frame until the condition holds, since a trail clears and then tells the card a render apart. */
const until = async (condition: () => boolean, what: string) => {
  for (let count = 0; count < 120; count += 1) {
    if (condition()) return;
    await frame();
  }
  throw new Error(`Timed out waiting for ${what}`);
};

it("gives the card one tools section: a table with a column per change and a reset for every trail", async () => {
  render(<ChangesCard rows={rows} estimated={false} />, host);
  await until(() => host.querySelectorAll(".chart-values tbody tr").length === 3, "the values table");
  expect(host.querySelectorAll("details.chart-table")).toHaveLength(1);
  expect([...host.querySelectorAll(".chart-values thead th")].map((cell) => cell.textContent)).toEqual([
    "Date",
    "Past month",
    "Year to date",
  ]);
  // A row per statement date. Where a change has no statement on that date the cell looks empty, so it cannot read as
  // a minus sign, and says so only to a screen reader. Amounts stay masked here, as they are whenever no one has chosen
  // to show them.
  const rowsShown = [...host.querySelectorAll(".chart-values tbody tr")];
  const cells = rowsShown.map((row) => [...row.children].map((cell) => cell.textContent));
  expect(cells.map((row) => row[0])).toEqual(["01 January 2026", "01 February 2026", "02 March 2026"]);
  const gaps = rowsShown.map((row) => row.children[1]?.querySelector(":scope > .visually-hidden:only-child") ?? null);
  expect(gaps.map((gap) => gap?.textContent ?? null)).toEqual(["No statement on this date", null, null]);
  expect(
    cells
      .flat()
      .filter((text) => text.includes("€"))
      .every((text) => text.includes("••••")),
  ).toBe(true);

  const reset = host.querySelector<HTMLButtonElement>(".chart-reset");
  expect(reset?.disabled).toBe(true);
  // Touch the second trail; it keeps its reading, and the card's reset now has something to clear.
  const svg = host.querySelectorAll<SVGSVGElement>(".change-trail-plot svg")[1];
  if (svg === undefined) throw new Error("The second trail is missing");
  const box = svg.getBoundingClientRect();
  for (const type of ["pointerdown", "pointerup"])
    svg.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        pointerType: "touch",
        clientX: box.left + box.width / 2,
        clientY: box.top + 10,
        button: 0,
        buttons: 1,
      }),
    );
  await until(() => reset?.disabled === false, "the reset to enable");
  reset?.click();
  await until(() => reset?.disabled === true, "the reset to disable");
  // Focus goes to the first trail's slider, since the reset it left is now disabled.
  expect(document.activeElement).toBe(host.querySelector(".change-trail input"));
});
