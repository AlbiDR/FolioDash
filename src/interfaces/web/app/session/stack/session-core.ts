import type { SessionState } from "../../../../../applications/session/session-model";
import { EMPTY_LEDGER } from "../../../../../core/portfolio/ledger";
import type { ExpenseSession } from "../expense-session";
import type { CheckpointSession } from "../checkpoint-session";
import type { SessionDeps } from "./session-policy";

/** What this device holds at start-up: its saved copy, when there is one, and any unfinished history change. */
export function initialState(deps: SessionDeps): SessionState {
  const copy = deps.cache.load();
  let current: SessionState =
    copy === null
      ? {
          mode: "signed-out",
          ledger: EMPTY_LEDGER,
          workbook: null,
          syncedAt: null,
          sheet: "unchecked",
          trailingRows: 0,
        }
      : {
          mode: "device-copy",
          ledger: copy.ledger,
          ...(copy.units === undefined ? {} : { units: copy.units }),
          ...(copy.market === undefined ? {} : { market: copy.market }),
          workbook: copy.workbook,
          syncedAt: copy.syncedAt,
          sheet: "unchecked",
          trailingRows: 0,
        };
  if (copy !== null) {
    const pending = deps.revisionPending?.load(copy.workbook.id);
    if (pending?.ok === true && pending.commandId !== null)
      current = { ...current, pendingRevision: pending.commandId };
  }
  return current;
}

/** The two feature sessions the portfolio session reads and refreshes. */
export interface SessionFeatures {
  readonly expenses: ExpenseSession;
  readonly checkpoints: CheckpointSession;
}

/**
 * The state every part of the session shares: the dependencies, the current state, the listeners and the background
 * work. Each part is handed this one object; none keeps a copy of `current` or `generation`.
 */
export class SessionCore {
  readonly deps: SessionDeps;
  current: SessionState;
  private readonly listeners = new Set<() => void>();
  readonly background = new Set<Promise<unknown>>();
  /** Raised when the account or device context changes, so the result of older asynchronous work is discarded. */
  generation = 0;
  private readonly unauthorized: (authorization: string | undefined) => void;

  /** `unauthorized` is told when Google refuses the access a request carried. */
  constructor(deps: SessionDeps, current: SessionState, unauthorized: (authorization: string | undefined) => void) {
    this.current = current;
    this.unauthorized = unauthorized;
    this.deps = {
      ...deps,
      rest: async (request) => {
        const response = await deps.rest(request);
        if (response.status === 401) this.unauthorized(request.headers["Authorization"]);
        return response;
      },
    };
  }

  later(work: Promise<unknown>): void {
    this.background.add(work);
    void work.finally(() => {
      this.background.delete(work);
    });
  }

  get state(): SessionState {
    return this.current;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  set(next: SessionState): void {
    const pending = next.workbook === null ? null : this.deps.revisionPending?.load(next.workbook.id);
    const withPending = pending?.ok === true ? { ...next, pendingRevision: pending.commandId } : next;
    // A read of the records says nothing about the layout or the folder, so what is known of them stays.
    const { organization, folder, sheets, archive, backups, bankTabs, prices, market } =
      withPending.workbook?.id === this.current.workbook?.id ? this.current : {};
    this.current = {
      ...(organization === undefined ? {} : { organization }),
      ...(folder === undefined ? {} : { folder }),
      ...(sheets === undefined ? {} : { sheets }),
      ...(archive === undefined ? {} : { archive }),
      ...(backups === undefined ? {} : { backups }),
      ...(bankTabs === undefined ? {} : { bankTabs }),
      ...(prices === undefined ? {} : { prices }),
      ...(market === undefined ? {} : { market }),
      ...withPending,
    };
    for (const listener of this.listeners) listener();
  }
}
