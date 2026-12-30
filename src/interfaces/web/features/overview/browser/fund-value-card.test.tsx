import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import type { IsoDate } from "../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../core/values/money";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { FundValueCard } from "../cards/fund-value-card";
import type { OverviewFund } from "../model/overview-model";
import "../../../shared/tokens.css";
import "../../../app/styles/shell.css";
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
    totalInvested: cents(2_200_000),
    gain: cents(236_487),
    closedGain: cents(0),
    openGain: cents(236_487),
    gainPercent: 0.1075,
    monthlyGain: cents(-33_640),
    monthlyGainPercent: -0.014,
    share: 0.5444,
  },
};

function show(shown: OverviewFund = fund): HTMLElement {
  render(
    <FundValueCard
      inProgress={false}
      fund={shown}
      lastDate={"2026-12-04" as IsoDate}
      color={{ kind: "held", of: 8, slot: 4 }}
    />,
    host,
  );
  return host.querySelector(".value-card") as HTMLElement;
}

it("names the card Fund value with the fund's latest statement date", () => {
  expect(show().querySelector("h2")?.textContent).toBe("Fund value · 4 December 2026");
  render(
    <FundValueCard inProgress={false} fund={fund} lastDate={undefined} color={{ kind: "held", of: 8, slot: 4 }} />,
    host,
  );
  expect(host.querySelector("h2")?.textContent).toBe("Fund value");
});

it("keeps the Portfolio value card's ledger: net invested, gain, month on month and the share; the ISIN names it under the title", () => {
  const card = show();
  const labels = [...card.querySelectorAll(".value-ledger dt")].map((label) => label.textContent);
  expect(labels).toEqual(["Net invested", "Total gain", "Month on month gain", "Share of portfolio"]);
  const percents = [...card.querySelectorAll(".value-ledger-percent")].map((cell) => cell.textContent);
  expect(percents).toEqual(["+10,75%", "\u22121,40%"]);
  expect(card.querySelectorAll(".value-ledger-month .loss")).toHaveLength(2);
  const key = card.querySelector<HTMLElement>(".value-ledger-fact .holding-key");
  expect(key?.className).toContain("fund-held");
  expect(key?.style.getPropertyValue("--fund-color")).toBe("light-dark(#404b5b, #93a0b1)");
  expect(card.querySelector(".value-card-identity .isin-code")?.textContent).toBe("XSDEMOEQ0008");
  expect(card.querySelector(".value-card-identity")?.textContent).toContain("ISIN");
});

it("splits Total gain into Open gain and Closed gain under it for a fund sold out and bought again, and only then", async () => {
  const sold: OverviewFund = {
    ...fund,
    latest: {
      ...(fund.latest as NonNullable<OverviewFund["latest"]>),
      closedGain: cents(113_301),
      openGain: cents(123_186),
    },
  };
  render(
    <PrivacyProvider hidden={false}>
      <FundValueCard
        inProgress={false}
        fund={sold}
        lastDate={"2026-12-04" as IsoDate}
        color={{ kind: "held", of: 8, slot: 4 }}
      />
    </PrivacyProvider>,
    host,
  );
  const card = host.querySelector(".value-card") as HTMLElement;
  const labels = [...card.querySelectorAll(".value-ledger dt")].map((label) => label.textContent);
  expect(labels).toEqual([
    "Net invested",
    "Total gain",
    "Open gain",
    "Closed gain",
    "Month on month gain",
    "Share of portfolio",
  ]);
  const parts = [...card.querySelectorAll(".value-ledger-part .value-ledger-amount")].map((cell) => cell.textContent);
  expect(parts).toEqual(["+1˙231,86€", "+1˙133,01€"]);
  // A fund never sold out, and a fund that is closed now, keep one Total gain.
  await act(() => {
    (card.querySelector(".card-dialog > button") as HTMLButtonElement).click();
    return Promise.resolve();
  });
  expect(card.querySelector(".card-dialog")?.textContent).toContain(
    "Closed gain is the result your last full sale fixed",
  );
  expect(show().querySelectorAll(".value-ledger-part")).toHaveLength(0);
  expect(show({ ...sold, status: "closed" }).querySelectorAll(".value-ledger-part")).toHaveLength(0);
});

it("marks the gain of a closed fund as closed, and shows the total invested it is measured against", () => {
  const latest = {
    ...(fund.latest as NonNullable<OverviewFund["latest"]>),
    netInvested: cents(60_000),
    totalInvested: cents(300_000),
  };
  render(
    <PrivacyProvider hidden={false}>
      <FundValueCard
        inProgress={false}
        fund={{ ...fund, status: "closed", latest }}
        lastDate={"2026-12-04" as IsoDate}
        color={{ kind: "held", of: 8, slot: 4 }}
      />
    </PrivacyProvider>,
    host,
  );
  const card = host.querySelector(".value-card") as HTMLElement;
  expect(card.querySelector(".value-ledger-invested dt")?.textContent).toBe("Total invested");
  expect(card.querySelector(".value-ledger-invested dd")?.textContent).toContain("3˙000,00€");
  expect(card.querySelector(".value-ledger-gain dt")?.textContent).toBe("Total gain · closed");
  // As on its Holdings card: a dash, and no color key for a part that is not there.
  expect(card.querySelector(".value-ledger-fact dd")?.textContent).toContain("-");
  expect(card.querySelector(".value-ledger-fact .holding-key")).toBeNull();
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
  expect(host.querySelector(".value-card-copy svg")?.getAttribute("data-icon")).toBe("check");
  // Pressed again it copies again: the tick stays and the button keeps its focus, being usable, while it says so.
  let finish: () => void = () => undefined;
  writeText.mockReturnValueOnce(new Promise<void>((resolve) => (finish = resolve)));
  await act(() => {
    button.click();
  });
  expect(writeText).toHaveBeenCalledTimes(2);
  expect(button.disabled).toBe(false);
  expect(button.getAttribute("aria-label")).toBe("Copying ISIN");
  // Said and not shown: shown, the words made the card taller for the one frame a copy takes.
  expect(host.querySelector(".copy-feedback")?.textContent).toBe("Copying ISIN…");
  expect(host.querySelector(".value-card-note")?.getBoundingClientRect().height).toBe(0);
  expect(button.querySelector("svg")?.getAttribute("data-icon")).toBe("check");
  // Two presses in a row while one copy runs are one copy.
  await act(() => {
    button.click();
  });
  expect(writeText).toHaveBeenCalledTimes(2);
  await act(async () => {
    finish();
    await Promise.resolve();
  });
  expect(host.querySelector<HTMLElement>(".value-card-copy")?.dataset["copied"]).toBe("true");
  // The words are for a screen reader only, so the card keeps its height.
  expect(host.querySelector(".copy-feedback")?.textContent).toBe("ISIN copied.");
  expect(host.querySelector(".value-card-note")?.getBoundingClientRect().height).toBe(0);
  vi.unstubAllGlobals();
});

it("says when the ISIN could not be copied, and leaves the button usable", async () => {
  vi.stubGlobal("navigator", {
    clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
  });
  const button = show().querySelector(".value-card-copy") as HTMLButtonElement;
  await act(() => {
    button.click();
    return Promise.resolve();
  });
  expect(host.querySelector(".copy-result")?.textContent).toBe("Could not copy. The ISIN is XSDEMOEQ0008.");
  // The answer stands right under the last figures, before the row that closes the card.
  const answer = (host.querySelector(".copy-result") as HTMLElement).getBoundingClientRect();
  const share = (host.querySelector(".value-ledger-fact") as HTMLElement).getBoundingClientRect();
  const row = (host.querySelector(".stratum-row") as HTMLElement).getBoundingClientRect();
  expect(answer.top).toBeGreaterThanOrEqual(share.bottom - 0.5);
  expect(answer.bottom).toBeLessThanOrEqual(row.top + 0.5);
  expect((host.querySelector(".value-card-copy") as HTMLButtonElement).disabled).toBe(false);
  vi.unstubAllGlobals();
});
