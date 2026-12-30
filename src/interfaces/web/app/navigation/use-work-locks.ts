import { useCallback, useState } from "preact/hooks";
import { activeLock } from "../navigation-lock";

/** What the open page is holding: a statement or a history file under review, an expense draft, values not saved yet. */
export function useWorkLocks() {
  const [statementLocked, setStatementLocked] = useState(false);
  const [jsonImportLocked, setJsonImportLocked] = useState(false);
  const [expenseLocked, setExpenseLocked] = useState(false);
  const [importUnsaved, setImportUnsaved] = useState(false);
  const importLocked = statementLocked || jsonImportLocked;
  const release = useCallback(() => {
    setStatementLocked(false);
    setJsonImportLocked(false);
    setExpenseLocked(false);
    setImportUnsaved(false);
  }, []);
  return {
    statementLocked,
    setStatementLocked,
    jsonImportLocked,
    setJsonImportLocked,
    expenseLocked,
    setExpenseLocked,
    setImportUnsaved,
    importLocked,
    /** The one that stops a page change, or null. */
    lock: activeLock(importLocked, expenseLocked, importUnsaved),
    /** Lets go of everything: it belonged to a session that is left. */
    release,
  };
}

export type WorkLocks = ReturnType<typeof useWorkLocks>;
