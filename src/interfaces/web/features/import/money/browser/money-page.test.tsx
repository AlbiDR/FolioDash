// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { useState } from "preact/hooks";
import { afterEach, expect, it } from "vitest";
import { date, fundStatement, syntheticIsin } from "../../../../../../../tests/fixtures/ledger-builders";
import { answerTo, press, settle } from "../../../../../../../tests/fixtures/saves/screen";
import { EMPTY_LEDGER } from "../../../../../../core/portfolio/ledger";
import type { FundCommand } from "../../../../../../core/statements/import-plan";
import "../../../../shared/tokens.css";
import { PrivacyProvider } from "../../../../presentation/privacy/privacy";
import { MoneyPage } from "../money-page";
import { EMPTY_DRAFT, type MoneyEntry } from "../money-draft";

const A = syntheticIsin("FUNDA");
const B = syntheticIsin("FUNDB");
const ELSE = "Did you buy or sell anything else?";
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

/** Funds A and B at 12 and 26 euros a share. */
const entry = (
  day: string,
  a: number,
  b: number,
  costs: Record<string, string> = { [A]: "10", [B]: "24" },
): MoneyEntry => ({
  id: day,
  date: date(day),
  statement: {
    ...fundStatement([
      [A, a * 12],
      [B, b * 26],
    ]),
    categories: [],
    total: null,
    adjustments: [],
    shares: { units: { [A]: String(a), [B]: String(b) }, costs },
  },
});

const NO_UNITS: never[] = [];
function show(entries: readonly MoneyEntry[], hidden = false): FundCommand[][] {
  const sent: FundCommand[][] = [];
  function Page() {
    const [draft, setDraft] = useState(EMPTY_DRAFT);
    return (
      <PrivacyProvider hidden={hidden}>
        <MoneyPage
          ledger={EMPTY_LEDGER}
          saved={NO_UNITS}
          entries={entries}
          draft={draft}
          onDraft={setDraft}
          back={<button type="button">Back to the list</button>}
          onContinue={(statements) => {
            sent.push(...statements.map(({ commands }) => [...commands]));
            return [];
          }}
        />
      </PrivacyProvider>
    );
  }
  render(<Page />, host);
  return sent;
}
const words = (): string => host.textContent;
/** The amount fields in reach, in page order. */
const amounts = (): HTMLInputElement[] =>
  [...host.querySelectorAll<HTMLInputElement>("input[type=text]")].filter((item) => item.closest("[inert]") === null);
async function enter(at: number, text: string): Promise<void> {
  const input = amounts()[at];
  if (input === undefined) throw new Error(`No amount ${String(at)}.`);
  input.value = text;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await settle();
}

it("fills in the start and the purchase, and asks once about all the rest", async () => {
  const sent = show([entry("2026-01-31", 100, 50), entry("2026-02-28", 100, 50), entry("2026-03-31", 150, 50)]);
  await settle();
  expect(words()).toContain("What you had put in by 31 January 2026");
  expect(words()).toContain("100 shares at an average cost of 10,00€");
  expect(words()).toContain("One change found");
  expect(words()).toContain("Between 28 February and 31 March 2026.");
  expect(words()).toContain("50 more shares");
  expect(words()).toContain("The share counts are the same in the other statement.");
  expect(amounts().map((item) => item.value)).toEqual(["1˙000,00", "1˙200,00", "500,00"]);
  // Pressed too early, it sends nothing and goes to what is missing, which says so.
  await press(host, "Continue");
  expect(sent).toEqual([]);
  const question = (): Element | null => host.querySelector(`[aria-label="${ELSE}"]`);
  await expect.poll(() => document.activeElement?.parentElement).toBe(question());
  expect(question()?.closest("fieldset")?.getAttribute("aria-invalid")).toBe("true");
  expect(words()).toContain("Choose an answer to continue.");
  // "Yes" opens where it moved, and is not an answer to go on with until something is added.
  await answerTo(host, ELSE, "Yes");
  expect(words()).toContain("Say when and in which fund.");
  await press(host, "Continue");
  expect(sent).toEqual([]);
  expect(words()).toContain("Add what you bought or sold, or choose No.");
  await answerTo(host, ELSE, "No");
  expect(question()?.closest("fieldset")?.getAttribute("aria-invalid")).toBeNull();
  await press(host, "Continue");
  expect(
    sent.map((commands) => commands.map((item) => [item.action, item.openingNetInvested ?? item.moneyIn])),
  ).toEqual([
    [
      ["Start", 100_000],
      ["Start", 120_000],
    ],
    [
      ["Keep", 0],
      ["Keep", 0],
    ],
    [
      ["Keep", 50_000],
      ["Keep", 0],
    ],
  ]);
});

it("asks for a missing start amount and for the money of a sale, and never takes them as zero", async () => {
  const sent = show([entry("2026-01-31", 100, 50, { [A]: "10" }), entry("2026-02-28", 100, 30)]);
  await settle();
  expect(words()).toContain("The average cost is not known for one fund, so FolioDash cannot work this out.");
  expect(words()).toMatch(/20 fewer shares, worth about 520,00€ at the statement's price/u);
  await answerTo(host, ELSE, "No");
  expect(words()).toContain("2 answers are still missing.");
  // Nothing is marked before the person tried to go on. Then both are, and the first one has the focus.
  const marked = (): (string | null)[] => amounts().map((item) => item.getAttribute("aria-invalid"));
  expect(marked()).toEqual(["false", "false", "false"]);
  await press(host, "Continue");
  await expect.poll(() => document.activeElement).toBe(amounts()[1]);
  expect(marked()).toEqual(["false", "true", "true"]);
  await enter(1, "1200");
  expect(marked()).toEqual(["false", "false", "true"]);
  await enter(2, "abc");
  expect(host.querySelector(".money-amount .field-error")?.textContent).toBeTruthy();
  await press(host, "Continue");
  expect(sent).toEqual([]);
  await enter(2, "515");
  expect(words()).toContain("Everything is answered.");
  await press(host, "Continue");
  expect(sent).toHaveLength(2);
});

it("keeps two answers given in the same moment", async () => {
  show([entry("2026-01-31", 100, 50)]);
  await settle();
  for (const input of amounts()) {
    input.value = "900";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
  await settle();
  expect(amounts().map((item) => item.value)).toEqual(["900", "900"]);
});

it("takes a payout the files do not show, and lets it be taken back", async () => {
  const sent = show([entry("2026-01-31", 100, 50), entry("2026-02-28", 100, 50)]);
  await settle();
  const pick = async (at: number, says: string): Promise<void> => {
    const select = host.querySelectorAll("select")[at];
    if (select === undefined) throw new Error("No such list.");
    select.value = [...select.options].find((option) => option.textContent.includes(says))?.value ?? "";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();
  };
  await answerTo(host, "Did you buy or sell any funds?", "Yes");
  await pick(0, "28 February 2026");
  await pick(1, "FUNDB");
  await press(host, "Add the amounts");
  // Asked again, now of everything else.
  expect(host.querySelector(`[aria-label="${ELSE}"] > [aria-pressed="true"]`)).toBeNull();
  await answerTo(host, ELSE, "No");
  await expect.poll(() => document.activeElement?.closest(".money-card")).not.toBeNull();
  const before = sent.length;
  await press(host, "Continue");
  expect(sent).toHaveLength(before);
  expect(host.querySelector(".money-card .field-error")?.textContent).toBeTruthy();
  await enter(3, "30");
  await press(host, "Continue");
  expect(sent[1]?.map((item) => item.moneyOut)).toEqual([0, 3000]);
  await press(host, "Remove this movement");
  await press(host, "Continue");
  expect(sent[3]?.map((item) => item.moneyOut)).toEqual([0, 0]);
});

it("hides every amount it filled in, and the share counts, with the rest of the money", async () => {
  show([entry("2026-01-31", 100, 50), entry("2026-02-28", 150, 30)], true);
  await settle();
  expect(words()).not.toMatch(/100 shares|50 more|20 fewer|10,00€|520/u);
  expect(amounts().some((item) => /\d/u.test(item.value))).toBe(false);
});
