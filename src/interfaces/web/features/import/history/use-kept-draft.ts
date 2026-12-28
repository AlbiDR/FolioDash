import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { ImportDraft, ImportDrafts } from "../../../../../applications/import/import-draft";

/** Typing rests this long before what was typed is written down. */
const REST_MS = 400;

/**
 * Keeps an unfinished import on this device while it changes, and at once when the page is left. Null forgets it. Answers
 * whether what is on screen is kept, or null before that is known.
 */
export function useKeptDraft(
  drafts: ImportDrafts | undefined,
  workbookId: string | undefined,
  draft: ImportDraft | null,
): boolean | null {
  const [kept, setKept] = useState<boolean | null>(null);
  const waiting = useRef<(() => boolean) | null>(null);
  /** Something was handed over to keep, so there is something of this import to forget. */
  const had = useRef(false);
  useEffect(() => {
    if (drafts === undefined) {
      setKept(false);
      return;
    }
    if (draft === null) {
      waiting.current = null;
      if (had.current) drafts.clear();
      return;
    }
    had.current = true;
    const write = (): boolean => {
      waiting.current = null;
      return drafts.save(workbookId, draft);
    };
    waiting.current = write;
    const timer = setTimeout(() => {
      setKept(write());
    }, REST_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [drafts, workbookId, draft]);
  // Written before the screen that takes its place looks for it.
  useLayoutEffect(() => {
    const now = (): void => {
      waiting.current?.();
    };
    window.addEventListener("pagehide", now);
    return () => {
      window.removeEventListener("pagehide", now);
      now();
    };
  }, []);
  return kept;
}
