import { useState } from "preact/hooks";
import type { IsoDate } from "../../../../../core/values/iso-date";
import { useStageFocus } from "../../../shared/hooks/use-stage-focus";

/** The word that a statement was just saved, and the request to edit that statement, made from it. */
export function useSavedWord() {
  const [recorded, setRecorded] = useState<IsoDate | null>(null);
  const [replaced, setReplaced] = useState(false);
  /** Counts the words overtaken by a change: those go at once, as the change has its own word. */
  const [round, setRound] = useState(0);
  const [asked, setAsked] = useState<{ readonly date: IsoDate; readonly from: HTMLElement } | null>(null);
  const message = useStageFocus<HTMLParagraphElement>(recorded);
  return {
    recorded,
    replaced,
    round,
    asked,
    message,
    ask: setAsked,
    say(date: IsoDate, tookPlace: boolean): void {
      setReplaced(tookPlace);
      setRecorded(date);
    },
    clear(): void {
      setRecorded(null);
    },
    overtaken(): void {
      if (recorded !== null) setRound((count) => count + 1);
      setRecorded(null);
    },
  };
}
