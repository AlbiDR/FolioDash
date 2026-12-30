import type { AccountActions } from "../../src/interfaces/web/features/account/account-types";

const unexpected = () => Promise.reject(new Error("The test did not expect this action."));
const superseded = () => Promise.resolve({ status: "superseded" as const });
const done = () => Promise.resolve();

/**
 * Every action of Your data for a test: what the page asks for by itself is answered quietly, and what a person has to
 * press fails the test unless it is given in `own`.
 */
export function accountActions(own: Partial<AccountActions> = {}): AccountActions {
  return {
    connect: unexpected,
    refresh: unexpected,
    reconnect: unexpected,
    restore: unexpected,
    verify: unexpected,
    tidy: unexpected,
    addPriceKey: unexpected,
    removePriceKey: unexpected,
    forget: () => undefined,
    checkPrices: done,
    checkBackups: done,
    checkFolder: done,
    chooseBackups: () => Promise.resolve(true),
    backUp: superseded,
    restoreBackup: superseded,
    useSheet: superseded,
    placeInFolder: superseded,
    setClientId: () => false,
    ...own,
  };
}
