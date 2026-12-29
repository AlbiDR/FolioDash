import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import type { RemoteSave } from "../../../../../applications/import/import-model";
import { overviewFromLedger } from "../../../app/session/overview-from-ledger";
import { demoLedger } from "../../../app/demo/demo-portfolio";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { FundView } from "../fund-view";
import { MonthsView } from "../months/months-view";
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
const picks = (): HTMLButtonElement[] => [...host.querySelectorAll<HTMLButtonElement>(".history-pick")];
/** Asks to fix a mistake and waits for the rows to be pickable. */
async function startFixing(): Promise<void> {
  find(".history-fix").click();
  await vi.waitFor(() => {
    expect(picks().length).toBeGreaterThan(0);
  });
}

it("lets rows be picked only after asking to fix a mistake, the very first one too", async () => {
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
  // Still fixing: asking again would press "Cancel".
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
  button("Put in")?.click();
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
      <MonthsView
        model={overviewOf(ledger)}
        corrections={{ ledger, save, workbookId: "book", takenBack: null, overviewOf, onLock: () => undefined }}
      />
    </PrivacyProvider>,
    host,
  );
  find(".statement-fix-open").click();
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
