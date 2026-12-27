import { FakeGoogle } from "../../../src/adapters/google/synthetic/fake-google";
import { interpret } from "../saved-months";
import { createExpenseCache } from "../../../src/adapters/browser/storage/expense-cache";
import { type KeyValueStore, createLedgerCache } from "../../../src/adapters/browser/storage/ledger-cache";
import { presentStatement } from "../../../src/adapters/fideuram/fideuram-presentation";
import type { RestClient } from "../../../src/adapters/google/rest";
import type { SessionDeps } from "../../../src/interfaces/web/app/session/stack/session-policy";
import { Session } from "../../../src/interfaces/web/app/session/session";
import { command } from "../google-adapters/direct-expenses-support";

// Synthetic data only: the whole session around expense saves, so the readable tab and organization take part.
export { required } from "../google-adapters/direct-expenses-support";
export { memory } from "./expense-session-test-support";

export function world(store: KeyValueStore) {
  const google = new FakeGoogle();
  let ids = 0;
  const make = (rest: RestClient = google.client, extra: Partial<SessionDeps> = {}): Session =>
    new Session({
      clientId: "synthetic-client",
      interpret,
      present: presentStatement,
      signIn: google.signIn,
      rest,
      cache: createLedgerCache(() => store),
      expenseCache: createExpenseCache(() => store),
      now: () => 1_793_875_200_000,
      newId: () => `synthetic-${String(++ids).padStart(4, "0")}`,
      organizationConfirmDelays: [0],
      ...extra,
    });
  /** A day to save for the first time. */
  const day = (date: string) => {
    const { amounts, date: on } = command("unused", date);
    return { date: on, amounts, expectedRevision: null };
  };
  return { google, make, day };
}
