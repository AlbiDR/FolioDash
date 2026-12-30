// Theme journey: the new theme spreads from the control through a growing hole in the old theme's picture. A second press on
// the control sends it back from where it is, and a press anywhere else ends it and is the page's own
// (app/toolbar/theme-presses.ts, docs/design/ui-history.md, Theme reveal). The presses are real pointer input, because a
// scripted click() lands on the control itself and would not notice a picture that takes the pointer.
import type { JourneyContext } from "./browser-steps.ts";

const LABEL = "document.querySelector('.theme-flip').getAttribute('aria-label')";
const DRAWN = "getComputedStyle(document.documentElement).colorScheme";
/** The circle, once it has moved and while it still has a way to go. */
const MIDWAY =
  "document.getAnimations().some(a=>a.effect?.pseudoElement==='::view-transition-old(root)'&&a.effect.getKeyframes()[0].clipPath&&Number(a.currentTime)>150&&Number(a.currentTime)<700)";
const OVER = "!document.documentElement.matches(':active-view-transition,[data-theme-quiet]')";

export async function themeJourney({
  call,
  evaluate,
  evaluateWith,
  check,
  visit,
  waitFor,
}: JourneyContext): Promise<void> {
  const middle = async (selector: string): Promise<{ x: number; y: number }> =>
    (await evaluateWith((name) => {
      const box = document.querySelector(name)?.getBoundingClientRect();
      if (box === undefined) throw new Error(`Nothing on the page matches ${name}.`);
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    }, selector)) as { x: number; y: number };
  const press = async (at: { x: number; y: number }): Promise<void> => {
    for (const type of ["mousePressed", "mouseReleased"])
      await call("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
  };
  const until = (expression: string, what: string): Promise<void> =>
    waitFor(async () => (await evaluate(expression)) === true, what);

  await visit("overview");
  const theme = await middle(".theme-flip");
  const eye = await middle(".privacy-toggle");

  await press(theme);
  await until(MIDWAY, "the theme's circle to be on its way");
  await press(theme);
  await check(`${LABEL}==='Theme: light. Switch to dark'`, "a second press says the theme before at once");
  await until(OVER, "the circle to go back");
  await check(
    `${LABEL}==='Theme: light. Switch to dark' && localStorage.getItem('foliodash.theme.v1')===null && !document.documentElement.hasAttribute('data-theme')`,
    "turned back, the theme on screen, in the control and on the device is the one before",
  );

  await press(theme);
  await until(MIDWAY, "the theme's circle to be on its way again");
  await press(eye);
  await until(
    `${OVER} && document.querySelector('.privacy-toggle').getAttribute('aria-pressed')==='true'`,
    "a press elsewhere to end the circle and reach the amounts button",
  );
  await check(
    `${LABEL}==='Theme: dark. Switch to light' && ${DRAWN}==='dark'`,
    "ended by a press elsewhere, the new theme stays",
  );

  // The journeys after this one start from the device's own theme, with the amounts shown.
  await press(eye);
  await press(await middle(".theme-auto"));
  await until(`${OVER} && localStorage.getItem('foliodash.theme.v1')===null`, "the theme to follow the device again");
  // Off the control, or the survey after this one would find it already answering a pointer.
  await call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 });
}
