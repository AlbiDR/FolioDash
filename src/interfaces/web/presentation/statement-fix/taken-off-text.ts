import { type IsoDate, formatDateLong } from "../../../../core/values/iso-date";

const LIST = new Intl.ListFormat("en-US", { type: "conjunction" });

/**
 * What a saved change says of the funds it took off a statement, or null where it took none off. A fund's own page calls
 * its fund "This fund"; elsewhere each is named. A fund that has left the history is never passed over.
 */
export function takenOffText(
  fix: {
    readonly takenOff: readonly { readonly name: string; readonly gone: boolean }[];
    readonly fixedDate: IsoDate | null;
  },
  subject?: string,
): string | null {
  const { takenOff, fixedDate } = fix;
  if (takenOff.length === 0 || fixedDate === null) return null;
  const several = takenOff.length > 1;
  const who = subject ?? LIST.format(takenOff.map((fund) => fund.name));
  const off = `${who} ${several ? "are" : "is"} taken off the statement of ${formatDateLong(fixedDate)}.`;
  const gone = takenOff.filter((fund) => fund.gone);
  if (gone.length === 0) return off;
  const left = gone.length < takenOff.length ? LIST.format(gone.map((fund) => fund.name)) : several ? "them" : "it";
  return `${off} No other statement listed ${left}.`;
}
