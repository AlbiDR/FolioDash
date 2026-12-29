import type { StatedPrice } from "../../core/prices/fund-prices";
import type { LedgerState } from "../../core/portfolio/ledger";
import { listedFunds } from "../../core/portfolio/share-price";
import { parseStoredSheet } from "../../core/statements/raw-sheet";
import { shownIsin } from "../../core/values/isin";
import type { IsoDate } from "../../core/values/iso-date";
import { type InterpretStatement, statementUnits } from "../import/rebuild";
import type { SourceRecord } from "../import/statement-source";

/** A fund of the history as the price service knows it. */
export interface PricedFund {
  /** The fund as the history knows it. */
  readonly id: string;
  /** Its ISIN, or null for a fund known only by its name, which cannot be asked for. */
  readonly code: string | null;
  readonly name: string;
  readonly from: IsoDate;
  /** The statement that closed it, or null while it is held. */
  readonly until: IsoDate | null;
  readonly stated: readonly StatedPrice[];
}

/** When the fund was last closed, or null while the latest statement holds it. */
function closedOn(ledger: LedgerState, id: string): IsoDate | null {
  let closed: IsoDate | null = null;
  for (const { date, holdings } of ledger.snapshots) {
    const active = holdings[id]?.status === "active";
    if (active) closed = null;
    else closed ??= date;
  }
  return closed;
}

/** Every fund of the history, with what each saved bank statement says of its price. It reads and decides nothing. */
export function pricedFunds(
  ledger: LedgerState,
  sources: readonly SourceRecord[],
  interpret: InterpretStatement,
): readonly PricedFund[] {
  const idByIsin = listedFunds(statementUnits(sources, interpret));
  const isinById = new Map(Object.entries(idByIsin).map(([isin, id]) => [id, isin]));
  const stated = new Map<string, StatedPrice[]>();
  for (const source of sources) {
    const sheet = parseStoredSheet(source.sheet);
    const read = sheet === null ? null : interpret(sheet);
    if (read?.ok !== true) continue;
    for (const { isin, marketValue } of read.statement.funds) {
      const units = read.units?.[isin];
      const price = read.prices?.[isin];
      const entry = {
        date: source.date,
        value: marketValue,
        ...(units === undefined ? {} : { units }),
        ...price,
      };
      stated.set(isin, [...(stated.get(isin) ?? []), entry]);
    }
  }
  return ledger.funds.map((fund) => {
    const code = shownIsin(fund.isin) ?? isinById.get(fund.isin) ?? null;
    return {
      id: fund.isin,
      code,
      name: fund.name,
      from: fund.firstDate,
      until: closedOn(ledger, fund.isin),
      stated: code === null ? [] : (stated.get(code) ?? []),
    };
  });
}
