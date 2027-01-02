// Reports and one report on a phone: everything in the page's own width, every gain one press away, and the months of a
// report stepped through in place.
import { DEMO_REPORT } from "../../lib/demo-page.ts";
import type { JourneyContext } from "./browser-steps.ts";

/** Nothing of a row reaches past the row or is cut: a figure is never clipped, and a fund's name is read whole. A mark is drawn 4px
 * around its figure, which is not the figure reaching out. */
const ROWS_FIT =
  "document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.report-row')].every(row=>{const box=row.getBoundingClientRect();return [...row.querySelectorAll('.list-row-title, .list-row-figure, .report-row-gain[data-chosen], .largest-move')].every(part=>{const at=part.getBoundingClientRect();return at.left>=box.left-0.5&&at.right<=box.right+0.5&&part.scrollWidth<=part.clientWidth+(part.querySelector('[data-mark]')===null?1:5)||getComputedStyle(part).display==='inline'&&at.left>=box.left-0.5&&at.right<=box.right+0.5})})";

/** Every month shows its value and exactly the gain chosen, and names it. */
const showsOnly = (figure: string): string =>
  `(()=>{const rows=[...document.querySelectorAll('.report-row')];return rows.length>0&&rows.every(row=>{const gains=[...row.querySelectorAll('.report-row-gain')].filter(gain=>gain.checkVisibility());return gains.length===1&&gains[0].dataset.figure==='${figure}'&&row.querySelector('.report-row-name').checkVisibility()&&row.querySelector('.list-row-figure').checkVisibility()})})()`;

export async function reportsOnPhone({ evaluate, check, waitFor }: JourneyContext): Promise<void> {
  const until = (expression: string, label: string): Promise<void> =>
    waitFor(async () => (await evaluate(expression)) === true, label);
  const choose = (list: string, value: string): Promise<unknown> =>
    evaluate(
      `(()=>{const select=document.querySelector('${list} select');select.value='${value}';select.dispatchEvent(new Event('change',{bubbles:true}))})()`,
    );
  await check(
    "(()=>{const first=document.querySelector('.report-row');const months=[...document.querySelectorAll('.report-row')].map(row=>row.dataset.month);return first.dataset.month===months.toSorted().at(-1)&&first.getBoundingClientRect().bottom<innerHeight&&!document.querySelector('.reports details')})()",
    "Reports opens on the newest month, in the first screen and without expansion",
  );
  await check(
    "[...document.querySelectorAll('.reports, .reports *')].every(e=>!['auto','scroll'].includes(getComputedStyle(e).overflowX)||e.scrollWidth<=e.clientWidth+1)",
    "no part of Reports scrolls sideways on a phone",
  );
  const count = Number(await evaluate("document.querySelectorAll('.reports-figure button').length"));
  for (const [index, figure] of ["month", "yearToDate", "year", "total"].entries()) {
    if (count !== 4) throw new Error(`Reports offers ${String(count)} gains on a phone, not 4.`);
    await evaluate(`document.querySelectorAll('.reports-figure button')[${String(index)}].click()`);
    await until(
      `${showsOnly(figure)}&&document.getAnimations().every(a=>a.playState!=='running'||a.effect?.getComputedTiming().endTime===Infinity||!(a.timeline instanceof DocumentTimeline))`,
      `every month shows its ${figure} gain`,
    );
    await check(ROWS_FIT, `every part of a month is read whole with its ${figure} gain`);
  }
  await evaluate("document.querySelectorAll('.reports-figure button')[0].click()");
  // One list by the size of a move: the same months, each naming its year, the largest move first.
  await evaluate("window.auditMonths=document.querySelectorAll('.report-row').length");
  await choose(".reports-sort", "percentage");
  await until("document.querySelectorAll('.report-year').length===1", "one list of all months");
  await check(
    "(()=>{const size=row=>{const line=row.querySelector('.largest-move[data-ordered] .quiet-pair');const part=/([0-9]+(?:,[0-9]+)?)%/.exec(line?.textContent??'');return part===null?-1:parseFloat(part[1].replace(',','.'))};const rows=[...document.querySelectorAll('.report-row')];const sizes=rows.map(size);return rows.length===window.auditMonths&&sizes[0]>0&&sizes.every((v,i)=>i===0||sizes[i-1]>=v)&&rows.every(row=>row.querySelector('.list-row-title').textContent.includes(row.dataset.month.slice(0,4)))})()",
    "ordered by percentage, all months stand in one list with the largest move first, each with its year",
  );
  await check(ROWS_FIT, "every part of a month is read whole in the ordered list");
  await choose(".reports-sort", "");
  await until("document.querySelectorAll('.report-year').length>1", "the years again");
  // One fund: the address says which, it has all four gains and no largest moves, and all funds is the way back.
  const fund = String(await evaluate("document.querySelector('.reports-funds select').options[1].value"));
  await choose(".reports-funds", fund);
  await until(
    `location.hash==='#reports/fund/${fund}'&&document.querySelectorAll('.reports-figure button').length===4&&!document.querySelector('.report-row-funds')`,
    "the months of one fund",
  );
  await check(ROWS_FIT, "every part of a month of one fund is read whole");
  await choose(".reports-funds", "");
  await until("location.hash==='#reports'&&!!document.querySelector('.report-row-funds')", "all funds again");
}

export async function reportOnPhone({ evaluate, check, visit, waitFor }: JourneyContext): Promise<void> {
  const shown = (month: string, name: string): Promise<void> =>
    waitFor(
      async () =>
        (await evaluate(
          `(()=>{const held=n=>!n.closest('.step-copy');const text=s=>[...document.querySelectorAll(s)].filter(held).map(n=>n.textContent).join();return location.hash==='#reports/${month}'&&document.querySelector('h1').textContent==='${name}'&&document.querySelector('.month-summary time').dateTime.startsWith('${month}')&&document.querySelector('.month-steps [aria-current=date]').textContent.includes('${name}')&&text('.report-change .row-link, .report-change .report-no-activity').includes('Activity')})()`,
        )) === true,
      `the report of ${name}, in its heading, its months and its value`,
    );
  const fits = "document.documentElement.scrollWidth<=innerWidth";
  await shown("2026-10", "October 2026");
  await check(
    `${fits}&&(()=>{const cards=['.report > .page-nav','.month-summary','.report-change','.month-funds-card'].map(s=>document.querySelector(s).getBoundingClientRect());return cards.every((box,i)=>i===0||box.top>=cards[i-1].bottom-0.5)})()`,
    "a report is one column on a phone, in reading order",
  );
  await evaluate(
    "window.auditEntries=history.length;window.auditValue=document.querySelector('.month-summary .hero-value').textContent;window.auditFunds=document.querySelector('.month-funds-card').textContent;window.auditChange=document.querySelector('.report-change .month-change-amount').textContent",
  );
  await evaluate("document.querySelector('.month-step.previous').click()");
  await shown("2026-09", "September 2026");
  await check(
    `${fits}&&history.length===window.auditEntries&&document.querySelector('.month-summary .hero-value:not(.step-copy)').textContent!==window.auditValue&&document.querySelector('.report-change .month-change-amount:not(.step-copy)').textContent!==window.auditChange&&document.querySelector('.month-funds-card').textContent!==window.auditFunds`,
    "a step to the month before changes the value, what changed and the funds, in the same place of the history",
  );
  await evaluate("document.querySelector('.month-step.next').click()");
  await shown("2026-10", "October 2026");
  await check(
    "document.querySelector('.month-summary .hero-value:not(.step-copy)').textContent===window.auditValue",
    "a step back to the later month shows it as it was",
  );
  // Either end of the history says so and cannot be pressed.
  const list = async (): Promise<void> => {
    await evaluate("location.hash='#reports'");
    await waitFor(async () => (await evaluate("!!document.querySelector('.report-row')")) === true, "the list again");
  };
  await list();
  for (const [row, side, other] of [
    ["document.querySelector('.report-row')", "next", "previous"],
    ["[...document.querySelectorAll('.report-row')].at(-1)", "previous", "next"],
  ] as const) {
    const month = String(await evaluate(`${row}.dataset.month`));
    await evaluate(`${row}.querySelector('a').click()`);
    await waitFor(
      async () =>
        (await evaluate(`document.querySelector('.month-summary time')?.dateTime.startsWith('${month}')===true`)) ===
        true,
      `the report of ${month}`,
    );
    await check(
      `document.querySelector('.month-step.${side}').disabled&&document.querySelector('.month-step.${side}').textContent.startsWith('None')&&!document.querySelector('.month-step.${other}').disabled&&${fits}`,
      `the ${side} step of ${month}, at an end of the history, says None and is off`,
    );
    await list();
  }
  await visit(DEMO_REPORT, 390);
}
