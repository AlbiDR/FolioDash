import type { LedgerIssue, LedgerState } from "../portfolio/ledger";
import { nameFundId } from "../values/isin";
import type { StatementInput } from "./import-plan";

/**
 * Funds a statement lists under each other's ISIN: it gives a known ISIN the name of another known fund. Column by
 * column such a sheet still adds up, and only what was saved before shows that the values would go to the wrong funds.
 * A fund the bank simply renamed is not one of these.
 */
export function crossedFunds(ledger: LedgerState, statement: StatementInput): readonly LedgerIssue[] {
  const known = new Map(ledger.funds.map((fund) => [fund.isin, fund]));
  const names = new Map(ledger.funds.map((fund) => [fund.isin, nameFundId(fund.fullName)]));
  return statement.funds.flatMap(({ isin, name }): LedgerIssue[] => {
    const own = known.get(isin);
    const listed = nameFundId(name);
    if (own === undefined || names.get(isin) === listed) return [];
    const other = ledger.funds.find((fund) => names.get(fund.isin) === listed);
    return other === undefined
      ? []
      : [
          {
            code: "invalid-command",
            isin,
            message: `This statement gives the name ${name} to the ISIN ${isin}. In your saved statements that ISIN is ${own.fullName}. Check which of the two is right.`,
          },
        ];
  });
}
