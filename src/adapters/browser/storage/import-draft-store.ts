import type { ExcelHistoryEntry } from "../../../applications/import/excel-history";
import type {
  ImportDraft,
  ImportDrafts,
  KeptDrafts,
  TypedStatementDraft,
  TypedStatementDrafts,
} from "../../../applications/import/import-draft";
import { sha256Hex } from "../../../core/integrity/sha256";
import { parseStoredSheet, toStoredSheet } from "../../../core/statements/raw-sheet";
import { asRecord } from "../../../core/values/record";
import { THOUSANDS_MARK } from "../../../core/values/signs";
import type { KeyValueStore } from "./ledger-cache";

const VERSION = 1;

/** A figure with its thousands marked by periods, as people typed it and the app showed it before the upper dot. */
const DOTTED = /^[+\u2212-]? ?[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?\s?€?$/u;
/** What holds a file's own text, or a name: never a figure a person typed. */
const NOT_TYPED = new Set(["sheet", "content", "name", "setAside"]);

/**
 * A draft kept before periods began to mean decimals, with what was typed in it as it was meant then: its `1.234` was
 * one thousand two hundred and thirty-four, so it gets the upper dot. A save says which way it was written.
 */
function marked(value: unknown): unknown {
  if (typeof value === "string") return DOTTED.test(value) ? value.replaceAll(".", THOUSANDS_MARK) : value;
  if (Array.isArray(value)) return value.map(marked);
  const record = asRecord(value);
  if (record === null) return value;
  return Object.fromEntries(
    Object.entries(record).map(([key, part]) => [key, NOT_TYPED.has(key) ? part : marked(part)]),
  );
}
/** Shares the browser's storage with the copy of the ledger, so one import may not fill it. */
const MAX_CHARACTERS = 2_000_000;

/** What a sheet's own cells give again is left out: the text used to find copies of it. */
const packed = (entry: ExcelHistoryEntry): unknown => ({
  ...entry,
  content: undefined,
  sheet: { ...entry.sheet, raw: toStoredSheet(entry.sheet.raw) },
});

function unpacked(value: unknown): ExcelHistoryEntry | null {
  const entry = asRecord(value);
  const sheet = asRecord(entry?.["sheet"]);
  const raw = parseStoredSheet(sheet?.["raw"]);
  if (entry === null || sheet === null || raw === null) return null;
  // Only a file can be a copy of another one. Two typed months with the same values are two months.
  const content = entry["typed"] === undefined ? { content: JSON.stringify(raw) } : {};
  return { ...entry, sheet: { ...sheet, raw }, ...content } as unknown as ExcelHistoryEntry;
}

/**
 * One unfinished entry, whole or not at all: its checksum refuses a copy that is not exactly what was kept. Another
 * version's copy, or one for another spreadsheet, is not offered.
 */
function createKeptDrafts<Draft>(
  open: () => KeyValueStore,
  key: string,
  form: { readonly pack: (draft: Draft) => unknown; readonly unpack: (body: Record<string, unknown>) => Draft | null },
): KeptDrafts<Draft> {
  const clear = (): void => {
    try {
      open().removeItem(key);
    } catch {
      // Nothing to clear.
    }
  };
  return {
    load(workbookId) {
      try {
        const text = open().getItem(key);
        const stored = text === null ? null : asRecord(JSON.parse(text));
        const body = stored?.["body"];
        if (stored?.["version"] !== VERSION || typeof body !== "string" || stored["checksum"] !== sha256Hex(body))
          return null;
        const { workbook } = stored;
        if (workbook !== "" && workbook !== workbookId) return null;
        const kept = JSON.parse(body) as Record<string, unknown>;
        return form.unpack(stored["marks"] === THOUSANDS_MARK ? kept : (marked(kept) as Record<string, unknown>));
      } catch {
        return null;
      }
    },
    save(workbookId, draft) {
      try {
        const body = JSON.stringify(form.pack(draft));
        const text = JSON.stringify({
          version: VERSION,
          marks: THOUSANDS_MARK,
          workbook: workbookId ?? "",
          checksum: sha256Hex(body),
          body,
        });
        if (text.length > MAX_CHARACTERS) {
          clear();
          return false;
        }
        open().setItem(key, text);
        return true;
      } catch {
        // An older copy left behind would later be offered as if it were the latest.
        clear();
        return false;
      }
    },
    clear,
  };
}

/** The unfinished import: its list of files and typed months, with their answers. */
export function createImportDraftStore(open: () => KeyValueStore, key = "foliodash.import-draft.v1"): ImportDrafts {
  return createKeptDrafts<ImportDraft>(open, key, {
    pack: (draft) => ({ ...draft, entries: draft.entries.map(packed) }),
    unpack: (draft) => {
      const entries = (draft["entries"] as unknown[]).map(unpacked);
      return entries.some((entry) => entry === null) ? null : ({ ...draft, entries } as unknown as ImportDraft);
    },
  });
}

/** The one statement being typed by hand. */
export function createTypedDraftStore(
  open: () => KeyValueStore,
  key = "foliodash.typed-statement.v1",
): TypedStatementDrafts {
  return createKeptDrafts<TypedStatementDraft>(open, key, {
    pack: (draft) => draft,
    unpack: (draft) => draft as unknown as TypedStatementDraft,
  });
}
