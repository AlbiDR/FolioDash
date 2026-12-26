import { useState } from "preact/hooks";

/**
 * Whether what is drawn still arrives with its page: true until `key`, the choice it belongs to, first changes. An arrival
 * recipe given after that would play on every choice, over the movement of the choice itself.
 */
export function useFirstArrival(key: string | undefined): boolean {
  const [first] = useState({ key, over: false });
  if (first.key !== key) first.over = true;
  return !first.over;
}
