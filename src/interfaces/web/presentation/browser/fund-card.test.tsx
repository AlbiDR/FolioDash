// The app loads preact/compat, so the card is tested with it.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import type { EuroCents } from "../../../../core/values/money";
import { FundCard, type FundCardFund } from "../cards/fund-card";
import { PrivacyProvider } from "../privacy/privacy";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

const cents = (value: number): EuroCents => value as EuroCents;
const fund: FundCardFund = {
  isin: "XSDEMOEQ0008",
  name: "Global Equity",
  fullName: "Synthetic Global Equity Fund Class A",
  status: "active",
  latest: {
    value: cents(150000),
    gain: cents(50000),
    gainPercent: 0.5,
    netInvested: cents(100000),
    totalInvested: cents(120000),
    share: 0.25,
  },
};

function show(shown: FundCardFund): HTMLElement {
  render(
    <PrivacyProvider hidden={false}>
      <ul>
        <FundCard fund={shown} color={undefined} data-row="1" class="own" style={{ opacity: 1 }} />
      </ul>
    </PrivacyProvider>,
    host,
  );
  return host.querySelector("li") as HTMLElement;
}

it("is one link to its fund, holding every figure under its name", () => {
  const card = show(fund);
  expect(card.classList.contains("fund-card")).toBe(true);
  expect(card.classList.contains("own")).toBe(true);
  expect(card.dataset["row"]).toBe("1");
  expect(card.querySelectorAll("a")).toHaveLength(1);
  expect(card.querySelector("a")?.getAttribute("href")).toBe("#fund/XSDEMOEQ0008");
  expect(card.querySelector(".holding-top")?.textContent).toBe(
    "Global EquityValue 1˙500,00€Synthetic Global Equity Fund Class AXSDEMOEQ0008Total gain +500,00€ +50,00%",
  );
  expect(card.querySelector(".fund-lines")).toBeNull();
  expect([...card.querySelectorAll(".holding-label")].map((label) => label.textContent)).toEqual([
    "Net invested",
    "Share",
  ]);
  expect(card.querySelector(".holding-key")).not.toBeNull();
});

it("shows the bank's name only when it differs, and says a closed fund has no share", () => {
  const card = show({ ...fund, fullName: fund.name, status: "closed" });
  expect(card.querySelector(".holding-top")?.textContent).toBe(
    "Global EquityValue 1˙500,00€Closed · XSDEMOEQ0008Total gain +500,00€ +50,00%",
  );
  expect(card.querySelector(".holding-key")).toBeNull();
  const invested = card.querySelector(".holding-fact");
  expect(invested?.querySelector(".holding-label")?.textContent).toBe("Total invested");
  expect(invested?.textContent).toContain("1˙200,00€");
  expect(card.querySelector('.holding-detail [aria-label="None, closed"]')).not.toBeNull();
});

it("opens on a page that has lines of its own, with the total gain among them, and money at nothing kept quiet", () => {
  const lines = {
    change: { words: ["Month on month", "MoM"] as const, cents: cents(-2000), ratio: -0.01 },
    money: { words: ["You paid", "Paid"] as const, cents: cents(0) },
    beside: [["Month on month", "So far"]] as const,
  };
  const card = show({ ...fund, lines });
  expect(card.querySelector(".holding-gain")).toBeNull();
  const shown = [...card.querySelectorAll<HTMLElement>(".fund-line")];
  expect(shown.map((line) => line.textContent)).toEqual([
    "Month on month−20,00€ −1,00%",
    "Total gain+500,00€ +50,00%",
    "You paid0,00€",
  ]);
  expect(shown.map((line) => line.dataset["lead"] !== undefined)).toEqual([true, false, false]);
  expect(shown[2]?.dataset["none"]).toBe("");
  // Without a change of its own, as a fund sold long before, the total gain leads.
  const closed = show({
    ...fund,
    lines: { ...lines, change: undefined, money: { ...lines.money, cents: cents(500) } },
  });
  const left = [...closed.querySelectorAll<HTMLElement>(".fund-line")];
  expect(left.map((line) => line.dataset["lead"] !== undefined)).toEqual([true, false]);
  expect(left[1]?.dataset["none"]).toBeUndefined();
});
