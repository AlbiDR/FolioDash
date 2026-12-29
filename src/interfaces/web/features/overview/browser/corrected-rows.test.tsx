import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import type { RemoteSave } from "../../../../../applications/import/import-model";
import { demoLedger } from "../../../app/demo/demo-portfolio";
import { overviewFromLedger } from "../../../app/session/overview-from-ledger";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { FundView } from "../fund-view";
import "../../../shared/tokens.css";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

function find(selector: string): HTMLElement {
  const found = host.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`nothing matches ${selector}`);
  return found;
}

/** A fund's statements, where every correction is recorded. */
function show(): void {
  const ledger = demoLedger("typical");
  const overviewOf = (next: typeof ledger) => overviewFromLedger(next, "recorded", undefined);
  const save = {
    newCommandId: () => "one",
    revise: () => Promise.resolve({ status: "recorded", ledger }),
    check: vi.fn(),
  } as unknown as RemoteSave;
  const corrections = { ledger, save, workbookId: "book", takenBack: null, overviewOf, onNewFile: () => undefined };
  render(
    <PrivacyProvider hidden={false}>
      <FundView
        model={overviewOf(ledger)}
        isin={ledger.funds[0]?.isin ?? ""}
        range="All"
        onRangeChange={() => undefined}
        corrections={{ ...corrections, onLock: () => undefined }}
      />
    </PrivacyProvider>,
    host,
  );
}

it("marks the corrected rows once, and not again when the list shows more or fewer", async () => {
  show();
  find(".fix-start").click();
  await vi.waitFor(() => {
    find(".fix-pick");
  });
  [...host.querySelectorAll<HTMLButtonElement>(".fix-pick")][5]?.click();
  await vi.waitFor(() => {
    find("#fix-value");
  });
  const value = find("#fix-value") as HTMLInputElement;
  value.value = "1234,56";
  value.dispatchEvent(new Event("input", { bubbles: true }));
  const save = find('.statement-fix button[type="submit"]') as HTMLButtonElement;
  await vi.waitFor(() => {
    expect(save.disabled).toBe(false);
  });
  save.click();
  const marked = (): number => host.querySelectorAll(".history-list tr[data-changed]").length;
  await vi.waitFor(() => {
    expect(marked()).toBeGreaterThan(0);
  });
  const rows = host.querySelectorAll(".history-list tbody tr").length;
  find(".history-foot button").click();
  await vi.waitFor(() => {
    expect(host.querySelectorAll(".history-list tbody tr").length).toBeGreaterThan(rows);
  });
  expect(marked()).toBe(0);
});
