// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { useState } from "preact/hooks";
import { afterEach, expect, it } from "vitest";
import { between, everyFrame } from "../../../../../../../tests/fixtures/saves/frames";
import {
  command,
  date,
  euros,
  fundStatement,
  syntheticIsin,
} from "../../../../../../../tests/fixtures/ledger-builders";
import { answerTo, press, settle } from "../../../../../../../tests/fixtures/saves/screen";
import { EMPTY_LEDGER } from "../../../../../../core/portfolio/ledger";
import type { LedgerState } from "../../../../../../core/portfolio/ledger";
import type { StatementUnits } from "../../../../../../core/portfolio/share-price";
import { applyImport } from "../../../../../../core/statements/import-plan";
import "../../../../shared/tokens.css";
import "../../../../shared/ui/motion/layers.css";
import { PrivacyProvider } from "../../../../presentation/privacy/privacy";
import { MoneyPage } from "../money-page";
import { EMPTY_DRAFT, type MoneyEntry } from "../money-draft";

const A = syntheticIsin("FUNDA");
const B = syntheticIsin("FUNDB");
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

function show(
  entries: readonly MoneyEntry[],
  ledger: LedgerState = EMPTY_LEDGER,
  units: readonly StatementUnits[] = [],
): void {
  function Page() {
    const [draft, setDraft] = useState(EMPTY_DRAFT);
    return (
      <PrivacyProvider hidden={false}>
        <MoneyPage
          ledger={ledger}
          saved={units}
          entries={entries}
          draft={draft}
          onDraft={setDraft}
          back={<button type="button">Back to the list</button>}
          onContinue={() => []}
        />
      </PrivacyProvider>
    );
  }
  render(<Page />, host);
}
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

// What a person types or adds on the money page brings and takes parts of it, and none of them in one frame.
it("keeps the statement that is already saved in place while an older amount gets its decimals", async () => {
  // One fund alone, so the part has nothing else to stay for.
  const alone = (day: string, count: number): MoneyEntry => {
    const both = entry(day, count, 50, { [A]: "10" });
    return {
      ...both,
      statement: {
        ...both.statement,
        ...fundStatement([[A, count * 12]]),
        shares: { units: { [A]: String(count) }, costs: { [A]: "10" } },
      },
    };
  };
  const later = alone("2026-02-28", 100);
  const saved = applyImport(
    EMPTY_LEDGER,
    later.statement,
    later.date,
    [command(A, "Start", { openingNetInvested: euros(1000) })],
    "synthetic",
    "valuation-date",
  );
  if (!saved.ok) throw new Error(JSON.stringify(saved.issues));
  show([alone("2026-01-31", 80)], saved.state, [{ date: later.date, units: { [A]: "100" }, costs: { [A]: "10" } }]);
  await settle();
  const part = (): Element | undefined =>
    [...host.querySelectorAll(".money-part")].find((each) => each.textContent.includes("already saved"));
  const drawn = part();
  expect(drawn).toBeDefined();
  for (const typed of ["800", "800,", "800,5", "800,50"]) {
    await enter(0, typed);
    expect(part()).toBe(drawn);
    expect(drawn?.closest("[inert], [data-present=false]")).toBeNull();
  }
  // Without the amount nothing can be asked of it, and it goes over a moment.
  const parts = host.querySelector(".money-parts") as HTMLElement;
  const heights = await everyFrame(
    900,
    () => parts.getBoundingClientRect().height,
    () => enter(0, ""),
  );
  expect(part()).toBeUndefined();
  expect(between(heights)).toBeGreaterThan(0);
});

it("makes room for a second movement, and closes up when it is taken back, over a moment", async () => {
  show([entry("2026-01-31", 100, 50), entry("2026-02-28", 100, 50), entry("2026-03-31", 100, 50)]);
  await settle();
  const pick = async (at: number, says: string): Promise<void> => {
    const select = [...host.querySelectorAll("select")].filter((each) => each.closest("[inert]") === null)[at];
    if (select === undefined) throw new Error("No such list.");
    select.value = [...select.options].find((option) => option.textContent.includes(says))?.value ?? "";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();
  };
  await answerTo(host, "Did you buy or sell any funds?", "Yes");
  await pick(0, "28 February 2026");
  await pick(1, "FUNDB");
  await press(host, "Add the amounts");
  await new Promise((done) => setTimeout(done, 700));
  await answerTo(host, "Did you buy or sell anything else?", "Yes");
  await pick(0, "31 March 2026");
  await pick(1, "FUNDA");
  await new Promise((done) => setTimeout(done, 700));
  const part = [...host.querySelectorAll<HTMLElement>(".money-part")].find((each) =>
    each.textContent.startsWith("What else you bought"),
  ) as HTMLElement;
  const height = (): number => part.getBoundingClientRect().height;
  const added = await everyFrame(900, height, () => press(host, "Add the amounts"));
  expect(host.querySelectorAll(".money-card")).toHaveLength(2);
  expect(between(added)).toBeGreaterThan(0);
  const taken = await everyFrame(900, height, () => press(host, "Remove this movement"));
  expect(host.querySelectorAll(".money-card")).toHaveLength(1);
  expect(between(taken)).toBeGreaterThan(0);
});
