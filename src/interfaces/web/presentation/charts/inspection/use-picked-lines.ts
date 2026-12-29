import { useEffect, useMemo, useState } from "preact/hooks";

/** The lines of a chart picked to stand out together, by id; empty while none is, when all lines are drawn alike. */
export type PickedLines = ReadonlySet<string>;

/** The picked lines of one chart. Any number can be picked; one the chart no longer has is let go. */
export function usePickedLines(series: readonly { readonly id: string }[]): {
  readonly picked: PickedLines;
  readonly pick: (id: string, on: boolean) => void;
  readonly clear: () => void;
} {
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const ids = series.map((entry) => entry.id).join("\n");
  const picked = useMemo(() => {
    const present = ids.split("\n");
    return new Set(chosen.filter((id) => present.includes(id)));
  }, [chosen, ids]);
  useEffect(() => {
    if (picked.size < chosen.length) setChosen([...picked]);
  }, [picked, chosen]);
  return {
    picked,
    pick: (id, on) => {
      setChosen((current) => [...current.filter((other) => other !== id), ...(on ? [id] : [])]);
    },
    clear: () => {
      setChosen([]);
    },
  };
}
