import { useCallback, useEffect, useRef, useState } from "preact/hooks";

/** A wait shorter than this is over before a message about it could be read, so nothing is said. */
export const UNTOLD_MS = 300;
/** Once it is said that something is on its way, that stays for at least this long. */
export const TOLD_MS = 600;

const pause = (time: number): Promise<void> =>
  new Promise((done) => {
    setTimeout(done, time);
  });

/**
 * Waits for `work` and says so with `tell` when it takes longer than `untold`. What comes after a message that was shown
 * is held back until the message could be read, so it never blinks (UXC-18). The result, or the error, is the work's own.
 */
export async function toldWait<Result>(
  work: Promise<Result>,
  tell: () => void,
  untold: number = UNTOLD_MS,
): Promise<Result> {
  const shown: { since: number | null } = { since: null };
  const say = (): void => {
    shown.since = performance.now();
    tell();
  };
  const timer = setTimeout(say, untold);
  try {
    return await work;
  } finally {
    clearTimeout(timer);
    if (shown.since !== null) await pause(Math.max(0, shown.since + TOLD_MS - performance.now()));
  }
}

/**
 * A wait that says it is one only when it is long enough to be read. Give `wait` the work and show the message while
 * `told`: a short wait shows none, and what follows a shown message comes once that could be read.
 *
 * @catalogue Behaviour
 * @instead a "Loading" or "Reading" message shown for as long as the work happens to take
 */
export function useToldWait(): {
  readonly told: boolean;
  readonly wait: <Result>(work: Promise<Result>) => Promise<Result>;
} {
  const [told, setTold] = useState(false);
  const latest = useRef(0);
  const wait = useCallback(async <Result>(work: Promise<Result>): Promise<Result> => {
    const turn = ++latest.current;
    const say = (now: boolean): void => {
      if (turn === latest.current) setTold(now);
    };
    say(false);
    try {
      return await toldWait(work, () => {
        say(true);
      });
    } finally {
      say(false);
    }
  }, []);
  return { told, wait };
}

/**
 * The same for work that is known only by whether it goes on: true once `busy` has lasted long enough to say so, and then
 * for at least as long as it takes to read.
 *
 * @catalogue Behaviour
 * @instead a message shown directly by a flag that may be true for a moment only
 */
export function useToldBusy(busy: boolean): boolean {
  const [told, setTold] = useState(false);
  const since = useRef(0);
  useEffect(() => {
    if (busy === told) return undefined;
    const after = busy ? UNTOLD_MS : Math.max(0, since.current + TOLD_MS - performance.now());
    const timer = setTimeout(() => {
      since.current = performance.now();
      setTold(busy);
    }, after);
    return () => {
      clearTimeout(timer);
    };
  }, [busy, told]);
  return told;
}
