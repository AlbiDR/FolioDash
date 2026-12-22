import type { ManualSheetFund } from "../../applications/import/import-model";
import type { RawCell, RawSheet } from "../../core/statements/raw-sheet";
import { nameFundId } from "../../core/values/isin";
import type { EuroCents } from "../../core/values/money";
import { COLUMN } from "./fideuram-reconcile";
import { FIDEURAM_HEADERS } from "./fideuram-layout";

const FUNDS_LABEL = "Fondi";
const CONTRACT_LABEL = "Inserito a mano";
const CONTRACT_NUMBER = "manuale";

function text(value: string): RawCell {
  return { kind: "text", text: value };
}

function number(value: string): RawCell {
  return { kind: "number", text: value, format: null };
}

/** Euro cents as the plain decimal text a spreadsheet number cell holds, for example `1234.5` for 123450 cents. */
function euros(cents: EuroCents): string {
  const whole = BigInt(cents) / 100n;
  const fraction = (BigInt(cents) % 100n).toString().padStart(2, "0");
  return `${whole.toString()}.${fraction}`;
}

function row(cells: Readonly<Record<number, RawCell>>): (RawCell | undefined)[] {
  const width = COLUMN.M + 1;
  return Array.from({ length: width }, (_, column) => cells[column]);
}

/**
 * The statement a person typed, laid out as the bank's own holdings sheet: the same header, one funds category, one
 * contract and one product row per fund. The bank-file reader reads it back exactly as it reads a file, so a typed
 * month and an imported month give the same saved source, the same ledger rows and the same units.
 *
 * Shares go where the bank puts the quantity and the cost per share where it puts the average cost, so a fund typed
 * without them is simply a product row with those cells empty, as a bank file for a fund without units would be.
 */
export function buildManualSheet(funds: readonly ManualSheetFund[]): RawSheet {
  let total = 0n;
  for (const fund of funds) total += BigInt(fund.marketValue);
  const totalText = euros(Number(total) as EuroCents);
  const rows: (RawCell | undefined)[][] = [
    row(Object.fromEntries(FIDEURAM_HEADERS.map(([column, label]) => [column, text(label)]))),
    row({ [COLUMN.C]: text(FUNDS_LABEL), [COLUMN.M]: number(totalText) }),
    row({
      [COLUMN.B]: text(CONTRACT_LABEL),
      [COLUMN.D]: text(CONTRACT_NUMBER),
      [COLUMN.M]: number(totalText),
    }),
  ];
  for (const fund of funds) {
    rows.push(
      row({
        [COLUMN.B]: text(fund.name),
        // A fund known by its name leaves the cell empty, as long as that name still gives the same identity.
        ...(fund.isin === nameFundId(fund.name) ? {} : { [COLUMN.E]: text(fund.isin) }),
        ...(fund.shares === undefined ? {} : { [COLUMN.G]: number(fund.shares) }),
        ...(fund.cost === undefined ? {} : { [COLUMN.J]: number(fund.cost) }),
        [COLUMN.M]: number(euros(fund.marketValue)),
      }),
    );
  }
  return { rows, date1904: false };
}
