import {
  type Holding,
  type LedgerState,
  type StatementCadence,
  isWellFormedFund,
  parseLedgerState,
} from "../../core/portfolio/ledger";

type PackedHolding =
  readonly [fund: number, value: number, invested: number] | readonly [fund: number, holding: Holding];
type PackedSnapshot = readonly [date: string, total: number, holdings: readonly PackedHolding[]];

export function packLedgerCopy(ledger: LedgerState): {
  readonly revision: string;
  readonly funds: LedgerState["funds"];
  readonly snapshots: readonly PackedSnapshot[];
} {
  const funds = new Map(ledger.funds.map((fund, index) => [fund.isin, index]));
  const snapshots = ledger.snapshots.map((snapshot): PackedSnapshot => [
    snapshot.date,
    snapshot.fundsSubtotal,
    Object.entries(snapshot.holdings).map(([isin, holding]): PackedHolding => {
      const index = funds.get(isin);
      if (index === undefined) throw new Error("Cannot pack an unknown fund.");
      return isUnchangedHolding(holding) ? [index, holding.value, holding.netInvested] : [index, holding];
    }),
  ]);
  return { revision: ledger.revision, funds: ledger.funds, snapshots };
}

/** Only the common no-cash holding uses defaults. Every other holding is stored in full. */
function isUnchangedHolding(holding: Holding): boolean {
  return (
    holding.status === "active" &&
    holding.action === "Keep" &&
    holding.moneyIn === 0 &&
    holding.moneyOut === 0 &&
    holding.cashVerified &&
    holding.comment === ""
  );
}

type PackedRecord = { readonly revision: string; readonly funds: LedgerState["funds"]; readonly snapshots: unknown[] };

function packedRecord(value: unknown): PackedRecord | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const { revision, funds, snapshots } = value as Record<string, unknown>;
  if (
    typeof revision !== "string" ||
    !Array.isArray(funds) ||
    !funds.every(isWellFormedFund) ||
    !Array.isArray(snapshots)
  )
    return null;
  return { revision, funds: funds as LedgerState["funds"], snapshots };
}

function unpackSnapshot(value: unknown, funds: LedgerState["funds"]): unknown {
  if (!Array.isArray(value) || value.length !== 3) return null;
  const [date, fundsSubtotal, entries] = value as unknown[];
  if (!Array.isArray(entries)) return null;
  const holdings = new Map<string, unknown>();
  for (const entry of entries as unknown[]) {
    if (!Array.isArray(entry) || (entry.length !== 2 && entry.length !== 3)) return null;
    const [index, value, netInvested] = entry as unknown[];
    if (typeof index !== "number" || !Number.isSafeInteger(index) || index < 0) return null;
    const fund = funds[index];
    if (fund === undefined || holdings.has(fund.isin)) return null;
    holdings.set(
      fund.isin,
      entry.length === 2
        ? value
        : {
            value,
            netInvested,
            moneyIn: 0,
            moneyOut: 0,
            status: "active",
            action: "Keep",
            cashVerified: true,
            comment: "",
          },
    );
  }
  return { date, fundsSubtotal, holdings: Object.fromEntries(holdings) };
}

/** Decoding is lossless and the expanded ledger still passes the existing restore validator. */
export function unpackLedgerCopy(value: unknown, cadence: StatementCadence = "monthly"): LedgerState | null {
  const packed = packedRecord(value);
  if (packed === null) return null;
  return parseLedgerState(
    {
      ...packed,
      snapshots: packed.snapshots.map((snapshot) => unpackSnapshot(snapshot, packed.funds)),
    },
    cadence,
  );
}
