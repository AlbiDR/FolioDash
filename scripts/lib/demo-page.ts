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

/** The report the audits open: a closed month of the typical demo with a month before it and two after. */
export const DEMO_REPORT = "reports/2026-10";

/** Each screen's exact page heading, by its address. A fund page has none of its own and waits for its chart instead. */
export const SCREEN_HEADINGS: Readonly<Record<string, string>> = {
  overview: "Portfolio",
  reports: "Reports",
  [DEMO_REPORT]: "October 2026",
  checkpoints: "Checkpoints",
  expenses: "Work expenses",
  activity: "Activity",
  import: "Add a statement",
  history: "Import history",
  connection: "Your data",
};

/**
 * Browser code that is true once `url` has loaded and its screen has rendered with no busy notice. `heading` is the
 * exact page heading to wait for, `null` waits for a fund page's chart, and leaving it out checks neither.
 */
export function screenArrived(
  url: string,
  heading?: string | null,
  options: { readonly privacyToggle?: boolean } = {},
): string {
  const parts = [`location.href===${JSON.stringify(url)}`, "document.readyState==='complete'"];
  if (options.privacyToggle === true) parts.push("!!document.querySelector('.privacy-toggle')");
  parts.push(
    "!!document.querySelector('#main-content :is(.dash,.screen,.account,.import)')",
    "!document.querySelector('#main-content .notice[data-busy=true]')",
  );
  if (heading === null) parts.push("!!document.querySelector('#fund-chart-title')");
  else if (heading !== undefined) parts.push(`document.querySelector('h1')?.textContent===${JSON.stringify(heading)}`);
  return parts.join(" && ");
}

/** Scroll-driven effects have a settled frame at every scroll position. Only time-driven effects have to finish. */
export const TIME_DRIVEN_MOTION = "document.getAnimations().filter(a => a.timeline instanceof DocumentTimeline)";

/** True once every finite time-driven animation has finished. */
export const MOTION_SETTLED = `${TIME_DRIVEN_MOTION}.every(a => a.playState !== 'running' || a.effect?.getComputedTiming().endTime === Infinity)`;
