// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FundCoverage, PricePlace } from "../../../../../applications/prices/price-model";
import type { AddKeyOutcome, SessionState } from "../../../../../applications/session/session-model";
import type { IsoDate } from "../../../../../core/values/iso-date";
import { WORKBOOK, oneMonth } from "../../../../../../tests/fixtures/saves/outcomes";
import { offers, press, settle } from "../../../../../../tests/fixtures/saves/screen";
import "../../../shared/tokens.css";
import { AccountView } from "../account-view";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const KEY = "synthetic-key-1234";
const NOW = Date.UTC(2026, 11, 29, 12);
const fund = (
  name: string,
  state: FundCoverage["state"] = "used",
  last: string | null = "2026-12-24",
): FundCoverage => ({
  id: name,
  name,
  first: last === null ? null : ("2025-12-29" as IsoDate),
  last: last as IsoDate | null,
  state,
});
const unused = () => Promise.reject(new Error("The test did not expect this action."));
const actions = () => ({
  checkPrices: vi.fn(() => Promise.resolve()),
  addPriceKey: vi.fn<(key: string) => Promise<AddKeyOutcome>>(() => Promise.resolve({ status: "on" })),
  removePriceKey: vi.fn(() => Promise.resolve(true)),
});

async function show(prices: PricePlace | undefined, own = actions(), change: Partial<SessionState> = {}) {
  render(
    <AccountView
      state={{
        mode: "online",
        connection: "connected",
        ledger: oneMonth(),
        workbook: { id: WORKBOOK, url: "https://example.test/synthetic" },
        syncedAt: NOW,
        sheet: "ok",
        trailingRows: 0,
        ...(prices === undefined ? {} : { prices }),
        ...change,
      }}
      now={NOW}
      clientConfigured
      actions={{
        connect: unused,
        refresh: unused,
        reconnect: unused,
        restore: unused,
        verify: unused,
        tidy: unused,
        forget: () => undefined,
        checkFolder: () => Promise.resolve(),
        placeInFolder: unused,
        checkBackups: () => Promise.resolve(),
        chooseBackups: unused,
        backUp: unused,
        restoreBackup: unused,
        useSheet: unused,
        setClientId: () => false,
        ...own,
      }}
    />,
    host,
  );
  await settle();
  return own;
}
async function open(prices: PricePlace | undefined, own = actions()) {
  await show(prices, own);
  row().querySelector<HTMLElement>("summary")?.click();
  await settle();
  return own;
}
const row = (): HTMLElement => {
  const found = host.querySelector<HTMLElement>(".account-prices");
  if (found === null) throw new Error("There is no Market prices row.");
  return found;
};
const field = (): HTMLInputElement => {
  const found = row().querySelector("input");
  if (found === null) throw new Error("There is no field for the key.");
  return found;
};
async function type(text: string): Promise<void> {
  field().focus();
  field().value = text;
  field().dispatchEvent(new InputEvent("input", { bubbles: true }));
  await settle();
}
const turnOn = (): HTMLButtonElement =>
  row().querySelector<HTMLButtonElement>("button[type='submit']") as HTMLButtonElement;

describe("the Market prices row", () => {
  it("looks for prices when the page opens, and offers a key only once it knows there is none", async () => {
    const own = await open(undefined);
    expect(own.checkPrices).toHaveBeenCalled();
    expect(row().textContent).toContain("once your Google Sheet is connected");
    await show({ status: "off", kept: false }, own);
    expect(turnOn().disabled).toBe(true);
    const link = row().querySelector("a");
    expect([link?.target, link?.rel]).toEqual(["_blank", "noopener noreferrer"]);
  });

  it("says that something else was pasted only after the person leaves the field, and sends nothing", async () => {
    const own = await open({ status: "off", kept: false });
    await type("my eodhd password");
    expect(row().textContent).not.toContain("does not look like a key");
    field().blur();
    await settle();
    expect(row().textContent).toContain("That does not look like a key.");
    expect(field().getAttribute("aria-invalid")).toBe("true");
    turnOn().click();
    await settle();
    expect(own.addPriceKey).not.toHaveBeenCalled();
    await type(KEY);
    expect(field().getAttribute("aria-invalid")).toBe("false");
    expect(row().querySelector(".key-step")?.getAttribute("data-done")).toBe("true");
  });

  it("tries the key at once, and never shows it again", async () => {
    const own = actions();
    let answer: (outcome: AddKeyOutcome) => void = () => undefined;
    own.addPriceKey.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    await open({ status: "off", kept: false }, own);
    await type(`  ${KEY} `);
    turnOn().click();
    await settle();
    expect(own.addPriceKey.mock.calls).toEqual([[KEY]]);
    expect(turnOn().textContent).toContain("Checking your key…");
    await show(
      { status: "on", funds: [fund("Gold"), fund("Bonds", "waiting", null)], filling: { done: 1, total: 2 } },
      own,
    );
    answer({ status: "on" });
    await settle();
    expect(row().textContent).toContain("1 of 2 funds");
    expect(row().innerHTML).not.toContain(KEY);
  });

  it("shows how far each fund reaches, in words as well as in its strip", async () => {
    await open({ status: "on", funds: [fund("Gold"), fund("Bonds", "differs")] });
    expect(row().textContent).toContain("24 December 2026");
    expect(row().textContent).toContain("1 of 2 funds");
    const lines = [...row().querySelectorAll(".price-reach li")].map((line) => line.textContent);
    expect(lines).toEqual(["Gold: prices from 29 December 2025 to 24 December 2026", "Bonds: left out"]);
    const reach = [...row().querySelectorAll<HTMLElement>(".fill-bar")].map((bar) =>
      Number.parseFloat(bar.style.getPropertyValue("--completion")),
    );
    expect(reach[0]).toBeCloseTo((360 / 365) * 100, 1);
    expect(reach[1]).toBe(0);
    expect(row().textContent).toContain("Bonds is left out");
  });

  it("offers another key when nothing came back, and says that it waits", async () => {
    const own = await open({ status: "on", funds: [fund("Gold", "waiting", null)], problem: "silent" });
    expect(row().querySelector("summary")?.textContent).toContain("To do");
    expect(row().textContent).toContain("No prices came back");
    own.checkPrices.mockClear();
    await press(row(), "Try again");
    expect(own.checkPrices).toHaveBeenCalledTimes(1);
    await press(row(), "Use another key");
    await type(KEY);
    turnOn().click();
    await settle();
    expect(own.addPriceKey.mock.calls).toEqual([[KEY]]);
  });

  it("asks before the key is taken away, and says so when Google did not confirm it", async () => {
    const own = actions();
    own.removePriceKey.mockResolvedValue(false);
    await open({ status: "on", funds: [fund("Gold")] }, own);
    await press(row(), "Turn off");
    expect(own.removePriceKey).not.toHaveBeenCalled();
    expect(offers(row())).toContain("Keep them on");
    // The second press of a double click never confirms.
    await new Promise((done) => setTimeout(done, 520));
    await press(row(), "Yes, turn them off");
    expect(own.removePriceKey).toHaveBeenCalledTimes(1);
    await expect.poll(() => row().textContent).toContain("Market prices are still on");
  });
});
