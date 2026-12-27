/** Where the app keeps things inside the person's spreadsheet. The names are part of the stored format. */
export const LEDGER_TAB = "_FolioDash ledger";
export const VIEW_TAB = "FolioDash";
export const WORKBOOK_TITLE = "FolioDash";
export const LEDGER_HEADER: readonly string[] = ["revision", "type", "payload", "checksum"];
export const LEDGER_COLUMNS = LEDGER_HEADER.length;

/** Sheet-scoped metadata identifies rebuildable views independently of their visible names. */
export const VIEW_METADATA_KEY = "foliodash.view";

/** On a page of the statement archive: the save the page was made from. */
export const PAGE_MARK_METADATA_KEY = "foliodash.page";

/** Tags the spreadsheet in Drive so it can be found again on any device without remembering its id. */
export const APP_PROPERTY_KEY = "foliodash";
export const APP_PROPERTY_VALUE = "ledger-v1";

/** Expense view and ownership roles shared by storage and workbook presentation. */
export const EXPENSE_VIEW_TITLE = "Work expenses";
export const EXPENSE_METADATA_KEY = "foliodash.expenses";
export const EXPENSE_RECORD_ROLE = "records-v1";

/** The checkpoint log's ownership marker, shared by its storage and the workbook organizer. */
export const CHECKPOINT_METADATA_KEY = "foliodash.checkpoints";
export const CHECKPOINT_RECORD_ROLE = "records-v1";

/** Rebuild old readable views once when their presentation contract changes. */
export const ORGANIZATION_METADATA_KEY = "foliodash.organization";
export const ORGANIZATION_VERSION = "4";
/** Replaced inside every organization batch, so reading it back shows whether a batch whose answer was lost applied. */
export const ORGANIZATION_RUN_METADATA_KEY = "foliodash.organization-run";
