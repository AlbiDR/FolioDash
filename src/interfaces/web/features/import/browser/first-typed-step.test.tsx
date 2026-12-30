// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { command, date, euros } from "../../../../../../tests/fixtures/ledger-builders";
import { answerTo, choose, field, press, settle } from "../../../../../../tests/fixtures/saves/screen";
import { buildManualSheet } from "../../../../../adapters/fideuram/fideuram-manual-sheet";
import { EMPTY_LEDGER, type LedgerState } from "../../../../../core/portfolio/ledger";
import { applyImport } from "../../../../../core/statements/import-plan";
import { fundIdFor } from "../../../../../core/values/isin";
import { addDays } from "../../../../../core/values/iso-date";
import { todayOnDevice } from "../../../presentation/date-field";
import "../../../shared/tokens.css";
import "../../../presentation/charts/charts.css";
import "../../../app/styles/shell.css";
import "../../../app/styles/forms-and-buttons.css";
import "../../../app/styles/controls-and-charts.css";
import "../../../app/styles/choices-and-files.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { ManualEntry } from "../manual/manual-entry";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

function holding(count: number): LedgerState {
  const funds = Array.from({ length: count }, (_, place) => {
    const name = `Synthetic fund ${String(place + 1)}`;
    const isin = fundIdFor("", name);
    if (isin === null) throw new Error("No id");
    return { isin, name, marketValue: euros(1_000 + place * 100) };
  });
  const total = funds.reduce((sum, _, place) => sum + 1_000 + place * 100, 0);
  const made = applyImport(
    EMPTY_LEDGER,
    { funds, fundsSubtotal: euros(total) },
    date("2026-10-31"),
    funds.map((fund) => command(fund.isin, "Start", { openingNetInvested: euros(1_000) })),
    "synthetic-1",
    "valuation-date",
  );
  if (!made.ok) throw new Error(JSON.stringify(made.issues));
  return made.state;
}
async function draw(count: number, hidden = false): Promise<void> {
  render(
    <PrivacyProvider hidden={hidden}>
      <ManualEntry
        ledger={holding(count)}
        workbookId={undefined}
        buildSheet={buildManualSheet}
        createRevision={() => "synthetic-2"}
        onRecord={() => undefined}
      />
    </PrivacyProvider>,
    host,
  );
  await settle();
}
const QUESTION = "Did you buy or sell since 31 Oct?";
const answer = (): string => host.querySelector(".yes-or-no [aria-pressed='true']")?.textContent.trim() ?? "";
const picked = (): string[] =>
  [...host.querySelectorAll(".pick:has(input:checked) .pick-words")].map((words) => words.textContent);
const card = (): HTMLElement => {
  const found = host.querySelector<HTMLElement>(".last-statement");
  if (found === null) throw new Error("No card");
  return found;
};

describe("picking funds", () => {
  it("answers yes, and shows the same fund on the card", async () => {
    await draw(3);
    expect(answer()).toBe("");
    await choose(host, "Synthetic fund 2");
    expect(answer()).toBe("Yes");
    expect(card().querySelector("[data-picked]")?.textContent).toContain("Synthetic fund 2");
    expect(host.textContent).toContain("For a switch, pick the other fund too.");
  });

  it("starts afresh when it takes a no back, and a no picks nothing", async () => {
    await draw(3);
    await choose(host, "Synthetic fund 2");
    await answerTo(host, QUESTION, "No");
    expect(picked()).toEqual([]);
    await choose(host, "Synthetic fund 3");
    expect(answer()).toBe("Yes");
    expect(picked()).toEqual(["Synthetic fund 3"]);
  });
});

describe("the last statement", () => {
  it.each([
    [2, 1280],
    [2, 390],
    [30, 1280],
    [30, 390],
  ])("holds %i funds at %i px, and nothing reaches past its side", async (count, width) => {
    await page.viewport(width, 1200);
    await draw(count);
    expect(host.querySelectorAll(".pick")).toHaveLength(count + 1);
    expect(card().querySelectorAll("li")).toHaveLength(Math.min(count, 10));
    if (count > 10) expect(card().textContent).toContain("21 more funds");
    expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth);
    for (const part of host.querySelectorAll<HTMLElement>(".pick, .last-statement li, .last-statement dl"))
      expect(part.scrollWidth).toBeLessThanOrEqual(part.clientWidth + 1);
  });

  it("gives a fund that is picked its own row among many", async () => {
    await draw(30);
    // The largest come first, so the first one made is the last one listed.
    await choose(host, "Synthetic fund 1");
    const words = host.querySelector(".pick:has(input:checked) .pick-words")?.textContent ?? "none";
    expect(card().querySelector("[data-picked]")?.textContent).toContain(words);
  });

  it("shows no amount while amounts are hidden", async () => {
    await draw(3, true);
    expect(host.querySelector(".money-step")?.textContent).not.toMatch(/\d,\d\d\s?€/u);
  });
});

it("takes today or yesterday in one press, and opens the calendar for another day", async () => {
  await draw(2);
  expect(host.querySelector("#manual-date")).toBeNull();
  await answerTo(host, "Statement date", "Yesterday");
  expect(host.querySelector("#manual-date")).toBeNull();
  await press(host, "Other");
  expect(field(host, "#manual-date").value).toBe(addDays(todayOnDevice(), -1));
});

/** Whether what is higher or further left on the screen also comes first in the page. */
const readAsSeen = (): boolean => {
  const question = host.querySelector(".money-question");
  if (question === null) throw new Error("No question");
  const [seen, asked] = [card().getBoundingClientRect(), question.getBoundingClientRect()];
  const cardSeenFirst = seen.top < asked.bottom && seen.left < asked.left;
  const cardReadFirst = (card().compareDocumentPosition(question) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  return cardSeenFirst === cardReadFirst;
};

it("reads the card and the question in the order they are seen, and keeps the focus when the width changes", async () => {
  const warnings: string[] = [];
  const heard = (event: ErrorEvent): void => {
    warnings.push(event.message);
    event.preventDefault();
  };
  window.addEventListener("error", heard);
  await page.viewport(1280, 1200);
  await draw(3);
  await expect.poll(() => card().nextElementSibling?.className).toBe("money-question");
  expect(readAsSeen()).toBe(true);
  const yes = host.querySelector<HTMLElement>(".yes-or-no button");
  yes?.focus();
  await page.viewport(390, 1200);
  await expect.poll(() => card().previousElementSibling?.className).toBe("money-question");
  expect(readAsSeen()).toBe(true);
  expect(document.activeElement).toBe(yes);
  await page.viewport(1280, 1200);
  await expect.poll(() => card().nextElementSibling?.className).toBe("money-question");
  expect(readAsSeen()).toBe(true);
  expect(document.activeElement).toBe(yes);
  window.removeEventListener("error", heard);
  expect(warnings).toEqual([]);
});
