// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { interpretFideuramSheet } from "../../../../../adapters/fideuram/fideuram-layout";
import { buildManualSheet } from "../../../../../adapters/fideuram/fideuram-manual-sheet";
import type { RecordRequest, RecordResult, RemoteSave } from "../../../../../applications/import/import-model";
import { EMPTY_LEDGER, type LedgerState } from "../../../../../core/portfolio/ledger";
import { applyImport } from "../../../../../core/statements/import-plan";
import { type Decimal, decimalToString } from "../../../../../core/values/decimal";
import { command, date, euros } from "../../../../../../tests/fixtures/ledger-builders";
import { RECORD_RESULTS } from "../../../../../../tests/fixtures/saves/outcomes";
import { choose, field, offers, press, settle, type } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import "../../../app/styles/shell.css";
import "../../../app/styles/forms-and-buttons.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { ManualEntry } from "../manual/manual-entry";

// A statement typed by hand is one path that is the same every time: money, values, check. What it asks never depends on
// how large a figure is.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const [A, B] = ["US0378331005", "IE0004445015"];
const NO = "No, only the values changed";
const YES = "Yes, I added or took out money";

function ledger(): LedgerState {
  const first = applyImport(
    EMPTY_LEDGER,
    {
      funds: [
        { isin: A, name: "Synthetic Equity", marketValue: euros(10_000) },
        { isin: B, name: "Synthetic Bond", marketValue: euros(6_000) },
      ],
      fundsSubtotal: euros(16_000),
    },
    date("2026-10-31"),
    [
      command(A, "Start", { openingNetInvested: euros(8_000) }),
      command(B, "Start", { openingNetInvested: euros(5_000) }),
    ],
    "synthetic-1",
    "valuation-date",
  );
  if (!first.ok) throw new Error(JSON.stringify(first.issues));
  return first.state;
}
const LEDGER = ledger();
const UNITS = [{ date: date("2026-10-31"), units: { [A]: "245.318" }, costs: { [A]: "45.67" } }];

const heard = { sent: [] as RecordRequest[], unsaved: [] as boolean[], recorded: 0 };
interface Drawn {
  readonly hidden?: boolean;
  readonly from?: LedgerState;
  readonly result?: RecordResult;
  /** Left out where no spreadsheet is connected. */
  readonly connected?: boolean;
}
async function draw({ hidden = false, from = LEDGER, result, connected = true }: Drawn = {}): Promise<void> {
  heard.sent = [];
  heard.unsaved = [];
  heard.recorded = 0;
  const save = {
    cadence: "valuation-date",
    newCommandId: () => "synthetic-command",
    record: (request: RecordRequest) => {
      heard.sent.push(request);
      return Promise.resolve(result ?? RECORD_RESULTS["not-saved"]);
    },
  } as unknown as RemoteSave;
  render(
    <PrivacyProvider hidden={hidden}>
      <ManualEntry
        ledger={from}
        {...(connected ? { save } : {})}
        workbookId={connected ? "synthetic-workbook" : undefined}
        buildSheet={buildManualSheet}
        units={UNITS}
        createRevision={() => "synthetic-2"}
        onRecord={() => {
          heard.recorded += 1;
        }}
        onUnsaved={(value) => heard.unsaved.push(value)}
      />
    </PrivacyProvider>,
    host,
  );
  await settle();
}

const shown = (): HTMLElement => {
  const step = host.querySelector<HTMLElement>(".manual-step:not([hidden])");
  if (step === null) throw new Error("No step");
  return step;
};
const heading = (): string => shown().querySelector("h3")?.textContent ?? "";
const invalid = (): string[] => [...shown().querySelectorAll("input[aria-invalid='true']")].map((input) => input.id);
const card = (isin: string): HTMLElement => {
  const found = host.querySelector(`#held-${isin}-value`)?.closest<HTMLElement>(".manual-fund");
  if (found === null || found === undefined) throw new Error("No card");
  return found;
};
const answer = async (moved: readonly string[]): Promise<void> => {
  await choose(host, moved.length === 0 ? NO : YES);
  for (const fund of moved) await choose(host, fund);
  await press(host, "Continue");
};
const check = async (): Promise<void> => {
  await press(host, "Check before saving");
  await expect.poll(heading).toBe("Is this right?");
};
/** What the sheet to save says of a fund, read back by the reader of the bank's own files. */
function saved(isin: string) {
  const sheet = heard.sent.at(-1)?.source?.sheet;
  const read = sheet === undefined ? null : interpretFideuramSheet(sheet);
  if (read?.ok !== true) throw new Error("Nothing readable was saved.");
  const fund = read.statement.funds.find((each) => each.isin === isin);
  const text = (value: Decimal | null | undefined) =>
    value === null || value === undefined ? undefined : decimalToString(value);
  return { units: text(fund?.quantity), cost: text(fund?.costInEuros) };
}

describe("money", () => {
  it("starts from today, chooses no answer, and says what it waits for", async () => {
    await draw();
    const now = new Date();
    const two = (value: number): string => String(value).padStart(2, "0");
    expect(field(host, "#manual-date").value).toBe(
      `${String(now.getFullYear())}-${two(now.getMonth() + 1)}-${two(now.getDate())}`,
    );
    expect(host.querySelectorAll("input:checked")).toHaveLength(0);
    await press(host, "Continue");
    expect(heading()).toBe("Did you add or take out money?");
    expect(shown().querySelector(".field-error")?.textContent).toBe("Choose yes or no to continue.");
    expect(document.activeElement?.getAttribute("type")).toBe("radio");
    await choose(host, YES);
    await press(host, "Continue");
    expect(shown().textContent).toContain("Choose at least one fund to continue.");
    expect(document.activeElement?.getAttribute("type")).toBe("checkbox");
    await choose(host, "Synthetic Equity");
    await press(host, "Continue");
    expect(heading()).toBe("What is each fund worth now?");
    expect(document.activeElement).toBe(shown().querySelector("h3"));
  });

  it("refuses a day after today, and tells the page once something would be lost", async () => {
    await draw();
    // Told after the paint, which a busy machine may hold back for more than two frames.
    await vi.waitFor(() => {
      expect(heard.unsaved.at(-1)).toBe(false);
    });
    await type(host, "#manual-date", "2999-01-01");
    await choose(host, NO);
    await vi.waitFor(() => {
      expect(heard.unsaved.at(-1)).toBe(true);
    });
    await press(host, "Continue");
    expect(heading()).toBe("Did you add or take out money?");
    expect(field(host, "#manual-date").getAttribute("aria-invalid")).toBe("true");
  });

  it("asks nothing about money for a first statement", async () => {
    await draw({ from: EMPTY_LEDGER });
    expect(host.querySelectorAll("[type=radio], [type=checkbox]")).toHaveLength(0);
    await press(host, "Continue");
    expect(shown().textContent).toContain("Money you have put in so far");
  });
});

describe("values", () => {
  it("shows a fund left empty as unchanged, with its last value in gray, and what a new value means", async () => {
    await draw();
    await answer([]);
    const value = field(host, `#held-${A}-value`);
    expect([value.value, value.placeholder]).toEqual(["", "10.000,00"]);
    expect(card(A).dataset["same"]).toBe("true");
    expect(card(A).querySelector(".manual-fund-foot")?.textContent).toContain("No change since 31 Oct");
    await type(host, `#held-${A}-value`, "10.020,50");
    expect(card(A).dataset["same"]).toBeUndefined();
    expect(card(A).querySelector(".manual-fund-foot")?.textContent).toMatch(/Gain since 31 Oct.*20,50/u);
  });

  it("never keeps the old value of a fund money was taken from: it waits, and offers the value at the same price", async () => {
    await draw();
    await answer(["Synthetic Equity"]);
    await type(host, `#held-${A}-out`, "2.000,00");
    expect(field(host, `#held-${A}-value`).placeholder).toBe("");
    expect(shown().querySelector(".manual-total")?.textContent).toContain("Synthetic Equity");
    await press(host, "Check before saving");
    expect(heading()).toBe("What is each fund worth now?");
    expect(invalid()).toEqual([`held-${A}-value`]);
    expect(document.activeElement?.id).toBe(`held-${A}-value`);
    card(A).querySelector<HTMLElement>("[aria-label^='Use it: what']")?.click();
    await settle();
    expect(field(host, `#held-${A}-value`).value).toBe("8.000,00");
    expect(invalid()).toEqual([]);
  });

  it("warns about no value, however far from the last one", async () => {
    await draw();
    await answer(["Synthetic Equity"]);
    await type(host, `#held-${A}-out`, "2.000,00");
    for (const amount of ["1,00", "10.000,00", "900.000,00"]) {
      await type(host, `#held-${A}-value`, amount);
      expect(shown().querySelector(".notice, .field-error")).toBeNull();
      await check();
      expect(shown().querySelector(".notice")).toBeNull();
      await press(host, "No, go back");
    }
  });

  it("marks each part for its own mistake: a wrong ISIN never marks the amount", async () => {
    await draw({ from: EMPTY_LEDGER });
    await press(host, "Continue");
    const id = field(host, "[id$='-name']").id.replace("-name", "");
    await type(host, `#${id}-name`, "Synthetic fund");
    await type(host, `#${id}-isin`, "IE0004445016");
    await type(host, `#${id}-paid`, "9,00");
    await type(host, `#${id}-value`, "10,00");
    await press(host, "Shares");
    await type(host, `#${id}-shares`, "abc");
    await press(host, "Check before saving");
    expect(invalid()).toEqual([`${id}-isin`, `${id}-shares`]);
    await type(host, `#${id}-value`, "ten");
    expect(invalid()).toEqual([`${id}-isin`, `${id}-value`, `${id}-shares`]);
    const described = field(host, `#${id}-value`).getAttribute("aria-describedby")?.split(" ") ?? [];
    expect(described.length).toBeGreaterThan(0);
    expect(described.every((part) => document.getElementById(part) !== null)).toBe(true);
  });

  it("lets a fund be sold from its card, which answers the first question too", async () => {
    await draw();
    await answer([]);
    await type(host, `#held-${B}-value`, "0");
    expect(card(B).textContent).toContain("At 0,00 the fund stays in your list");
    await press(host, "I sold all of it");
    await expect.poll(() => document.activeElement?.id).toBe(`held-${B}-received`);
    await type(host, `#held-${B}-received`, "6.050,00");
    await check();
    expect(shown().textContent).toContain("Sold for 6.050,00€");
    await press(host, "No, go back");
    await press(host, "Back");
    const said = [...host.querySelectorAll("fieldset label:has(input:checked)")].map((each) => each.textContent.trim());
    expect(said.filter((words) => words !== "")).toEqual([YES, "Synthetic Bond"]);
  });

  it("brings a new fund back as it was typed", async () => {
    await draw();
    await answer(["A fund I did not have before"]);
    const id = field(host, "[id$='-name']").id;
    await type(host, `#${id}`, "Synthetic Gold");
    await press(host, "Remove fund");
    await expect.poll(() => document.activeElement?.id).toBe("undo-removed-fund");
    await press(host, "Undo removal");
    await expect.poll(() => host.querySelector<HTMLInputElement>(`#${id}`)?.value).toBe("Synthetic Gold");
  });

  it("masks the last figures while amounts are hidden, and shows them before one can be used", async () => {
    await draw({ hidden: true });
    await answer(["Synthetic Equity"]);
    await type(host, `#held-${A}-out`, "2.000,00");
    expect(field(host, `#held-${B}-value`).placeholder).toBe("••••");
    expect(card(A).textContent).not.toContain("8.000,00");
    expect(card(A).querySelector("[aria-label^='Use it: what']")?.getAttribute("aria-hidden")).toBe("true");
    expect(offers(host)).toContain("Show it");
  });
});

describe("check and save", () => {
  it("says the money apart from what the funds did, and saves nothing before the yes", async () => {
    await draw();
    await answer(["Synthetic Equity"]);
    await type(host, `#held-${A}-out`, "2.000,00");
    await type(host, `#held-${A}-value`, "8.050,00");
    await check();
    const facts = [...shown().querySelectorAll(".facts > div")].map((fact) => fact.textContent);
    expect(facts[0]).toContain("16.000,00€");
    expect(facts[1]).toMatch(/You took out.*2\.000,00€/u);
    expect(facts[2]).toMatch(/Your funds gained.*50,00€/u);
    expect(shown().querySelector(".manual-now")?.textContent).toContain("14.050,00€");
    expect(shown().textContent).toContain("from 3.000,00€ to 3.050,00€. Money you take out is not a loss.");
    expect(heard.sent).toEqual([]);
    await press(host, "Yes, save it");
    expect(heard.sent).toHaveLength(1);
  });

  it("says neither gain nor loss while amounts are hidden", async () => {
    await draw({ hidden: true });
    await answer([]);
    await type(host, `#held-${A}-value`, "9.000,00");
    await check();
    expect(shown().textContent).toContain("Your funds gained or lost");
    expect(shown().textContent).not.toMatch(/Your funds lost|Lost /u);
  });

  it("keeps shares and cost when nothing moved, and says so before it is saved", async () => {
    await draw();
    await answer([]);
    await type(host, `#held-${A}-value`, "10.020,50");
    await check();
    expect(shown().textContent).toContain("245,318 shares at 45,67€");
    await press(host, "Yes, save it");
    expect(saved(A)).toEqual({ units: "245.318", cost: "45.67" });
  });

  it("asks for the count once some was sold and for the cost too once some was added, beside the money", async () => {
    await draw();
    await answer(["Synthetic Equity"]);
    await type(host, `#held-${A}-value`, "10.500,00");
    await type(host, `#held-${A}-out`, "100");
    await expect.poll(() => card(A).querySelector("[id$='-shares']")).not.toBeNull();
    expect(card(A).querySelector("[id$='-cost']")).toBeNull();
    await type(host, `#held-${A}-added`, "500");
    await expect.poll(() => card(A).querySelector("[id$='-cost']")).not.toBeNull();
    // The count of the last statement is one press away, for a payout that sold nothing.
    card(A).querySelector<HTMLElement>("[aria-label^='Use it: the shares']")?.click();
    await settle();
    expect(field(host, `#held-${A}-shares`).value).toBe("245,318");
    await type(host, `#held-${A}-shares`, "255,5");
    await type(host, `#held-${A}-cost`, "46,1");
    await check();
    await press(host, "Yes, save it");
    expect(saved(A)).toEqual({ units: "255.5", cost: "46.1" });
  });

  it("saves no count when money moved and it was left empty", async () => {
    await draw();
    await answer(["Synthetic Equity"]);
    await type(host, `#held-${A}-added`, "500");
    await type(host, `#held-${A}-value`, "10.500,00");
    await check();
    await press(host, "Yes, save it");
    expect(saved(A)).toEqual({ units: undefined, cost: undefined });
  });

  it("keeps everything typed when nothing was saved, and holds the way back while that is unknown", async () => {
    await draw();
    await answer([]);
    await type(host, `#held-${A}-value`, "10.020,50");
    await check();
    await press(host, "Yes, save it");
    await expect.poll(() => shown().textContent).toContain("Synthetic refusal.");
    await press(host, "No, go back");
    expect(field(host, `#held-${A}-value`).value).toBe("10.020,50");

    await draw({ result: RECORD_RESULTS.unknown });
    await check();
    await press(host, "Yes, save it");
    await expect.poll(() => offers(host)).not.toContain("No, go back");
    expect(offers(host)).not.toContain("Yes, save it");
  });

  it("records in this tab when no spreadsheet is connected, and starts afresh", async () => {
    await draw({ connected: false });
    await answer([]);
    await check();
    await press(host, "Yes, save it");
    expect(heard.recorded).toBe(1);
    expect(heading()).toBe("Did you add or take out money?");
    expect(host.querySelectorAll("input:checked")).toHaveLength(0);
  });
});
