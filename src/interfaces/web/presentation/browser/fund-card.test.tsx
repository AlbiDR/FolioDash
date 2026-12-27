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
  expect(card.querySelector(".holding-id")?.textContent).toBe(
    "Global EquitySynthetic Global Equity Fund Class AXSDEMOEQ0008",
  );
  expect(card.querySelector(".holding-headline")?.textContent).toContain("1.500,00€");
  expect([...card.querySelectorAll(".holding-label")].map((label) => label.textContent)).toEqual([
    "Gain",
    "Net invested",
    "Share",
  ]);
  expect(card.querySelector(".holding-key")).not.toBeNull();
});

it("shows the bank's name only when it differs, and says a closed fund has no share", () => {
  const card = show({ ...fund, fullName: fund.name, status: "closed" });
  expect(card.querySelector(".holding-id")?.textContent).toBe("Global EquityClosed · XSDEMOEQ0008");
  expect(card.querySelector(".holding-key")).toBeNull();
  const invested = card.querySelectorAll(".holding-fact")[1];
  expect(invested?.querySelector(".holding-label")?.textContent).toBe("Total invested");
  expect(invested?.textContent).toContain("1.200,00€");
  expect(card.querySelector('.holding-detail [aria-label="None, closed"]')).not.toBeNull();
});
