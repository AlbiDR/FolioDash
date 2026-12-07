// Browser code the Chrome audits install before a synthetic demo page loads, so each audit starts from the same state.

/** Amounts are shown, so audits measure the figures a person sees. */
export const SHOW_AMOUNTS = "localStorage.setItem('foliodash.privacy.v1', 'shown');";

/**
 * A synthetic client ID: every release build carries a real one, which changes Your data and the sign-in notices, so a
 * local build without one would otherwise measure different screens from CI's.
 */
export const SYNTHETIC_CLIENT_ID =
  "localStorage.setItem('foliodash.client.v1', '123456-syntheticaudit.apps.googleusercontent.com');";

/** Freezes the page's clock at `iso`, so screens that depend on the day (Expenses' weekday form) do not vary. */
export function frozenClock(iso: string): string {
  return `const today = Date.parse('${iso}');
      const NativeDate = Date;
      window.Date = new Proxy(NativeDate, {
        construct: (target, args, newTarget) => Reflect.construct(target, args.length ? args : [today], newTarget),
        get: (target, key, receiver) => key === 'now' ? () => today : Reflect.get(target, key, receiver),
        apply: () => new NativeDate(today).toString(),
      });`;
}

/** The usual start: amounts shown, a synthetic client ID, and the clock frozen on a fixed Wednesday. */
export const DEMO_START = `(() => {
      ${SHOW_AMOUNTS}
      ${SYNTHETIC_CLIENT_ID}
      ${frozenClock("2026-11-18T12:00:00Z")}
    })();`;
