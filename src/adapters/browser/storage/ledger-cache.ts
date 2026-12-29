import { type LedgerState, hasDenseHistory, parseLedgerState } from "../../../core/portfolio/ledger";
import { canonicalJson } from "../../../core/integrity/canonical-json";
import { sha256Hex } from "../../../core/integrity/sha256";
import { packLedgerCopy, unpackLedgerCopy } from "../../ledger/compact-ledger-copy";
import { type MarketPrices, isMarketPrices } from "../../../core/prices/market-days";
import { asRecord } from "../../../core/values/record";
import { type StatementUnits, isStatementUnits } from "../../../core/portfolio/share-price";

const KEY = "foliodash.ledger.v1";
const VERSION = 1;
const COMPACT_VERSION = 2;
const DENSE_VERSION = 3;
// A ledger is small, but a copy this large would crowd out the browser's storage, so it is simply not kept.
const MAX_CHARACTERS = 2_000_000;

/** The slice of localStorage used, so the behaviour can be tested and a blocked store is survivable. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * What the device keeps: the checked ledger, which spreadsheet it came from, and
 * when it was last confirmed against that spreadsheet. The spreadsheet is the
 * record; this copy only lets the screen open instantly and can always be rebuilt.
 */
export interface DeviceCopy {
  readonly workbook: { readonly id: string; readonly url: string };
  readonly ledger: LedgerState;
  /** Milliseconds since 1970 when the ledger was last confirmed against the spreadsheet. */
  readonly syncedAt: number;
  /** The units read from the retained statements (FD-034), so the value per share opens offline too. */
  readonly units?: readonly StatementUnits[];
  /** The confirmed published prices in euros, so the charts open with them. */
  readonly market?: MarketPrices;
}

export interface LedgerCache {
  load(): DeviceCopy | null;
  /** Returns whether the copy was kept. A blocked or full store means it was not, and nothing else breaks. */
  save(copy: DeviceCopy): boolean;
  clear(): void;
}

function decodeCopy(stored: Record<string, unknown>, length: number): LedgerState | null {
  if (stored["version"] === VERSION) return parseLedgerState(stored["ledger"]);
  const dense = stored["version"] === DENSE_VERSION;
  if ((!dense && stored["version"] !== COMPACT_VERSION) || length > MAX_CHARACTERS) return null;
  const payload = {
    workbook: stored["workbook"],
    syncedAt: stored["syncedAt"],
    ledger: stored["ledger"],
    ...("units" in stored ? { units: stored["units"] } : {}),
    ...("market" in stored ? { market: stored["market"] } : {}),
  };
  const checked = dense ? { ...payload, version: DENSE_VERSION } : payload;
  return stored["checksum"] === sha256Hex(canonicalJson(checked))
    ? unpackLedgerCopy(payload.ledger, dense ? "valuation-date" : "monthly")
    : null;
}

/** Units the device copy holds, or none when they are missing or not in the expected shape. Never refuses the ledger. */
function unitsOf(value: unknown): readonly StatementUnits[] | undefined {
  return Array.isArray(value) && value.every(isStatementUnits) ? value : undefined;
}

/** The copy with what fits beside the ledger: the prices are left out first, then the units. It is never dropped for them. */
function encodeCopy(copy: DeviceCopy): string | null {
  const { workbook, ledger, syncedAt, units } = copy;
  const bare = { workbook, ledger, syncedAt };
  const tries = [...(copy.market === undefined ? [] : [copy]), ...(units === undefined ? [] : [{ ...bare, units }])];
  for (const attempt of tries) {
    const text = encodeFigures(attempt);
    if (text !== null && text.length <= MAX_CHARACTERS) return text;
  }
  return encodeFigures(bare);
}

function encodeFigures(copy: DeviceCopy): string | null {
  const dense = hasDenseHistory(copy.ledger);
  const beside = {
    ...(copy.units === undefined ? {} : { units: copy.units }),
    ...(copy.market === undefined ? {} : { market: copy.market }),
  };
  if (!dense) {
    const plain = JSON.stringify({
      version: VERSION,
      workbook: copy.workbook,
      ledger: copy.ledger,
      syncedAt: copy.syncedAt,
      ...beside,
    });
    if (plain.length <= MAX_CHARACTERS) return plain;
  }
  const payload = { workbook: copy.workbook, syncedAt: copy.syncedAt, ledger: packLedgerCopy(copy.ledger), ...beside };
  if (JSON.stringify(payload).length > MAX_CHARACTERS) return null;
  const version = dense ? DENSE_VERSION : COMPACT_VERSION;
  const checked = dense ? { ...payload, version } : payload;
  return JSON.stringify({ ...payload, version, checksum: sha256Hex(canonicalJson(checked)) });
}

export function createLedgerCache(open: () => KeyValueStore, key = KEY): LedgerCache {
  const clear = (): void => {
    try {
      open().removeItem(key);
    } catch {
      // Nothing to clear.
    }
  };
  return {
    load(): DeviceCopy | null {
      try {
        const text = open().getItem(key);
        if (text === null) return null;
        const stored = asRecord(JSON.parse(text));
        const workbook = asRecord(stored?.["workbook"]);
        const ledger = stored === null ? null : decodeCopy(stored, text.length);
        // A copy that is the wrong version, the wrong shape or breaks the ledger rules is thrown away, never shown.
        if (
          stored === null ||
          typeof workbook?.["id"] !== "string" ||
          typeof workbook["url"] !== "string" ||
          ledger === null ||
          typeof stored["syncedAt"] !== "number"
        ) {
          clear();
          return null;
        }
        const units = unitsOf(stored["units"]);
        const market = stored["market"];
        return {
          workbook: { id: workbook["id"], url: workbook["url"] },
          ledger,
          syncedAt: stored["syncedAt"],
          ...(units === undefined ? {} : { units }),
          ...(isMarketPrices(market) ? { market } : {}),
        };
      } catch {
        clear();
        return null;
      }
    },
    save(copy): boolean {
      try {
        const text = encodeCopy(copy);
        if (text === null || text.length > MAX_CHARACTERS) {
          clear();
          return false;
        }
        open().setItem(key, text);
        return true;
      } catch {
        return false;
      }
    },
    clear,
  };
}

export const browserLedgerCache: LedgerCache = createLedgerCache(() => window.localStorage);
