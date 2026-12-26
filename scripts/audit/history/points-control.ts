// Runs the real Portfolio against synthetic histories, never a live account.
import { runSyntheticJourney } from "../../lib/synthetic-harness.ts";

const assertions = await runSyntheticJourney({
  name: "Chart points",
  entry: "tests/fixtures/history/points-browser.ts",
  directory: "dist/acceptance/points-audit",
  port: Number(process.env["FOLIODASH_POINTS_AUDIT_PORT"] ?? 4204),
  readySelector: ".hero-value",
  run: async ({ call, evaluate, waitFor, check }) => {
    // The performance chart's own values table; other charts on the page keep theirs.
    const rows = "document.querySelectorAll('[aria-labelledby=\"total-chart-values-heading\"] tbody tr').length";
    // The point step is the letters D W M in a track: its value is the pressed one, read by the full name each carries.
    const current =
      "({Daily:'day',Weekly:'week',Monthly:'month'})[document.querySelector('.line-interval button[aria-pressed=true] .visually-hidden')?.textContent.trim()]";
    const settle = async (expression: string, label: string): Promise<void> => {
      await waitFor(async () => (await evaluate(expression)) === true, label);
    };
    const choose = async (value: string): Promise<void> => {
      const label = { day: "Daily", week: "Weekly", month: "Monthly" }[value];
      await evaluate(
        `[...document.querySelectorAll('.line-interval button')].find(b=>b.querySelector('.visually-hidden')?.textContent.trim()==='${String(label)}').click()`,
      );
    };
    const range = async (label: string): Promise<void> => {
      await evaluate(
        `[...document.querySelectorAll('.range-selector button')].find(b=>b.textContent.trim()==='${label}').click()`,
      );
    };

    const openValues = async (): Promise<void> => {
      await evaluate(
        // Chart details opens a panel above the page; its values stay built once it has been opened and closed, so the
        // checks below can still change the period on the page behind it.
        "(async()=>{const b=[...document.querySelectorAll('.card-dialog > button')].find(e=>e.textContent.includes('Chart details'));if(!b)return;b.click();await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));b.parentElement.querySelector('.detail-dialog-close')?.click();await new Promise(r=>setTimeout(r,400))})()",
      );
    };
    await openValues();

    // A dense history: the period sets the step, one point stands for each month or week.
    await check(`${current}==='month'`, "a dense history offers the step, monthly over All");
    await check(
      "(()=>{const group=document.querySelector('.line-interval .range-selector[role=group]');const steps=[...group.querySelectorAll('button')];return !!group.querySelector('.choice-thumb')&&group.getAttribute('aria-label')==='One point per'&&steps.map(b=>b.querySelector('.choice-word').textContent).join('')==='DWM'&&steps.every(b=>b.querySelector('.choice-word').getAttribute('aria-hidden')==='true')})()",
      "the step is the letters D W M in a track, each named in full",
    );
    await settle(`${rows}===5`, "five monthly points from July to November");
    await check(
      "document.querySelector('.chart-note').textContent.includes('last statement of a month')",
      "the chart note says what a point is",
    );
    await choose("week");
    await settle(`${rows}===19`, "nineteen weekly points");
    // At the weekly step the date control's spoken value names the week and the range of its statements, and PageDown
    // goes back a month. The card face no longer shows that sentence (portfolio-mobile-redesign.md, Performance).
    const slider = "document.querySelector('input[type=range]')";
    const press = async (key: string): Promise<void> => {
      await evaluate(
        `(()=>{const s=${slider};s.focus();s.dispatchEvent(new KeyboardEvent('keydown',{key:'${key}',bubbles:true,cancelable:true}))})()`,
      );
    };
    const bucket = `(${slider}?.getAttribute('aria-valuetext')??'')`;
    await settle(
      `${bucket}.includes('Week of 2 Nov: 4 statements, lowest') && ${bucket}.includes('highest') && ${bucket}.includes('close')`,
      "the spoken value names the week, its statements and their range",
    );
    await check("document.querySelector('.chart-bucket')===null", "the card face shows no summary sentence");
    await press("PageDown");
    await settle(
      `${bucket}.includes('Week of 28 Sep: 7 statements')`,
      "PageDown goes back about a month at the weekly step",
    );
    await press("PageUp");
    await settle(`${bucket}.includes('Week of 2 Nov')`, "PageUp comes forward again");
    await choose("month");
    await settle(`${bucket}.includes('November 2026: 5 statements')`, "the monthly spoken value names the month");
    await choose("day");
    await settle(`${rows}===128`, "every statement at the daily step");
    await check(`!/: \\d+ statements/.test(${bucket})`, "no summary of statements when every statement is a point");
    const before = "Number(document.querySelector('input[type=range]').value)";
    await settle(`${before}===127`, "the daily slider opens on the latest statement");
    await press("PageDown");
    await settle(`${before}===120`, "PageDown goes back a week at the daily step");
    await choose("week");
    await choose("day");
    await settle(`${rows}===128`, "every statement at the daily step");
    await check(
      "!document.querySelector('.chart-note').textContent.includes('last statement of a')",
      "the daily step needs no note",
    );

    // Owner direction 2026-12-26: a step picked by hand holds until another period is picked. It replaces the direction
    // of 2026-12-06, which kept it for the session.
    const kept = "JSON.parse(sessionStorage.getItem('foliodash.chart-choices.v1')??'{}').points";
    await check(`${kept}==='All day'`, "the picked step is remembered with its period");
    await range("All");
    await settle(`${current}==='day' && ${rows}===128`, "picking the period already chosen keeps the picked step");
    await range("1M");
    await choose("month");
    await settle(`${current}==='month'`, "a step can be picked in any period");
    await range("3M");
    await settle(`${current}==='day' && ${kept}==='auto'`, "another period has its own step again");
    await range("1M");
    await settle(`${current}==='day'`, "the period the step was picked in has its own again too");
    await range("All");
    await settle(`${current}==='month' && ${rows}===5`, "and so has all");

    // The value line is always the filled one, drawn through the points of the chosen step. There is no second,
    // recorded line and no choice between them (maintainer decision 2026-12-17).
    const trend = "document.querySelector('.portfolio-trend')";
    await check(
      `${trend}.querySelectorAll('.line-mode, .recorded-shape, [data-line]').length===0`,
      "the chart offers no line choice and draws no second, recorded line",
    );
    await check(
      `${trend}.querySelectorAll('.chart-series .line.filled-shape').length>=1`,
      "the value line is the filled line",
    );

    // The Portfolio value card's ledger states the month so far and the month before it.
    await check(
      "(()=>{const labels=[...document.querySelectorAll('.value-ledger-month dt')].map(e=>e.textContent);return labels.join('|')==='Month so far|Last month'})()",
      "the Portfolio value card states the month so far and last month",
    );
    await check(
      "[...document.querySelectorAll('.range-selector button')].every(b=>b.getBoundingClientRect().height>=24)",
      "the period tabs keep their size beside the new control",
    );

    // At every width the step stands at the right end of the title's line and the period has the row under the figures. The
    // title keeps clear of the step. On a phone the seven periods share the card's width, each at least 24px wide; every
    // step is 48px wide, 40px below 23rem (docs/operations/web-quality.md).
    for (const width of [1000, 700, 390, 320]) {
      await call("Emulation.setDeviceMetricsOverride", {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: width < 600,
      });
      await settle(
        `(()=>{const r=(s)=>document.querySelector('.portfolio-trend '+s)?.getBoundingClientRect();const a=r('.chart-controls > .range-selector'),b=r('.line-interval .range-selector'),title=r('.chart-title'),row=r('.chart-controls'),card=r('.chart');if(!(a&&b&&title&&row&&card))return false;const words=document.createRange();words.selectNodeContents(document.querySelector('.portfolio-trend .chart-title'));const clear=words.getBoundingClientRect().right<=b.left;const wide=(s,n)=>[...document.querySelectorAll('.portfolio-trend '+s+' button')].every(t=>t.getBoundingClientRect().width>=n-0.5);return clear&&Math.abs((title.top+title.bottom)/2-(b.top+b.bottom)/2)<1&&b.bottom<a.top&&Math.abs(b.right-row.right)<1&&a.left>=card.left&&a.right<=row.right+0.5&&wide('.line-interval',${String(width < 368 ? 40 : 48)})&&wide('.chart-controls',${String(width < 640 ? 24 : 48)})})()`,
        `${String(width)}px: the step stands at the end of the title's line and the period in its own row, every step ${String(width < 368 ? 40 : 48)}px wide and every period at least ${String(width < 640 ? 24 : 48)}px`,
      );
    }
    await call("Emulation.clearDeviceMetricsOverride");

    // One statement a month sees none of it, and a complete month states only its own change, under its name.
    await evaluate("window.syntheticPoints.mount('monthly')");
    await settle("!!document.querySelector('.hero-value')", "a history with a statement a month");
    await openValues();
    await check("document.querySelector('.line-interval')===null", "no step is offered for a statement a month");
    await settle(`${rows}===5`, "one point per statement");
    await check(
      "(()=>{const labels=[...document.querySelectorAll('.value-ledger-month dt')].map(e=>e.textContent);const date=document.querySelector('.value-card-context').textContent.split(' · ')[1]??'';return labels.length===1&&labels[0].slice(0,3)===date.split(' ')[1]})()",
      "a complete month states one change, named after the month",
    );
  },
}).then((count) => count);
console.log(`Synthetic rendered chart points passed: ${String(assertions)} assertions.`);
