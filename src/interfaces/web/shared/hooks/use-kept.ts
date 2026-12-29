import { type Dispatch, type StateUpdater, useState } from "preact/hooks";
import { isReturnedTo } from "../motion/page/page-return";

const kept = new Map<string, unknown>();

/**
 * State of a page that is still there when a person comes back to it: how a list is ordered, filtered or searched. A page
 * opened anew starts from `initial`, and so does one after a reload. For what a person chose to look at, never for an
 * unsaved entry.
 *
 * @catalogue Behaviour
 * @instead `useState` for the order or the filter of a list whose items open another page
 */
export function useKept<T>(key: string, initial: T): readonly [T, Dispatch<StateUpdater<T>>] {
  const [value, setValue] = useState<T>(() => {
    if (!isReturnedTo() || !kept.has(key)) kept.set(key, initial);
    return kept.get(key) as T;
  });
  return [
    value,
    (next) => {
      setValue((now) => {
        const value = typeof next === "function" ? (next as (now: T) => T)(now) : next;
        kept.set(key, value);
        return value;
      });
    },
  ];
}
