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
    // The point step is the D W M dots: its value is the pressed dot, read by the full name each dot carries.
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
        "(()=>{const d=[...document.querySelectorAll('details')].find(e=>e.querySelector('summary')?.textContent.includes('Chart tools and values'));if(d)d.open=true})()",
      );
    };
    await openValues();

    // A dense history: the period sets the step, one point stands for each month or week.
    await check(`${current}==='month'`, "a dense history offers the step, monthly over All");
    await check(
      "(()=>{const group=document.querySelector('.line-interval .range-tabs[role=group]');const dots=[...group.querySelectorAll('button')];return group.classList.contains('range-dots')&&group.getAttribute('aria-label')==='One point per'&&dots.map(b=>b.querySelector('.range-dot-letter').textContent).join('')==='DWM'&&dots.every(b=>b.querySelector('.range-dot-letter').getAttribute('aria-hidden')==='true'&&!!b.querySelector('.range-dot'))})()",
      "the step is drawn as the letters D W M over dots, each named in full",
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

    // Owner direction 2026-12-06: a chosen step lasts for the session, across period changes.
    await range("3M");
    await settle(`${current}==='day'`, "the chosen step holds when the period changes");
    await range("All");
    await settle(`${current}==='day' && ${rows}===128`, "and holds on the way back to all");
    await check(
      "JSON.parse(sessionStorage.getItem('foliodash.chart-choices.v1')??'{}').points==='day'",
      "the step is remembered for the session",
    );

    // The value line is filled between statements by default, and the choice sits inside the chart's "Chart tools and
    // values", never on the card face (portfolio-mobile-redesign.md, Settled conflicts).
    const lineButton = (label: string): string =>
      `[...document.querySelectorAll('.line-mode button')].find(b=>b.textContent.trim()==='${label}')`;
    const line = "document.querySelector('.portfolio-trend [data-line]')";
    const shown = (kind: string): string => `getComputedStyle(${line}.querySelector('.${kind}-shape')).opacity==='1'`;
    await check(
      `${lineButton("Filled")}.getAttribute('aria-pressed')==='true' && ${line}.dataset.line==='filled'`,
      "the line is filled between statements by default",
    );
    await check(
      "document.querySelector('.line-mode .range-tabs[role=group]')?.getAttribute('aria-label')==='Days between statements'",
      "the line choice is a named group of range tabs, not a checkbox",
    );
    await check(
      "(()=>{const mode=document.querySelector('.portfolio-trend .line-mode');return !!mode&&mode.closest('details')?.querySelector('summary')?.textContent.includes('Chart tools and values')===true&&!document.querySelector('.portfolio-trend .chart-controls .line-mode')})()",
      "the line choice sits inside Chart tools and values, not on the card face",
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

    // The Portfolio value card's ledger states the month so far and the month before it.
    await check(
      "(()=>{const labels=[...document.querySelectorAll('.value-ledger-month dt')].map(e=>e.textContent);return labels.join('|')==='Month so far|Last month'})()",
      "the Portfolio value card states the month so far and last month",
    );
    await check(
      "[...document.querySelectorAll('.range-selector button')].every(b=>b.getBoundingClientRect().height>=24)",
      "the period tabs keep their size beside the new control",
    );

    // One control row at every width, never wrapped: the period on the left and the step at the right edge, where the
    // value labels end. Below 40rem the tabs and the dots share the row's width and shrink together, each at least 24px
    // wide and every one the full 48px high (docs/operations/web-quality.md). Both stay inside the card, never overlap.
    for (const width of [1000, 700, 390, 320]) {
      await call("Emulation.setDeviceMetricsOverride", {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: width < 600,
      });
      await settle(
        `(()=>{const r=(s)=>document.querySelector(s)?.getBoundingClientRect();const a=r('.portfolio-trend .chart-controls > .range-selector'),b=r('.portfolio-trend .line-interval .range-tabs'),row=r('.portfolio-trend .chart-controls'),card=r('.portfolio-trend .chart');if(!(a&&b&&row&&card))return false;const beside=Math.abs(a.bottom-b.bottom)<1&&a.right<=b.left;const floor=${String(width)}<640?24:47.5;return beside&&Math.abs(b.right-row.right)<1&&a.left>=card.left&&b.right<=card.right&&[...document.querySelectorAll('.portfolio-trend .chart-controls button')].every(t=>t.getBoundingClientRect().width>=floor-0.5&&t.getBoundingClientRect().height>=47.5)})()`,
        `${String(width)}px: the period and the step share one row, the step at its right edge, every target 48px high and at least ${String(width < 640 ? 24 : 48)}px wide`,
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
