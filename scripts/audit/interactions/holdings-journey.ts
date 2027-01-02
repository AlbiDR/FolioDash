// Checkpoints, twelve-fund holdings and three-year returns journey.
import { setTimeout as delay } from "node:timers/promises";
import type { JourneyContext } from "./browser-steps.ts";
import { DEFINE_FIGURE_OF } from "./disclosures-journey.ts";
import { WAIT } from "../../lib/audit-timing.ts";

export async function holdingsJourney({
  call,
  evaluate,
  waitFor,
  check,
  visit,
  openDetails,
  survey,
}: JourneyContext): Promise<void> {
  // Checkpoints: the sample chart draws value-only markers (never joined), and the screen lists them with the form switched off while signed out.
  await visit("overview");
  await evaluate("[...document.querySelectorAll('.range-selector button')].find(b=>b.textContent==='All').click()");
  await waitFor(
    async () => (await evaluate("document.querySelectorAll('.portfolio-trend .checkpoint-marker').length>=1")) === true,
    "sample checkpoint markers on the Performance chart",
  );
  await check(
    "[...document.querySelectorAll('.portfolio-trend .chart-series')].filter(g=>g.querySelector('.checkpoint-marker')).every(g=>!g.querySelector('path.line'))",
    "checkpoint markers are never joined by a line",
  );
  await visit("checkpoints");
  await survey("Checkpoints / desktop / signed out");
  await check(
    "document.querySelectorAll('.checkpoint-list > li').length===5 && !!document.querySelector('.checkpoint-form button[type=submit]').disabled",
    "the sample checkpoints for each demo year are listed and saving is switched off while signed out",
  );
  await visit("overview", 1440, "many");
  await openDetails();
  await survey("Portfolio / twelve funds / search and disclosures");
  // The boxes are the only list, at every width: one per fund, held funds first, then the closed ones.
  // The panel of recent statements, opened above, holds tables of its own.
  await check(
    "(()=>{const boxes=[...document.querySelectorAll('.holdings-list > li')];const closed=boxes.map(box=>box.textContent.includes('Closed \\u00b7'));const firstClosed=closed.indexOf(true);return boxes.length>=10&&firstClosed>0&&closed.slice(firstClosed).every(Boolean)&&!document.querySelector('.portfolio-holdings table:not(.card-dialog table)')})()",
    "twelve funds: one box each, held funds first and closed funds after, and no table",
  );
  // Boxes a search removes stay while they fade, then leave: watch for the marker, then check none remain and the list shrank.
  await evaluate(
    "(()=>{window.auditLeaving=false;window.auditRowsBefore=document.querySelectorAll('.holdings-list > li').length;new MutationObserver(()=>{if(document.querySelector('.holdings-list > li.row-leaving'))window.auditLeaving=true}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']})})()",
  );
  await evaluate(
    "(()=>{const input=document.getElementById('holdings-search');input.value='Fund A';input.dispatchEvent(new Event('input',{bubbles:true}))})()",
  );
  await delay(WAIT.layout);
  await check(
    "window.auditLeaving===true&&!document.querySelector('.holdings-list > li.row-leaving')&&document.querySelectorAll('.holdings-list > li').length<window.auditRowsBefore",
    "boxes a search removes fade out in place and are gone afterwards",
  );
  await evaluate(
    "(()=>{const input=document.getElementById('holdings-search');input.value='';input.dispatchEvent(new Event('input',{bubbles:true}))})()",
  );
  await delay(WAIT.layout);
  // A re-sort glides every box in sight to its new place together, so the list is brought on screen as it is for a person: no box waits, each keeps the text it shows, and the choice names the order.
  await evaluate(
    "window.auditRows=[...document.querySelectorAll('.holdings-list > li')];window.auditRows[0].scrollIntoView({block:'center',behavior:'instant'});window.auditRowText=window.auditRows.map(r=>r.textContent);window.auditSort=value=>{const select=document.getElementById('holdings-sort');select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}))};window.auditSort('value:desc')",
  );
  await delay(WAIT.frame);
  await check(
    "window.auditRows.some(r=>r.getAnimations().some(a=>a.playState==='running'))",
    "a holdings re-sort glides boxes to their new places",
  );
  await check(
    "(()=>{const glides=window.auditRows.flatMap(r=>r.getAnimations()).filter(a=>a.effect.getKeyframes().some(k=>'transform' in k));return glides.length>0&&glides.every(a=>a.effect.getComputedTiming().delay===0)&&new Set(glides.map(a=>a.effect.getComputedTiming().duration)).size<=1})()",
    "gliding boxes share one duration and none waits for another",
  );
  await check(
    "window.auditRows.every((r,i)=>r.textContent===window.auditRowText[i])",
    "gliding boxes keep the text and figures they show",
  );
  await check(
    "document.getElementById('holdings-sort').value==='value:desc'&&document.querySelector('.holdings-sort-field').textContent.trim()==='Value'",
    "the sort control names the order the boxes now follow",
  );
  await waitFor(
    async () =>
      (await evaluate(
        "window.auditRows.every(r=>r.getAnimations().length===0&&getComputedStyle(r).transform==='none')",
      )) === true,
    "re-sorted boxes settle with no transform",
  );
  await call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await evaluate("window.auditSort('gain:desc')");
  await delay(WAIT.frame);
  await check(
    "window.auditRows.every(r=>r.getAnimations().length===0)",
    "reduced motion re-sorts holdings at once without a glide",
  );
  await call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  // On a phone the same boxes sit in one column and glide the same way.
  await visit("overview", 390, "many");
  await evaluate(
    "window.auditSort=value=>{const select=document.getElementById('holdings-sort');select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}))};document.querySelector('.holdings-list > li').scrollIntoView({block:'center',behavior:'instant'});window.auditSort('value:desc')",
  );
  await delay(WAIT.frame);
  await check(
    "[...document.querySelectorAll('.holdings-list > li')].some(li=>li.getAnimations().some(a=>a.playState==='running'))&&new Set([...document.querySelectorAll('.holdings-list > li')].map(li=>Math.round(li.getBoundingClientRect().left))).size===1",
    "the phone holdings list is one column and glides to its new order",
  );
  // The decided Monthly returns card shows as soon as one month has a return, so even a short history has its year block; three years of demo history show three, with no reminder (the demo's dates are synthetic), and their figures are those of the list of reports.
  await check(
    "document.querySelectorAll('.returns-card .returns-year').length>=1 && !document.querySelector('.attention')",
    "a short history shows its year block as soon as one month has a return, and demo data asks for nothing",
  );
  await visit("overview", 1440, "long");
  await openDetails();
  await check(
    "(()=>{const years=[...document.querySelectorAll('.returns-card .returns-year')];const sorted=years.map(y=>parseInt(y.querySelector('.returns-year-title').textContent,10)).filter(n=>!Number.isNaN(n));return years.length>=3&&sorted.every((n,i)=>i===0||sorted[i-1]>n)&&years.every(y=>[...y.querySelectorAll('.returns-half')].every(h=>h.children.length===6))&&!document.querySelector('.attention')&&document.documentElement.scrollWidth<=window.innerWidth})()",
    "three years of demo history show year blocks, newest first, in rows of six, with no reminder and no sideways scroll",
  );
  await survey("Portfolio / three years / monthly returns");
  await evaluate(
    "window.auditGridValues=[...document.querySelectorAll('.returns-card .returns-year')].reverse().flatMap(year=>[...year.querySelectorAll('.returns-cell-value')]).map(cell=>cell.textContent.trim()).filter(text=>text!=='-')",
  );
  await evaluate("location.hash='#reports'");
  await waitFor(
    async () => (await evaluate("!!document.querySelector('.report-row')")) === true,
    "the list of reports for the long history",
  );
  // Each figure is compared on its own: a marked figure also carries its best or lowest wording for assistive technology,
  // and auditFigureOf rejects a part holding anything else.
  await evaluate(DEFINE_FIGURE_OF);
  await check(
    "(()=>{const figures=[...document.querySelectorAll('.report-row')].reverse().map(row=>row.querySelectorAll('.report-row-gain[data-figure=month] > .figure-pair > .month-mark')[1]).filter(part=>part!==undefined).map(part=>window.auditFigureOf(part)??'invalid figure').filter(text=>text!=='-');return figures.length>0&&figures.length===window.auditGridValues.length&&figures.every((text,index)=>text===window.auditGridValues[index])})()",
    "the returns grid shows exactly the month-on-month percentages of the list of reports, in order",
  );
}
