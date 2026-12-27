import { expect, it } from "vitest";
import type { IsoDate } from "../../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../../core/values/money";
import { historyRow } from "./history-row";
import type { OverviewFund } from "../overview-model";

const cents = (value: number) => value as EuroCents;
const day = "2026-03-12" as IsoDate;
const fund: OverviewFund = {
  isin: "XSDEMOEQ0008",
  name: "Global Equity",
  fullName: "Global Equity",
  status: "closed",
  values: [cents(250_000), cents(0), null],
  netInvested: [cents(300_000), cents(60_000), null],
  actions: ["Keep", "Close", "Closed"],
  latest: null,
};

it("lists nothing invested at the statement that sold the fund, and the recorded figures everywhere else", () => {
  expect(historyRow(fund, day, 0)).toEqual({ date: day, value: 250_000, netInvested: 300_000 });
  expect(historyRow(fund, day, 1)).toEqual({ date: day, value: 0, netInvested: 0 });
  expect(historyRow(fund, day, 2)).toEqual({ date: day, value: null, netInvested: null });
});
