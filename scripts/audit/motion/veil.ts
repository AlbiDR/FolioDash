import assert from "node:assert/strict";
import type { LocalBrowser } from "../../lib/local-browser.ts";
import { SHOW_AMOUNTS } from "../../lib/demo-page.ts";

interface Press {
  /** Every digit but 0 that an amount says or that is drawn over it, from the task of the press on. */
  readonly said: readonly string[];
  readonly veiled: number;
  readonly masked: boolean;
  readonly frames: number;
  /** What is still drawn over an amount once the movement has ended. */
  readonly left: number;
}

/**
 * Hiding amounts (UXC-5): in the task of the press, before a frame is painted, no digit of any amount is left in the
 * page's text or in what is drawn over it, and none comes back while the figure becomes its mask. Pressed while the
 * Portfolio still arrives, and pressed again while the amounts stand up again, when true digits are drawn.
 */
export async function assertVeil(
  browser: Pick<LocalBrowser, "call" | "evaluate" | "waitFor" | "origin">,
): Promise<{ readonly arriving: Press; readonly midway: Press }> {
  const { call, evaluate, waitFor, origin } = browser;
  const shown = await call("Page.addScriptToEvaluateOnNewDocument", {
    source: `${SHOW_AMOUNTS}
      window.hideNow = async () => {
        const digits = () => [...document.querySelectorAll('.amount')].flatMap(amount =>
          [amount.textContent, ...[...amount.querySelectorAll('[data-c]')].map(ink => ink.dataset.c)])
          .filter(text => /[1-9]/.test(text));
        document.querySelector('.privacy-toggle').click();
        // The amounts of one press are drawn in a microtask of the same task: nothing is painted before it.
        await new Promise(resolve => queueMicrotask(() => queueMicrotask(resolve)));
        const said = digits(), veiled = document.querySelectorAll('[data-veiled]').length;
        const masked = document.querySelector('.hero-value .amount').textContent.startsWith('\\u2022');
        let frames = 0;
        for (const start = performance.now(); performance.now() - start < 1000; frames++) {
          await new Promise(resolve => requestAnimationFrame(resolve));
          said.push(...digits());
        }
        return { said, veiled, masked, frames, left: document.querySelectorAll('veil-ink').length };
      };`,
  });
  await call("Page.navigate", { url: `${origin}/?demo=many&polish=privacy#overview` });
  await waitFor(
    async () =>
      (await evaluate(
        "!!document.querySelector('.hero-value .amount') && !!document.querySelector('.privacy-toggle')",
      )) === true,
    "the Portfolio starts to arrive",
  );
  await call("Page.removeScriptToEvaluateOnNewDocument", { identifier: shown["identifier"] });
  const arriving = (await evaluate("window.hideNow()")) as Press;
  const midway = (await evaluate(`(async () => {
    document.querySelector('.privacy-toggle').click();
    await new Promise(resolve => setTimeout(resolve, 200));
    if (!document.querySelector('.hero-value veil-ink')) throw new Error('nothing was on its way');
    return window.hideNow();
  })()`)) as Press;
  for (const [when, press] of Object.entries({ arriving, midway })) {
    assert.deepEqual(press.said, [], `${when}: no digit of an amount is left from the press on`);
    assert.ok(press.veiled > 0, `${when}: the amounts in view become their masks`);
    assert.equal(press.masked, true, `${when}: the headline is its mask at once`);
    assert.equal(press.left, 0, `${when}: nothing is left over the amounts`);
  }
  return { arriving, midway };
}
