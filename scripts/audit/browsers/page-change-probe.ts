// Hiding the amounts while a page change is drawn as a picture, in any engine (cross-engine.ts). A fund opens as a view
// transition whose pictures show amounts (src/interfaces/web/app/fund-continuity.ts), so hiding has to take them away with
// the page's own text (app/app-chrome.tsx).
import { setTimeout as delay } from "node:timers/promises";
import type { Page } from "playwright";
import { WAIT } from "../../lib/audit-timing.ts";

/** Opens a fund from the Portfolio and hides the amounts by keyboard on the way. Returns what went wrong; null without a fund. */
export async function hideWhileFundOpens(page: Page): Promise<readonly string[] | null> {
  const eye = page.locator(".privacy-toggle").first();
  const fund = page.locator('a[href^="#fund/"]').first();
  if ((await fund.count()) === 0 || !(await eye.isVisible())) return null;
  if ((await eye.getAttribute("aria-pressed")) === "true") await eye.click();
  // The focus is on what is pressed, as after a real press. Left on the amounts button, going there next would not be a
  // move, and the page that opens takes the focus from someone who has not moved (app.tsx), on a slow machine before the key.
  await fund.evaluate((link: HTMLElement) => {
    link.focus({ preventScroll: true });
    link.click();
  });
  await delay(WAIT.click);
  await eye.evaluate((button: HTMLElement) => {
    button.focus({ preventScroll: true });
  });
  await page.keyboard.press("Enter");
  const seen = await page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    return {
      drawn: document.getAnimations().some((animation) => {
        const effect = animation.effect;
        return effect instanceof KeyframeEffect && (effect.pseudoElement ?? "").startsWith("::view-transition");
      }),
      amounts: [...document.querySelectorAll(".amount")].map((amount) => amount.textContent),
    };
  });
  const wrong: string[] = [];
  if ((await eye.getAttribute("aria-pressed")) !== "true") wrong.push("the amounts button did not hear the key");
  if (seen.drawn) wrong.push("the pictures of the page change were still drawn");
  const told = seen.amounts.filter((amount) => /\d/u.test(amount));
  if (seen.amounts.length === 0) wrong.push("no amount was on the page");
  if (told.length > 0) wrong.push(`${String(told.length)} amounts still read their figures`);
  await eye.click();
  return wrong;
}
