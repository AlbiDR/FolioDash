import { interpretFideuramSheet } from "../../../../adapters/fideuram/fideuram-layout";
import type { InterpretStatement } from "../../../../applications/import/rebuild";
import type { ListedShares } from "../../../../core/statements/share-moves";
import { decimalToString } from "../../../../core/values/decimal";

/** The shares each fund of a bank file lists and what one cost in euros. A count of zero, or none, is left out. */
export function listedShares(
  funds: Extract<ReturnType<typeof interpretFideuramSheet>, { readonly ok: true }>["statement"]["funds"],
): Required<ListedShares> {
  return {
    units: Object.fromEntries(
      funds.flatMap((fund) =>
        fund.quantity === null || fund.quantity.units <= BigInt(0) ? [] : [[fund.isin, decimalToString(fund.quantity)]],
      ),
    ),
    costs: Object.fromEntries(
      funds.flatMap((fund) => (fund.costInEuros === null ? [] : [[fund.isin, decimalToString(fund.costInEuros)]])),
    ),
  };
}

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
    ...listedShares(result.statement.funds),
    prices: Object.fromEntries(
      result.statement.funds.flatMap(({ isin, price, priceCurrency }) =>
        price === null || priceCurrency === null
          ? []
          : [[isin, { price: decimalToString(price), currency: priceCurrency }]],
      ),
    ),
  };
};
