// Runs the real Portfolio view over synthetic, long recorded data, never a live account.
import { setTimeout as delay } from "node:timers/promises";
import { runSyntheticJourney } from "../lib/synthetic-harness.ts";
import { WAIT } from "../lib/audit-timing.ts";

const assertions = await runSyntheticJourney({
  name: "Portfolio signals",
  entry: "tests/fixtures/overview-browser.ts",
  directory: "dist/acceptance/overview-audit",
  port: Number(process.env["FOLIODASH_OVERVIEW_AUDIT_PORT"] ?? 4310),
  readySelector: ".portfolio-dashboard",
  run: async ({ evaluate, waitFor, check }) => {
    const settle = async (): Promise<void> => {
      await delay(WAIT.transition);
    };
    const notices =
      "[...document.querySelectorAll('.attention .notice')].map(n=>n.textContent.replace(/\\s+/g,' ').trim())";

    // Forty-seven days after the latest statement, the next one is due and the notice says so, with a way to add it.
    await check(
      `(()=>{const items=${notices};const link=document.querySelector('.attention .notice a');return items.length===1&&items[0].includes('47 days old')&&items[0].includes('Add the next one')&&link.getAttribute('href')==='#import'&&link.textContent==='Add statement'})()`,
      "a statement that is 47 days old asks for the next one",
    );

    // Exactly on the threshold it is not yet due.
    await evaluate("window.syntheticOverview.setToday('2027-07-20')");
    await settle();
    // The section leaves through Presence (FD-029): at once it is inert and marked as leaving, and it is gone shortly after.
    await check(
      "(() => { const section = document.querySelector('.attention'); return section === null || section.closest('.presence')?.getAttribute('data-present') === 'false'; })()",
      "a statement 35 days old asks for nothing yet: the section is leaving",
    );
    await check(
      `new Promise((resolve) => {
        const deadline = performance.now() + 3000;
        const look = () => {
          if (document.querySelector('.attention') === null) resolve(true);
          else if (performance.now() > deadline) resolve(false);
          else requestAnimationFrame(look);
        };
        look();
      })`,
      "a statement 35 days old asks for nothing yet: the section is gone",
    );

    // An unconfirmed history change comes first, whatever the date, and points at Your data.
    await evaluate("window.syntheticOverview.setPending(true)");
    await settle();
    await check(
      `(()=>{const items=${notices};const link=document.querySelector('.attention .notice a');return items.length===1&&items[0].startsWith('A history change needs checking')&&link.getAttribute('href')==='#connection'})()`,
      "an unconfirmed history change is raised on its own",
    );
    // Nobody can say yet whether that change arrived, so it is the quiet card and never a warning.
    await check(
      "document.querySelector('.attention .notice').classList.contains('notice-unknown')&&document.querySelector('.attention .notice').dataset.spoken==='polite'",
      "an unconfirmed history change is drawn as an unknown outcome",
    );
    await evaluate("window.syntheticOverview.setToday('2027-08-01')");
    await settle();
    await check(
      `(()=>{const items=${notices};return items.length===2&&items[0].startsWith('A history change needs checking')&&items[1].includes('47 days old')})()`,
      "an unconfirmed change is listed before the reminder",
    );
    await evaluate("window.syntheticOverview.setPending(false)");
    await waitFor(async () => (await evaluate(`${notices}.length===1`)) === true, "the settled change leaving");

    // Notices use the shared warning notice, so they are spoken politely through the shared regions.
    await check(
      "(()=>{const here=[...document.querySelectorAll('.attention .notice')].filter(n=>n.closest('[data-present=\"false\"]')===null);return here.length===1&&here[0].classList.contains('notice-warning')&&here[0].dataset.spoken==='polite'})()",
      "the reminder uses the shared warning notice once the unknown outcome is on its way out",
    );

    // Three calendar years of recorded history show three year blocks, newest first, each in rows of six months, and
    // the colour key under them.
    await check(
      "(()=>{const years=[...document.querySelectorAll('.returns-card .returns-year')];return years.length===3&&years.every(y=>y.querySelector('.returns-year-title')&&[...y.querySelectorAll('.returns-half')].every(h=>h.children.length===6))&&document.querySelectorAll('.returns-key-swatches li').length===9&&!document.querySelector('.returns-table')})()",
      "three years of history make three year blocks of six-month rows with a colour key",
    );
    await waitFor(
      async () =>
        (await evaluate(
          "document.querySelectorAll('.returns-cell[data-tone=gain]').length>0 && document.querySelectorAll('.returns-cell[data-tone=loss]').length>0",
        )) === true,
      "gain and loss cells",
    );
    await check(
      "[...document.querySelectorAll('.returns-cell-value')].every(cell=>cell.textContent.trim()==='-'?cell.querySelector('.missing-value[role=img][aria-label=\"no return\"]')!==null:/^[+\\u2212]?\\d+,\\d\\d%$/.test(cell.textContent.trim()))",
      "every filled cell writes its signed percentage, so the tint is never the only cue",
    );
  },
}).then((count) => count);
console.log(`Synthetic rendered Portfolio signals passed: ${String(assertions)} assertions.`);
