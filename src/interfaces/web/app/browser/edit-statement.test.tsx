// First, as in the app: it changes how the page is rendered.
import "preact/compat";
import { render } from "preact";
import { useState } from "preact/hooks";
import { afterEach, expect, it, vi } from "vitest";
import { command, date, euros, fundStatement, syntheticIsin } from "../../../../../tests/fixtures/ledger-builders";
import type { RemoteSave, StatementChange } from "../../../../applications/import/import-model";
import type { TakenBackStatement } from "../../../../applications/session/session-model";
import { EMPTY_LEDGER, type LedgerState } from "../../../../core/portfolio/ledger";
import { type FundCommand, applyImport } from "../../../../core/statements/import-plan";
import { amendStatements } from "../../../../core/statements/statement-change";
import { type IsoDate, formatDateLong } from "../../../../core/values/iso-date";
import { FundView } from "../../features/overview/fund-view";
import { MonthsView } from "../../features/overview/months/months-view";
import { SavedStatements } from "../../features/import/saved/saved-statements";
import { amountText } from "../../presentation/privacy/privacy-choice";
import { PrivacyProvider } from "../../presentation/privacy/privacy";
import { overviewFromLedger } from "../session/overview-from-ledger";
// In the app's order (app/main.tsx): motion reads its times and curves from the tokens.
import "../../shared/tokens.css";
import "../styles/shell.css";
import "../styles/dialogs.css";
import "../../features/overview/styles/statement-history.css";
import "../../presentation/statement-fix/statement-fix.css";

// The panel that edits a saved statement, from each of the three places it opens: what had been put in by the first
// statement, and taking a fund off one statement.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const [A, B, C, SOLD, LAST] = ["FUNDA", "FUNDB", "FUNDC", "FUNDS", "FUNDL"].map(syntheticIsin) as [
  string,
  string,
  string,
  string,
  string,
];
const JANUARY = date("2026-01-31");
const FEBRUARY = date("2026-02-28");
const MARCH = date("2026-03-31");

function historyOf(
  ...months: readonly (readonly [IsoDate, readonly (readonly [string, number])[], readonly FundCommand[]])[]
): LedgerState {
  return months.reduce<LedgerState>((state, [on, listed, commands]) => {
    const applied = applyImport(state, fundStatement(listed), on, commands, `r-${on}`, "valuation-date");
    if (!applied.ok) throw new Error(applied.issues[0]?.message);
    return applied.state;
  }, EMPTY_LEDGER);
}
const start = (isin: string, paid: number) => command(isin, "Start", { openingNetInvested: euros(paid) });
const add = (isin: string, paid: number) => command(isin, "Add", { moneyIn: euros(paid) });

const january = [
  JANUARY,
  [
    [A, 1100],
    [B, 500],
  ],
  [start(A, 1000), start(B, 400)],
] as const;
/** A and B start the history, C and SOLD join in February, SOLD is sold in March and LAST is only in March. */
const HISTORY = historyOf(
  january,
  [
    FEBRUARY,
    [
      [A, 1150],
      [B, 520],
      [C, 300],
      [SOLD, 80],
    ],
    [command(A, "Keep"), command(B, "Keep"), add(C, 290), add(SOLD, 75)],
  ],
  [
    MARCH,
    [
      [A, 1200],
      [B, 530],
      [C, 310],
      [LAST, 60],
    ],
    [
      command(A, "Keep"),
      command(B, "Keep"),
      command(C, "Keep"),
      command(SOLD, "Close", { moneyOut: euros(90) }),
      add(LAST, 55),
    ],
  ],
);

const PLACES = ["fund", "months", "saved"] as const;
type Place = (typeof PLACES)[number];

/** One of the three places over a pretend spreadsheet that corrects and puts back as the real one does. */
function show(place: Place, isin: string, { start: from = HISTORY, hidden = false } = {}) {
  const sent: StatementChange[] = [];
  const now = { ledger: from };
  const overviewOf = (ledger: LedgerState) => overviewFromLedger(ledger, "recorded", undefined);
  function Pretend() {
    const [{ ledger, takenBack }, setState] = useState<{
      readonly ledger: LedgerState;
      readonly takenBack: TakenBackStatement | null;
    }>({ ledger: from, takenBack: null });
    now.ledger = ledger;
    const save = {
      newCommandId: () => "one",
      check: vi.fn(),
      revise: (change: StatementChange) => {
        sent.push(change);
        if (change.kind !== "amend") {
          setState({ ledger: from, takenBack: null });
          return Promise.resolve({ status: "recorded", ledger: from });
        }
        const result = amendStatements(ledger, change.of, change.funds, "next", change.date, change.changes);
        if (!result.ok) throw new Error(result.message);
        setState({ ledger: result.state, takenBack: { date: change.of, replaced: true } });
        return Promise.resolve({ status: "recorded", ledger: result.state });
      },
    } as unknown as RemoteSave;
    const shared = { save, workbookId: "book", takenBack, overviewOf };
    const corrections = { ...shared, ledger, onLock: () => undefined, onNewFile: () => undefined };
    if (place === "saved")
      return (
        <SavedStatements
          ledger={ledger}
          actions={{ ...shared, disabled: false, onReplace: () => undefined, onRecord: () => undefined }}
        />
      );
    return place === "months" ? (
      <MonthsView model={overviewOf(ledger)} corrections={corrections} />
    ) : (
      <FundView
        model={overviewOf(ledger)}
        isin={isin}
        range="All"
        onRangeChange={() => undefined}
        corrections={corrections}
      />
    );
  }
  render(
    <PrivacyProvider hidden={hidden}>
      <Pretend />
    </PrivacyProvider>,
    host,
  );
  return { sent, now };
}

function find(selector: string): HTMLElement {
  const found = host.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`nothing matches ${selector}`);
  return found;
}
function button(words: string): HTMLButtonElement | undefined {
  return [...host.querySelectorAll("button")].find(
    (each) => each.textContent.trim() === words && each.closest("[inert]") === null,
  );
}
async function press(words: string): Promise<void> {
  await vi.waitFor(() => {
    expect(button(words)).toBeDefined();
  });
  button(words)?.click();
}
async function choose(selector: string, value: string): Promise<void> {
  const select = find(selector) as HTMLSelectElement;
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
  await vi.waitFor(() => {
    expect((find(selector) as HTMLSelectElement).value).toBe(value);
  });
}
async function typeIn(id: string, words: string): Promise<void> {
  await vi.waitFor(() => {
    find(`#${id}`);
  });
  const field = find(`#${id}`) as HTMLInputElement;
  field.value = words;
  field.dispatchEvent(new Event("input", { bubbles: true }));
}
const said = (): string => find("#fix-statement").textContent;
/** Opens the statement of `on` in the panel, on the figures of `isin`. */
async function open(place: Place, on: IsoDate, isin: string): Promise<void> {
  if (place === "months") await choose(".statement-field select", on);
  await press("Edit");
  if (place !== "months") {
    const row = `button[aria-label="Edit ${formatDateLong(on)}"]`;
    await vi.waitFor(() => {
      find(row);
    });
    find(row).click();
  }
  await vi.waitFor(() => {
    expect((find("#fix-statement") as HTMLDialogElement).open).toBe(true);
    expect(said()).toContain(`Edit ${formatDateLong(on)}`);
  });
  if (place !== "fund") await choose("#fix-fund", isin);
}
async function save(): Promise<void> {
  const submit = find('.statement-fix button[type="submit"]') as HTMLButtonElement;
  await vi.waitFor(() => {
    expect(submit.disabled).toBe(false);
  });
  submit.click();
  await vi.waitFor(() => {
    expect(host.querySelector(".fix-saved")?.textContent).toContain("Saved");
  });
}
const nameOf = (isin: string) => HISTORY.funds.find((fund) => fund.isin === isin)?.name ?? "";
/** Focus is on the way back, and a screen reader hears `words` with it. */
async function expectHeard(words: string): Promise<void> {
  await vi.waitFor(() => {
    expect(document.activeElement?.textContent.trim()).toBe("Keep it");
  });
  const way = document.activeElement;
  expect(document.getElementById(way?.getAttribute("aria-describedby") ?? "")?.textContent).toContain(words);
}
const lineOf = (ledger: LedgerState, on: IsoDate, isin: string) =>
  ledger.snapshots.find((snapshot) => snapshot.date === on)?.holdings[isin];

it.each(PLACES)("corrects what had been put in by the first statement, from %s", async (place) => {
  const { sent, now } = show(place, A);
  await open(place, JANUARY, A);
  expect(said()).not.toContain("Did you put money in or take it out?");
  expect((find("#fix-opening") as HTMLInputElement).value).toBe("1˙000,00");
  await typeIn("fix-opening", "900");
  // The app's own figures at the latest statement: 1200 worth, 900 put in.
  await vi.waitFor(() => {
    expect(find(".statement-fix-outcome").textContent).toContain(amountText(euros(900), false));
    expect(find(".statement-fix-outcome").textContent).toContain(`was ${amountText(euros(1000), false)}`);
  });
  await save();
  expect(sent).toMatchObject([
    { kind: "amend", of: JANUARY, funds: [{ isin: A, moneyIn: 0, moneyOut: 0, openingNetInvested: 90_000 }] },
  ]);
  expect(lineOf(now.ledger, MARCH, A)?.netInvested).toBe(90_000);
  await press("Put it back");
  await vi.waitFor(() => {
    expect(now.ledger).toBe(HISTORY);
  });
});

it.each(PLACES)("takes a fund off the older statement that lists it first, from %s", async (place) => {
  const { sent, now } = show(place, C);
  await open(place, FEBRUARY, C);
  await press("This fund should not be here");
  await vi.waitFor(() => {
    expect(said()).toContain("Taken off this statement only");
  });
  expect(said()).toContain(
    `The fund starts on 31 March 2026 instead, and the ${amountText(euros(290), false)} you put in moves there.`,
  );
  expect(said()).not.toContain("history");
  // The line about other changes gives way to what this one does, and the button in focus reads it out.
  await vi.waitFor(() => {
    expect(said()).not.toContain("To add or sell a fund");
  });
  await expectHeard("Taken off this statement only");
  expect(find(".statement-fix-outcome").textContent).not.toContain("Not listed");
  await save();
  expect(sent).toMatchObject([{ kind: "amend", of: FEBRUARY, funds: [], changes: [{ kind: "remove", isin: C }] }]);
  expect(lineOf(now.ledger, FEBRUARY, C)).toBeUndefined();
  expect(lineOf(now.ledger, MARCH, C)).toMatchObject({ action: "Add", moneyIn: 29_000, netInvested: 29_000 });
  const name = place === "fund" ? "This fund" : nameOf(C);
  expect(find(".fix-saved").textContent).toContain(`${name} is taken off the statement of 28 February 2026.`);
  expect(find(".fix-saved").textContent).not.toContain("No other statement");
  await press("Put it back");
  await vi.waitFor(() => {
    expect(now.ledger).toBe(HISTORY);
  });
});

it.each(PLACES)("says that nothing is left of a fund no other statement lists, from %s", async (place) => {
  const { now } = show(place, LAST);
  await open(place, MARCH, LAST);
  await press("This fund should not be here");
  await vi.waitFor(() => {
    expect(said()).toContain("It leaves your history");
  });
  expect(said()).toContain(`The ${amountText(euros(55), false)} you put in goes too.`);
  expect(said()).not.toContain("this statement only");
  await expectHeard("It leaves your history");
  expect(find(".statement-fix-outcome").textContent).toContain("Not listed");
  await save();
  expect(now.ledger.funds.map((fund) => fund.isin)).not.toContain(LAST);
  expect(find(".fix-saved").textContent).toContain(
    `${place === "fund" ? "This fund" : nameOf(LAST)} is taken off the statement of 31 March 2026. ` +
      "No other statement listed it.",
  );
  // Its page is gone with it, and still says what happened and offers the way back.
  if (place === "fund") {
    expect(host.textContent).toContain("Fund not found");
    await vi.waitFor(() => {
      expect(document.activeElement?.textContent.trim()).toBe("Put it back");
    });
  }
  await press("Put it back");
  await vi.waitFor(() => {
    expect(now.ledger).toBe(HISTORY);
  });
});

it("moves the opening amount too when a fund is taken off the first statement", async () => {
  const { now } = show("saved", B);
  await open("saved", JANUARY, B);
  await press("This fund should not be here");
  await vi.waitFor(() => {
    expect(said()).toContain(
      `28 February 2026 instead, and the ${amountText(euros(400), false)} you had put in by then counts as put in on that date.`,
    );
  });
  // The other fund would then be the only one there, so it cannot go as well.
  await choose("#fix-fund", A);
  await vi.waitFor(() => {
    find("#fix-opening");
  });
  expect(button("This fund should not be here")).toBeUndefined();
  await save();
  expect(lineOf(now.ledger, FEBRUARY, B)).toMatchObject({ action: "Add", moneyIn: 40_000, netInvested: 40_000 });
});

it("swaps the only fund held for one bought again in one save", async () => {
  const sold = historyOf(
    [JANUARY, january[1], january[2]],
    [FEBRUARY, [[B, 510]], [command(A, "Close", { moneyOut: euros(1200) }), command(B, "Keep")]],
    [MARCH, [[C, 300]], [command(A, "Closed"), command(B, "Close", { moneyOut: euros(520) }), add(C, 290)]],
  );
  const { now } = show("saved", C, { start: sold });
  await open("saved", MARCH, A);
  await press("I bought it again");
  await typeIn("fix-value", "700");
  await typeIn("fix-added", "690");
  await choose("#fix-fund", C);
  await press("This fund should not be here");
  await save();
  expect(lineOf(now.ledger, MARCH, A)).toMatchObject({ action: "Reopen", moneyIn: 69_000 });
  expect(lineOf(now.ledger, MARCH, C)).toBeUndefined();
});

it("offers nothing in the middle of a fund's life, and says why a fund sold next has to stay", async () => {
  show("saved", A);
  await open("saved", FEBRUARY, A);
  expect(button("This fund should not be here")).toBeUndefined();
  expect(said()).not.toContain("taken off");
  await choose("#fix-fund", SOLD);
  await vi.waitFor(() => {
    expect(said()).toContain("was sold on your next statement, 31 March 2026, so it has to stay on this one.");
  });
  expect(button("This fund should not be here")).toBeUndefined();
});

it("keeps the figures typed for a fund that was to be taken off", async () => {
  const { sent } = show("fund", C);
  await open("fund", FEBRUARY, C);
  await typeIn("fix-value", "305");
  await press("This fund should not be here");
  await press("Keep it");
  await vi.waitFor(() => {
    expect((find("#fix-value") as HTMLInputElement).value).toBe("305");
  });
  await save();
  expect(sent).toMatchObject([{ funds: [{ isin: C, value: 30_500 }] }]);
  expect(sent[0]).not.toHaveProperty("changes");
});

it("adds a fund to the only statement and corrects another's opening amount in one save", async () => {
  const { sent, now } = show("months", A, { start: historyOf(january) });
  await open("months", JANUARY, A);
  await typeIn("fix-opening", "950");
  await choose("#fix-fund", "new");
  await typeIn("fix-new-name", "Missed Fund");
  expect(said()).toContain("Put in by then");
  await typeIn("fix-new-paid", "200");
  await typeIn("fix-new-value", "210");
  await save();
  expect(sent).toMatchObject([
    { funds: [{ isin: A, openingNetInvested: 95_000 }], changes: [{ kind: "add", moneyIn: 20_000 }] },
  ]);
  const holdings = Object.values(now.ledger.snapshots[0]?.holdings ?? {});
  expect(holdings.map((holding) => holding.netInvested)).toEqual(expect.arrayContaining([95_000, 40_000, 20_000]));
});

it("keeps the money that moves hidden while amounts are hidden", async () => {
  show("fund", C, { hidden: true });
  await open("fund", FEBRUARY, C);
  await press("This fund should not be here");
  await vi.waitFor(() => {
    expect(said()).toContain("Taken off this statement only");
  });
  expect(said()).toContain(`the ${amountText(euros(290), true)} you put in moves there`);
  expect(said()).not.toContain("290");
});

it("does not scroll on the first statement or while a fund is taken off, on a phone or a wide window", async () => {
  const { page } = await import("vitest/browser");
  const fits = (): void => {
    const body = find("#fix-statement .detail-dialog-body");
    expect(body.scrollHeight).toBeLessThanOrEqual(body.clientHeight + 1);
  };
  for (const [width, height] of [
    [332, 775],
    [1280, 800],
  ] as const) {
    await page.viewport(width, height);
    render(null, host);
    show("saved", A);
    await open("saved", JANUARY, A);
    await vi.waitFor(fits);
    await typeIn("fix-opening", "900");
    await vi.waitFor(() => {
      expect(find(".statement-fix-outcome").textContent).toContain("was");
      fits();
    });
    await press("This fund should not be here");
    await vi.waitFor(() => {
      expect(said()).toContain("counts as put in on that date");
      fits();
    });
  }
});
