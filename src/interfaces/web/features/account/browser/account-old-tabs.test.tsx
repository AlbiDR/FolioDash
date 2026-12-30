// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionState, TidyOutcome } from "../../../../../applications/session/session-model";
import { WORKBOOK, oneMonth } from "../../../../../../tests/fixtures/saves/outcomes";
import { answerTo, press, settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { AccountView } from "../account-view";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});
const unused = () => Promise.reject(new Error("The test did not expect this action."));

function open(change: Partial<SessionState>) {
  const tidy = vi.fn<(options?: { readonly removeBankTabs?: boolean }) => Promise<TidyOutcome>>(() =>
    Promise.resolve({ status: "tidied", months: 0, withoutStatement: 0 }),
  );
  const draw = async (next: Partial<SessionState>): Promise<void> => {
    render(
      <AccountView
        state={{
          mode: "online",
          connection: "connected",
          ledger: oneMonth(),
          workbook: { id: WORKBOOK, url: "https://example.test/synthetic" },
          syncedAt: 1_700_000_000_000,
          sheet: "ok",
          trailingRows: 0,
          ...next,
        }}
        now={1_700_000_000_000}
        clientConfigured
        actions={{
          connect: unused,
          refresh: unused,
          reconnect: unused,
          restore: unused,
          verify: unused,
          tidy,
          forget: () => undefined,
          checkFolder: () => Promise.resolve(),
          placeInFolder: unused,
          checkPrices: () => Promise.resolve(),
          addPriceKey: unused,
          removePriceKey: unused,
          checkBackups: () => Promise.resolve(),
          chooseBackups: unused,
          backUp: unused,
          restoreBackup: unused,
          useSheet: unused,
          setClientId: () => false,
        }}
      />,
      host,
    );
    await settle();
  };
  const ready = draw(change).then(async () => {
    row().querySelector("summary")?.click();
    await settle();
  });
  return { tidy, draw, ready };
}
const row = (): HTMLElement => {
  const found = host.querySelector<HTMLElement>(".account-maintenance");
  if (found === null) throw new Error("There is no Organize row.");
  return found;
};
const question = (): HTMLElement | null => row().querySelector<HTMLElement>(".account-old-tabs");
/** The answer the track shows, or null while nobody has given one. */
const answer = (): string | null => question()?.querySelector('[aria-pressed="true"]')?.textContent ?? null;

describe("the old bank tabs on Your data", () => {
  it("are not mentioned for a sheet that has none", async () => {
    const { ready } = open({ bankTabs: 0 });
    await ready;
    expect(question()).toBeNull();
  });

  it("stay unless the person says yes, and a yes is for one press", async () => {
    const { ready, tidy } = open({ bankTabs: 12 });
    await ready;
    expect(row().textContent).toContain("They stay unless you choose Yes.");
    expect(answer()).toBeNull();
    await press(row(), "Organize your data");
    expect(tidy).toHaveBeenLastCalledWith({ removeBankTabs: false });
    await answerTo(row(), "Remove the 12 old bank tabs too?", "No");
    expect(row().textContent).toContain("They stay in your sheet.");
    await press(row(), "Organize your data");
    expect(tidy).toHaveBeenLastCalledWith({ removeBankTabs: false });
    await answerTo(row(), "Remove the 12 old bank tabs too?", "Yes");
    expect(row().textContent).toContain("They go only once a backup is made.");
    await press(row(), "Organize your data");
    expect(tidy).toHaveBeenLastCalledWith({ removeBankTabs: true });
    expect(answer()).toBeNull();
    await press(row(), "Organize your data");
    expect(tidy).toHaveBeenLastCalledWith({ removeBankTabs: false });
  });

  it("need a new answer when their number changes", async () => {
    const { ready, draw } = open({ bankTabs: 12 });
    await ready;
    await answerTo(row(), "Remove the 12 old bank tabs too?", "Yes");
    expect(answer()).toBe("Yes");
    await draw({ bankTabs: 13 });
    expect(answer()).toBeNull();
  });
});
