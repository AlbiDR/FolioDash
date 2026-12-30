// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { interpretFideuramSheet } from "../../../../../adapters/fideuram/fideuram-layout";
import { buildManualSheet } from "../../../../../adapters/fideuram/fideuram-manual-sheet";
import type { RecordRequest, RecordResult, RemoteSave } from "../../../../../applications/import/import-model";
import { EMPTY_LEDGER, type LedgerState } from "../../../../../core/portfolio/ledger";
import { applyImport } from "../../../../../core/statements/import-plan";
import { type Decimal, decimalToString } from "../../../../../core/values/decimal";
import { command, date, euros } from "../../../../../../tests/fixtures/ledger-builders";
import { RECORD_RESULTS } from "../../../../../../tests/fixtures/saves/outcomes";
import { answerTo, choose, field, offers, press, settle, type } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import "../../../app/styles/shell.css";
import "../../../app/styles/forms-and-buttons.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { ManualEntry } from "../manual/manual-entry";

// A statement typed by hand is one path that is the same every time: what was bought or sold, values, check. What it asks never depends on
// how large a figure is.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const [A, B] = ["US0378331005", "IE0004445015"];
const QUESTION = "Did you buy or sell since 31 Oct?";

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
const UNITS = [
  {
    date: date("2026-10-31"),
    units: { [A]: "245.318" },
    costs: { [A]: "45.67" },
  },
];

const heard = {
  sent: [] as RecordRequest[],
  unsaved: [] as boolean[],
  recorded: 0,
};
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
const row = (isin: string): HTMLElement => {
  const found = host.querySelector(`#held-${isin}-value`)?.closest<HTMLElement>(".value-row");
  if (found === null || found === undefined) throw new Error("No row");
  return found;
};
/** Says on the card of the one ticked fund what happened to it. */
const say = async (what: "Bought" | "Sold" | "Sold all" | "Other", rare?: string): Promise<void> => {
  await press(host, what);
  if (rare !== undefined) await press(host, rare);
};
/** The boxes a card asks for now, by the last part of their ids. A box on its way out is inert and asks nothing. */
const asked = (isin: string): string[] =>
  [...shown().querySelectorAll<HTMLInputElement>(`input[id^='held-${isin}-']`)]
    .filter((input) => input.type === "text" && input.closest("[inert]") === null)
    .map((input) => input.id.replace(`held-${isin}-`, ""));
const answer = async (moved: readonly string[]): Promise<void> => {
  await answerTo(host, QUESTION, moved.length === 0 ? "No" : "Yes");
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

// Focus moves after the paint, which a busy machine may hold back for more than two frames, so each check waits for it.
describe("money", () => {
  it("starts from today, chooses no answer, and says what it waits for", async () => {
    await draw();
    const now = new Date();
    const two = (value: number): string => String(value).padStart(2, "0");
    await answerTo(host, "Statement date", "Other");
    expect(field(host, "#manual-date").value).toBe(
      `${String(now.getFullYear())}-${two(now.getMonth() + 1)}-${two(now.getDate())}`,
    );
    expect(host.querySelectorAll("input:checked, fieldset [aria-pressed='true']")).toHaveLength(0);
    await press(host, "Continue");
    expect(heading()).toBe("Did you buy or sell since 31 Oct?");
    expect(shown().querySelector(".field-error")?.textContent).toBe("Choose yes or no.");
    await vi.waitFor(() => {
      expect(document.activeElement?.textContent).toBe("Yes");
    });
    await answerTo(host, QUESTION, "Yes");
    await press(host, "Continue");
    expect(shown().textContent).toContain("Choose at least one fund.");
    await vi.waitFor(() => {
      expect(document.activeElement?.getAttribute("type")).toBe("checkbox");
    });
    await choose(host, "Synthetic Equity");
    await press(host, "Continue");
    expect(heading()).toBe("What is each fund worth now?");
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(shown().querySelector("h3"));
    });
  });

  it("refuses a day after today, and tells the page once something would be lost", async () => {
    await draw();
    // Told after the paint, which a busy machine may hold back for more than two frames.
    await vi.waitFor(() => {
      expect(heard.unsaved.at(-1)).toBe(false);
    });
    await answerTo(host, "Statement date", "Other");
    await type(host, "#manual-date", "2999-01-01");
    await answerTo(host, QUESTION, "No");
    await vi.waitFor(() => {
      expect(heard.unsaved.at(-1)).toBe(true);
    });
    await press(host, "Continue");
    expect(heading()).toBe("Did you buy or sell since 31 Oct?");
    expect(field(host, "#manual-date").getAttribute("aria-invalid")).toBe("true");
  });

  it("asks nothing about money for a first statement", async () => {
    await draw({ from: EMPTY_LEDGER });
    expect(host.querySelectorAll("fieldset, [type=checkbox], .last-statement")).toHaveLength(0);
    await press(host, "Continue");
    expect(shown().textContent).toContain("Money you have put in so far");
  });
});

describe("values", () => {
  it("shows a share count as it was read, and stops saying what an empty one costs", async () => {
    await draw();
    await answer(["Synthetic Equity"]);
    await press(host, "Bought");
    const box = field(host, `#held-${A}-shares`);
    const help = () => box.closest(".field")?.textContent;
    await expect.poll(help).toContain("Without it, this date has no price per share.");
    await userEvent.fill(box, "1245,5");
    await userEvent.tab();
    await expect.poll(() => box.value).toBe("1˙245,5");
    expect(help()).toContain("You had 245,318.");
    expect(help()).not.toContain("Without it");
    await userEvent.click(box);
    await expect.poll(() => box.value).toBe("1245,5");
    await userEvent.tab();
    await expect.poll(() => box.value).toBe("1˙245,5");
  });

  it("asks only the value of a fund nothing happened in, and never its shares", async () => {
    await draw();
    await answer([]);
    const value = field(host, `#held-${A}-value`);
    expect([value.value, value.placeholder]).toEqual(["", "10˙000,00"]);
    expect(asked(A)).toEqual(["value"]);
    expect(row(A).textContent).toContain("245,318 shares");
    expect(row(A).querySelector("button")).toBeNull();
    await type(host, `#held-${A}-value`, "10˙020,50");
    await expect
      .poll(() => row(A).querySelector(".manual-fund-foot")?.textContent)
      .toMatch(/^Gain since.*20,50.*40,85€ a share, was 40,76€$/u);
  });

  it("offers a count only where none is known, and saves it", async () => {
    await draw();
    await answer([]);
    expect(row(B).textContent).toContain("Shares not known yet");
    await press(host, "Add shares");
    await expect.poll(() => document.activeElement?.id).toBe(`held-${B}-shares`);
    await type(host, `#held-${B}-shares`, "410");
    await check();
    expect(shown().textContent).toContain("Shares: 410");
    await press(host, "Yes, save it");
    expect([saved(A).units, saved(B).units]).toEqual(["245.318", "410"]);
  });

  it("chooses nothing for a ticked fund, and asks only what belongs to the answer", async () => {
    await draw();
    await answer(["Synthetic Equity"]);
    expect(host.querySelectorAll(".manual-happened [aria-pressed='true']")).toHaveLength(0);
    await press(host, "Check before saving");
    expect(heading()).toBe("What is each fund worth now?");
    await vi.waitFor(() => {
      expect(document.activeElement?.textContent).toBe("Bought");
    });
    for (const [what, rare, boxes] of [
      ["Bought", undefined, ["added", "value", "shares"]],
      ["Sold", undefined, ["out", "value", "shares"]],
      ["Sold all", undefined, ["out"]],
      ["Other", "Got cash", ["out", "value"]],
      ["Other", "Got shares", ["value", "shares"]],
      ["Other", "Both", ["added", "out", "value", "shares"]],
    ] as const) {
      await say(what, rare);
      expect(asked(A)).toEqual(boxes);
    }
  });

  it("never keeps the old value of a fund something happened in: it waits for one", async () => {
    await draw();
    await answer(["Synthetic Equity"]);
    await say("Sold");
    await type(host, `#held-${A}-out`, "2˙000,00");
    expect(field(host, `#held-${A}-value`).placeholder).toBe("");
    expect(shown().querySelector(".manual-total")?.textContent).toContain("Synthetic Equity");
    await press(host, "Check before saving");
    expect(heading()).toBe("What is each fund worth now?");
    expect(invalid()).toEqual([`held-${A}-value`]);
    await vi.waitFor(() => {
      expect(document.activeElement?.id).toBe(`held-${A}-value`);
    });
  });

  it("calls nothing wrong that came after the step was refused", async () => {
    await draw();
    await answer(["Synthetic Equity"]);
    await press(host, "Check before saving");
    await say("Bought");
    expect(invalid()).toEqual([]);
  });

  it("warns about no value, however far from the last one", async () => {
    await draw();
    await answer(["Synthetic Equity"]);
    await say("Sold");
    await type(host, `#held-${A}-out`, "2˙000,00");
    for (const amount of ["1,00", "10˙000,00", "900˙000,00"]) {
      await type(host, `#held-${A}-value`, amount);
      expect(shown().querySelector(".notice, .field-error")).toBeNull();
      await check();
      expect(shown().querySelector(".notice")).toBeNull();
      await press(host, "No, go back");
    }
  });

  it("questions a count that goes against what was said, once it is typed, and stops nothing", async () => {
    await draw();
    await answer(["Synthetic Equity"]);
    await say("Bought");
    await type(host, `#held-${A}-added`, "500");
    await type(host, `#held-${A}-value`, "10˙500,00");
    await type(host, `#held-${A}-shares`, "2");
    expect(card(A).querySelector(".field-doubt")).toBeNull();
    field(host, `#held-${A}-shares`).dispatchEvent(new FocusEvent("blur"));
    field(host, `#held-${A}-shares`).dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    await expect
      .poll(() => card(A).querySelector(".field-doubt")?.textContent)
      .toBe("You bought, so this is usually more than 245,318. Check it.");
    await check();
    expect(shown().querySelector(".notice")?.textContent).toContain("Synthetic Equity");
    expect(offers(host)).toContain("Yes, save it");
  });

  it("marks each part for its own mistake: a wrong ISIN never marks the amount", async () => {
    await draw({ from: EMPTY_LEDGER });
    await press(host, "Continue");
    const id = field(host, "[id$='-name']").id.replace("-name", "");
    await type(host, `#${id}-name`, "Synthetic fund");
    await type(host, `#${id}-isin`, "IE0004445016");
    await type(host, `#${id}-paid`, "9,00");
    await type(host, `#${id}-value`, "10,00");
    await press(host, "Add shares");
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
    expect(row(B).textContent).toContain("At 0,00 the fund stays in your list");
    await press(host, "I sold all of it");
    await expect.poll(() => document.activeElement?.id).toBe(`held-${B}-out`);
    await type(host, `#held-${B}-out`, "6˙050,00");
    await check();
    expect(shown().textContent).toContain("Sold all for 6˙050,00€");
    await press(host, "No, go back");
    await press(host, "Back");
    const said = [...shown().querySelectorAll("fieldset [aria-pressed='true'], fieldset label:has(input:checked)")];
    expect(said.map((each) => each.textContent.trim())).toEqual(["Yes", "Synthetic Bond6˙000,00€"]);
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

  it("masks the last figures while amounts are hidden, the counts and the average among them", async () => {
    await draw({ hidden: true });
    await answer(["Synthetic Equity"]);
    await say("Bought");
    await type(host, `#held-${A}-added`, "500");
    await type(host, `#held-${A}-value`, "10˙500,00");
    await type(host, `#held-${A}-shares`, "257,5");
    expect(field(host, `#held-${B}-value`).placeholder).toBe("••••");
    expect(card(A).querySelector(".average-paid")?.textContent).toContain("••••");
    expect(card(A).textContent).not.toMatch(/245,318|10˙000,00|45,/u);
    await check();
    expect(shown().textContent).not.toMatch(/245,318|257,5/u);
  });
});

describe("check and save", () => {
  it("says the money apart from what the funds did, and saves nothing before the yes", async () => {
    await draw();
    await answer(["Synthetic Equity"]);
    await say("Sold");
    await type(host, `#held-${A}-out`, "2˙000,00");
    await type(host, `#held-${A}-value`, "8˙050,00");
    await check();
    const facts = [...shown().querySelectorAll(".facts > div")].map((fact) => fact.textContent);
    expect(facts[0]).toContain("16˙000,00€");
    expect(facts[1]).toMatch(/You received.*2˙000,00€/u);
    expect(facts[2]).toMatch(/Your funds gained.*50,00€/u);
    expect(shown().querySelector(".manual-now")?.textContent).toContain("14˙050,00€");
    expect(shown().textContent).toContain("Money you pay in or take out is not a gain or a loss.");
    expect(shown().textContent).toContain("Shares left empty, so no price per share for this date");
    expect(heard.sent).toEqual([]);
    await press(host, "Yes, save it");
    expect(heard.sent).toHaveLength(1);
  });

  it("says neither gain nor loss while amounts are hidden", async () => {
    await draw({ hidden: true });
    await answer([]);
    await type(host, `#held-${A}-value`, "9˙000,00");
    await check();
    expect(shown().textContent).toContain("Your funds gained or lost");
    expect(shown().textContent).not.toMatch(/Your funds lost|Lost /u);
  });

  it("keeps shares and cost when nothing moved, and says so before it is saved", async () => {
    await draw();
    await answer([]);
    await type(host, `#held-${A}-value`, "10˙020,50");
    await check();
    expect(shown().querySelector(".told-same")?.textContent).toContain("Shares: 1 of 2 funds.");
    await press(host, "Yes, save it");
    expect(saved(A)).toEqual({ units: "245.318", cost: "45.67" });
  });

  it("works out the average paid, saves it, and takes the bank's own once it is corrected", async () => {
    await draw();
    await answer(["Synthetic Equity"]);
    await say("Bought");
    await type(host, `#held-${A}-added`, "500");
    await type(host, `#held-${A}-value`, "10˙500,00");
    await type(host, `#held-${A}-shares`, "257,5");
    // (245,318 x 45,67 + 500) / 257,5
    await expect.poll(() => card(A).querySelector(".average-paid")?.textContent).toContain("45,4512€ a share");
    await check();
    expect(shown().textContent).toContain("Shares 245,318 → 257,5. Average paid 45,4512€ a share, worked out");
    await press(host, "Yes, save it");
    expect(saved(A)).toEqual({ units: "257.5", cost: "45.4512" });
    await expect.poll(() => shown().textContent).toContain("Synthetic refusal.");
    await press(host, "No, go back");
    await press(host, "Correct it");
    await expect.poll(() => document.activeElement?.id).toBe(`held-${A}-cost`);
    await type(host, `#held-${A}-cost`, "46,1");
    await check();
    await press(host, "Yes, save it");
    expect(saved(A)).toEqual({ units: "257.5", cost: "46.10" });
  });

  it("saves no count when money moved and it was left empty", async () => {
    await draw();
    await answer(["Synthetic Equity"]);
    await say("Bought");
    await type(host, `#held-${A}-added`, "500");
    await type(host, `#held-${A}-value`, "10˙500,00");
    await check();
    await press(host, "Yes, save it");
    expect(saved(A)).toEqual({ units: undefined, cost: undefined });
  });

  it("keeps everything typed when nothing was saved, and holds the way back while that is unknown", async () => {
    await draw();
    await answer([]);
    await type(host, `#held-${A}-value`, "10˙020,50");
    await check();
    await press(host, "Yes, save it");
    await expect.poll(() => shown().textContent).toContain("Synthetic refusal.");
    await press(host, "No, go back");
    expect(field(host, `#held-${A}-value`).value).toBe("10˙020,50");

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
    expect(heading()).toBe("Did you buy or sell since 31 Oct?");
    expect(host.querySelectorAll("input:checked, fieldset [aria-pressed='true']")).toHaveLength(0);
  });
});
