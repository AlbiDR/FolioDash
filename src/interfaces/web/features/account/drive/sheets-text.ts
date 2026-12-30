import type { SessionState, UseSheetOutcome } from "../../../../../applications/session/session-model";
import {
  type OtherSheet,
  type SheetContents,
  type SheetsFound,
  sheetsToSettle,
} from "../../../../../applications/session/sheets-model";
import { type IsoDate, formatDateLong } from "../../../../../core/values/iso-date";
import { countOf } from "../../../presentation/count-text";
import { type Message, describeConnect, notSignedIn } from "../connect-text";

/** More dates than this are counted, not listed. */
const DATES_NAMED = 3;

/** The title, or null when there is nothing to settle. */
export function sheetsTitle(found: SheetsFound | undefined): string | null {
  if (!sheetsToSettle(found)) return null;
  if (found.inTrash) return "Your sheet is in the trash";
  return found.others.length === 1
    ? "You have two FolioDash sheets"
    : `You have ${String(found.others.length + 1)} FolioDash sheets`;
}

/** What it means and what to do, in the order to do it. */
export function describeSheets({ inTrash, others }: SheetsFound): readonly string[] {
  const trash =
    "The sheet this device uses is in your Google Drive trash, and Google deletes it for good after 30 days. To keep it, take it out of the trash in Google Drive.";
  if (others.length === 0) return [trash];
  return [
    ...(inTrash ? [trash] : []),
    "Each sheet keeps its own records, so devices that use different sheets show different figures. FolioDash never mixes them and never deletes one.",
    "On each device, use the sheet that has everything. If each has something the others lack, keep them all until you have added what is missing. Then move the ones you do not need to the trash in Google Drive.",
  ];
}

/** What the sheet of this device holds, as the screen shows it. */
export const contentsInUse = (state: SessionState, expenseDays: number): SheetContents => ({
  statements: state.ledger.snapshots.map((snapshot) => snapshot.date),
  expenseDays,
});

/** Sheets have one name, so another one is known by the day it was made. */
export function nameSheet({ made }: OtherSheet): string {
  if (made === null) return "The sheet you used before";
  const day = new Date(made).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  return `The sheet made on ${day}`;
}

export function describeContents(holds: SheetContents | null): string {
  if (holds === null) return "Its records failed their checks, so it cannot be used here.";
  const last = holds.statements.at(-1);
  const statements =
    last === undefined
      ? "No statements"
      : `${countOf(holds.statements.length, "statement")}, the last from ${formatDateLong(last)}`;
  return `${statements}. ${holds.expenseDays === 0 ? "No work expenses" : `${countOf(holds.expenseDays, "day")} of work expenses`}.`;
}

/** The statements only this sheet has, or null when every one is in another too. */
export function describeOnlyHere(holds: SheetContents | null, rest: readonly (SheetContents | null)[]): string | null {
  if (holds === null) return null;
  const elsewhere = new Set<IsoDate>(rest.flatMap((sheet) => sheet?.statements ?? []));
  const only = holds.statements.filter((date) => !elsewhere.has(date));
  if (only.length === 0) return null;
  return only.length > DATES_NAMED
    ? `${countOf(only.length, "statement is", "statements are")} only in this sheet.`
    : `Only in this sheet: ${only.map(formatDateLong).join(", ")}.`;
}

export function describeUseSheet(outcome: UseSheetOutcome): Message {
  const title = "Still using the same sheet";
  switch (outcome.status) {
    case "using":
      return {
        good: true,
        title: "This device uses the other sheet now",
        body: `It holds ${countOf(outcome.statements, "statement")}, and every record was checked. The sheet you used before is unchanged in Google Drive.`,
      };
    case "sign-in-failed":
      return notSignedIn(outcome.reason);
    case "unresolved-save":
      return {
        good: false,
        title,
        body: "An earlier save still needs checking. Check it first, then change the sheet.",
      };
    case "superseded":
      return { good: false, title, body: "The account or the sheet changed in the meantime. Nothing was changed." };
    case "failed":
      return {
        good: false,
        title,
        body:
          outcome.failure === "unreadable"
            ? "The other sheet could not be read, so nothing was changed."
            : describeConnect({ status: "call-failed", failure: outcome.failure }).body,
      };
  }
}
