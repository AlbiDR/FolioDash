import type { ServiceEnvironment } from "../../../applications/ledger/ledger-service";
import type { RemoteCommit } from "../ledger-results";

/** What one ledger operation reports to writeOnce: the result to give and whether it added rows. */
export type Outcome = { readonly result: RemoteCommit; readonly wrote: boolean };

/** One ledger operation as writeOnce runs it, first against the stored rows and again against the checked ones. */
export type Operation = (environment: ServiceEnvironment) => Outcome;

/** The operation changed nothing, whatever the result. */
export const unwritten = (result: RemoteCommit): Outcome => ({ result, wrote: false });

/** Refused on its merits: nothing was added. */
export const rejected = (message: string): Outcome => unwritten({ status: "rejected", messages: [message] });

/** The operation added the rows of this revision. */
export const written = (revision: string): Outcome => ({ result: { status: "committed", revision }, wrote: true });

/** What the ledger service reports for a save or an attach, once a rejection carries its messages. */
type ServiceOutcome =
  | { readonly status: "committed" | "attached" | "already-committed" | "already-attached"; readonly revision: string }
  | { readonly status: "stale" }
  | { readonly status: "rejected"; readonly messages: readonly string[] }
  | { readonly status: "damaged" | "not-committed" | "unknown" | "update-required"; readonly message: string };

/** The one reading of a service outcome: only a fresh commit or attach adds rows; an update-required ledger is refused. */
export function outcomeOf(outcome: ServiceOutcome): Outcome {
  switch (outcome.status) {
    case "committed":
    case "attached":
      return written(outcome.revision);
    case "already-committed":
    case "already-attached":
      return unwritten({ status: "already-committed", revision: outcome.revision });
    case "stale":
      return unwritten({ status: "stale" });
    case "rejected":
      return unwritten({ status: "rejected", messages: outcome.messages });
    case "update-required":
      return unwritten({ status: "refused", message: outcome.message });
    case "damaged":
    case "not-committed":
    case "unknown":
      return unwritten({ status: outcome.status, message: outcome.message });
  }
}
