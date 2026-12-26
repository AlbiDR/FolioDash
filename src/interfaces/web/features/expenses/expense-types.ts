import type {
  ExpenseConflict,
  ExpenseDiscardOutcome,
  ExpenseSaveOutcome,
} from "../../../../applications/session/expense-model";
import type { IsoDate } from "../../../../core/values/iso-date";
import type { ExpenseAmounts, ExpenseCommand, ExpenseDay } from "../../../../core/expenses/work-expenses";
import type { ExpenseDraft } from "./expense-draft";

export type SaveRequest = Pick<ExpenseCommand, "date" | "amounts" | "expectedRevision">;
export interface ExpensesViewProps {
  readonly days: readonly ExpenseDay[];
  readonly history?: readonly ExpenseCommand[];
  readonly conflicts?: readonly ExpenseConflict[];
  readonly today: IsoDate;
  readonly mode: "signed-out" | "device-copy" | "online";
  readonly ready: boolean;
  readonly message?: string;
  readonly pending?: boolean;
  /** The saved entries are safe, but the readable tab of the spreadsheet does not show them yet. */
  readonly viewBehind?: boolean;
  readonly onCheckPending?: () => Promise<ExpenseSaveOutcome>;
  readonly onDiscardPending?: () => Promise<ExpenseDiscardOutcome>;
  /** `checking` asks only about the earlier, uncertain save of this request; nothing new may be sent. */
  readonly onSave: (request: SaveRequest, checking: boolean) => Promise<ExpenseSaveOutcome>;
  readonly onRefresh?: () => Promise<void>;
  readonly onRevealAmounts?: () => void;
  readonly onDirtyChange?: (locked: boolean) => void;
}

export interface Editor {
  readonly date: IsoDate;
  readonly original: ExpenseAmounts;
  readonly revision: string | null;
  readonly draft: ExpenseDraft;
  readonly resolving: boolean;
}
