// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionState, TidyOutcome } from "../../../../../applications/session/session-model";
import { WORKBOOK, oneMonth } from "../../../../../../tests/fixtures/saves/outcomes";
import { press, settle } from "../../../../../../tests/fixtures/saves/screen";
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
          checkBackups: () => Promise.resolve(),
          chooseBackups: unused,
          backUp: unused,
          restoreBackup: unused,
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
const tick = (): HTMLInputElement | null => row().querySelector<HTMLInputElement>('input[type="checkbox"]');

describe("the old bank tabs on Your data", () => {
  it("are not mentioned for a sheet that has none", async () => {
    const { ready } = open({ bankTabs: 0 });
    await ready;
    expect(tick()).toBeNull();
  });

  it("stay unless the person ticks, and the tick is for one press", async () => {
    const { ready, tidy } = open({ bankTabs: 12 });
    await ready;
    expect(row().textContent).toContain("Also remove the 12 old bank tabs");
    expect(tick()?.checked).toBe(false);
    await press(row(), "Organize your data");
    expect(tidy).toHaveBeenLastCalledWith({ removeBankTabs: false });
    tick()?.click();
    await settle();
    await press(row(), "Organize your data");
    expect(tidy).toHaveBeenLastCalledWith({ removeBankTabs: true });
    expect(tick()?.checked).toBe(false);
    await press(row(), "Organize your data");
    expect(tidy).toHaveBeenLastCalledWith({ removeBankTabs: false });
  });

  it("need a new tick when their number changes", async () => {
    const { ready, draw } = open({ bankTabs: 12 });
    await ready;
    tick()?.click();
    await settle();
    expect(tick()?.checked).toBe(true);
    await draw({ bankTabs: 13 });
    expect(tick()?.checked).toBe(false);
  });
});
