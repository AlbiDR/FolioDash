import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import type { RemoteSave } from "../../../../../applications/import/import-model";
import { overviewFromLedger } from "../../../app/session/overview-from-ledger";
import { demoLedger } from "../../../app/demo/demo-portfolio";
import { amendStatements } from "../../../../../core/statements/statement-change";
import type { IsoDate } from "../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../core/values/money";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { FundView } from "../fund-view";
import { AddressedReport } from "../../../../../../tests/fixtures/saves/report-page";
// In the app's order (app/main.tsx): motion reads its times and curves from the tokens.
import "../../../shared/tokens.css";
import "../../../app/styles/shell.css";
import "../../../app/styles/dialogs.css";
import "../styles/statement-history.css";
import "../../../presentation/statement-fix/statement-fix.css";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const ledger = demoLedger("typical");
const isin = ledger.funds[0]?.isin ?? "";

function show() {
  const revise = vi.fn<NonNullable<RemoteSave["revise"]>>(() =>
    Promise.resolve({ status: "unknown", message: "Lost." }),
  );
  const save = { newCommandId: () => "one", revise, check: vi.fn() } as unknown as RemoteSave;
  const locks: boolean[] = [];
  render(
    <PrivacyProvider hidden={false}>
      <FundView
        model={overviewFromLedger(ledger, "recorded", undefined)}
        isin={isin}
        range="All"
        onRangeChange={() => undefined}
        corrections={{
          ledger,
          save,
          workbookId: "book",
          takenBack: null,
          overviewOf: (next) => overviewFromLedger(next, "recorded", undefined),
          onLock: (locked) => locks.push(locked),
          onNewFile: () => undefined,
        }}
      />
    </PrivacyProvider>,
    host,
  );
  return { revise, locks };
}

/** The element a step needs, or a failure that names what is missing. */
function find(selector: string): HTMLElement {
  const found = host.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`nothing matches ${selector}`);
  return found;
}
function button(words: string): HTMLButtonElement | undefined {
  return [...host.querySelectorAll("button")].find((each) => each.textContent.trim() === words);
}
const picks = (): HTMLButtonElement[] => [...host.querySelectorAll<HTMLButtonElement>(".fix-pick")];
/** Presses Edit and waits for the rows to be pickable. */
async function startFixing(): Promise<void> {
  find(".fix-start").click();
  await vi.waitFor(() => {
    expect(picks().length).toBeGreaterThan(0);
  });
}

it("lets rows be picked only after Edit is pressed, the very first one too", async () => {
  show();
  expect(picks()).toHaveLength(0);
  await startFixing();
  const first = ledger.snapshots[0]?.date ?? "";
  const year = first.slice(0, 4);
  const years = find(".history-year select") as HTMLSelectElement;
  years.value = year;
  years.dispatchEvent(new Event("change", { bubbles: true }));
  await vi.waitFor(() => {
    expect(find(".history-foot button").textContent).toContain(year);
  });
  button(`Show all of ${year}`)?.click();
  // Still picking: pressing again would press "Cancel".
  await vi.waitFor(() => {
    expect(find(`.history-list time[datetime="${first}"]`).closest("tr")?.querySelector("button")).not.toBeNull();
  });
});

it("sends one correction, and while its outcome is unknown offers only the check", async () => {
  const { revise, locks } = show();
  await startFixing();
  picks()[0]?.click();
  const save = (): HTMLButtonElement => find('.statement-fix button[type="submit"]') as HTMLButtonElement;
  await vi.waitFor(() => {
    expect(save().disabled).toBe(true);
  });
  button("Bought")?.click();
  await vi.waitFor(() => {
    find("#fix-added");
  });
  const amount = find("#fix-added") as HTMLInputElement;
  amount.value = "123,45";
  amount.dispatchEvent(new Event("input", { bubbles: true }));
  await vi.waitFor(() => {
    expect(save().disabled).toBe(false);
  });
  save().click();
  await vi.waitFor(() => {
    expect(host.textContent).toContain("Check");
  });
  expect(revise).toHaveBeenCalledTimes(1);
  expect(revise.mock.calls[0]?.[0]).toMatchObject({ kind: "amend", funds: [{ isin, moneyIn: 12_345, moneyOut: 0 }] });
  expect(save().disabled).toBe(true);
  expect(locks.at(-1)).toBe(true);
});

it("sends a corrected value on its own, with the money as it was", async () => {
  const { revise } = show();
  await startFixing();
  picks()[0]?.click();
  await vi.waitFor(() => {
    find("#fix-value");
  });
  const value = find("#fix-value") as HTMLInputElement;
  value.value = "1234,56";
  value.dispatchEvent(new Event("input", { bubbles: true }));
  const save = (): HTMLButtonElement => find('.statement-fix button[type="submit"]') as HTMLButtonElement;
  await vi.waitFor(() => {
    expect(save().disabled).toBe(false);
  });
  save().click();
  await vi.waitFor(() => {
    expect(revise).toHaveBeenCalledTimes(1);
  });
  expect(revise.mock.calls[0]?.[0]).toMatchObject({ kind: "amend", funds: [{ value: 123_456 }] });
});

it("keeps what was typed for each fund, and saves all that changed as one", async () => {
  const revise = vi.fn<NonNullable<RemoteSave["revise"]>>(() =>
    Promise.resolve({ status: "unknown", message: "Lost." }),
  );
  const save = { newCommandId: () => "one", revise, check: vi.fn() } as unknown as RemoteSave;
  const overviewOf = (next: typeof ledger) => overviewFromLedger(next, "recorded", undefined);
  render(
    <PrivacyProvider hidden={false}>
      <AddressedReport
        model={overviewOf(ledger)}
        corrections={{
          ledger,
          save,
          workbookId: "book",
          takenBack: null,
          overviewOf,
          onLock: () => undefined,
          onNewFile: () => undefined,
        }}
      />
    </PrivacyProvider>,
    host,
  );
  await startFixing();
  picks()[0]?.click();
  await vi.waitFor(() => {
    find("#fix-value");
  });
  const funds = (): HTMLSelectElement => find(".statement-fix select") as HTMLSelectElement;
  const choose = async (at: number): Promise<void> => {
    funds().value = funds().options[at]?.value ?? "";
    funds().dispatchEvent(new Event("change", { bubbles: true }));
    await vi.waitFor(() => {
      expect(funds().selectedIndex).toBe(at);
    });
  };
  const type = (words: string): void => {
    const field = find("#fix-value") as HTMLInputElement;
    field.value = words;
    field.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const open = [...funds().options].flatMap((option, at) => {
    const holding = ledger.snapshots.at(-1)?.holdings[option.value];
    return holding?.status === "active" ? [at] : [];
  });
  const [first = 0, second = 0] = open;
  await choose(first);
  type("111");
  await choose(second);
  type("222");
  await choose(first);
  expect((find("#fix-value") as HTMLInputElement).value).toBe("111");
  expect(funds().options[second]?.textContent).toContain("changed");
  find('.statement-fix button[type="submit"]').click();
  await vi.waitFor(() => {
    expect(revise).toHaveBeenCalledTimes(1);
  });
  expect(revise.mock.calls[0]?.[0]).toMatchObject({ kind: "amend", funds: [{ value: 11_100 }, { value: 22_200 }] });
});

/** A report with a history of its own, its panel open on the newest statement. */
async function openNewest(history: typeof ledger = ledger) {
  const revise = vi.fn<NonNullable<RemoteSave["revise"]>>(() =>
    Promise.resolve({ status: "unknown", message: "Lost." }),
  );
  const save = { newCommandId: () => "one", revise, check: vi.fn() } as unknown as RemoteSave;
  const overviewOf = (next: typeof ledger) => overviewFromLedger(next, "recorded", undefined);
  render(
    <PrivacyProvider hidden={false}>
      <AddressedReport
        model={overviewOf(history)}
        corrections={{
          ledger: history,
          save,
          workbookId: "book",
          takenBack: null,
          overviewOf,
          onLock: () => undefined,
          onNewFile: () => undefined,
        }}
      />
    </PrivacyProvider>,
    host,
  );
  await startFixing();
  picks()[0]?.click();
  await vi.waitFor(() => {
    find("#fix-fund");
  });
  return revise;
}

const picker = (): HTMLSelectElement => find("#fix-fund") as HTMLSelectElement;
async function choose(value: string): Promise<void> {
  picker().value = value;
  picker().dispatchEvent(new Event("change", { bubbles: true }));
  await vi.waitFor(() => {
    expect(picker().value).toBe(value);
  });
}
async function press(words: string): Promise<void> {
  await vi.waitFor(() => {
    expect(button(words)).toBeDefined();
  });
  button(words)?.click();
}
async function typeIn(id: string, words: string): Promise<void> {
  await vi.waitFor(() => {
    find(`#${id}`);
  });
  const field = find(`#${id}`) as HTMLInputElement;
  field.value = words;
  field.dispatchEvent(new Event("input", { bubbles: true }));
}
async function saved(revise: ReturnType<typeof vi.fn<NonNullable<RemoteSave["revise"]>>>) {
  const save = find('.statement-fix button[type="submit"]') as HTMLButtonElement;
  await vi.waitFor(() => {
    expect(save.disabled).toBe(false);
  });
  save.click();
  await vi.waitFor(() => {
    expect(revise).toHaveBeenCalledTimes(1);
  });
  return revise.mock.calls[0]?.[0];
}

const newest = ledger.snapshots.at(-1);
const held = Object.entries(newest?.holdings ?? {}).find(([, holding]) => holding.action === "Keep")?.[0] ?? "";
const sold = Object.entries(newest?.holdings ?? {}).find(([, holding]) => holding.action === "Closed")?.[0] ?? "";

/** Money taken out of the held fund on the newest statement, with the rest of it still held. */
function partSale() {
  const holding = newest?.holdings[held];
  if (holding === undefined) throw new Error("the demo history holds no fund");
  return {
    isin: held,
    value: holding.value,
    moneyIn: holding.moneyIn,
    moneyOut: 10_000 as EuroCents,
    comment: holding.comment,
  };
}

/** The demo history with one more fund bought on its newest statement, or one recorded as sold there. */
function changed(change: Parameters<typeof amendStatements>[5]) {
  if (newest === undefined) throw new Error("the demo history is empty");
  const result = amendStatements(ledger, newest.date, [], "next", newest.date, change);
  if (!result.ok) throw new Error(result.message);
  return result.state;
}

it("adds a missing fund, only once everything it asks for is there", async () => {
  const revise = await openNewest();
  await choose("new");
  await typeIn("fix-new-name", "Missed Fund");
  await vi.waitFor(() => {
    expect(picker().selectedOptions[0]?.textContent).toContain("Missed Fund · unfinished");
  });
  expect((find('.statement-fix button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
  await typeIn("fix-new-paid", "1000");
  await typeIn("fix-new-value", "1100");
  expect(await saved(revise)).toMatchObject({
    funds: [],
    changes: [{ kind: "add", name: "Missed Fund", isin: "", moneyIn: 100_000, value: 110_000 }],
  });
});

it("sells all of a fund with what was got back", async () => {
  const revise = await openNewest();
  await choose(held);
  await press("Sold all");
  await typeIn("fix-received", "500");
  await vi.waitFor(() => {
    expect(host.textContent).toContain("Total invested");
  });
  expect(picker().selectedOptions[0]?.textContent).toContain("sold");
  expect(await saved(revise)).toMatchObject({ changes: [{ kind: "sold", isin: held, moneyOut: 50_000 }] });
});

it("buys a sold fund back", async () => {
  const revise = await openNewest();
  await choose(sold);
  await press("I bought it again");
  await typeIn("fix-value", "200");
  await typeIn("fix-added", "150");
  expect(await saved(revise)).toMatchObject({
    changes: [{ kind: "rebought", isin: sold, value: 20_000, moneyIn: 15_000 }],
  });
});

it("undoes a sale recorded on the newest statement", async () => {
  const revise = await openNewest(changed([{ kind: "sold", isin: held, moneyOut: 50_000 as EuroCents }]));
  await choose(held);
  await press("I did not sell it");
  await typeIn("fix-value", "300");
  expect(await saved(revise)).toMatchObject({ funds: [], changes: [{ kind: "kept", isin: held, value: 30_000 }] });
});

it("takes off a fund first bought on the newest statement", async () => {
  const history = changed([
    { kind: "add", isin: "", name: "Missed Fund", moneyIn: 100 as EuroCents, value: 100 as EuroCents },
  ]);
  const added = history.funds.at(-1)?.isin ?? "";
  const revise = await openNewest(history);
  await choose(added);
  await press("This fund should not be here");
  await vi.waitFor(() => {
    expect(host.textContent).toContain("Not listed");
  });
  expect(await saved(revise)).toMatchObject({ funds: [], changes: [{ kind: "remove", isin: added }] });
});

it("gives back what was typed when a sale is taken back", async () => {
  await openNewest();
  await choose(held);
  await typeIn("fix-value", "123");
  await press("Bought");
  await typeIn("fix-added", "45");
  await press("Sold all");
  // Money put in on this statement stays in sight and stays part of the sale.
  await vi.waitFor(() => {
    expect((find("#fix-added") as HTMLInputElement).value).toBe("45");
  });
  await typeIn("fix-received", "500");
  await press("Bought");
  await vi.waitFor(() => {
    expect((find("#fix-value") as HTMLInputElement).value).toBe("123");
  });
  expect((find("#fix-value") as HTMLInputElement).value).toBe("123");
  expect((find("#fix-added") as HTMLInputElement).value).toBe("45");
});

it("keeps focus on the answers, so the arrow keys can pass over selling all of it", async () => {
  await openNewest();
  await choose(held);
  const answer = (word: string): HTMLButtonElement => {
    const found = button(word);
    if (found === undefined) throw new Error(`no answer "${word}"`);
    return found;
  };
  answer("No").focus();
  for (const word of ["Bought", "Sold", "Both", "Sold all", "No"]) {
    await userEvent.keyboard("{ArrowRight}");
    await vi.waitFor(() => {
      expect(answer(word).getAttribute("aria-pressed")).toBe("true");
      expect(document.activeElement).toBe(answer(word));
    });
  }
  expect((find('.statement-fix button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
});

it("asks a fund that was sold before only what it paid later", async () => {
  await openNewest();
  await choose(sold);
  await vi.waitFor(() => {
    expect(host.textContent).toContain("Did this fund pay you anything after you sold it?");
  });
  expect(host.textContent).not.toContain("Did you buy or sell this fund?");
  await press("Yes");
  await typeIn("fix-received", "12");
  await vi.waitFor(() => {
    expect(host.textContent).toContain("What was this money?");
  });
});

it("sends money put in on the statement along with a sale", async () => {
  const revise = await openNewest();
  await choose(held);
  await press("Bought");
  await typeIn("fix-added", "45");
  await press("Sold all");
  await typeIn("fix-received", "500");
  expect(await saved(revise)).toMatchObject({
    funds: [{ isin: held, value: 0, moneyIn: 4500, moneyOut: 50_000 }],
    changes: [{ kind: "sold", isin: held, moneyOut: 50_000 }],
  });
});

it("says what was already taken out when the rest is sold, and compares like with like", async () => {
  const date = newest?.date ?? "";
  const history = amendStatements(ledger, date as IsoDate, [partSale()], "next");
  if (!history.ok) throw new Error(history.message);
  await openNewest(history.state);
  await choose(held);
  await press("Sold all");
  await vi.waitFor(() => {
    expect(host.textContent).toContain("You already recorded");
  });
  await typeIn("fix-received", "500");
  await vi.waitFor(() => {
    expect(host.textContent).toContain("Total invested");
  });
  // Total invested does not move with a sale, so nothing may say it was something else before.
  expect(find(".statement-fix-outcome .stratum:last-child").textContent).not.toContain("was");
});

it("shows why a change is refused where the figures were", async () => {
  await openNewest();
  await choose("new");
  await typeIn("fix-new-name", ledger.funds[0]?.name ?? "");
  await typeIn("fix-new-paid", "1");
  await typeIn("fix-new-value", "1");
  await vi.waitFor(() => {
    expect(host.textContent).toContain("This change does not fit your history");
    expect(
      host.querySelector(".statement-fix-result [data-present='true'], .statement-fix-result[data-present='true']"),
    ).toBeNull();
  });
});

it("still says a code is wrong after another fund was looked at", async () => {
  await openNewest();
  await choose("new");
  await typeIn("fix-new-isin", "XS12");
  find("#fix-new-isin").dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  await vi.waitFor(() => {
    expect(host.textContent).toContain("Not a valid ISIN");
  });
  await choose(held);
  await choose("new");
  await vi.waitFor(() => {
    expect(host.textContent).toContain("Not a valid ISIN");
  });
});

it("offers adding and selling on the newest statement only", async () => {
  show();
  await startFixing();
  picks()[1]?.click();
  await vi.waitFor(() => {
    expect(host.textContent).toContain("To add or sell a fund, edit your newest statement.");
  });
  expect(button("Sold all")).toBeUndefined();
});
