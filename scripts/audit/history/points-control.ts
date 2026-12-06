// Runs the real Portfolio against synthetic histories, never a live account.
import { runSyntheticJourney } from "../../lib/synthetic-harness.ts";

const assertions = await runSyntheticJourney({
  name: "Chart points",
  entry: "tests/fixtures/history/points-browser.ts",
  directory: "dist/acceptance/points-audit",
  port: Number(process.env["FOLIODASH_POINTS_AUDIT_PORT"] ?? 4204),
  readySelector: ".hero-value",
  run: async ({ evaluate, waitFor, check }) => {
    // The performance chart's own values table; other charts on the page keep theirs.
    const rows = "document.querySelectorAll('[aria-labelledby=\"total-chart-values-heading\"] tbody tr').length";
    const select = "document.querySelector('.points-control select')";
    const settle = async (expression: string, label: string): Promise<void> => {
      await waitFor(async () => (await evaluate(expression)) === true, label);
    };
    const choose = async (value: string): Promise<void> => {
      await evaluate(
        `(()=>{const s=${select};s.value='${value}';s.dispatchEvent(new Event('change',{bubbles:true}))})()`,
      );
    };
    const range = async (label: string): Promise<void> => {
      await evaluate(
        `[...document.querySelectorAll('.range-selector button')].find(b=>b.textContent.trim()==='${label}').click()`,
      );
    };

    const openValues = async (): Promise<void> => {
      await evaluate(
        "(()=>{const d=[...document.querySelectorAll('details')].find(e=>e.querySelector('summary')?.textContent.includes('Chart tools and values'));if(d)d.open=true})()",
      );
    };
    await openValues();

    // A dense history: the period sets the step, one point stands for each month or week.
    await check(`${select}!==null && ${select}.value==='month'`, "a dense history offers the step, monthly over All");
    await settle(`${rows}===5`, "five monthly points from July to November");
    await check(
      "document.querySelector('.chart-note').textContent.includes('last statement of a month')",
      "the chart note says what a point is",
    );
    await choose("week");
    await settle(`${rows}===19`, "nineteen weekly points");
    // At the weekly step the readout names the week and the range of its statements, and PageDown goes back a month.
    const slider = "document.querySelector('input[type=range]')";
    const press = async (key: string): Promise<void> => {
      await evaluate(
        `(()=>{const s=${slider};s.focus();s.dispatchEvent(new KeyboardEvent('keydown',{key:'${key}',bubbles:true,cancelable:true}))})()`,
      );
    };
    const bucket = "(document.querySelector('.chart-bucket')?.textContent??'')";
    await settle(
      `${bucket}.startsWith('Week of 2 Nov: 4 statements, lowest') && ${bucket}.includes('highest') && ${bucket}.includes('close')`,
      "the weekly readout names the week, its statements and their range",
    );
    await check(
      `${slider}.getAttribute('aria-valuetext').includes('Week of 2 Nov: 4 statements')`,
      "the spoken value names the week",
    );
    await press("PageDown");
    await settle(
      `${bucket}.startsWith('Week of 28 Sep: 7 statements')`,
      "PageDown goes back about a month at the weekly step",
    );
    await press("PageUp");
    await settle(`${bucket}.startsWith('Week of 2 Nov')`, "PageUp comes forward again");
    await choose("month");
    await settle(`${bucket}.startsWith('November 2026: 5 statements')`, "the monthly readout names the month");
    await choose("day");
    await settle(`${rows}===128`, "every statement at the daily step");
    await check("document.querySelector('.chart-bucket')===null", "no bucket readout when every statement is a point");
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

    // Owner direction 2026-12-06: a chosen step lasts for the session, across period changes.
    await range("3M");
    await settle(`${select}.value==='day'`, "the chosen step holds when the period changes");
    await range("All");
    await settle(`${select}.value==='day' && ${rows}===128`, "and holds on the way back to all");
    await check(
      "JSON.parse(sessionStorage.getItem('foliodash.chart-choices.v1')??'{}').points==='day'",
      "the step is remembered for the session",
    );

    // The value line is filled between statements by default, and the choice is part of the chart's own controls.
    const lineButton = (label: string): string =>
      `[...document.querySelectorAll('.line-mode button')].find(b=>b.textContent.trim()==='${label}')`;
    const line = "document.querySelector('.portfolio-trend [data-line]')";
    const shown = (kind: string): string => `getComputedStyle(${line}.querySelector('.${kind}-shape')).opacity==='1'`;
    await check(
      `${lineButton("Filled")}.getAttribute('aria-pressed')==='true' && ${line}.dataset.line==='filled'`,
      "the line is filled between statements by default",
    );
    await check(
      "document.querySelector('.line-mode .segmented[role=group]')?.getAttribute('aria-label')==='Days between statements'",
      "the line choice is a named segmented control, not a checkbox",
    );
    await evaluate(`${lineButton("Recorded")}.click()`);
    await settle(
      `${line}.dataset.line==='recorded' && ${shown("recorded")} && getComputedStyle(${line}.querySelector('.filled-shape')).opacity==='0'`,
      "choosing Recorded crossfades to the line through recorded values only",
    );
    await range("3M");
    await settle(`${line}.dataset.line==='recorded'`, "the line choice holds when the period changes");
    await evaluate(`${lineButton("Filled")}.click()`);
    await settle(
      `${line}.dataset.line==='filled' && ${shown("filled")}`,
      "choosing Filled brings the filled line back",
    );
    await range("All");

    // The headline names the month so far and the month before it, by their dates.
    await check(
      "(()=>{const text=[...document.querySelectorAll('.hero-delta')].map(e=>e.textContent).join('|');return text.includes('This month so far, 5 Nov')&&text.includes('Last month’s close, 31 Oct')})()",
      "the headline states the month so far and last month's close",
    );
    await check(
      "[...document.querySelectorAll('.range-selector button')].every(b=>b.getBoundingClientRect().height>=24)",
      "the period pills keep their size beside the new control",
    );

    // One statement a month sees none of it, and a complete month states only its change since the last close.
    await evaluate("window.syntheticPoints.mount('monthly')");
    await settle("!!document.querySelector('.hero-value')", "a history with a statement a month");
    await openValues();
    await check("document.querySelector('.points-control')===null", "no step is offered for a statement a month");
    await settle(`${rows}===5`, "one point per statement");
    await check(
      "(()=>{const lines=[...document.querySelectorAll('.hero-delta')].map(e=>e.textContent);return lines.length===1&&lines[0].includes('Since last month’s close, 31 Oct')})()",
      "a complete month states one change, since the last close",
    );
  },
}).then((count) => count);
console.log(`Synthetic rendered chart points passed: ${String(assertions)} assertions.`);
