import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import type { IsoDate } from "../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../core/values/money";
import { FundValueCard } from "../cards/fund-value-card";
import type { OverviewFund } from "../model/overview-model";
import "../../../shared/tokens.css";
import "../styles/summary.css";

const host = document.createElement("div");
host.style.width = "358px";
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
  vi.restoreAllMocks();
});

const cents = (value: number) => value as EuroCents;

const fund: OverviewFund = {
  isin: "XSDEMOEQ0008",
  name: "Global Equity",
  fullName: "Demo Global Equity Fund A Acc EUR",
  status: "active",
  values: [cents(2_200_000), cents(2_436_487)],
  netInvested: [cents(2_200_000), cents(2_200_000)],
  latest: {
    value: cents(2_436_487),
    netInvested: cents(2_200_000),
    gain: cents(236_487),
    gainPercent: 0.1075,
    monthlyGain: cents(-33_640),
    monthlyGainPercent: -0.014,
    share: 0.5444,
  },
};

function show(shown: OverviewFund = fund): HTMLElement {
  render(<FundValueCard fund={shown} lastDate={"2026-12-04" as IsoDate} slot={2} />, host);
  return host.querySelector(".value-card") as HTMLElement;
}

it("names the card Fund value with the fund's latest statement date", () => {
  expect(show().querySelector("h2")?.textContent).toBe("Fund value · 4 Dec 2026");
  render(<FundValueCard fund={fund} lastDate={undefined} slot={2} />, host);
  expect(host.querySelector("h2")?.textContent).toBe("Fund value");
});

it("keeps the Portfolio value card's ledger: net invested, gain, month on month and the share; the ISIN names it under the title", () => {
  const card = show();
  const labels = [...card.querySelectorAll(".value-ledger dt")].map((label) => label.textContent);
  expect(labels).toEqual(["Net invested", "Gain", "Month on month", "Share of portfolio"]);
  const percents = [...card.querySelectorAll(".value-ledger-percent")].map((cell) => cell.textContent);
  expect(percents).toEqual(["+10,75%", "-1,40%"]);
  expect(card.querySelectorAll(".value-ledger-month .loss")).toHaveLength(2);
  expect(card.querySelector(".value-ledger-fact .holding-key")?.className).toContain("fund-2");
  expect(card.querySelector(".value-card-identity .isin-code")?.textContent).toBe("XSDEMOEQ0008");
  expect(card.querySelector(".value-card-identity")?.textContent).toContain("ISIN");
});

it("marks the gain of a closed fund as closed", () => {
  const card = show({ ...fund, status: "closed" });
  expect(card.querySelector(".value-ledger-gain dt")?.textContent).toBe("Gain · closed");
});

it("explains how the figures are measured behind the card's one row, which opens a panel, closed to begin with", () => {
  const card = show();
  expect(card.querySelector(".card-dialog > button")?.textContent).toBe("How it's measured");
  expect((card.querySelector(".card-dialog > dialog") as HTMLDialogElement).open).toBe(false);
});

it("copies the ISIN and says so", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  const button = show().querySelector(".value-card-copy") as HTMLButtonElement;
  expect(button.getAttribute("aria-label")).toBe("Copy ISIN");
  expect(button.textContent).toContain("XSDEMOEQ0008");
  await act(() => {
    button.click();
    return Promise.resolve();
  });
  expect(writeText).toHaveBeenCalledWith("XSDEMOEQ0008");
  expect(host.querySelector(".value-card-copy")?.getAttribute("aria-label")).toBe("ISIN copied");
  vi.unstubAllGlobals();
});

it("says when the ISIN could not be copied, and leaves the button usable", async () => {
  vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) } });
  const button = show().querySelector(".value-card-copy") as HTMLButtonElement;
  await act(() => {
    button.click();
    return Promise.resolve();
  });
  expect(host.querySelector(".copy-result")?.textContent).toBe("Could not copy. The ISIN is XSDEMOEQ0008.");
  expect((host.querySelector(".value-card-copy") as HTMLButtonElement).disabled).toBe(false);
  vi.unstubAllGlobals();
});
