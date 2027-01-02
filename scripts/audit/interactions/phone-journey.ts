// Phone layouts, 320px reflow and the static privacy page.
import { setTimeout as delay } from "node:timers/promises";
import { TOUCH_LINGER_MS } from "../../../src/interfaces/web/presentation/charts/inspection/use-plot-scrub.ts";
import type { JourneyContext } from "./browser-steps.ts";
import { WAIT } from "../../lib/audit-timing.ts";
import { DEMO_REPORT } from "../../lib/demo-page.ts";
import { reportOnPhone, reportsOnPhone } from "./reports-on-phone.ts";

/**
 * With an unsaved draft, the point a finger lands on must be Save itself. A scripted click() ignores whatever covers a
 * button, so it passed on 2026-12-14 while the bottom bar lay over Save and every tap on a phone went to the bar.
 */
async function draftSaveIsReachable({ evaluate, check, visit, waitFor }: JourneyContext, width: number): Promise<void> {
  await visit("expenses", width);
  await evaluate("document.querySelector('.expense-week-controls button[aria-label=\"Previous week\"]').click()");
  await delay(WAIT.transition);
  await evaluate(
    "[...document.querySelectorAll('.expense-week-list button')].find(b=>b.querySelector('.day-row-state').textContent==='Complete').click()",
  );
  await delay(WAIT.transition);
  await evaluate(
    "(()=>{const cost=document.querySelector('#expense-4');cost.value='4,50';cost.dispatchEvent(new Event('input',{bubbles:true}));window.scrollTo(0,0)})()",
  );
  await delay(WAIT.transition);
  await check(
    "(()=>{const save=document.querySelector('.expense-save-button');const r=save.getBoundingClientRect();return !save.disabled&&[r.top+2,r.top+r.height/2,r.bottom-2].every(y=>save.contains(document.elementFromPoint(r.left+r.width/2,y)))})()",
    `Expenses at ${String(width)}px: nothing covers Save while a draft is open`,
  );
  await evaluate("document.querySelector('.expense-save-button').click()");
  // Waited for, because a slow runner can save later than any fixed wait. A result below the screen never comes into view.
  const told =
    "(()=>{const told=document.querySelector('.expense-save-dock [data-spoken=polite] > p');if(told===null)return false;const r=told.getBoundingClientRect();return told.textContent.startsWith('Saved')&&told.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))})()";
  const label = `Expenses at ${String(width)}px: the result of a save is on screen, not below it`;
  await waitFor(async () => (await evaluate(told)) === true, label);
  await check(told, label);
}

export async function phoneJourney(context: JourneyContext): Promise<void> {
  const { origin, call, evaluate, waitFor, check, visit, openDetails, survey } = context;
  await draftSaveIsReachable(context, 390);
  await draftSaveIsReachable(context, 800);
  for (const route of ["overview", "expenses", "reports", DEMO_REPORT, "checkpoints", "import", "connection"]) {
    await visit(route, 390);
    if (route === "expenses")
      await waitFor(
        async () => (await evaluate("!!document.querySelector('.expense-record-list')")) === true,
        "the deferred phone expense record",
      );
    if (route === "reports") await reportsOnPhone(context);
    if (route === DEMO_REPORT) await reportOnPhone(context);
    await openDetails();
    await survey(`${route} / phone / disclosures open`);
    if (route === "expenses")
      await check(
        "getComputedStyle(document.querySelector('.expense-record-list')).columnCount==='auto'&&document.documentElement.scrollWidth<=innerWidth",
        "the phone expense record stays one column",
      );
    if (route === "overview")
      await check(
        "Math.round(document.querySelector('.portfolio-trend .chart-svg').getBoundingClientRect().height)===200",
        "phone Performance plot keeps its compact height",
      );
    if (route === "overview") {
      await check(
        "getComputedStyle(document.querySelector('.holdings-sort')).display!=='none'&&!document.querySelector('.desktop-holdings')",
        "phone holdings offer one sort list",
      );
      // The decided Holdings (portfolio-mobile-redesign.md): the sort on the title's line, the counts under it, a share
      // bar of one colored segment per held fund, and a card per fund with its Share key in the same color.
      await check(
        "(()=>{const card=document.querySelector('.portfolio-holdings');const head=card.querySelector('.card-head');const title=head.querySelector('.card-title').getBoundingClientRect();const words=head.querySelector('.card-subtitle');const counts=words.textContent;const sort=card.querySelector('.holdings-sort-face');const bar=card.querySelector('.holdings-share');const held=card.querySelectorAll('.holdings-list > li').length;const a=head.getBoundingClientRect(),s=sort.getBoundingClientRect();return /^\\d+ held · \\d+ closed$/u.test(counts)&&Math.abs((s.top+s.bottom)/2-(title.top+title.bottom)/2)<4&&words.getBoundingClientRect().top>=title.bottom-1&&s.left>=title.right&&s.right<=a.right+0.5&&bar.getBoundingClientRect().top>=a.bottom-1&&bar.children.length>0&&bar.children.length<=held})()",
        "Holdings has its sort on the title's line, its counts under the title, then the share bar",
      );
      await check(
        "(()=>{const items=[...document.querySelectorAll('.portfolio-holdings .holdings-list > li')];const gaps=items.slice(1).map((li,i)=>li.getBoundingClientRect().top-items[i].getBoundingClientRect().bottom);const colour=(el)=>getComputedStyle(el).backgroundColor;const segments=[...document.querySelectorAll('.holdings-share > span')];const keys=items.map(li=>li.querySelector('.holding-key')).filter(Boolean);const unique=new Set(segments.map(colour));const keyed=keys.every(key=>segments.some(seg=>colour(seg)===colour(key)));return items.length>1&&items.every(li=>parseFloat(getComputedStyle(li).borderTopWidth)>0&&getComputedStyle(li).borderRadius!=='0px')&&gaps.every(g=>Math.abs(g-gaps[0])<1&&g>0)&&unique.size===segments.length&&keyed&&document.querySelector('.portfolio-holdings .holdings-list .holding-detail svg')!==null})()",
        "each fund is one rounded container with equal gaps, and its Share key matches its bar segment",
      );
      // Pointing at or focusing a fund sets its segment of the bar apart and steps the others back, and lets go again.
      await evaluate(
        "document.querySelectorAll('.portfolio-holdings .holdings-list > li')[1].querySelector('.holding').focus({focusVisible:true,preventScroll:true})",
      );
      await delay(WAIT.move);
      await check(
        "(()=>{const bars=[...document.querySelectorAll('.holdings-share')];return bars.length===1&&bars.every(bar=>{const own=[...bar.children].filter(s=>s.hasAttribute('data-active'));return bar.hasAttribute('data-pointing')&&own.length===1&&getComputedStyle(own[0]).scale==='1 1.5'&&[...bar.children].filter(s=>s!==own[0]).every(s=>parseFloat(getComputedStyle(s).opacity)<0.5)})})()",
        "focusing a fund sets its share bar segment apart and steps the others back",
      );
      await evaluate(
        "document.querySelectorAll('.portfolio-holdings .holdings-list > li')[1].querySelector('.holding').blur()",
      );
      await delay(WAIT.move);
      await check(
        "(()=>{const bars=[...document.querySelectorAll('.holdings-share')];return bars.length===1&&bars.every(bar=>!bar.hasAttribute('data-pointing')&&[...bar.children].every(s=>getComputedStyle(s).opacity==='1'&&getComputedStyle(s).scale==='none'))})()",
        "leaving the fund lets the share bar settle back",
      );
      await evaluate(
        "window.auditPhoneNames=()=>[...document.querySelectorAll('.holdings-list .holding-name')].map(n=>n.textContent).join('|');window.auditPhoneDefault=window.auditPhoneNames();(()=>{const select=document.getElementById('holdings-sort');select.value='gainPercent:asc';select.dispatchEvent(new Event('change',{bubbles:true}))})()",
      );
      await delay(WAIT.move);
      await check(
        "window.auditPhoneNames()!==window.auditPhoneDefault && document.getElementById('holdings-sort').value==='gainPercent:asc'",
        "the phone sort list reorders holdings",
      );
      await evaluate(
        "(()=>{const select=document.getElementById('holdings-sort');select.value='';select.dispatchEvent(new Event('change',{bubbles:true}))})()",
      );
      await delay(WAIT.move);
      await check(
        "window.auditPhoneNames()===window.auditPhoneDefault",
        "choosing the default order restores the saved order",
      );
    }
    if (route === "overview") {
      const point = (await evaluate(
        "(()=>{const n=document.querySelector('.chart-svg');n.scrollIntoView({block:'center'});const r=n.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,left:r.left+12}})()",
      )) as { x: number; y: number; left: number };
      const { x, y, left } = point;
      await call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      const initialDate = await evaluate("document.querySelector('.portfolio-trend .date-pill-primary')?.textContent");
      await call("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: left, y }] });
      await check(
        `document.querySelector('.portfolio-trend .date-pill-primary')?.textContent !== ${JSON.stringify(initialDate)} && !!document.querySelector('.chart-inspection-dot')`,
        "touch scrub updates the Performance observation during the gesture",
      );
      await call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await delay(WAIT.pointer);
      await check(
        "(()=>{const plot=document.querySelector('.portfolio-trend .chart-plot');const tip=plot.querySelector('.chart-inspection-tooltip');return !!tip&&!!plot.querySelector('.chart-guide')&&!!plot.querySelector('.chart-inspection-halo')&&tip.getBoundingClientRect().right<=plot.getBoundingClientRect().right+1})()",
        "a touch reading keeps the Performance guide, halo and tooltip visible for a moment after release",
      );
      const touchReading =
        "(()=>{const plot=document.querySelector('.portfolio-trend .chart-plot');return !!plot.querySelector('.chart-reading:not(.leaving) :is(.chart-inspection-tooltip,.chart-guide,.chart-inspection-halo)')})()";
      await delay(TOUCH_LINGER_MS + 200);
      await check(`!${touchReading}`, "a touch reading leaves the Performance chart once the finger has lifted");
      await call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await delay(WAIT.pointer);
      await check(touchReading, "a tap reads the Performance chart");
      const outside = (await evaluate(
        "(()=>{const r=document.querySelector('.portfolio-trend h2, .portfolio-trend header')?.getBoundingClientRect()??document.querySelector('main').getBoundingClientRect();return {x:r.left+4,y:r.top+4}})()",
      )) as { x: number; y: number };
      await call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [outside] });
      await call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await delay(WAIT.pointer);
      await check(`!${touchReading}`, "a tap outside the Performance chart puts its reading away at once");
    }
    await check("document.documentElement.scrollWidth<=innerWidth", `${route}: phone reflow`);
  }
  await visit("overview", 320);
  await evaluate("document.documentElement.style.fontSize='200%'");
  await check(
    "document.documentElement.scrollWidth<=innerWidth",
    "Portfolio: 320px layout has no horizontal overflow at 200% text",
  );
  await evaluate("document.documentElement.style.fontSize=''");
  await call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await call("Emulation.setTouchEmulationEnabled", { enabled: false });
  await call("Page.navigate", { url: `${origin}/privacy/` });
  await waitFor(
    async () => (await evaluate("document.querySelector('h1')?.textContent==='FolioDash privacy policy'")) === true,
    "static privacy page",
  );
  await survey("Privacy / static public page links");
}
