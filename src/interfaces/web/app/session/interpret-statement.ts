import { interpretFideuramSheet } from "../../../../adapters/fideuram/fideuram-layout";
import type { InterpretStatement } from "../../../../applications/import/rebuild";
import { decimalToString } from "../../../../core/values/decimal";

/** Today's bank-file reader, offered to the layers that must re-read a stored statement. */
export const interpretStatement: InterpretStatement = (sheet) => {
  const result = interpretFideuramSheet(sheet);
  if (!result.ok) return { ok: false, message: result.issues[0]?.message ?? "The statement could not be read." };
  return {
    ok: true,
    statement: {
      funds: result.statement.funds.map((fund) => ({
        isin: fund.isin,
        name: fund.name,
        marketValue: fund.marketValue,
      })),
      fundsSubtotal: result.statement.fundsSubtotal,
    },
    units: Object.fromEntries(
      result.statement.funds.flatMap((fund) =>
        fund.quantity === null || fund.quantity.units <= BigInt(0) ? [] : [[fund.isin, decimalToString(fund.quantity)]],
      ),
    ),
    costs: Object.fromEntries(
      result.statement.funds.flatMap((fund) =>
        fund.costInEuros === null ? [] : [[fund.isin, decimalToString(fund.costInEuros)]],
      ),
    ),
  };
};
