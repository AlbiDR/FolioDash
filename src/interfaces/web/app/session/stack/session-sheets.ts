import type { ConnectOutcome, UseSheetOutcome, Workbook } from "../../../../../applications/session/session-model";
import { type OtherSheet, sheetsToSettle } from "../../../../../applications/session/sheets-model";
import { DEFAULT_IDENTITY } from "../../../../../adapters/google/google-workbook";
import { lookForSheets } from "../../../../../adapters/google/workbook/other-sheets";
import type { SessionAccess } from "./session-access";
import type { SessionCore, SessionFeatures } from "./session-core";

/** Reads a chosen spreadsheet and makes it the one of this device, unless it cannot be read. */
type OpenChosen = (workbook: Workbook, token: string, generation: number) => Promise<ConnectOutcome>;

/** With nothing to settle, a visit that stays open looks again this often. */
const LOOK_AGAIN = 3_600_000;

/**
 * Whether this account has another portfolio spreadsheet, and the way to use that one here. A device keeps the spreadsheet
 * it found first, so two of them are never noticed by a sync: each passes its own checks. Nothing is written, merged or
 * deleted here; the person decides.
 */
export class SessionSheets {
  private readonly core: SessionCore;
  private readonly access: SessionAccess;
  private readonly features: SessionFeatures;
  private lookAfter: { readonly workbookId: string; readonly time: number } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private looking: Promise<void> = Promise.resolve();

  constructor(core: SessionCore, access: SessionAccess, features: SessionFeatures) {
    this.core = core;
    this.access = access;
    this.features = features;
  }

  /** Every good read of the record comes by here. The look follows after a quiet moment, with access there already is. */
  saw(workbook: Workbook): void {
    const recent = this.lookAfter?.workbookId === workbook.id && this.core.deps.now() < this.lookAfter.time;
    if (recent && !sheetsToSettle(this.core.current.sheets)) return;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.core.later(this.look());
    }, this.core.deps.quietMilliseconds ?? 1500);
  }

  /** The person asked for a check, so the next good read looks again whatever the hour. */
  lookAgain(): void {
    this.lookAfter = null;
  }

  async idle(): Promise<void> {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
      await this.look();
    }
    await this.looking;
  }

  forget(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.lookAfter = null;
  }

  private look(): Promise<void> {
    const next = this.looking.then(() => this.lookOnce());
    this.looking = next.catch(() => undefined);
    return this.looking;
  }

  private async lookOnce(): Promise<void> {
    const { workbook, sheet } = this.core.current;
    const { generation } = this.core;
    const token = this.access.validToken();
    if (workbook === null || sheet !== "ok" || token === null) return;
    const { rest, now, workbookIdentity } = this.core.deps;
    const found = await lookForSheets(rest, token, workbookIdentity ?? DEFAULT_IDENTITY, workbook.id);
    // Without a whole answer, what was known stays and the next read looks again.
    if (!found.ok || generation !== this.core.generation || this.core.current.workbook?.id !== workbook.id) return;
    this.lookAfter = { workbookId: workbook.id, time: now() + LOOK_AGAIN };
    this.core.set({ ...this.core.current, sheets: found.value });
  }

  /**
   * Uses another spreadsheet of this account on this device, after the person confirmed. The one in use until now stays as
   * it is in Google. When the other cannot be read, this device goes on with what it has.
   */
  async use(workbookId: string, open: OpenChosen): Promise<UseSheetOutcome> {
    const { expenses, checkpoints } = this.features;
    const { workbook: before, sheets, ledger, pendingRevision } = this.core.current;
    const { generation } = this.core;
    const chosen = sheets?.others.find((other) => other.workbook.id === workbookId);
    if (before === null || sheets === undefined || chosen?.holds == null) return { status: "superseded" };
    const unresolved = (): boolean =>
      expenses.state.pending || checkpoints.state.pending.length > 0 || (pendingRevision ?? null) !== null;
    if (unresolved()) return { status: "unresolved-save" };
    const left: OtherSheet = {
      workbook: before,
      made: null,
      holds: {
        statements: ledger.snapshots.map((snapshot) => snapshot.date),
        expenseDays: expenses.state.days.length,
      },
    };
    const signed = await this.access.accessToken();
    if (!signed.ok) return { status: "sign-in-failed", reason: signed.reason };
    if (generation !== this.core.generation || this.core.current.workbook?.id !== before.id)
      return { status: "superseded" };
    if (unresolved()) return { status: "unresolved-save" };
    const outcome = await open(chosen.workbook, signed.token, generation);
    switch (outcome.status) {
      case "connected": {
        // The two trade places at once, so the choice does not vanish until the next look.
        const others = sheets.others.filter((other) => other !== chosen);
        if (generation === this.core.generation && this.core.state.workbook?.id === workbookId)
          this.core.set({
            ...this.core.current,
            sheets: { inTrash: false, others: sheets.inTrash ? others : [...others, left] },
          });
        return { status: "using", statements: outcome.statements };
      }
      case "needs-attention":
        return { status: "failed", failure: "unreadable" };
      case "call-failed":
        return { status: "failed", failure: outcome.failure };
      case "sign-in-failed":
      case "superseded":
        return outcome;
    }
  }
}
